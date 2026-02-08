use serde::{Deserialize, Serialize};
use std::path::Path;
use std::process::Stdio;
use tokio::process::Command;
use tracing::{info, warn};

/// Result of audio analysis (BPM + key detection)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioAnalysis {
    pub bpm: Option<f64>,
    pub key: Option<String>,
    pub key_numerical: Option<String>,
    pub bpm_confidence: Option<f64>,
    pub key_confidence: Option<f64>,
    pub energy: Option<String>,
    pub energy_db: Option<f64>,
}

/// Decode audio file to mono f32 samples using ffmpeg
async fn decode_audio(path: &str) -> Result<(Vec<f32>, u32), String> {
    let sample_rate: u32 = 44100;

    // Use ffmpeg to decode to raw mono f32 PCM at 44100 Hz
    let output = Command::new("ffmpeg")
        .arg("-i")
        .arg(path)
        .arg("-f")
        .arg("f32le")
        .arg("-ac")
        .arg("1")
        .arg("-ar")
        .arg(sample_rate.to_string())
        .arg("-")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .map_err(|e| format!("Failed to run ffmpeg: {}", e))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!(
            "ffmpeg decode failed: {}",
            stderr.lines().last().unwrap_or("Unknown error")
        ));
    }

    let bytes = output.stdout;
    if bytes.len() < 4 {
        return Err("Decoded audio is empty".to_string());
    }

    // Convert raw bytes to f32 samples (little-endian)
    let samples: Vec<f32> = bytes
        .chunks_exact(4)
        .map(|chunk| f32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]))
        .collect();

    Ok((samples, sample_rate))
}

/// Waveform peak data for rendering
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WaveformData {
    pub peaks: Vec<f32>,
    pub duration_ms: u64,
    pub sample_rate: u32,
}

/// Generate waveform peak data from an audio file.
/// Decodes to mono samples, then downsamples to `num_peaks` by taking max absolute value per bucket.
#[tauri::command]
pub async fn generate_waveform(path: String, num_peaks: Option<usize>) -> Result<WaveformData, String> {
    let num_peaks = num_peaks.unwrap_or(800);
    info!("Generating waveform for: {} ({} peaks)", path, num_peaks);

    if !Path::new(&path).exists() {
        return Err(format!("File not found: {}", path));
    }

    let (samples, sample_rate) = decode_audio(&path).await?;

    if samples.is_empty() {
        return Err("Decoded audio is empty".to_string());
    }

    let duration_ms = (samples.len() as u64 * 1000) / sample_rate as u64;

    // Downsample to peaks using max absolute value per bucket
    let peaks = tokio::task::spawn_blocking(move || {
        let bucket_size = samples.len() / num_peaks;
        if bucket_size == 0 {
            return samples.iter().map(|s| s.abs()).collect::<Vec<f32>>();
        }

        let mut peaks = Vec::with_capacity(num_peaks);
        for i in 0..num_peaks {
            let start = i * bucket_size;
            let end = if i == num_peaks - 1 { samples.len() } else { (i + 1) * bucket_size };
            let max_val = samples[start..end]
                .iter()
                .map(|s| s.abs())
                .fold(0.0_f32, f32::max);
            peaks.push(max_val);
        }

        // Normalize to 0.0–1.0
        let max_peak = peaks.iter().cloned().fold(0.0_f32, f32::max);
        if max_peak > 0.0 {
            for p in &mut peaks {
                *p /= max_peak;
            }
        }

        peaks
    })
    .await
    .map_err(|e| format!("Waveform generation failed: {}", e))?;

    info!("Generated {} waveform peaks for {}", peaks.len(), path);

    Ok(WaveformData {
        peaks,
        duration_ms,
        sample_rate,
    })
}

/// Analyze a track's BPM and musical key using stratum-dsp.
/// Returns nulls (not errors) if analysis fails — this keeps the pipeline non-fatal.
#[tauri::command]
pub async fn analyze_track(path: String) -> AudioAnalysis {
    info!("Analyzing track: {}", path);

    if !Path::new(&path).exists() {
        warn!("File not found for analysis: {}", path);
        return AudioAnalysis {
            bpm: None,
            key: None,
            key_numerical: None,
            bpm_confidence: None,
            key_confidence: None,
            energy: None,
            energy_db: None,
        };
    }

    // Decode audio to raw samples
    let (samples, sample_rate) = match decode_audio(&path).await {
        Ok(result) => result,
        Err(e) => {
            warn!("Failed to decode audio for analysis: {}", e);
            return AudioAnalysis {
                bpm: None,
                key: None,
                key_numerical: None,
                bpm_confidence: None,
                key_confidence: None,
                energy: None,
                energy_db: None,
            };
        }
    };

    info!(
        "Decoded {} samples at {} Hz, running analysis...",
        samples.len(),
        sample_rate
    );

    // Compute RMS energy from samples
    let samples_for_energy = samples.clone();
    let (energy, energy_db) = {
        let sum_squares: f64 = samples_for_energy
            .iter()
            .map(|&s| (s as f64) * (s as f64))
            .sum();
        let rms = (sum_squares / samples_for_energy.len() as f64).sqrt();
        let db = if rms > 0.0 {
            20.0 * rms.log10()
        } else {
            -100.0
        };
        let level = if db < -20.0 {
            "chill"
        } else if db < -12.0 {
            "medium"
        } else if db < -6.0 {
            "high"
        } else {
            "peak"
        };
        info!("Energy analysis: RMS={:.6}, dB={:.1}, level={}", rms, db, level);
        (Some(level.to_string()), Some(db))
    };

    // Run analysis in a blocking thread (stratum-dsp is CPU-intensive)
    let analysis = tokio::task::spawn_blocking(move || {
        stratum_dsp::analyze_audio(&samples, sample_rate, stratum_dsp::AnalysisConfig::default())
    })
    .await;

    match analysis {
        Ok(Ok(result)) => {
            let key_name = result.key.name();
            let key_num = result.key.numerical();
            info!(
                "Analysis complete: BPM={:.1} (conf={:.2}), Key={} / {} (conf={:.2})",
                result.bpm, result.bpm_confidence, key_name, key_num, result.key_confidence
            );
            AudioAnalysis {
                bpm: Some(result.bpm as f64),
                key: Some(key_name),
                key_numerical: Some(key_num),
                bpm_confidence: Some(result.bpm_confidence as f64),
                key_confidence: Some(result.key_confidence as f64),
                energy,
                energy_db,
            }
        }
        Ok(Err(e)) => {
            warn!("Audio analysis failed: {}", e);
            AudioAnalysis {
                bpm: None,
                key: None,
                key_numerical: None,
                bpm_confidence: None,
                key_confidence: None,
                energy,
                energy_db,
            }
        }
        Err(e) => {
            warn!("Analysis task panicked: {}", e);
            AudioAnalysis {
                bpm: None,
                key: None,
                key_numerical: None,
                bpm_confidence: None,
                key_confidence: None,
                energy: None,
                energy_db: None,
            }
        }
    }
}
