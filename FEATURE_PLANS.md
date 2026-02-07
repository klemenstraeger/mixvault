# MixVault2 Feature Plans

Detailed implementation plans for each feature group, grounded in the current codebase architecture.

---

## 1. Library & Track Management

### 1A. Tag System
**What:** Custom user-defined tags on tracks (e.g. "deep house set", "wedding", "chill") with filtering in the library.

**Changes:**
- **`app/types/track.ts`** — Add `tags: string[]` field to the `Track` interface (default `[]`).
- **`app/stores/tracks.ts`** — Add `addTag(trackId, tag)`, `removeTag(trackId, tag)`, `allTags` computed (unique set across all tracks). Persist via `persistTrackUpdate`.
- **`app/pages/library.vue`** — Add tag filter chips above the track table (alongside existing status filter). Add inline tag editor per row — click to show a popover with existing tags as suggestions + free-text input. Support bulk-tagging via the existing selection system.
- **`app/components/Library/TagEditor.vue`** *(new)* — Reusable tag input component with autocomplete from `allTags`. Uses Nuxt UI `UPopover` + `UInput` + `UBadge`.
- **Persistence** — Tags are part of the `Track` object, so existing `pinia-persistence.client.ts` handles it automatically via `persistTrackUpdate`.

**Estimated scope:** ~4 files touched, 1 new component. Small migration needed: existing tracks get `tags: []` on load (add default in `loadPersistedData`).

---

### 1B. Duplicate Detection
**What:** Warn when importing tracks that already exist in the library, using fuzzy title+artist matching.

**Changes:**
- **`app/composables/useDuplicateDetection.ts`** *(new)* — Composable with `findDuplicates(title, artist): Track[]` using normalized string comparison (lowercase, strip feat./ft., remove parenthetical remix info, Levenshtein distance < 3). Also `findDuplicatesBySpotifyId(spotifyId)` for exact matches.
- **`app/components/Import/StepTracks.vue`** — During track loading, cross-reference each Spotify track against existing library. Currently marks tracks as "Already in library" only via exact `checkTrackExists(title, artist)`. Enhance with fuzzy matching from the new composable. Show a warning badge + tooltip on near-matches.
- **`app/composables/usePipelineExecutor.ts`** — In the matching stage, before AI matching, run duplicate check. If duplicate found, mark item as `skipped` with reason "Duplicate of [existing track title]".
- **No backend changes needed** — this is purely frontend string comparison.

**Estimated scope:** ~3 files touched, 1 new composable.

---

### 1C. Metadata Editor
**What:** Edit title, artist, BPM, key, genre manually on any track post-import.

**Changes:**
- **`app/components/Library/MetadataEditor.vue`** *(new)* — Modal form with fields: title, artist, album, genre, BPM (number input), key (dropdown with standard keys or Camelot based on setting). Opens from a row action button in library table.
- **`app/pages/library.vue`** — Add "Edit" action to the row action menu. Wire to `MetadataEditor` modal.
- **`app/stores/tracks.ts`** — Already has `updateTrack(id, updates)` which handles partial updates and persistence. No changes needed.
- **`src-tauri/src/rekordbox.rs`** — Add `update_rekordbox_track` command to push metadata changes back to Rekordbox DB (update title, artist, BPM, key, genre by rekordboxId). Uses `rbox` crate's update capabilities.
- **`src-tauri/src/lib.rs`** — Register the new `update_rekordbox_track` command.
- **`app/composables/useRekordbox.ts`** — Add `updateTrackMetadata(rekordboxId, fields)` that invokes the new Tauri command.
- **`app/components/Library/MetadataEditor.vue`** — After saving locally, if track has `rekordboxId`, prompt to also sync to Rekordbox.

**Estimated scope:** ~5 files touched, 1 new component, 1 new Rust command.

---

### 1D. Star/Rating System
**What:** 1-5 star rating on tracks for set planning and sorting.

**Changes:**
- **`app/types/track.ts`** — Add `rating: number | null` to `Track` (1-5 or null).
- **`app/stores/tracks.ts`** — Add `setRating(trackId, rating)` action. Add `ratedTracks` computed sorted by rating desc.
- **`app/pages/library.vue`** — Add star rating column to the table (clickable star icons using Lucide `Star`/`StarHalf`). Add sort-by-rating option to the column headers. Add filter: "Rated only" or "Unrated".
- **`app/components/Library/StarRating.vue`** *(new)* — Reusable 5-star interactive component. Click to set, click same star to clear.
- **Persistence** — Handled automatically since rating is on the `Track` object.

