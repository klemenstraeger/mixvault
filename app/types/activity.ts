export type ActivityType =
	| "track_matched"
	| "track_downloaded"
	| "track_imported"
	| "track_failed"
	| "batch_started"
	| "batch_completed"
	| "batch_failed"
	| "rekordbox_sync"
	| "rekordbox_export"
	| "rekordbox_push"
	| "playlist_created"
	| "settings_changed"
	| "auto_sync"
	| "watch_folder_import";

export interface ActivityEntry {
	id: string
	type: ActivityType
	message: string
	detail?: string
	trackId?: string
	batchId?: string
	timestamp: string
}
