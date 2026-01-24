use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::process::Command;
use thiserror::Error;
use tracing::{debug, error, info, warn};

/// Rekordbox date format: %Y-%m-%d %H:%M:%S%.3f %:z
const REKORDBOX_DATE_FORMAT: &str = "%Y-%m-%d %H:%M:%S%.3f %:z";

#[derive(Debug, Error)]
pub enum RekordboxError {
    #[error("Rekordbox database not found")]
    DatabaseNotFound,
    #[error("Failed to open database: {0}")]
    OpenError(String),
    #[error("Rekordbox is currently running")]
    RekordboxRunning,
    #[error("rbox error: {0}")]
    RboxError(String),
}

impl Serialize for RekordboxError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RekordboxTrack {
    pub rekordbox_id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub local_path: String,
    pub duration: Option<i64>,
    pub bpm: Option<f64>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RekordboxStatus {
    pub rekordbox_running: bool,
    pub database_accessible: bool,
    pub track_count: usize,
    pub error: Option<String>,
}

/// Check if Rekordbox application is currently running
#[tauri::command]
pub fn is_rekordbox_running() -> bool {
    #[cfg(target_os = "macos")]
    {
        debug!("Checking if Rekordbox is running on macOS");
        let output = Command::new("pgrep").args(["-f", "rekordbox"]).output();

        match output {
            Ok(result) => {
                let running = result.status.success();
                debug!("Rekordbox running check result: {}", running);
                running
            }
            Err(e) => {
                warn!("Failed to check Rekordbox process on macOS: {}", e);
                false
            }
        }
    }

    #[cfg(target_os = "windows")]
    {
        debug!("Checking if Rekordbox is running on Windows");
        let output = Command::new("tasklist")
            .args(["/FI", "IMAGENAME eq rekordbox.exe"])
            .output();

        match output {
            Ok(result) => {
                let stdout = String::from_utf8_lossy(&result.stdout);
                let running = stdout.contains("rekordbox.exe");
                debug!("Rekordbox running check result: {}", running);
                running
            }
            Err(e) => {
                warn!("Failed to check Rekordbox process on Windows: {}", e);
                false
            }
        }
    }

    #[cfg(target_os = "linux")]
    {
        debug!("Checking if Rekordbox is running on Linux");
        // Linux support - check for rekordbox process (might be running via Wine or similar)
        let output = Command::new("pgrep").args(["-f", "rekordbox"]).output();

        match output {
            Ok(result) => {
                let running = result.status.success();
                debug!("Rekordbox running check result: {}", running);
                running
            }
            Err(e) => {
                warn!("Failed to check Rekordbox process on Linux: {}", e);
                false
            }
        }
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
    {
        warn!("Rekordbox running check not implemented for this platform");
        false
    }
}

/// Check the status of Rekordbox integration
#[tauri::command]
pub fn check_rekordbox_status() -> RekordboxStatus {
    info!("Checking Rekordbox status");
    let running = is_rekordbox_running();

    if running {
        info!("Rekordbox is currently running, database access not available");
        return RekordboxStatus {
            rekordbox_running: true,
            database_accessible: false,
            track_count: 0,
            error: Some(
                "Rekordbox is currently running. Please close it to access the database."
                    .to_string(),
            ),
        };
    }

    // Try to open the database using rbox
    match rbox::MasterDb::open() {
        Ok(mut db) => match db.get_contents() {
            Ok(contents) => {
                let track_count = contents.len();
                info!(
                    "Rekordbox database accessible with {} tracks",
                    track_count
                );
                RekordboxStatus {
                    rekordbox_running: false,
                    database_accessible: true,
                    track_count,
                    error: None,
                }
            }
            Err(e) => {
                error!("Failed to read database contents: {}", e);
                RekordboxStatus {
                    rekordbox_running: false,
                    database_accessible: false,
                    track_count: 0,
                    error: Some(format!("Failed to read database contents: {}", e)),
                }
            }
        },
        Err(e) => {
            error!("Failed to open Rekordbox database: {}", e);
            RekordboxStatus {
                rekordbox_running: false,
                database_accessible: false,
                track_count: 0,
                error: Some(format!("Failed to open Rekordbox database: {}", e)),
            }
        }
    }
}

/// Get all tracks from Rekordbox database
#[tauri::command]
pub fn get_rekordbox_tracks() -> Result<Vec<RekordboxTrack>, RekordboxError> {
    info!("Fetching tracks from Rekordbox database");

    if is_rekordbox_running() {
        warn!("Cannot fetch tracks: Rekordbox is running");
        return Err(RekordboxError::RekordboxRunning);
    }

    let mut db =
        rbox::MasterDb::open().map_err(|e| RekordboxError::OpenError(e.to_string()))?;

    let contents = db
        .get_contents()
        .map_err(|e| RekordboxError::RboxError(e.to_string()))?;

    // Get artists and albums for name lookup
    let artists = match db.get_artists() {
        Ok(a) => a,
        Err(e) => {
            warn!("Failed to get artists, continuing with empty list: {}", e);
            vec![]
        }
    };

    let albums = match db.get_albums() {
        Ok(a) => a,
        Err(e) => {
            warn!("Failed to get albums, continuing with empty list: {}", e);
            vec![]
        }
    };

    let artist_map: std::collections::HashMap<String, String> = artists
        .iter()
        .map(|a| (a.id.clone(), a.name.clone()))
        .collect();

    let album_map: std::collections::HashMap<String, String> = albums
        .iter()
        .map(|a| (a.id.clone(), a.name.clone()))
        .collect();

    let tracks: Vec<RekordboxTrack> = contents
        .iter()
        .map(|content| {
            let artist = content
                .artist_id
                .as_ref()
                .and_then(|id| artist_map.get(id).cloned())
                .unwrap_or_else(|| String::from("Unknown Artist"));

            let album = content
                .album_id
                .as_ref()
                .and_then(|id| album_map.get(id).cloned())
                .unwrap_or_else(|| String::from("Unknown Album"));

            let title = content
                .title
                .clone()
                .unwrap_or_else(|| String::from("Untitled"));

            let local_path = content
                .folder_path
                .clone()
                .unwrap_or_else(|| String::from(""));

            RekordboxTrack {
                rekordbox_id: content.id.clone(),
                title,
                artist,
                album,
                local_path,
                duration: content.length.map(|l| l as i64),
                bpm: content.bpm.map(|b| b as f64 / 100.0),
            }
        })
        .collect();

    info!("Successfully fetched {} tracks from Rekordbox", tracks.len());
    Ok(tracks)
}

/// Track to import into Rekordbox
#[derive(Debug, Serialize, Deserialize)]
pub struct ImportTrack {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub local_path: String,
    pub genre: Option<String>,
    pub key: Option<String>,
}

/// Result of the import operation
#[derive(Debug, Serialize, Deserialize)]
pub struct ImportResult {
    pub success: bool,
    pub imported_count: usize,
    pub failed_count: usize,
    pub message: String,
    pub errors: Vec<String>,
}

/// Import tracks directly into Rekordbox database using rbox
/// Note: Rekordbox must be closed when running this!
/// After import, open Rekordbox and run "Reload Tags" to generate analysis files
#[tauri::command]
pub fn import_tracks_to_rekordbox(tracks: Vec<ImportTrack>) -> Result<ImportResult, RekordboxError> {
    info!("Importing {} tracks to Rekordbox", tracks.len());

    if tracks.is_empty() {
        info!("No tracks to import");
        return Ok(ImportResult {
            success: false,
            imported_count: 0,
            failed_count: 0,
            message: "No tracks to import".to_string(),
            errors: vec![],
        });
    }

    // Check if Rekordbox is running
    if is_rekordbox_running() {
        warn!("Cannot import: Rekordbox is running");
        return Err(RekordboxError::RekordboxRunning);
    }

    // Open the database
    let mut db =
        rbox::MasterDb::open().map_err(|e| RekordboxError::OpenError(e.to_string()))?;

    let mut imported_count = 0;
    let mut failed_count = 0;
    let mut errors: Vec<String> = vec![];

    for track in &tracks {
        // Check if file exists
        let path = Path::new(&track.local_path);
        if !path.exists() {
            let error_msg = format!("File not found: {}", track.local_path);
            warn!("{}", error_msg);
            errors.push(error_msg);
            failed_count += 1;
            continue;
        }

        // Create content entry from file path
        match db.create_content(&track.local_path) {
            Ok(mut content) => {
                let content_id = content.id.clone();
                debug!("Created content entry with ID: {}", content_id);

                // Set the stock_date field (shows as "Date Added" in Rekordbox Collection)
                let now = Utc::now();
                content.stock_date = Some(now.format(REKORDBOX_DATE_FORMAT).to_string());

                // Set the title - create_content doesn't set this from the file
                if !track.title.is_empty() {
                    content.title = Some(track.title.clone());
                }

                // Update content with date_created and title
                if let Err(e) = db.update_content(&content) {
                    let error_msg = format!("Failed to update content for {}: {}", track.title, e);
                    warn!("{}", error_msg);
                    errors.push(error_msg);
                }

                // Update artist if provided
                if !track.artist.is_empty() {
                    if let Err(e) = db.update_content_artist(&content_id, &track.artist) {
                        let error_msg =
                            format!("Failed to set artist for {}: {}", track.title, e);
                        warn!("{}", error_msg);
                        errors.push(error_msg);
                    }
                }

                // Update album if provided
                if !track.album.is_empty() {
                    if let Err(e) = db.update_content_album(&content_id, &track.album) {
                        let error_msg = format!("Failed to set album for {}: {}", track.title, e);
                        warn!("{}", error_msg);
                        errors.push(error_msg);
                    }
                }

                // Update genre if provided
                if let Some(ref genre) = track.genre {
                    if !genre.is_empty() {
                        if let Err(e) = db.update_content_genre(&content_id, genre) {
                            let error_msg =
                                format!("Failed to set genre for {}: {}", track.title, e);
                            warn!("{}", error_msg);
                            errors.push(error_msg);
                        }
                    }
                }

                // Update key if provided
                if let Some(ref key) = track.key {
                    if !key.is_empty() {
                        if let Err(e) = db.update_content_key(&content_id, key) {
                            let error_msg = format!("Failed to set key for {}: {}", track.title, e);
                            warn!("{}", error_msg);
                            errors.push(error_msg);
                        }
                    }
                }

                imported_count += 1;
                debug!("Successfully imported track: {}", track.title);
            }
            Err(e) => {
                let error_msg = format!("Failed to import {}: {}", track.title, e);
                error!("{}", error_msg);
                errors.push(error_msg);
                failed_count += 1;
            }
        }
    }

    let message = if failed_count == 0 {
        format!(
            "Successfully imported {} tracks. Open Rekordbox and run 'Reload Tags' from the context menu to generate analysis files.",
            imported_count
        )
    } else {
        format!(
            "Imported {} tracks, {} failed. Open Rekordbox and run 'Reload Tags' to generate analysis files.",
            imported_count, failed_count
        )
    };

    info!(
        "Import complete: {} imported, {} failed",
        imported_count, failed_count
    );

    Ok(ImportResult {
        success: imported_count > 0,
        imported_count,
        failed_count,
        message,
        errors,
    })
}
