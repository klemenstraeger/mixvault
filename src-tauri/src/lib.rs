#[cfg_attr(mobile, tauri::mobile_entry_point)]

use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Manager,
};
use tracing::{error, info, warn};

mod analysis;
mod download;
mod metadata;
mod rekordbox;
mod spectrogram;
mod watcher;

pub fn run() {
    // Fix PATH env so GUI apps can find Homebrew binaries (yt-dlp, ffmpeg)
    let _ = fix_path_env::fix();

    // Initialize tracing for structured logging
    tracing_subscriber::fmt::init();

    info!("Starting MixVault application");

    tauri::Builder::default()
        .setup(|app| {
            info!("Setting up application");

            let quit_i = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&quit_i])?;

            // Handle tray icon gracefully - use default if not available
            let tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .show_menu_on_left_click(true)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "quit" => {
                        info!("Quit menu item clicked");
                        app.exit(0);
                    }
                    other => {
                        warn!("Menu item {} not handled", other);
                    }
                });

            // Try to set icon, but don't fail if it's not available
            let tray_builder = match app.default_window_icon() {
                Some(icon) => tray_builder.icon(icon.clone()),
                None => {
                    warn!("Default window icon not available, using tray without icon");
                    tray_builder
                }
            };

            if let Err(e) = tray_builder.build(app) {
                error!("Failed to build tray icon: {}", e);
                // Continue without tray - not a fatal error
            }

            // Initialize app data directory
            match app.path().app_data_dir() {
                Ok(app_dir) => {
                    if let Err(e) = std::fs::create_dir_all(&app_dir) {
                        error!("Failed to create app data directory: {}", e);
                        // Continue anyway - directory might already exist or be created later
                    } else {
                        info!("App data directory ready: {:?}", app_dir);
                    }
                }
                Err(e) => {
                    error!("Failed to get app data directory path: {}", e);
                    // Continue without app data dir - some features might not work
                }
            }

            Ok(())
        })
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            analysis::analyze_track,
            analysis::generate_waveform,
            rekordbox::check_rekordbox_status,
            rekordbox::get_rekordbox_tracks,
            rekordbox::is_rekordbox_running,
            rekordbox::import_tracks_to_rekordbox,
            rekordbox::update_rekordbox_track,
            rekordbox::get_rekordbox_playlists,
            rekordbox::create_rekordbox_playlist,
            rekordbox::add_tracks_to_rekordbox_playlist,
            rekordbox::remove_track_from_rekordbox_playlist,
            rekordbox::get_rekordbox_playlist_tracks,
            rekordbox::get_track_cue_points,
            rekordbox::set_track_cue_point,
            rekordbox::delete_track_cue_point,
            download::check_download_dependencies,
            download::download_track,
            download::download_tracks,
            download::get_download_path,
            spectrogram::analyze_audio_quality,
            spectrogram::quick_quality_check,
            metadata::extract_metadata,
            download::extract_url_metadata,
            watcher::start_folder_watch,
            watcher::stop_folder_watch,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
