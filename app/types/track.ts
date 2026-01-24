export type TrackStatus = 'existing' | 'new' | 'matched' | 'downloaded' | 'imported'

export type MatchConfidence = 'high' | 'medium' | 'low'

export type DownloadStatus = 'pending' | 'downloading' | 'converting' | 'completed' | 'failed'

// Settings key constants - eliminates magic strings throughout the codebase
export const SETTINGS_KEYS = {
  OPENAI_API_KEY: 'openai_api_key',
  DOWNLOAD_PATH: 'download_path',
  AUDIO_FORMAT: 'audio_format',
  AUDIO_QUALITY: 'audio_quality',
  REKORDBOX_PATH: 'rekordbox_path',
  REKORDBOX_SYNCED_AT: 'rekordbox_synced_at',
  AUTO_MATCH: 'auto_match',
  AUTO_DOWNLOAD: 'auto_download',
  DEFAULT_PLAYLIST_ID: 'default_playlist_id',
  DEFAULT_PLAYLIST_NAME: 'default_playlist_name',
  DEFAULT_PLAYLIST_IMAGE: 'default_playlist_image',
  QUALITY_CHECK_ENABLED: 'quality_check_enabled',
} as const

export type SettingsKey = typeof SETTINGS_KEYS[keyof typeof SETTINGS_KEYS]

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
  youtubeId: string | null
  localPath: string | null
  status: TrackStatus
  matchConfidence: MatchConfidence | null
  matchReason: string | null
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

export interface AppSettings {
  downloadPath: string
  audioFormat: 'mp3' | 'flac'
  audioBitrate: '128' | '192' | '256' | '320'
  autoMatch: boolean
  autoDownload: boolean
  rekordboxPath: string | null
}

// Persisted store data structure (stored in mixvault-data.json)
export interface PersistedStoreData {
  tracks: Record<string, Track>
  syncHistory: SyncHistory[]
  settings: Record<SettingsKey | string, string>
}

// Type for settings values - allows for type-safe setting access
export type AudioFormat = 'mp3' | 'flac'
export type AudioQuality = '128' | '192' | '256' | '320'
