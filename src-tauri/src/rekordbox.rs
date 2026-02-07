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

/// Metadata update payload for an existing Rekordbox track
#[derive(Debug, Serialize, Deserialize)]
pub struct MetadataUpdate {
    pub rekordbox_id: String,
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub genre: Option<String>,
    pub key: Option<String>,
    pub bpm: Option<f64>,
    pub comment: Option<String>,
    pub rating: Option<i32>,
}

/// Update metadata for an existing track in Rekordbox database
#[tauri::command]
pub fn update_rekordbox_track(update: MetadataUpdate) -> Result<(), RekordboxError> {
    info!("Updating Rekordbox track: {}", update.rekordbox_id);

    if is_rekordbox_running() {
        warn!("Cannot update: Rekordbox is running");
        return Err(RekordboxError::RekordboxRunning);
    }

    let mut db =
        rbox::MasterDb::open().map_err(|e| RekordboxError::OpenError(e.to_string()))?;

    let contents = db
        .get_contents()
        .map_err(|e| RekordboxError::RboxError(e.to_string()))?;

    let mut content = contents
        .into_iter()
        .find(|c| c.id == update.rekordbox_id)
        .ok_or_else(|| {
            RekordboxError::RboxError(format!("Track not found: {}", update.rekordbox_id))
        })?;

    // Update direct fields on content
    let mut content_changed = false;

    if let Some(ref title) = update.title {
        content.title = Some(title.clone());
        content_changed = true;
    }

    if let Some(bpm) = update.bpm {
        content.bpm = Some((bpm * 100.0) as i32);
        content_changed = true;
    }

    if let Some(ref comment) = update.comment {
        content.commnt = Some(comment.clone());
        content_changed = true;
    }

    if let Some(rating) = update.rating {
        // Convert MixVault 1-5 scale to Rekordbox 0-255 scale (1=51, 2=102, ..., 5=255)
        content.rating = Some((rating.clamp(0, 5) * 51) as i32);
        content_changed = true;
    }

    if content_changed {
        db.update_content(&content)
            .map_err(|e| RekordboxError::RboxError(format!("Failed to update content: {}", e)))?;
    }

    // Update relational fields
    let content_id = &update.rekordbox_id;

    if let Some(ref artist) = update.artist {
        if !artist.is_empty() {
            db.update_content_artist(content_id, artist)
                .map_err(|e| RekordboxError::RboxError(format!("Failed to update artist: {}", e)))?;
        }
    }

    if let Some(ref album) = update.album {
        if !album.is_empty() {
            db.update_content_album(content_id, album)
                .map_err(|e| RekordboxError::RboxError(format!("Failed to update album: {}", e)))?;
        }
    }

    if let Some(ref genre) = update.genre {
        if !genre.is_empty() {
            db.update_content_genre(content_id, genre)
                .map_err(|e| RekordboxError::RboxError(format!("Failed to update genre: {}", e)))?;
        }
    }

    if let Some(ref key) = update.key {
        if !key.is_empty() {
            db.update_content_key(content_id, key)
                .map_err(|e| RekordboxError::RboxError(format!("Failed to update key: {}", e)))?;
        }
    }

    info!("Successfully updated Rekordbox track: {}", update.rekordbox_id);
    Ok(())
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
    pub bpm: Option<f64>,
}

/// Info about a successfully imported track
#[derive(Debug, Serialize, Deserialize)]
pub struct ImportedTrackInfo {
    pub local_path: String,
    pub rekordbox_id: String,
}

/// Result of the import operation
#[derive(Debug, Serialize, Deserialize)]
pub struct ImportResult {
    pub success: bool,
    pub imported_count: usize,
    pub failed_count: usize,
    pub message: String,
    pub errors: Vec<String>,
    pub imported_tracks: Vec<ImportedTrackInfo>,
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
            imported_tracks: vec![],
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
    let mut imported_tracks: Vec<ImportedTrackInfo> = vec![];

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

                // Set BPM if provided (stored as centibpm: 128.5 BPM → 12850)
                if let Some(bpm) = track.bpm {
                    content.bpm = Some((bpm * 100.0) as i32);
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

                imported_tracks.push(ImportedTrackInfo {
                    local_path: track.local_path.clone(),
                    rekordbox_id: content_id.clone(),
                });
                imported_count += 1;
                debug!("Successfully imported track: {} with ID {}", track.title, content_id);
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
        imported_tracks,
    })
}

