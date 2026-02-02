// Re-export settings keys from types for convenience
export { SETTINGS_KEYS } from "~/types/track";

// Tauri event names - used for frontend/backend communication
export const TAURI_EVENTS = {
	DOWNLOAD_PROGRESS: "download-progress"
} as const;

// Spotify API configuration
export const SPOTIFY = {
	AUTH_URL: "https://accounts.spotify.com/authorize",
	TOKEN_URL: "https://accounts.spotify.com/api/token",
	API_URL: "https://api.spotify.com/v1",
	SCOPES: [
		"user-read-private",
		"user-read-email",
		"playlist-read-private",
		"playlist-read-collaborative"
	]
} as const;

// App timing constants
export const TIMING = {
	// Delay between sequential downloads (ms)
	DOWNLOAD_DELAY: 1000,
	// Delay between AI matching requests (ms)
	MATCH_DELAY: 500,
	// Token refresh buffer (5 minutes in ms)
	TOKEN_REFRESH_BUFFER: 300000,
	// Max sync history entries to keep
	MAX_SYNC_HISTORY: 50
} as const;

// Default values
export const DEFAULTS = {
	AUDIO_FORMAT: "mp3" as const,
	AUDIO_QUALITY: "0" as const, // Best VBR quality for yt-dlp
	DOWNLOAD_DIR_NAME: "MixVault",
	YOUTUBE_SEARCH_LIMIT: 5
} as const;

// Pagination
export const PAGINATION = {
	SPOTIFY_TRACKS_PAGE_SIZE: 50
} as const;

// Duration tolerance for matching (in seconds)
export const MATCH_TOLERANCE = {
	STRICT: 10,
	RELAXED: 15
} as const;

// Pipeline configuration
export const PIPELINE = {
	DEFAULT_MATCHING_CONCURRENCY: 3,
	DEFAULT_DOWNLOAD_CONCURRENCY: 3,
	DEFAULT_IMPORT_CONCURRENCY: 1,
	MAX_RETRIES: 3,
	RETRY_BASE_DELAY_MS: 2000,
	RETRY_CHECK_INTERVAL_MS: 5000
} as const;