**Estimated scope:** ~3 files touched, 1 new component. Small.

---

### 1E. Waveform Preview with Playback
**What:** Inline audio waveform display with click-to-play in the library.

**Changes:**
- **`src-tauri/src/waveform.rs`** *(new)* — Generate waveform data: decode audio via ffmpeg → downsample to ~800 peak values → return as `Vec<f32>`. Uses same ffmpeg decoding pattern as `analysis.rs`.
- **`src-tauri/src/lib.rs`** — Register `generate_waveform` command.
- **`app/composables/useWaveform.ts`** *(new)* — Invoke `generate_waveform` Tauri command. Cache results in memory by trackId.
- **`app/components/Library/WaveformPlayer.vue`** *(new)* — Canvas-based waveform renderer. Draw peaks as vertical bars. Overlay a playback position cursor. Use HTML5 `<audio>` element with `convertFileSrc` for Tauri file access. Click on waveform to seek. Play/pause button.
- **`app/pages/library.vue`** — Add expandable row detail or a dedicated column that shows a mini waveform. Click to expand/play.

**Estimated scope:** ~4 files touched, 2 new components, 1 new Rust module. Medium-large.

---

## 2. Import & Matching

### 2A. Multiple Source Support (SoundCloud, Bandcamp, Direct URL)
**What:** Allow importing from sources besides YouTube Music.

**Changes:**
- **`app/types/track.ts`** — Add `sourceType: "youtube" | "soundcloud" | "bandcamp" | "url" | null` and `sourceUrl: string | null` to `Track`.
- **`app/types/pipeline.ts`** — Add `sourceType` and `sourceUrl` to `TaskItem`.
- **`src-tauri/src/download.rs`** — yt-dlp already supports SoundCloud and Bandcamp URLs natively. The `download_track` function takes a URL string — modify it to accept full URLs (not just YouTube IDs). Add a `download_from_url(url, output_path, format, quality)` command variant.
- **`app/composables/useAIMatcher.ts`** — Extend matching to optionally search SoundCloud via yt-dlp's search (`scsearch:query`). Add source preference setting.
- **`app/composables/useDownloader.ts`** — Update `downloadTrack` to construct URLs based on `sourceType` (YouTube → `https://youtube.com/watch?v=`, SoundCloud → direct URL, etc.).
- **`app/pages/import.vue`** — Add a "Direct URL Import" tab alongside playlist import. Text area for pasting URLs (one per line). Auto-detect source type from URL pattern.
- **`app/components/Import/UrlImport.vue`** *(new)* — URL paste interface. Parse URLs, extract metadata via yt-dlp `--dump-json`, show preview before importing. Creates tasks that skip the matching stage.
- **Settings** — Add source preference: "YouTube only", "YouTube + SoundCloud", etc.

**Estimated scope:** ~7 files touched, 1 new component. Medium-large — yt-dlp does the heavy lifting.

---

### 2B. Manual Match Override
**What:** When AI match is wrong, let user search YouTube and pick the correct result.

**Changes:**
- **`app/components/Tasks/ManualMatchModal.vue`** *(new)* — Modal that shows: current AI match (if any) with confidence, a search input pre-filled with "artist - title", search results list from YouTube (reuse `useYouTube.searchTracks`), each result shows title/artist/duration/thumbnail. Click to select. Confirm button.
- **`app/composables/useYouTube.ts`** — Already has `searchTracks(query)` returning `YouTubeSearchResult[]`. No changes needed.
- **`app/components/Tasks/TaskItemRow.vue`** — Add a "Re-match" button (visible when stage is matching/failed or when status is completed but user wants to override). Opens `ManualMatchModal`.
- **`app/stores/pipeline.ts`** — Already has `updateTaskItem` for setting youtubeId, matchConfidence, etc. Add a convenience `overrideMatch(itemId, youtubeResult)` that sets youtubeId, confidence to "high", reason to "Manual selection", and advances stage to downloading.
- **`app/pages/library.vue`** — For tracks in "matched" status, add a "Change match" action that opens the same modal, then updates via `tracksStore.setMatch`.

**Estimated scope:** ~4 files touched, 1 new component. Medium.

---

### 2C. Match Review Queue
**What:** Review low/medium-confidence matches before downloading, with approve/reject/re-match actions.

