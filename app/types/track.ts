export type TrackStatus = "existing" | "new" | "matched" | "downloaded" | "imported" | "deleted_from_rekordbox";

export type MatchConfidence = "high" | "medium" | "low";

export type DownloadStatus = "pending" | "downloading" | "converting" | "completed" | "failed";

export type EnergyLevel = "chill" | "medium" | "high" | "peak";

// Settings key constants - eliminates magic strings throughout the codebase
export const SETTINGS_KEYS = {
	OPENAI_API_KEY: "openai_api_key",
	DOWNLOAD_PATH: "download_path",
	AUDIO_FORMAT: "audio_format",
	AUDIO_QUALITY: "audio_quality",
	REKORDBOX_SYNCED_AT: "rekordbox_synced_at",
	DEFAULT_PLAYLIST_ID: "default_playlist_id",
	DEFAULT_PLAYLIST_NAME: "default_playlist_name",
	DEFAULT_PLAYLIST_IMAGE: "default_playlist_image",
	QUALITY_CHECK_ENABLED: "quality_check_enabled",
	KEY_NOTATION: "key_notation",
	AUTO_APPROVE_THRESHOLD: "auto_approve_threshold",
	SOURCE_PREFERENCE: "source_preference",
	NORMALIZATION_ENABLED: "normalization_enabled",
	NORMALIZATION_TARGET_LUFS: "normalization_target_lufs",
	// 4C: Preset Pipelines
	PIPELINE_PRESETS: "pipeline_presets",
	DEFAULT_PRESET_ID: "default_preset_id",
	// 4A: Scheduled Playlist Sync
	AUTO_SYNC_ENABLED: "auto_sync_enabled",
	AUTO_SYNC_INTERVAL: "auto_sync_interval",
	AUTO_SYNC_PLAYLISTS: "auto_sync_playlists",
	AUTO_SYNC_PRESET: "auto_sync_preset",
	AUTO_SYNC_LAST_RUN: "auto_sync_last_run",
	// 4B: Watch Folders
	WATCH_FOLDER_ENABLED: "watch_folder_enabled",
	WATCH_FOLDER_PATH: "watch_folder_path",
	WATCH_FOLDER_AUTO_START: "watch_folder_auto_start",
	// 5B: Rekordbox Playlist
	TARGET_REKORDBOX_PLAYLIST_ID: "target_rekordbox_playlist_id",
	TARGET_REKORDBOX_PLAYLIST_NAME: "target_rekordbox_playlist_name",
	// Library View
	COLUMN_VISIBILITY: "column_visibility",
	LIBRARY_FILTER_PRESETS: "library_filter_presets",
	LIBRARY_SORT: "library_sort"
} as const;

export type SettingsKey = typeof SETTINGS_KEYS[keyof typeof SETTINGS_KEYS];

export interface Track {
	id: string
	spotifyId: string | null
	rekordboxId: string | null
	title: string
	artist: string | null
	album: string | null
	duration: number | null // Duration in milliseconds
	bpm: number | null
	key: string | null // Musical key (e.g., "Am", "C", "F#m")
	genre: string | null
	energy: EnergyLevel | null
	rating: number | null
	tags: string[] | null
	youtubeId: string | null
	localPath: string | null
	status: TrackStatus
	matchConfidence: MatchConfidence | null
	matchReason: string | null
	sourceType?: "youtube" | "soundcloud" | "bandcamp" | "url" | null
	sourceUrl?: string | null
	addedToSpotifyAt: string | null
	matchedAt: string | null
	downloadedAt: string | null
	importedAt: string | null
	createdAt: string
}

export interface SyncHistory {
	id: number
	playlistId: string
	playlistName: string
	syncedAt: string
	tracksAdded: number
	tracksSkipped: number
}

export interface SpotifyPlaylist {
	id: string
	name: string
	description: string | null
	imageUrl: string | null
	trackCount: number
	owner: string
}

export interface SpotifyTrack {
	id: string
	title: string
	artist: string
	album: string
	duration: number
	addedAt: string
	previewUrl: string | null
	albumArt: string | null
	artistId: string | null
}

export interface RekordboxPlaylist {
	id: string
	name: string
	parent_id: string
	is_folder: boolean
	track_count: number
}

export interface CuePoint {
	id: number
	cue_type: "point" | "loop"
	time_ms: number
	loop_time_ms: number | null
	name: string
	color_index: number
	color_rgb: [number, number, number]
}

export interface YouTubeSearchResult {
	id: string
	title: string
	artist: string
	duration: number
	thumbnail: string | null
	viewCount: number | null
}

export interface AIMatchResult {
	match: number
	confidence: MatchConfidence
	reason: string
}

export interface DownloadProgress {
	trackId: string
	progress: number
	status: DownloadStatus
	error?: string
}

// Library view types
export type ColumnVisibilityState = Record<string, boolean>;

export interface LibraryFilterPreset {
	id: string
	name: string
	filterStatus: TrackStatus | "all"
	filterRating: string
	filterEnergy: EnergyLevel[]
	filterTags: string[]
	searchQuery: string
	bpmMin: number | null
	bpmMax: number | null
	filterKeys: string[]
	columnVisibility: ColumnVisibilityState
	sort: { id: string; desc: boolean }[]
	createdAt: string
}

export interface FilterChip {
	id: string
	label: string
	category: "status" | "rating" | "energy" | "tag" | "bpm" | "key"
	value: string
}

// Persisted store data structure (stored in mixvault-data.json)
export interface PersistedStoreData {
	tracks: Record<string, Track>
	syncHistory: SyncHistory[]
	settings: Record<SettingsKey | string, string>
}
