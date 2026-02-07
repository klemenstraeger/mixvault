export type PipelineStage = "matching" | "downloading" | "importing";

export type TaskItemStatus
	= | "pending" | "in_progress" | "completed"
		| "failed" | "retrying" | "skipped" | "awaiting_review";

export type BatchJobStatus
	= | "pending" | "running" | "paused" | "completed" | "failed";

export interface TaskItem {
	id: string
	batchId: string
	trackId: string
	// Spotify snapshot
	spotifyTrackId: string
	title: string
	artist: string
	album: string
	duration: number
	addedAt: string
	// Pipeline state
	stage: PipelineStage
	status: TaskItemStatus
	// Matching results
	youtubeId: string | null
	matchConfidence: "high" | "medium" | "low" | null
	matchReason: string | null
	// Download results
	localPath: string | null
	downloadProgress: number
	// Retry state
	retryCount: number
	maxRetries: number
	lastError: string | null
	nextRetryAt: string | null
	// Spotify artist for genre detection
	spotifyArtistId?: string | null
	// Source info
	sourceType?: "spotify" | "local" | "url"
	sourceUrl?: string | null
	// Timestamps
	createdAt: string
	startedAt: string | null
	completedAt: string | null
}

export interface BatchJob {
	id: string
	status: BatchJobStatus
	playlistId: string
	playlistName: string
	playlistImageUrl: string | null
	concurrency: PipelineConcurrency
	itemIds: string[]
	progress: BatchProgress
	targetPlaylistId?: string | null
	targetPlaylistName?: string | null
	createdAt: string
	startedAt: string | null
	completedAt: string | null
}

export interface PipelineConcurrency {
	matching: number
	downloading: number
	importing: number
}

export interface StageProgress {
	pending: number
	inProgress: number
	completed: number
	failed: number
	skipped: number
}

export interface BatchProgress {
	total: number
	matching: StageProgress
	downloading: StageProgress
	importing: StageProgress
}

export interface PipelinePreset {
	id: string
	name: string
	concurrency: PipelineConcurrency
	audioFormat: string
	audioQuality: string
	qualityCheckEnabled: boolean
	autoApproveThreshold: string
	normalizationEnabled: boolean
	normalizationTargetLufs: string
	createdAt: string
}