**Changes:**
- **`app/composables/usePipelineExecutor.ts`** — After matching stage completes for an item, if confidence is "low" or "medium", set status to a new `"awaiting_review"` status instead of advancing to downloading. Only "high" confidence matches auto-advance.
- **`app/types/pipeline.ts`** — Add `"awaiting_review"` to `TaskItemStatus`.
- **`app/pages/tasks.vue`** — Add a "Review Queue" section above active batches. Show items with `awaiting_review` status. Each item shows: track info, matched YouTube result (title, duration, thumbnail via `https://img.youtube.com/vi/{id}/default.jpg`), confidence badge, reason text.
- **`app/components/Tasks/ReviewQueue.vue`** *(new)* — Per-item actions: Approve (advance to downloading), Reject (mark skipped), Re-match (open ManualMatchModal from 2B). Bulk approve all, bulk approve "medium" only.
- **`app/pages/settings.vue`** — Add setting: "Auto-approve confidence threshold" — dropdown: "High only (review medium+low)", "High+Medium (review low only)", "All (no review)".
- **`app/types/track.ts`** — Add `SETTINGS_KEYS.AUTO_APPROVE_THRESHOLD`.

**Estimated scope:** ~6 files touched, 1 new component. Medium — depends on 2B for re-match.

---

### 2D. Import from Local Files
**What:** Drag-and-drop local audio files into the pipeline (skip matching+downloading, go straight to analysis+import).

**Changes:**
- **`app/pages/import.vue`** — Add a "Local Files" tab (alongside Spotify playlist import). Uses Tauri's `dialog.open` for file picker with audio file filters (`.mp3`, `.flac`, `.wav`, `.aac`).
- **`app/components/Import/LocalFileImport.vue`** *(new)* — Drop zone UI + file browser. Parse basic metadata from filenames (`Artist - Title.mp3`). Show editable list before import. For each file: extract metadata via ffmpeg (`--dump-json` or ID3 tags).
- **`src-tauri/src/analysis.rs`** — Already handles local file analysis. No changes.
- **`app/composables/usePipelineExecutor.ts`** — Support creating task items that start at the `importing` stage directly (localPath already set, skip matching+downloading). Add a `createLocalImportBatch` in pipeline store that creates items with stage="importing" and localPath pre-filled.
- **`app/stores/pipeline.ts`** — Add `createLocalBatchJob` variant that initializes items at importing stage.
- **`src-tauri/src/metadata.rs`** *(new)* — Read ID3/Vorbis tags from audio files using `lofty` or `id3` Rust crate. Return title, artist, album, duration, BPM, key if available.
- **`src-tauri/Cargo.toml`** — Add `lofty = "0.21"` dependency.

**Estimated scope:** ~6 files touched, 1 new component, 1 new Rust module. Medium.

---

### 2E. Playlist Diff Sync
**What:** Detect new tracks added to a Spotify playlist since last sync and only import those.

**Changes:**
- **`app/composables/useSpotify.ts`** — Add `getPlaylistTracksSince(playlistId, sinceDate): SpotifyTrack[]` that filters by `addedAt > sinceDate`. The Spotify API returns `added_at` per track — already parsed in `getPlaylistTracks`. Just add date filtering param.
- **`app/stores/tracks.ts`** — `getLastSyncForPlaylist` already exists and returns the last sync timestamp. No changes needed.
- **`app/components/Import/StepPlaylist.vue`** — When a playlist is selected, check `getLastSyncForPlaylist`. If previously synced, show: "Last synced: [date] — [N] new tracks since then". Add button: "Import new tracks only" vs "Import all tracks".
- **`app/components/Import/StepTracks.vue`** — When "new only" mode is active, pre-filter the track list to only show tracks added after last sync. Pre-select all of them.
- **`app/pages/import.vue`** — Pass `syncMode: "all" | "new_only"` through the wizard steps.
- **`app/pages/settings.vue`** — Optional: add "Auto-sync playlists" section showing all previously synced playlists with last sync date. Button to trigger diff sync directly from settings.

**Estimated scope:** ~5 files touched, no new components (enhances existing). Small-medium.

---

## 3. Analysis & Quality

### 3A. Full Waveform Visualization
**What:** Full-width waveform display (amplitude over time) in addition to the existing spectrogram.

**Changes:**
- **`src-tauri/src/waveform.rs`** *(new, shared with 1E)* — Generate waveform peaks: decode audio → compute RMS/peak per window → return JSON array of floats.
- **`app/components/Quality/WaveformView.vue`** *(new)* — Canvas-based waveform drawing. Accept peaks data, render as mirrored bars. Color-code by energy level (green=low, yellow=mid, red=high).
- **`app/components/Quality/ReviewModal.vue`** — Add tab or section below spectrogram showing the waveform. Toggle between spectrogram and waveform views.

