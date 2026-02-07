import type { UnlistenFn } from "@tauri-apps/api/event";
import type { DownloadStatus, Track } from "~/types/track";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { DEFAULTS, TAURI_EVENTS } from "~/constants";

interface DownloadRequest {
	youtube_id: string
	title: string
	artist: string
	track_id: string
	source_url: string | null
}

interface DownloadResult {
	success: boolean
	track_id: string
	local_path: string | null
	error: string | null
}

interface DownloadProgress {
	track_id: string
	progress: number
	status: "starting" | "downloading" | "completed" | "failed"
}

interface DependencyStatus {
	yt_dlp_installed: boolean
	ffmpeg_installed: boolean
	yt_dlp_version: string | null
	ffmpeg_version: string | null
}

export function useDownloader() {
	const tracksStore = useTracksStore();

	const isDownloading = ref(false);
	const currentDownload = ref<{ trackId: string, progress: number, status: string } | null>(null);
	const error = ref<string | null>(null);
	const progressListeners = ref<Map<string, (progress: DownloadProgress) => void>>(new Map());

	let unlistenProgress: UnlistenFn | null = null;

	async function setupProgressListener() {
		if (unlistenProgress) return;

		unlistenProgress = await listen<DownloadProgress>(TAURI_EVENTS.DOWNLOAD_PROGRESS, (event) => {
			const progress = event.payload;
			currentDownload.value = {
				trackId: progress.track_id,
				progress: progress.progress,
				status: progress.status
			};

			// Map Rust status to frontend DownloadStatus type
			const statusMap: Record<string, DownloadStatus> = {
				starting: "downloading",
				downloading: "downloading",
				completed: "completed",
				failed: "failed"
			};

			// Update store progress
			tracksStore.updateDownloadProgress(
				progress.track_id,
				progress.progress,
				statusMap[progress.status] || "downloading"
			);

			// Call specific listener if registered
			const listener = progressListeners.value.get(progress.track_id);
			if (listener) {
				listener(progress);
			}
		});
	}

	async function checkDependencies(): Promise<DependencyStatus> {
		return await invoke<DependencyStatus>("check_download_dependencies");
	}

	async function getDownloadPath(): Promise<string> {
		// First check store settings
		const savedPath = tracksStore.downloadPath;
		if (savedPath) return savedPath;

		// Fall back to Rust default path
		return await invoke<string>("get_download_path");
	}

	async function downloadTrack(
		track: Track,
		onProgress?: (progress: number) => void
	): Promise<string> {
		if (!track.youtubeId && !track.sourceUrl) {
			throw new Error("No YouTube ID or source URL for this track");
		}

		await setupProgressListener();

		isDownloading.value = true;
		error.value = null;

		// Register progress listener for this track
		if (onProgress) {
			progressListeners.value.set(track.id, (p) => onProgress(p.progress));
		}

		tracksStore.updateDownloadProgress(track.id, 0, "downloading");

		try {
			// Get settings from store
			const downloadPath = tracksStore.downloadPath;
			const format = tracksStore.audioFormat || DEFAULTS.AUDIO_FORMAT;

			const request: DownloadRequest = {
				youtube_id: track.youtubeId || "",
				title: track.title,
				artist: track.artist || "Unknown Artist",
				track_id: track.id,
				source_url: track.sourceUrl || null
			};

			// Quality is always best - audioQuality param is ignored by backend
			const result = await invoke<DownloadResult>("download_track", {
				request,
				downloadPath: downloadPath || null,
				audioFormat: format,
				audioQuality: null,
				normalize: tracksStore.normalizationEnabled || false,
				normalizeTargetLufs: tracksStore.normalizationTargetLufs
			});

			if (!result.success || !result.local_path) {
				throw new Error(result.error || "Download failed");
			}

			tracksStore.updateDownloadProgress(track.id, 100, "completed");

			return result.local_path;
		} catch (e) {
			tracksStore.updateDownloadProgress(track.id, 0, "failed");
			error.value = e instanceof Error ? e.message : "Download failed";
			throw e;
		} finally {
			isDownloading.value = false;
			progressListeners.value.delete(track.id);
		}
	}

	async function downloadTracks(
		tracks: Track[],
		onTrackComplete?: (track: Track, path: string | null, error?: string) => void
	): Promise<Map<string, string>> {
		const results = new Map<string, string>();

		await setupProgressListener();

		for (const track of tracks) {
			if (!track.youtubeId) continue;

			tracksStore.addToDownloadQueue(track.id);
		}

		for (const track of tracks) {
			if (!track.youtubeId) continue;

			try {
				const path = await downloadTrack(track);
				results.set(track.id, path);
				await tracksStore.setDownloaded(track.id, path);
				onTrackComplete?.(track, path);
			} catch (e) {
				const errorMsg = e instanceof Error ? e.message : "Download failed";
				onTrackComplete?.(track, null, errorMsg);
			}

			tracksStore.removeFromDownloadQueue(track.id);
		}

		return results;
	}

	async function checkYtDlpInstalled(): Promise<boolean> {
		const deps = await checkDependencies();
		return deps.yt_dlp_installed;
	}

	async function checkFfmpegInstalled(): Promise<boolean> {
		const deps = await checkDependencies();
		return deps.ffmpeg_installed;
	}

	// Only register cleanup hook when running inside a component context.
	// The pipeline executor calls useDownloader outside components.
	if (getCurrentInstance()) {
		onUnmounted(() => {
			if (unlistenProgress) {
				unlistenProgress();
				unlistenProgress = null;
			}
		});
	}

	return {
		isDownloading,
		currentDownload,
		error,
		downloadTrack,
		downloadTracks,
		getDownloadPath,
		checkDependencies,
		checkYtDlpInstalled,
		checkFfmpegInstalled
	};
}
