use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::process::Stdio;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use thiserror::Error;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;
use tokio::time::timeout;
use tracing::{debug, error, info};

/// Default timeout for downloads (10 minutes)
const DOWNLOAD_TIMEOUT_SECS: u64 = 600;

/// Delay between sequential downloads (1 second)
const DOWNLOAD_DELAY_MS: u64 = 1000;

#[derive(Debug, Error)]
pub enum DownloadError {
    #[error("yt-dlp not found. Please install yt-dlp: brew install yt-dlp")]
    YtDlpNotFound,
    #[error("ffmpeg not found. Please install ffmpeg: brew install ffmpeg")]
    FfmpegNotFound,
    #[error("Download failed: {0}")]
    DownloadFailed(String),
    #[error("Download timed out after {0} seconds")]
    Timeout(u64),
    #[error("Invalid URL: {0}")]
    InvalidUrl(String),
    #[error("File system error: {0}")]
    FileSystemError(String),
    #[error("IO error: {0}")]
    IoError(String),
}

impl Serialize for DownloadError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadRequest {
    pub youtube_id: String,
    pub title: String,
    pub artist: String,
    pub track_id: String,
    pub source_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UrlMetadata {
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub duration_secs: Option<f64>,
    pub thumbnail: Option<String>,
    pub source_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadResult {
    pub success: bool,
    pub track_id: String,
    pub local_path: Option<String>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadProgress {
    pub track_id: String,
    pub progress: f32,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DependencyStatus {
    pub yt_dlp_installed: bool,
    pub ffmpeg_installed: bool,
    pub yt_dlp_version: Option<String>,
    pub ffmpeg_version: Option<String>,
}

/// Get the download directory
fn get_download_dir(custom_path: Option<&str>) -> Result<PathBuf, DownloadError> {
    if let Some(path) = custom_path {
        let path = PathBuf::from(path);
        if !path.exists() {
            std::fs::create_dir_all(&path)
                .map_err(|e| DownloadError::FileSystemError(e.to_string()))?;
            info!("Created download directory: {:?}", path);
        }
        return Ok(path);
    }

    let music_dir = dirs::audio_dir()
        .or_else(|| dirs::home_dir().map(|h| h.join("Music")))
        .ok_or_else(|| DownloadError::FileSystemError("Could not find music directory".into()))?;

    let download_dir = music_dir.join("MixVault");

    if !download_dir.exists() {
        std::fs::create_dir_all(&download_dir)
            .map_err(|e| DownloadError::FileSystemError(e.to_string()))?;
        info!("Created download directory: {:?}", download_dir);
    }

    Ok(download_dir)
}

/// Sanitize filename for safe file system usage
fn sanitize_filename(name: &str) -> String {
    name.chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            _ => c,
        })
        .collect::<String>()
        .trim()
        .chars()
        .take(200)
        .collect()
}

/// Check if yt-dlp is installed and get version
async fn check_yt_dlp() -> Option<String> {
    let output = Command::new("yt-dlp").arg("--version").output().await.ok()?;

    if output.status.success() {
        Some(String::from_utf8_lossy(&output.stdout).trim().to_string())
    } else {
        None
    }
}

/// Check if ffmpeg is installed and get version
async fn check_ffmpeg() -> Option<String> {
    let output = Command::new("ffmpeg")
        .arg("-version")
        .output()
        .await
        .ok()?;

    if output.status.success() {
        let version_output = String::from_utf8_lossy(&output.stdout);
        // Extract just the version number from the first line
        version_output
            .lines()
            .next()
            .and_then(|line| line.split_whitespace().nth(2))
            .map(|v| v.to_string())
    } else {
        None
    }
}

/// Check if dependencies are installed
#[tauri::command]
pub async fn check_download_dependencies() -> Result<DependencyStatus, DownloadError> {
    debug!("Checking download dependencies");
    let (yt_dlp_version, ffmpeg_version) = tokio::join!(check_yt_dlp(), check_ffmpeg());

    let status = DependencyStatus {
        yt_dlp_installed: yt_dlp_version.is_some(),
        ffmpeg_installed: ffmpeg_version.is_some(),
        yt_dlp_version,
        ffmpeg_version,
    };

    info!(
        "Dependencies: yt-dlp={}, ffmpeg={}",
        status.yt_dlp_installed, status.ffmpeg_installed
    );
    Ok(status)
}

/// Get the current download directory path
#[tauri::command]
pub async fn get_download_path() -> Result<String, DownloadError> {
    let path = get_download_dir(None)?;
    Ok(path.to_string_lossy().to_string())
}

/// Parse progress percentage from yt-dlp output
/// Handles multiple formats: "45.2%", "[download]  45.2% of 5.23MiB", "  45.2%"
fn parse_progress(line: &str) -> Option<f32> {
    let line = line.trim();

    // Look for percentage pattern
    for part in line.split_whitespace() {
        if part.ends_with('%') {
            if let Ok(progress) = part.trim_end_matches('%').parse::<f32>() {
                return Some(progress.min(100.0).max(0.0));
            }
        }
    }
    None
}

/// Normalize audio loudness using ffmpeg loudnorm filter (EBU R128)
async fn normalize_audio(input_path: &str, target_lufs: f64) -> Result<(), String> {
    let tmp_path = format!("{}.norm.tmp", input_path);

    info!(
        "Normalizing audio to {} LUFS: {}",
        target_lufs, input_path
    );

    let output = Command::new("ffmpeg")
        .arg("-y")
        .arg("-i")
        .arg(input_path)
        .arg("-af")
        .arg(format!(
            "loudnorm=I={}:LRA=7:TP=-2",
            target_lufs
        ))
        .arg("-ar")
        .arg("44100")
        .arg(&tmp_path)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .await
        .map_err(|e| format!("Failed to run ffmpeg for normalization: {}", e))?;

    if !output.status.success() {
        // Clean up tmp file on failure
        let _ = tokio::fs::remove_file(&tmp_path).await;
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!(
            "Normalization failed: {}",
            stderr.lines().last().unwrap_or("Unknown error")
        ));
    }

    // Replace original with normalized version
    tokio::fs::rename(&tmp_path, input_path)
        .await
        .map_err(|e| format!("Failed to replace file after normalization: {}", e))?;

    info!("Normalization complete: {}", input_path);
    Ok(())
}

/// Download a single track using yt-dlp with timeout
#[tauri::command]
pub async fn download_track(
    app: AppHandle,
    request: DownloadRequest,
    download_path: Option<String>,
    audio_format: Option<String>,
    _audio_quality: Option<String>,
    normalize: Option<bool>,
    normalize_target_lufs: Option<f64>,
) -> Result<DownloadResult, DownloadError> {
    info!(
        "Starting download: {} - {} (ID: {})",
        request.artist, request.title, request.youtube_id
    );

    // Check dependencies first
    if check_yt_dlp().await.is_none() {
        error!("yt-dlp not found");
        return Err(DownloadError::YtDlpNotFound);
    }

    // Get download directory
    let output_dir = get_download_dir(download_path.as_deref())?;

    // Use source_url if provided, otherwise build YouTube Music URL
    let url = if let Some(ref source_url) = request.source_url {
        source_url.clone()
    } else {
        format!(
            "https://music.youtube.com/watch?v={}",
            request.youtube_id
        )
    };

    // Build filename
    let filename = sanitize_filename(&format!("{} - {}", request.artist, request.title));
    let format = audio_format.unwrap_or_else(|| "mp3".into());

    // Build output template
    let output_template = output_dir.join(format!("{}.%(ext)s", filename));

    // Always use best encoding quality (0 = best VBR quality)
    let quality = "0";

    // Emit progress: starting
    let _ = app.emit(
        "download-progress",
        DownloadProgress {
            track_id: request.track_id.clone(),
            progress: 0.0,
            status: "starting".into(),
        },
    );

    debug!("Download URL: {}", url);
    debug!("Output template: {:?}", output_template);

    // Build yt-dlp command
    let mut cmd = Command::new("yt-dlp");
    cmd.arg(&url)
        .arg("-f")
        .arg("bestaudio") // Always download best quality audio source
        .arg("-x") // Extract audio
        .arg("--audio-format")
        .arg(&format)
        .arg("--audio-quality")
        .arg(quality)
        .arg("-o")
        .arg(&output_template)
        .arg("--no-playlist")
        .arg("--embed-thumbnail")
        .arg("--add-metadata")
        .arg("--progress")
        .arg("--newline")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = cmd
        .spawn()
        .map_err(|e| DownloadError::IoError(e.to_string()))?;

    // Read stdout for progress
    let stdout = child.stdout.take().expect("stdout not captured");
    let stderr = child.stderr.take().expect("stderr not captured");
    let mut reader = BufReader::new(stdout).lines();
    let mut stderr_reader = BufReader::new(stderr);

    let track_id = request.track_id.clone();
    let app_clone = app.clone();

    // Process output lines for progress in a separate task
    let progress_task = tokio::spawn(async move {
        let mut last_progress: f32 = 0.0;
        while let Ok(Some(line)) = reader.next_line().await {
            if let Some(progress) = parse_progress(&line) {
                if progress > last_progress {
                    last_progress = progress;
                    debug!("Download progress: {}%", progress);
                    let _ = app_clone.emit(
                        "download-progress",
                        DownloadProgress {
                            track_id: track_id.clone(),
                            progress,
                            status: "downloading".into(),
                        },
                    );
                }
            }
        }
    });

    // Capture stderr in a separate task
    let stderr_task = tokio::spawn(async move {
        let mut stderr_output = String::new();
        let _ = tokio::io::AsyncReadExt::read_to_string(&mut stderr_reader, &mut stderr_output).await;
        stderr_output
    });

    // Wait for the process to complete with timeout
    let timeout_duration = Duration::from_secs(DOWNLOAD_TIMEOUT_SECS);
    let wait_result = timeout(timeout_duration, child.wait()).await;

    // Handle timeout
    let status = match wait_result {
        Ok(result) => result.map_err(|e| DownloadError::IoError(e.to_string()))?,
        Err(_) => {
            error!(
                "Download timed out after {} seconds",
                DOWNLOAD_TIMEOUT_SECS
            );
            // Emit progress: failed due to timeout
            let _ = app.emit(
                "download-progress",
                DownloadProgress {
                    track_id: request.track_id.clone(),
                    progress: 0.0,
                    status: "failed".into(),
                },
            );
            progress_task.abort();
            stderr_task.abort();
            return Err(DownloadError::Timeout(DOWNLOAD_TIMEOUT_SECS));
        }
    };

    // Clean up background tasks
    progress_task.abort();
    if status.success() {
        stderr_task.abort();
    }

    if status.success() {
        // Find the downloaded file
        let final_path = output_dir.join(format!("{}.{}", filename, format));
        let path_str = final_path.to_string_lossy().to_string();

        // Verify file exists
        let resolved_path = if !final_path.exists() {
            // Try to find any file with similar name
            debug!(
                "Expected file not found at {:?}, searching for alternatives",
                final_path
            );
            let mut found: Option<String> = None;
            if let Ok(entries) = std::fs::read_dir(&output_dir) {
                for entry in entries.flatten() {
                    let entry_name = entry.file_name().to_string_lossy().to_string();
                    if entry_name.starts_with(&filename) {
                        found = Some(entry.path().to_string_lossy().to_string());
                        break;
                    }
                }
            }
            found.unwrap_or(path_str)
        } else {
            path_str
        };

        info!("Download complete: {}", resolved_path);

        // Normalize audio if requested
        if normalize.unwrap_or(false) {
            let target = normalize_target_lufs.unwrap_or(-14.0);
            // Emit progress: normalizing
            let _ = app.emit(
                "download-progress",
                DownloadProgress {
                    track_id: request.track_id.clone(),
                    progress: 95.0,
                    status: "normalizing".into(),
                },
            );

            match normalize_audio(&resolved_path, target).await {
                Ok(()) => {
                    info!("Audio normalized successfully: {}", resolved_path);
                }
                Err(e) => {
                    // Non-fatal: log warning and continue
                    error!("Audio normalization failed (continuing): {}", e);
                }
            }
        }

        // Emit progress: complete
        let _ = app.emit(
            "download-progress",
            DownloadProgress {
                track_id: request.track_id.clone(),
                progress: 100.0,
                status: "completed".into(),
            },
        );

        Ok(DownloadResult {
            success: true,
            track_id: request.track_id,
            local_path: Some(resolved_path),
            error: None,
        })
    } else {
        // Capture stderr output for the actual error reason
        let stderr_output = stderr_task.await.unwrap_or_default();
        let stderr_trimmed = stderr_output.trim();

        // Extract the most relevant error line (yt-dlp prefixes errors with "ERROR:")
        let error_detail = stderr_trimmed
            .lines()
            .find(|line| line.contains("ERROR:"))
            .unwrap_or(stderr_trimmed)
            .trim()
            .to_string();

        let error_msg = if error_detail.is_empty() {
            "Download failed (no details from yt-dlp)".to_string()
        } else {
            error_detail
        };

        error!("Download failed for: {} - {} | {}", request.artist, request.title, error_msg);

        // Emit progress: failed
        let _ = app.emit(
            "download-progress",
            DownloadProgress {
                track_id: request.track_id.clone(),
                progress: 0.0,
                status: "failed".into(),
            },
        );

        Ok(DownloadResult {
            success: false,
            track_id: request.track_id,
            local_path: None,
            error: Some(error_msg),
        })
    }
}

/// Download multiple tracks sequentially
#[tauri::command]
pub async fn download_tracks(
    app: AppHandle,
    requests: Vec<DownloadRequest>,
    download_path: Option<String>,
    audio_format: Option<String>,
    audio_quality: Option<String>,
    normalize: Option<bool>,
    normalize_target_lufs: Option<f64>,
) -> Result<Vec<DownloadResult>, DownloadError> {
    info!("Starting batch download of {} tracks", requests.len());
    let mut results = Vec::new();

    for (index, request) in requests.iter().enumerate() {
        debug!(
            "Processing track {}/{}: {} - {}",
            index + 1,
            requests.len(),
            request.artist,
            request.title
        );

        let result = download_track(
            app.clone(),
            request.clone(),
            download_path.clone(),
            audio_format.clone(),
            audio_quality.clone(),
            normalize,
            normalize_target_lufs,
        )
        .await?;

        results.push(result);

        // Small delay between downloads to be nice to servers
        if index < requests.len() - 1 {
            tokio::time::sleep(tokio::time::Duration::from_millis(DOWNLOAD_DELAY_MS)).await;
        }
    }

    let successful = results.iter().filter(|r| r.success).count();
    info!(
        "Batch download complete: {}/{} successful",
        successful,
        results.len()
    );

    Ok(results)
}

/// Extract metadata from a URL using yt-dlp --dump-json --no-download
#[tauri::command]
pub async fn extract_url_metadata(url: String) -> Result<UrlMetadata, DownloadError> {
    info!("Extracting metadata from URL: {}", url);

    if check_yt_dlp().await.is_none() {
        return Err(DownloadError::YtDlpNotFound);
    }

    let output = Command::new("yt-dlp")
        .arg("--dump-json")
        .arg("--no-download")
        .arg("--no-warnings")
        .arg("--no-check-certificates")
        .arg(&url)
        .output()
        .await
        .map_err(|e| DownloadError::IoError(e.to_string()))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let error_detail = stderr
            .lines()
            .find(|line| line.contains("ERROR:"))
            .unwrap_or(stderr.trim())
            .trim()
            .to_string();
        return Err(DownloadError::DownloadFailed(
            if error_detail.is_empty() {
                "Failed to extract metadata from URL".to_string()
            } else {
                error_detail
            },
        ));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let json: serde_json::Value = serde_json::from_str(&stdout)
        .map_err(|e| DownloadError::DownloadFailed(format!("Failed to parse metadata JSON: {}", e)))?;

    Ok(UrlMetadata {
        title: json["title"].as_str().map(|s| s.to_string()),
        artist: json["channel"]
            .as_str()
            .or_else(|| json["uploader"].as_str())
            .map(|s| s.to_string()),
        album: json["album"].as_str().map(|s| s.to_string()),
        duration_secs: json["duration"].as_f64(),
        thumbnail: json["thumbnail"].as_str().map(|s| s.to_string()),
        source_id: json["id"].as_str().map(|s| s.to_string()),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sanitize_filename() {
        assert_eq!(sanitize_filename("Normal Name"), "Normal Name");
        assert_eq!(sanitize_filename("Name/With\\Bad:Chars"), "Name_With_Bad_Chars");
        assert_eq!(sanitize_filename("  Trimmed  "), "Trimmed");
        assert_eq!(
            sanitize_filename(&"A".repeat(300)),
            "A".repeat(200)
        );
    }

    #[test]
    fn test_parse_progress() {
        assert_eq!(parse_progress("45.2%"), Some(45.2));
        assert_eq!(parse_progress("[download]  45.2% of 5.23MiB"), Some(45.2));
        assert_eq!(parse_progress("  100%"), Some(100.0));
        assert_eq!(parse_progress("no percent here"), None);
        assert_eq!(parse_progress(""), None);
        // Test clamping
        assert_eq!(parse_progress("150%"), Some(100.0));
    }
}
