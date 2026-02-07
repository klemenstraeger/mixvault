use notify::{Config, Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use std::path::Path;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter};
use tracing::{error, info, warn};

static WATCHER: Mutex<Option<RecommendedWatcher>> = Mutex::new(None);

const AUDIO_EXTENSIONS: &[&str] = &["mp3", "flac", "wav", "aac", "m4a", "ogg"];

fn is_audio_file(path: &Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| AUDIO_EXTENSIONS.contains(&ext.to_lowercase().as_str()))
        .unwrap_or(false)
}

#[derive(Clone, serde::Serialize)]
struct FileDetectedPayload {
    path: String,
}

#[tauri::command]
pub async fn start_folder_watch(app: AppHandle, path: String) -> Result<(), String> {
    let watch_path = Path::new(&path);
    if !watch_path.exists() {
        return Err(format!("Path does not exist: {}", path));
    }
    if !watch_path.is_dir() {
        return Err(format!("Path is not a directory: {}", path));
    }

    // Stop existing watcher if any
    {
        let mut watcher_guard = WATCHER.lock().map_err(|e| e.to_string())?;
        *watcher_guard = None;
    }

    let app_handle = app.clone();
    let mut watcher = RecommendedWatcher::new(
        move |result: Result<Event, notify::Error>| match result {
            Ok(event) => {
                if matches!(event.kind, EventKind::Create(_)) {
                    for event_path in &event.paths {
                        if is_audio_file(event_path) {
                            if let Some(path_str) = event_path.to_str() {
                                info!("Audio file detected: {}", path_str);
                                if let Err(e) = app_handle.emit(
                                    "file-detected",
                                    FileDetectedPayload {
                                        path: path_str.to_string(),
                                    },
                                ) {
                                    error!("Failed to emit file-detected event: {}", e);
                                }
                            }
                        }
                    }
                }
            }
            Err(e) => {
                warn!("Watch error: {}", e);
            }
        },
        Config::default(),
    )
    .map_err(|e| format!("Failed to create watcher: {}", e))?;

    watcher
        .watch(watch_path, RecursiveMode::NonRecursive)
        .map_err(|e| format!("Failed to watch path: {}", e))?;

    info!("Started watching folder: {}", path);

    let mut watcher_guard = WATCHER.lock().map_err(|e| e.to_string())?;
    *watcher_guard = Some(watcher);

    Ok(())
}

#[tauri::command]
pub async fn stop_folder_watch() -> Result<(), String> {
    let mut watcher_guard = WATCHER.lock().map_err(|e| e.to_string())?;
    *watcher_guard = None;
    info!("Stopped folder watching");
    Ok(())
}
