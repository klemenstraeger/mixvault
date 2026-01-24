use rbox::masterdb::DjmdCue;
use serde::{Deserialize, Serialize};
use thiserror::Error;
use tracing::{debug, info, warn};

#[derive(Debug, Error)]
pub enum CuepointError {
    #[error("Rekordbox database not accessible")]
    DatabaseNotAccessible,
    #[error("Rekordbox is currently running")]
    RekordboxRunning,
    #[error("Track not found: {0}")]
    TrackNotFound(String),
    #[error("Cue not found: {0}")]
    CueNotFound(String),
    #[error("Database error: {0}")]
    DatabaseError(String),
}

impl Serialize for CuepointError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}

/// Cue point type
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum CueType {
    MemoryCue,
    HotCue,
    Loop,
    Unknown(i32),
}

impl From<i32> for CueType {
    fn from(kind: i32) -> Self {
        match kind {
            0 => CueType::MemoryCue,
            1 => CueType::HotCue,
            2 => CueType::Loop,
            4 => CueType::Loop, // Active loop
            _ => CueType::Unknown(kind),
        }
    }
}

impl From<CueType> for i32 {
    fn from(cue_type: CueType) -> Self {
        match cue_type {
            CueType::MemoryCue => 0,
            CueType::HotCue => 1,
            CueType::Loop => 2,
            CueType::Unknown(k) => k,
        }
    }
}

/// A cue point with all relevant information
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CuePoint {
    pub id: String,
    pub content_id: String,
    pub cue_type: CueType,
    pub time_ms: i32,
    pub loop_end_ms: Option<i32>,
    pub color: i32,
    pub color_rgb: Option<(u8, u8, u8)>,
    pub name: Option<String>,
    pub hot_cue_number: Option<i32>,
}

/// Rekordbox color palette (standard 10 colors)
fn get_color_rgb(color_index: i32) -> Option<(u8, u8, u8)> {
    match color_index {
        1 => Some((232, 29, 37)),   // Red
        2 => Some((244, 109, 33)),  // Orange
        3 => Some((255, 218, 41)),  // Yellow
        4 => Some((134, 196, 63)),  // Lime
        5 => Some((34, 163, 71)),   // Green
        6 => Some((32, 182, 145)),  // Aqua
        7 => Some((0, 172, 234)),   // Light Blue
        8 => Some((30, 131, 210)),  // Blue
        9 => Some((125, 75, 171)),  // Purple
        10 => Some((212, 53, 143)), // Pink
        _ => None,
    }
}

/// Transform a raw rbox DjmdCue into our CuePoint structure
/// This helper eliminates duplication between get_track_cuepoints and get_all_cuepoints
fn transform_cue(cue: &DjmdCue) -> CuePoint {
    let cue_type = CueType::from(cue.kind);

    // Calculate loop end if applicable (out_msec is -1 if not a loop)
    let loop_end = if cue.out_msec > 0 && cue.out_msec != cue.in_msec {
        Some(cue.out_msec)
    } else {
        None
    };

    // Determine hot cue number from color_table_index for hot cues
    let hot_cue_number = if matches!(cue_type, CueType::HotCue) {
        cue.color_table_index
    } else {
        None
    };

    CuePoint {
        id: cue.id.clone(),
        content_id: cue.content_id.clone(),
        cue_type,
        time_ms: cue.in_msec,
        loop_end_ms: loop_end,
        color: cue.color,
        color_rgb: get_color_rgb(cue.color),
        name: cue.comment.clone(),
        hot_cue_number,
    }
}

/// Get all cue points for a specific track
#[tauri::command]
pub fn get_track_cuepoints(track_id: String) -> Result<Vec<CuePoint>, CuepointError> {
    debug!("Fetching cuepoints for track: {}", track_id);

    if crate::rekordbox::is_rekordbox_running() {
        warn!("Cannot fetch cuepoints: Rekordbox is running");
        return Err(CuepointError::RekordboxRunning);
    }

    let mut db =
        rbox::MasterDb::open().map_err(|e| CuepointError::DatabaseError(e.to_string()))?;

    // Get all cues for this track
    let all_cues = db
        .get_cues()
        .map_err(|e| CuepointError::DatabaseError(e.to_string()))?;

    let track_cues: Vec<CuePoint> = all_cues
        .iter()
        .filter(|cue| cue.content_id == track_id)
        .map(transform_cue)
        .collect();

    debug!(
        "Found {} cuepoints for track {}",
        track_cues.len(),
        track_id
    );
    Ok(track_cues)
}

/// Get all cue points from the database
#[tauri::command]
pub fn get_all_cuepoints() -> Result<Vec<CuePoint>, CuepointError> {
    info!("Fetching all cuepoints from database");

    if crate::rekordbox::is_rekordbox_running() {
        warn!("Cannot fetch cuepoints: Rekordbox is running");
        return Err(CuepointError::RekordboxRunning);
    }

    let mut db =
        rbox::MasterDb::open().map_err(|e| CuepointError::DatabaseError(e.to_string()))?;

    let all_cues = db
        .get_cues()
        .map_err(|e| CuepointError::DatabaseError(e.to_string()))?;

    let cuepoints: Vec<CuePoint> = all_cues.iter().map(transform_cue).collect();

    info!("Fetched {} total cuepoints", cuepoints.len());
    Ok(cuepoints)
}

/// Get track with its cue points
#[derive(Debug, Serialize)]
pub struct TrackWithCues {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub duration: Option<i64>,
    pub bpm: Option<f64>,
    pub cuepoints: Vec<CuePoint>,
}

#[tauri::command]
pub fn get_track_with_cues(track_id: String) -> Result<TrackWithCues, CuepointError> {
    info!("Fetching track with cues: {}", track_id);

    if crate::rekordbox::is_rekordbox_running() {
        warn!("Cannot fetch track: Rekordbox is running");
        return Err(CuepointError::RekordboxRunning);
    }

    let mut db =
        rbox::MasterDb::open().map_err(|e| CuepointError::DatabaseError(e.to_string()))?;

    // Get track
    let track = db
        .get_content_by_id(&track_id)
        .map_err(|e| CuepointError::DatabaseError(e.to_string()))?
        .ok_or_else(|| CuepointError::TrackNotFound(track_id.clone()))?;

    // Get artist name
    let artist = match db.get_artists() {
        Ok(artists) => {
            let artist_map: std::collections::HashMap<String, String> = artists
                .iter()
                .map(|a| (a.id.clone(), a.name.clone()))
                .collect();

            track
                .artist_id
                .as_ref()
                .and_then(|id| artist_map.get(id).cloned())
                .unwrap_or_else(|| String::from("Unknown Artist"))
        }
        Err(e) => {
            warn!("Failed to get artists: {}", e);
            String::from("Unknown Artist")
        }
    };

    // Get cuepoints using the existing function
    let cuepoints = get_track_cuepoints(track_id.clone())?;

    let title = track
        .title
        .unwrap_or_else(|| String::from("Untitled"));

    debug!(
        "Found track '{}' with {} cuepoints",
        title,
        cuepoints.len()
    );

    Ok(TrackWithCues {
        id: track.id,
        title,
        artist,
        duration: track.length.map(|l| l as i64),
        bpm: track.bpm.map(|b| b as f64 / 100.0),
        cuepoints,
    })
}
