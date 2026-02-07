use lofty::prelude::*;
use lofty::probe::Probe;
use serde::{Deserialize, Serialize};
use std::path::Path;
use tracing::{info, warn};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileMetadata {
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub genre: Option<String>,
    pub duration_ms: Option<u64>,
    pub bpm: Option<f64>,
    pub key: Option<String>,
}

/// Extract metadata from an audio file using lofty.
/// Falls back to parsing the filename as "Artist - Title.ext" when tags are missing.
#[tauri::command]
pub async fn extract_metadata(path: String) -> Result<FileMetadata, String> {
    info!("Extracting metadata from: {}", path);

    let file_path = Path::new(&path);
    if !file_path.exists() {
        return Err(format!("File not found: {}", path));
    }

    // Parse filename as fallback
    let (fallback_artist, fallback_title) = parse_filename(file_path);

    let tagged_file = Probe::open(file_path)
        .map_err(|e| format!("Failed to open file: {}", e))?
        .read()
        .map_err(|e| format!("Failed to read tags: {}", e))?;

    let properties = tagged_file.properties();
    let duration_ms = if properties.duration().as_millis() > 0 {
        Some(properties.duration().as_millis() as u64)
    } else {
        None
    };

    // Try to read tags from the primary tag
    let tag = tagged_file.primary_tag().or_else(|| tagged_file.first_tag());

    let (title, artist, album, genre) = if let Some(tag) = tag {
        (
            tag.title().map(|s| s.to_string()).or(fallback_title),
            tag.artist().map(|s| s.to_string()).or(fallback_artist),
            tag.album().map(|s| s.to_string()),
            tag.genre().map(|s| s.to_string()),
        )
    } else {
        warn!("No tags found, using filename fallback");
        (fallback_title, fallback_artist, None, None)
    };

    // Try to extract BPM from tag (stored as TBPM in ID3, BPM in Vorbis)
    let bpm = tag.and_then(|t| {
        t.get_string(&ItemKey::Bpm)
            .and_then(|s| s.parse::<f64>().ok())
    });

    let key = tag.and_then(|t| t.get_string(&ItemKey::InitialKey).map(|s| s.to_string()));

    info!(
        "Extracted metadata: title={:?}, artist={:?}, duration={:?}ms",
        title, artist, duration_ms
    );

    Ok(FileMetadata {
        title,
        artist,
        album,
        genre,
        duration_ms,
        bpm,
        key,
    })
}

/// Parse filename as "Artist - Title.ext" fallback
fn parse_filename(path: &Path) -> (Option<String>, Option<String>) {
    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("");
    if let Some((artist, title)) = stem.split_once(" - ") {
        (
            Some(artist.trim().to_string()),
            Some(title.trim().to_string()),
        )
    } else {
        (None, Some(stem.to_string()))
    }
}
