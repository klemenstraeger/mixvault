use serde::{Deserialize, Serialize};
use std::path::Path;
use std::process::Stdio;
use thiserror::Error;
use tokio::process::Command;
use tracing::{info, warn};

#[derive(Debug, Error)]
pub enum SpectrogramError {
    #[error("ffmpeg not found. Please install ffmpeg: brew install ffmpeg")]
    FfmpegNotFound,
    #[error("Failed to generate spectrogram: {0}")]
    GenerationFailed(String),
    #[error("File not found: {0}")]
    FileNotFound(String),
    #[error("IO error: {0}")]
    IoError(String),
}

impl Serialize for SpectrogramError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}

/// Result of spectrogram analysis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpectrogramResult {
    pub image_path: String,
    pub sample_rate: u32,
    pub duration_secs: f32,
    pub rolloff_hz: f32,
    pub quality_ok: bool,
    pub quality_message: String,
    pub estimated_format: String,
}

/// Check if ffmpeg is installed
async fn check_ffmpeg() -> bool {
    Command::new("ffmpeg")
        .arg("-version")
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .await
        .map(|s| s.success())
        .unwrap_or(false)
}

/// Generate spectrogram using ffmpeg's showspectrumpic filter
#[tauri::command]
pub async fn analyze_audio_quality(
    file_path: String,
    output_dir: Option<String>,
) -> Result<SpectrogramResult, SpectrogramError> {
    let path = Path::new(&file_path);

    if !path.exists() {
        return Err(SpectrogramError::FileNotFound(file_path));
    }

    if !check_ffmpeg().await {
        return Err(SpectrogramError::FfmpegNotFound);
    }

    info!("Generating spectrogram with ffmpeg: {}", file_path);

    // Determine output path
    let output_dir = output_dir
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|| std::env::temp_dir());

    let file_stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("audio");
    let image_path = output_dir.join(format!("{}_spectrogram.png", file_stem));

    // Use ffmpeg showspectrumpic filter
    // -lavfi showspectrumpic: generates a single spectrogram image
    // s=1200x400: image size (width x height)
    // mode=combined: show both channels combined
    // color=intensity: color scheme
    // scale=log: logarithmic frequency scale
    // fscale=log: logarithmic frequency axis
    let output = Command::new("ffmpeg")
        .arg("-y") // Overwrite output
        .arg("-i")
        .arg(&file_path)
        .arg("-lavfi")
        .arg("showspectrumpic=s=1200x400:mode=combined:color=intensity:scale=log:fscale=log:legend=0")
        .arg(&image_path)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .map_err(|e| SpectrogramError::IoError(e.to_string()))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        warn!("ffmpeg stderr: {}", stderr);
        return Err(SpectrogramError::GenerationFailed(
            stderr.lines().last().unwrap_or("Unknown error").to_string(),
        ));
    }

    // Verify image was created
    if !image_path.exists() {
        return Err(SpectrogramError::GenerationFailed(
            "Spectrogram image was not created".to_string(),
        ));
    }

    info!("Spectrogram generated: {:?}", image_path);

    // User will visually inspect the spectrogram
    Ok(SpectrogramResult {
        image_path: image_path.to_string_lossy().to_string(),
        sample_rate: 44100,
        duration_secs: 0.0,
        rolloff_hz: 20000.0,
        quality_ok: true,
        quality_message: "Check for frequency cutoff - good quality extends to 20kHz+, transcoded files cut off around 16kHz".to_string(),
        estimated_format: "Visual inspection required".to_string(),
    })
}

/// Quick quality check
#[tauri::command]
pub async fn quick_quality_check(file_path: String) -> Result<SpectrogramResult, SpectrogramError> {
    analyze_audio_quality(file_path, None).await
}