// ───────────────────────────────────────────────
// Feature 5B: Playlist Management
// ───────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize)]
pub struct RekordboxPlaylist {
    pub id: String,
    pub name: String,
    pub parent_id: String,
    pub is_folder: bool,
    pub track_count: usize,
}

/// Get all playlists from the Rekordbox database
#[tauri::command]
pub fn get_rekordbox_playlists() -> Result<Vec<RekordboxPlaylist>, RekordboxError> {
    info!("Fetching playlists from Rekordbox database");

    if is_rekordbox_running() {
        return Err(RekordboxError::RekordboxRunning);
    }

    let mut db =
        rbox::MasterDb::open().map_err(|e| RekordboxError::OpenError(e.to_string()))?;

    let playlists = db
        .get_playlists()
        .map_err(|e| RekordboxError::RboxError(e.to_string()))?;

    let result: Vec<RekordboxPlaylist> = playlists
        .iter()
        .map(|p| {
            let track_count = db
                .get_playlist_songs(&p.id)
                .map(|songs| songs.len())
                .unwrap_or(0);

            RekordboxPlaylist {
                id: p.id.clone(),
                name: p.name.clone(),
                parent_id: p.parent_id.clone(),
                is_folder: p.attribute == 1,
                track_count,
            }
        })
        .collect();

    info!("Found {} playlists in Rekordbox", result.len());
    Ok(result)
}

/// Create a new playlist in Rekordbox
#[tauri::command]
pub fn create_rekordbox_playlist(
    name: String,
    parent_id: Option<String>,
) -> Result<RekordboxPlaylist, RekordboxError> {
    info!("Creating Rekordbox playlist: {}", name);

    if is_rekordbox_running() {
        return Err(RekordboxError::RekordboxRunning);
    }

    let mut db =
        rbox::MasterDb::open().map_err(|e| RekordboxError::OpenError(e.to_string()))?;

    let playlist = db
        .create_playlist(name, parent_id, None, None, None)
        .map_err(|e| RekordboxError::RboxError(format!("Failed to create playlist: {}", e)))?;

    info!("Created playlist with ID: {}", playlist.id);

    Ok(RekordboxPlaylist {
        id: playlist.id,
        name: playlist.name,
        parent_id: playlist.parent_id,
        is_folder: false,
        track_count: 0,
    })
}

/// Add tracks to a Rekordbox playlist
#[tauri::command]
pub fn add_tracks_to_rekordbox_playlist(
    playlist_id: String,
    content_ids: Vec<String>,
) -> Result<usize, RekordboxError> {
    info!(
        "Adding {} tracks to playlist {}",
        content_ids.len(),
        playlist_id
    );

    if is_rekordbox_running() {
        return Err(RekordboxError::RekordboxRunning);
    }

    let mut db =
        rbox::MasterDb::open().map_err(|e| RekordboxError::OpenError(e.to_string()))?;

    let mut added = 0;
    for content_id in &content_ids {
        match db.create_playlist_song(&playlist_id, content_id, None) {
            Ok(_) => {
                added += 1;
            }
            Err(e) => {
                warn!(
                    "Failed to add content {} to playlist {}: {}",
                    content_id, playlist_id, e
                );
            }
        }
    }

    info!("Added {} tracks to playlist {}", added, playlist_id);
    Ok(added)
}

/// Remove a track from a Rekordbox playlist
#[tauri::command]
pub fn remove_track_from_rekordbox_playlist(
    playlist_id: String,
    content_id: String,
) -> Result<(), RekordboxError> {
    info!(
        "Removing content {} from playlist {}",
        content_id, playlist_id
    );

    if is_rekordbox_running() {
        return Err(RekordboxError::RekordboxRunning);
    }

    let mut db =
        rbox::MasterDb::open().map_err(|e| RekordboxError::OpenError(e.to_string()))?;

    let songs = db
        .get_playlist_songs(&playlist_id)
        .map_err(|e| RekordboxError::RboxError(e.to_string()))?;

    let song = songs
        .iter()
        .find(|s| s.content_id == content_id)
        .ok_or_else(|| {
            RekordboxError::RboxError(format!(
                "Track {} not found in playlist {}",
                content_id, playlist_id
            ))
        })?;

    db.delete_playlist_song(&song.id)
        .map_err(|e| RekordboxError::RboxError(format!("Failed to remove track: {}", e)))?;

    info!(
        "Removed content {} from playlist {}",
        content_id, playlist_id
    );
    Ok(())
}