**Estimated scope:** ~3 files touched, 1 new Rust module, 1 new component. Small-medium.

---

### 3B. Energy Level Detection
**What:** Classify tracks by energy level (chill/medium/high/peak) for set planning.

**Changes:**
- **`app/types/track.ts`** — Add `energy: "chill" | "medium" | "high" | "peak" | null` to `Track`.
- **`src-tauri/src/analysis.rs`** — Extend `analyze_audio` to also compute energy: calculate RMS energy of the decoded audio, map to ranges (chill < -20dB, medium < -12dB, high < -6dB, peak >= -6dB). Return alongside BPM/key.
- **`app/composables/usePipelineExecutor.ts`** — After analysis, store energy level in track data via `tracksStore.updateTrack`.
- **`app/pages/library.vue`** — Add energy filter and column. Display as colored badge (blue=chill, green=medium, orange=high, red=peak).
- **`app/stores/tracks.ts`** — No changes needed (`updateTrack` handles any partial updates).

**Estimated scope:** ~4 files touched. Small — mostly Rust analysis extension.

---

### 3C. Audio Normalization
**What:** Apply ReplayGain or loudness normalization during/after download.

**Changes:**
- **`src-tauri/src/download.rs`** — Add post-processing step after yt-dlp download: run ffmpeg with loudnorm filter (`-af loudnorm=I=-14:LRA=7:TP=-2`). Apply before the final encode step. Make configurable (on/off, target LUFS).
- **`app/types/track.ts`** — Add `SETTINGS_KEYS.NORMALIZATION_ENABLED` and `SETTINGS_KEYS.NORMALIZATION_TARGET_LUFS`.
- **`app/pages/settings.vue`** — Add normalization toggle and target LUFS slider (-14 to -8, default -14) under "Download Settings".
- **`app/composables/useDownloader.ts`** — Pass normalization settings to the Tauri download command.

**Estimated scope:** ~4 files touched. Small — ffmpeg does the work.

---

### 3D. Genre Auto-Detection
**What:** Classify genre from audio content using AI or audio features.

**Changes:**
- **`app/composables/useAIMatcher.ts`** — Extend the AI matching prompt to also return a genre classification based on the Spotify track metadata (genre is available from Spotify's artist endpoint). Add `classifyGenre(artistId): string[]` using Spotify's `/artists/{id}` endpoint which returns genres.
- **`app/composables/useSpotify.ts`** — Add `getArtistGenres(artistId): string[]` API call.
- **`app/composables/usePipelineExecutor.ts`** — During matching stage, after AI match, fetch artist genres from Spotify and store on track.
- **`app/types/track.ts`** — Change `genre: string | null` to `genres: string[]` on `Track` (or keep `genre` as primary + add `genres` as full list).
- **Alternative approach:** Use OpenAI to classify genre from track title + artist + BPM + key as context. Cheaper than audio fingerprinting and doesn't require additional Rust dependencies.

**Estimated scope:** ~4 files touched. Small-medium.

---

## 4. Automation & Scheduling

### 4A. Scheduled Playlist Sync
**What:** Automatically check Spotify playlists on an interval and import new tracks.

**Changes:**
- **`app/types/track.ts`** — Add settings: `SETTINGS_KEYS.AUTO_SYNC_ENABLED`, `SETTINGS_KEYS.AUTO_SYNC_INTERVAL` (hours), `SETTINGS_KEYS.AUTO_SYNC_PLAYLISTS` (JSON array of playlist IDs).
- **`app/composables/useAutoSync.ts`** *(new)* — Composable that: on app startup, checks if auto-sync is enabled. Sets up `setInterval` based on configured interval. On each tick: for each watched playlist, call `getPlaylistTracksSince` (from 2E), if new tracks found, create a batch job automatically. Emit notification via `useNotifications`.
- **`app/plugins/auto-sync.client.ts`** *(new)* — Nuxt plugin that initializes auto-sync on app boot.
- **`app/pages/settings.vue`** — Add "Auto Sync" section: enable/disable toggle, interval selector (1h/3h/6h/12h/24h), playlist multi-select from synced playlists.
- **`app/pages/index.vue`** — Show "Next auto-sync in: X:XX" on dashboard if enabled.
- **Depends on:** 2E (Playlist Diff Sync) for the `getPlaylistTracksSince` functionality.

**Estimated scope:** ~5 files touched, 1 new composable, 1 new plugin. Medium.

---

### 4B. Watch Folders
**What:** Monitor a folder for new audio files and auto-import to Rekordbox.

**Changes:**
- **`src-tauri/src/watcher.rs`** *(new)* — Use `notify` Rust crate to watch a directory for new files. On file creation event (with audio extension filter), emit a Tauri event `file-detected` with the file path.
- **`src-tauri/Cargo.toml`** — Add `notify = "7"` dependency.
- **`src-tauri/src/lib.rs`** — Register `start_folder_watch(path)` and `stop_folder_watch()` commands. Manage watcher lifecycle.
- **`app/composables/useWatchFolder.ts`** *(new)* — Listen for `file-detected` events. For each new file: read metadata (via 2D's metadata reader), run BPM/key analysis, import to Rekordbox. Queue files if multiple arrive at once.
- **`app/pages/settings.vue`** — Add "Watch Folder" section: folder picker, enable/disable toggle, auto-import options (analyze BPM/key, target Rekordbox playlist).
- **`app/types/track.ts`** — Add `SETTINGS_KEYS.WATCH_FOLDER_PATH`, `SETTINGS_KEYS.WATCH_FOLDER_ENABLED`.

**Estimated scope:** ~5 files touched, 1 new Rust module, 1 new composable. Medium.

---

### 4C. Preset Pipelines
**What:** Save and load named pipeline configurations (concurrency, format, quality settings).

**Changes:**
- **`app/types/pipeline.ts`** — Add `PipelinePreset` interface: `{ id, name, concurrency: PipelineConcurrency, audioFormat, audioQuality, qualityCheckEnabled, autoApproveThreshold }`.
- **`app/stores/tracks.ts`** — Add `presets` to persisted settings (stored as JSON string under a settings key). Add `savePreset`, `deletePreset`, `getPresets` actions.
- **`app/components/Import/StepSubmit.vue`** — Add "Load preset" dropdown above concurrency settings. Add "Save as preset" button that prompts for name.
- **`app/components/Import/PresetSelector.vue`** *(new)* — Dropdown with saved presets + "Save current" option.
- **`app/pages/settings.vue`** — Add "Pipeline Presets" section to manage (rename/delete) saved presets.

**Estimated scope:** ~4 files touched, 1 new component. Small.

---

## 5. Rekordbox Integration

### 5A. Cue Point Management
**What:** Set, view, and manage hot cues and memory cues from MixVault.

**Changes:**
- **`src-tauri/src/rekordbox.rs`** — Add commands: `get_track_cues(rekordboxId)` → returns cue points (position, type, name, color), `set_track_cue(rekordboxId, position, type, name, color)`, `delete_track_cue(rekordboxId, cueId)`. Uses `rbox` crate's cue point functionality.
- **`app/composables/useRekordbox.ts`** — Add `getCuePoints(rekordboxId)`, `setCuePoint(...)`, `deleteCuePoint(...)`.
- **`app/components/Library/CuePointEditor.vue`** *(new)* — Visual cue point editor: show waveform (from 1E) with cue markers overlaid. Click to add cue. Color picker for each cue. Name input. Delete button. Supports hot cues (A-H) and memory cues.
- **`app/pages/library.vue`** — Add "Cue Points" action to row actions that opens the editor modal.
- **Prerequisite:** Waveform rendering (1E) for visual cue placement. Can also work with time input fields as a simpler V1.

**Estimated scope:** ~4 files touched, 1 new component, 2-3 new Rust commands. Medium-large.

---

### 5B. Playlist Creation in Rekordbox
**What:** Create Rekordbox playlists directly from MixVault and assign imported tracks.

**Changes:**
- **`src-tauri/src/rekordbox.rs`** — Add commands: `create_rekordbox_playlist(name)` → returns playlist ID, `add_track_to_playlist(playlistId, trackRekordboxId)`, `get_rekordbox_playlists()` → list of playlists.
- **`app/composables/useRekordbox.ts`** — Add `createPlaylist(name)`, `addToPlaylist(playlistId, trackIds)`, `getPlaylists()`.
- **`app/composables/usePipelineExecutor.ts`** — In importing stage, after importing track, optionally add to a Rekordbox playlist (configured per batch or globally).
- **`app/components/Import/StepSubmit.vue`** — Add "Target Rekordbox Playlist" dropdown: select existing or "Create new". If creating new, use the Spotify playlist name as default.
- **`app/pages/library.vue`** — Add bulk action "Add to Rekordbox playlist" that lets user select/create a Rekordbox playlist.

**Estimated scope:** ~5 files touched, 2-3 new Rust commands. Medium.

---

### 5C. Two-Way Sync
**What:** Detect tracks deleted from Rekordbox and update their status in MixVault.

**Changes:**
- **`app/composables/useRekordbox.ts`** — Extend `syncFromRekordbox` to also detect removals. After reading Rekordbox tracks, compare with MixVault tracks that have `rekordboxId`. If a MixVault track's `rekordboxId` is no longer found in Rekordbox, flag it.
- **`app/types/track.ts`** — Add `"deleted_from_rekordbox"` to `TrackStatus` or add `deletedFromRekordbox: boolean` flag.
- **`app/pages/library.vue`** — Add filter for "Removed from Rekordbox". Show a warning icon on these tracks. Add bulk action: "Re-import to Rekordbox" or "Remove from library".
- **`app/pages/index.vue`** — Dashboard: show count of tracks removed from Rekordbox since last sync.

**Estimated scope:** ~4 files touched. Small-medium — mostly frontend logic.

---

### 5D. Export Track Metadata Back to Rekordbox
**What:** Push MixVault-edited metadata (BPM, key, tags→comments, rating→ranking) back to Rekordbox.

**Changes:**
- **`src-tauri/src/rekordbox.rs`** — Add `update_rekordbox_metadata(rekordboxId, fields)` command (shared with 1C). Fields: title, artist, genre, BPM, key, comment (for tags), rating.
- **`app/composables/useRekordbox.ts`** — Add `pushMetadataToRekordbox(track)` that maps MixVault fields to Rekordbox fields. Tags → Rekordbox "Comments" field. Rating → Rekordbox "Rating" (1-5 stars).
- **`app/pages/library.vue`** — Add "Push to Rekordbox" action (per-track and bulk). Show sync status icon (synced/out-of-sync) if MixVault data differs from last known Rekordbox state.
- **Depends on:** 1C (Metadata Editor) for the Rust command. 1D (Rating) for rating sync.

**Estimated scope:** ~3 files touched, shares Rust command with 1C. Small.

---

## 6. UX & Polish

### 6A. Dark/Light Theme Toggle
**What:** Theme switching between dark and light modes.

**Changes:**
- **`app/app.config.ts`** — Nuxt UI v4 already supports `colorMode`. Configure `colorMode: { preference: 'system', fallback: 'dark' }`.
- **`nuxt.config.ts`** — Add `@nuxtjs/color-mode` module if not present (Nuxt UI may include it).
- **`app/components/Site/Navbar.vue`** — Add theme toggle button (sun/moon icon) using `useColorMode()` composable from Nuxt.
- **`app/assets/css`** — Review any hardcoded colors in custom CSS. Ensure all custom styles use Tailwind's `dark:` variant.
- **Minimal effort** since Nuxt UI + Tailwind handle most theming automatically.

**Estimated scope:** ~3 files touched. Small.

---

### 6B. Keyboard Shortcuts
**What:** Power-user shortcuts for common actions.

**Changes:**
- **`app/composables/useKeyboardShortcuts.ts`** *(new)* — Register global keyboard shortcuts using `useEventListener('keydown', ...)`. Shortcuts:
  - `Cmd+I` → navigate to import page
  - `Cmd+L` → navigate to library page
  - `Cmd+T` → navigate to tasks page
  - `Cmd+,` → navigate to settings
  - `Cmd+K` → command palette (see below)
  - `Space` → play/pause preview (in library)
  - `Cmd+A` → select all (in library)
  - `Delete` → delete selected tracks (with confirmation)
- **`app/components/CommandPalette.vue`** *(new)* — `Cmd+K` command palette using Nuxt UI's `UCommandPalette`. Searchable list of all actions: navigate to pages, trigger imports, open settings sections, etc.
- **`app/layouts/default.vue`** — Mount the command palette and keyboard shortcuts composable.
- **`app/pages/settings.vue`** — Add "Keyboard Shortcuts" reference section showing all available shortcuts.

**Estimated scope:** ~4 files touched, 2 new components/composables. Medium.

---

### 6C. Activity Log / History
**What:** Detailed log of all operations with timestamps, filterable and searchable.

**Changes:**
- **`app/types/activity.ts`** *(new)* — `ActivityEntry` interface: `{ id, timestamp, type: "import"|"download"|"match"|"sync"|"error"|"setting", title, detail, trackId?, batchId? }`.
- **`app/stores/activity.ts`** *(new)* — Pinia store for activity log. `addEntry(entry)`, `entries` (sorted by timestamp desc). Persist to `mixvault-activity.json` via Tauri Store. Cap at 1000 entries (FIFO).
- **`app/plugins/activity-persistence.client.ts`** *(new)* — Persistence plugin for activity store (same pattern as existing persistence plugins).
- **`app/pages/activity.vue`** *(new)* — Full-page activity log. Filterable by type. Searchable by title/detail. Paginated. Click on entry → navigate to related track/batch.
- **`app/components/Site/Navbar.vue`** — Add "Activity" link to navigation.
- **Integration points** — Sprinkle `activityStore.addEntry(...)` calls into existing composables: `usePipelineExecutor` (match/download/import events), `useRekordbox` (sync events), `useSpotify` (auth events), `useDownloader` (download events).

**Estimated scope:** ~8+ files touched, 1 new page, 1 new store, 1 new plugin. Medium-large.

---

### 6D. Statistics Dashboard
**What:** Charts showing import trends, format breakdown, playlist usage over time.

**Changes:**
- **`app/pages/index.vue`** — Enhance existing dashboard with chart sections below the current stats cards.
- **Charts to add:**
  - Tracks imported over time (line chart, by week/month)
  - Format breakdown (pie chart: MP3/FLAC/WAV/AAC)
  - Status distribution (donut chart)
  - Most-used playlists (horizontal bar chart)
  - BPM distribution (histogram)
  - Key distribution (bar chart / Camelot wheel visualization)
- **`package.json`** — Add `chart.js` + `vue-chartjs` or `@unovis/vue` for charts.
- **`app/components/Dashboard/ImportChart.vue`** *(new)* — Line chart of imports over time. Data sourced from `syncHistory` timestamps.
- **`app/components/Dashboard/FormatPieChart.vue`** *(new)* — Format breakdown from tracks' file extensions.
- **`app/components/Dashboard/BpmHistogram.vue`** *(new)* — BPM distribution from tracks' BPM values.
- **`app/components/Dashboard/KeyWheel.vue`** *(new)* — Camelot wheel with track counts per key. Interactive — click a key to filter library.

**Estimated scope:** ~5 files touched, 4+ new components, 1 new dependency. Medium.

---

### 6E. Drag-and-Drop Reordering
**What:** Reorder tracks in the import queue before submitting.

**Changes:**
- **`package.json`** — Add `vuedraggable` (Vue 3 compatible, `vuedraggable@next`) or `@formkit/drag-and-drop`.
- **`app/components/Import/StepTracks.vue`** — Wrap the track list in a draggable container. Show drag handles on each row. Reordering updates the array order which determines pipeline processing order.
- **`app/pages/tasks.vue`** — Allow reordering pending items within a batch (items not yet started). Update `batch.itemIds` order.
- **`app/stores/pipeline.ts`** — Add `reorderItems(batchId, newItemIds)` action.

**Estimated scope:** ~4 files touched, 1 new dependency. Small.

---

## 7. Advanced Features

### 7A. Harmonic Mixing Suggestions
**What:** Suggest key-compatible tracks for mixing using the Camelot wheel.

**Changes:**
- **`app/composables/useHarmonicMixing.ts`** *(new)* — Implement Camelot wheel compatibility logic. For a given key, return compatible keys: same key, +1/-1 on wheel, relative major/minor. Function: `getCompatibleTracks(track, allTracks): Track[]` sorted by compatibility score.
- **Camelot mapping** — Map standard keys (Am, C, F#m, etc.) to Camelot codes (8A, 1B, etc.). Already have key notation support in settings.
- **`app/components/Library/HarmonicSuggestions.vue`** *(new)* — Panel that shows when a track is selected in library. Lists compatible tracks from library with compatibility type (perfect match, energy boost, energy drop, etc.).
- **`app/pages/library.vue`** — Add "Find compatible tracks" action to row actions. Opens sidebar/panel with suggestions.

**Estimated scope:** ~3 files touched, 1 new composable, 1 new component. Small-medium.

---

### 7B. Set Builder
**What:** Plan a DJ set with energy flow, key compatibility, and BPM progression visualization.

**Changes:**
- **`app/pages/set-builder.vue`** *(new)* — Full-page set builder. Two panels: track pool (library filtered) on left, set timeline on right.
- **`app/types/set.ts`** *(new)* — `DJSet` interface: `{ id, name, tracks: SetTrack[], createdAt, updatedAt }`. `SetTrack`: `{ trackId, position, notes }`.
- **`app/stores/sets.ts`** *(new)* — Pinia store for DJ sets. CRUD operations. Persist to `mixvault-sets.json`.
- **`app/components/SetBuilder/Timeline.vue`** *(new)* — Draggable track list showing: track name, BPM, key (Camelot), energy. Lines between tracks showing: key compatibility (green=compatible, red=clash), BPM difference, energy flow curve.
- **`app/components/SetBuilder/TrackPool.vue`** *(new)* — Filtered library view. "Suggested next" button that uses harmonic mixing (7A) + BPM proximity to suggest optimal next track.
- **`app/components/SetBuilder/EnergyGraph.vue`** *(new)* — SVG line chart showing energy progression across the set.
- **`app/components/Site/Navbar.vue`** — Add "Sets" link to navigation.
- **Depends on:** 7A (Harmonic Mixing) for compatibility logic. 3B (Energy Detection) for energy data.

**Estimated scope:** ~8 files touched, 1 new page, 1 new store, 4+ new components. Large.

---

### 7C. Stems Separation
**What:** Split tracks into stems (vocals, drums, bass, other) using AI.

**Changes:**
- **Option A: Local (Demucs)**
  - **`src-tauri/src/stems.rs`** *(new)* — Shell out to `demucs` CLI (Python-based, must be pre-installed). Command: `demucs --two-stems vocals {file}` or full 4-stem separation. Monitor progress via output parsing.
  - **`src-tauri/src/lib.rs`** — Register `separate_stems(filePath, mode)` and `check_demucs_installed()` commands.
  - **`app/composables/useStems.ts`** *(new)* — Invoke stem separation. Track progress. Return paths to stem files.
  - **`app/components/Library/StemsModal.vue`** *(new)* — UI for stem separation: select mode (2-stem vocals/instrumental or 4-stem), progress bar, play individual stems, download/export stems.
  - **`app/pages/settings.vue`** — Add Demucs installation status check (like yt-dlp/ffmpeg).

- **Option B: Cloud API**
  - Use a stems API service instead of local Demucs. Simpler setup but requires internet and possibly costs.

**Estimated scope:** ~5 files touched, 1 new Rust module, 2 new composables/components. Medium — but external dependency (Demucs ~1.5GB model).

---

### 7D. Collaborative Playlists / Export
**What:** Share import configurations or curated track lists with other DJs.

**Changes:**
- **`app/types/share.ts`** *(new)* — `SharedPlaylist` interface: `{ name, description, tracks: SharedTrack[], settings: { format, quality }, createdBy, createdAt }`. `SharedTrack`: `{ spotifyId, title, artist, youtubeId?, notes? }`.
- **`app/composables/useExport.ts`** *(new)* — `exportPlaylist(tracks, settings)` → generates a `.mixvault` JSON file. `importSharedPlaylist(filePath)` → parses the file and creates tracks/batch.
- **`app/pages/library.vue`** — Add "Export selection" bulk action that generates and saves a `.mixvault` file via Tauri's dialog.save.
- **`app/pages/import.vue`** — Add "Import from file" option that accepts `.mixvault` files. Pre-populate the import wizard with shared tracks.
- **Future extension:** Cloud sharing via a simple API (paste link to share, generate short URLs). But start with file-based export/import.

**Estimated scope:** ~5 files touched, 1 new composable. Small-medium.

---

## Priority / Dependency Map

```
Quick wins (no dependencies):
├── 6A. Dark/Light Theme
├── 1D. Star/Rating
├── 4C. Preset Pipelines
└── 6E. Drag-and-Drop Reordering

Foundation features (enable others):
├── 1A. Tag System
├── 2E. Playlist Diff Sync → enables 4A (Scheduled Sync)
├── 1C. Metadata Editor → enables 5D (Export to Rekordbox)
├── 3B. Energy Detection → enables 7B (Set Builder)
└── 1E. Waveform Preview → enables 5A (Cue Points), 3A (Waveform View)

High-value features:
├── 2B. Manual Match Override → enables 2C (Review Queue)
├── 5B. Playlist Creation in Rekordbox
├── 6B. Keyboard Shortcuts + Command Palette
├── 7A. Harmonic Mixing Suggestions → enables 7B (Set Builder)
└── 1B. Duplicate Detection

Larger efforts:
├── 2A. Multiple Source Support
├── 7B. Set Builder (depends on 7A + 3B)
├── 6C. Activity Log
├── 4A. Scheduled Sync (depends on 2E)
├── 4B. Watch Folders
└── 7C. Stems Separation
```