/// Get tracks in a Rekordbox playlist
#[tauri::command]
pub fn get_rekordbox_playlist_tracks(
    playlist_id: String,
) -> Result<Vec<RekordboxTrack>, RekordboxError> {
    info!("Fetching tracks for playlist {}", playlist_id);

    if is_rekordbox_running() {
        return Err(RekordboxError::RekordboxRunning);
    }

    let mut db =
        rbox::MasterDb::open().map_err(|e| RekordboxError::OpenError(e.to_string()))?;

    let songs = db
        .get_playlist_songs(&playlist_id)
        .map_err(|e| RekordboxError::RboxError(e.to_string()))?;

    let contents = db
        .get_contents()
        .map_err(|e| RekordboxError::RboxError(e.to_string()))?;

    let artists = db.get_artists().unwrap_or_default();
    let albums = db.get_albums().unwrap_or_default();

    let artist_map: std::collections::HashMap<String, String> = artists
        .iter()
        .map(|a| (a.id.clone(), a.name.clone()))
        .collect();

    let album_map: std::collections::HashMap<String, String> = albums
        .iter()
        .map(|a| (a.id.clone(), a.name.clone()))
        .collect();

    let content_ids: std::collections::HashSet<String> = songs
        .iter()
        .map(|s| s.content_id.clone())
        .collect();

    let tracks: Vec<RekordboxTrack> = contents
        .iter()
        .filter(|c| content_ids.contains(&c.id))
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

            RekordboxTrack {
                rekordbox_id: content.id.clone(),
                title: content
                    .title
                    .clone()
                    .unwrap_or_else(|| String::from("Untitled")),
                artist,
                album,
                local_path: content.folder_path.clone().unwrap_or_default(),
                duration: content.length.map(|l| l as i64),
                bpm: content.bpm.map(|b| b as f64 / 100.0),
            }
        })
        .collect();

    info!("Found {} tracks in playlist {}", tracks.len(), playlist_id);
    Ok(tracks)
}

// ───────────────────────────────────────────────
// Feature 5A: Cue Point Management
// ───────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize)]
pub struct CuePoint {
    pub id: u32,
    pub cue_type: String,
    pub time_ms: u32,
    pub loop_time_ms: Option<u32>,
    pub name: String,
    pub color_index: u8,
    pub color_rgb: [u8; 3],
}

/// Get cue points for a track from its ANLZ files
#[tauri::command]
pub fn get_track_cue_points(rekordbox_id: String) -> Result<Vec<CuePoint>, RekordboxError> {
    info!("Getting cue points for track {}", rekordbox_id);

    if is_rekordbox_running() {
        return Err(RekordboxError::RekordboxRunning);
    }

    let mut db =
        rbox::MasterDb::open().map_err(|e| RekordboxError::OpenError(e.to_string()))?;

    let mut anlz_files = match db.get_content_anlz_files(&rekordbox_id) {
        Ok(Some(files)) => files,
        Ok(None) | Err(_) => {
            debug!("No ANLZ files found for track {}", rekordbox_id);
            return Ok(vec![]);
        }
    };

    let mut cues = Vec::new();

    // Try to read extended hot cues from the .EXT file (preferred) or .dat
    let anlz_source = anlz_files.ext.as_mut().unwrap_or(&mut anlz_files.dat);

    if let Some(hot_cues) = anlz_source.get_extended_hot_cues() {
        for cue in &hot_cues.cues {
            cues.push(CuePoint {
                id: cue.hot_cue,
                cue_type: if cue.loop_time > 0 {
                    "loop".to_string()
                } else {
                    "point".to_string()
                },
                time_ms: cue.time,
                loop_time_ms: if cue.loop_time > 0 {
                    Some(cue.loop_time)
                } else {
                    None
                },
                name: cue.comment.to_string(),
                color_index: cue.hot_cue_color_index,
                color_rgb: [
                    cue.hot_cue_color_rgb.0,
                    cue.hot_cue_color_rgb.1,
                    cue.hot_cue_color_rgb.2,
                ],
            });
        }
    }

    if let Some(memory_cues) = anlz_source.get_extended_memory_cues() {
        for cue in &memory_cues.cues {
            cues.push(CuePoint {
                id: 0, // Memory cues use id=0
                cue_type: if cue.loop_time > 0 {
                    "loop".to_string()
                } else {
                    "point".to_string()
                },
                time_ms: cue.time,
                loop_time_ms: if cue.loop_time > 0 {
                    Some(cue.loop_time)
                } else {
                    None
                },
                name: cue.comment.to_string(),
                color_index: cue.color,
                color_rgb: [0, 0, 0], // Memory cues don't have RGB colors
            });
        }
    }

    info!("Found {} cue points for track {}", cues.len(), rekordbox_id);
    Ok(cues)
}

/// Set/update a cue point on a track via ANLZ files
#[tauri::command]
pub fn set_track_cue_point(
    rekordbox_id: String,
    cue: CuePoint,
) -> Result<(), RekordboxError> {
    info!(
        "Setting cue point {} on track {}",
        cue.id, rekordbox_id
    );

    if is_rekordbox_running() {
        return Err(RekordboxError::RekordboxRunning);
    }

    let mut db =
        rbox::MasterDb::open().map_err(|e| RekordboxError::OpenError(e.to_string()))?;

    let anlz_result = db
        .get_content_anlz_files(&rekordbox_id)
        .map_err(|e| {
            RekordboxError::RboxError(format!(
                "No analysis files found. Open this track in Rekordbox first: {}",
                e
            ))
        })?;

    let anlz_files = match anlz_result {
        Some(files) => files,
        None => {
            return Err(RekordboxError::RboxError(
                "No analysis files found. Open this track in Rekordbox first to generate analysis files.".to_string(),
            ));
        }
    };

    // Work with the .ext file (preferred) or .dat
    if let Some(mut ext) = anlz_files.ext {
        if cue.id > 0 {
            if let Some(hot_cues) = ext.get_extended_hot_cues() {
                if let Some(existing_cue) = hot_cues.cues.iter_mut().find(|c| c.hot_cue == cue.id) {
                    existing_cue.time = cue.time_ms;
                    existing_cue.loop_time = cue.loop_time_ms.unwrap_or(0);
                    existing_cue.hot_cue_color_index = cue.color_index;
                    existing_cue.hot_cue_color_rgb = (cue.color_rgb[0], cue.color_rgb[1], cue.color_rgb[2]);
                }
            }
        }

        ext.dump()
            .map_err(|e| RekordboxError::RboxError(format!("Failed to write ANLZ file: {}", e)))?;
    } else {
        return Err(RekordboxError::RboxError(
            "No extended analysis file found. Open this track in Rekordbox first.".to_string(),
        ));
    }

    info!("Updated cue point {} on track {}", cue.id, rekordbox_id);
    Ok(())
}

/// Delete a cue point from a track
#[tauri::command]
pub fn delete_track_cue_point(
    rekordbox_id: String,
    cue_id: u32,
) -> Result<(), RekordboxError> {
    info!(
        "Deleting cue point {} from track {}",
        cue_id, rekordbox_id
    );

    if is_rekordbox_running() {
        return Err(RekordboxError::RekordboxRunning);
    }

    // Note: Deleting ANLZ cue entries requires removing entries from the binary file structure.
    // The rbox crate's dump() method writes back modified data but removing entries
    // requires careful ANLZ section size recalculation.
    // For safety, we set the cue time to 0 which effectively disables it.

    let mut db =
        rbox::MasterDb::open().map_err(|e| RekordboxError::OpenError(e.to_string()))?;

    let anlz_files = db
        .get_content_anlz_files(&rekordbox_id)
        .map_err(|e| RekordboxError::RboxError(e.to_string()))?;

    let anlz_files = match anlz_files {
        Some(files) => files,
        None => return Ok(()),
    };

    if let Some(mut ext) = anlz_files.ext {
        if cue_id > 0 {
            if let Some(hot_cues) = ext.get_extended_hot_cues() {
                if let Some(cue) = hot_cues.cues.iter_mut().find(|c| c.hot_cue == cue_id) {
                    cue.time = 0;
                    cue.loop_time = 0;
                }
            }
        } else {
            if let Some(memory_cues) = ext.get_extended_memory_cues() {
                if let Some(cue) = memory_cues.cues.first_mut() {
                    cue.time = 0;
                    cue.loop_time = 0;
                }
            }
        }

        ext.dump()
            .map_err(|e| RekordboxError::RboxError(format!("Failed to write ANLZ file: {}", e)))?;
    }

    info!("Deleted cue point {} from track {}", cue_id, rekordbox_id);
    Ok(())
}
