import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { UnlistenFn } from "@tauri-apps/api/event";

interface FileMetadata {
	title: string
	artist: string
	album: string
	duration: number
	path: string
}

// Module-level singleton state — survives page navigation
const isWatching = ref(false);
const fileQueue = ref<string[]>([]);
let processTimer: ReturnType<typeof setTimeout> | null = null;
let unlisten: UnlistenFn | null = null;

const DEBOUNCE_MS = 3000;

export function useWatchFolder() {
	const tracksStore = useTracksStore();
	const pipelineStore = usePipelineStore();
	const activityStore = useActivityStore();
	const executor = usePipelineExecutor();
	const duplicates = useDuplicateDetection();
	const notify = useNotifications();

	async function startWatching(path: string): Promise<void> {
		if (isWatching.value) return;
		if (!path) {
			notify.warning("No watch folder path configured");
			return;
		}

		try {
			await invoke("start_folder_watch", { path });

			// Listen for file-detected events
			unlisten = await listen<{ path: string }>("file-detected", (event) => {
				fileQueue.value.push(event.payload.path);

				// Debounce processing
				if (processTimer) clearTimeout(processTimer);
				processTimer = setTimeout(() => processQueue(), DEBOUNCE_MS);
			});

			isWatching.value = true;
			notify.info(`Watching folder: ${path}`);
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e);
			notify.error(`Failed to start watching: ${msg}`);
		}
	}

	async function stopWatching(): Promise<void> {
		if (!isWatching.value) return;

		try {
			await invoke("stop_folder_watch");
		} catch (e) {
			console.warn("Error stopping watcher:", e);
		}

		if (unlisten) {
			unlisten();
			unlisten = null;
		}

		if (processTimer) {
			clearTimeout(processTimer);
			processTimer = null;
		}

		fileQueue.value = [];
		isWatching.value = false;
	}

	async function processQueue(): Promise<void> {
		const paths = [...fileQueue.value];
		fileQueue.value = [];

		if (paths.length === 0) return;

		const items: Array<{
			trackId: string
			title: string
			artist: string
			album: string
			duration: number
			localPath: string
		}> = [];

		let skippedCount = 0;

		for (const filePath of paths) {
			try {
				// Extract metadata using existing Rust command
				const meta = await invoke<FileMetadata>("extract_metadata", { path: filePath });

				// Check for duplicates
				const dup = duplicates.checkDuplicate(meta.title, meta.artist || "");
				if (dup.isDuplicate) {
					skippedCount++;
					continue;
				}

				const trackId = `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

				// Create track record
				await tracksStore.addTrack({
					id: trackId,
					spotifyId: null,
					rekordboxId: null,
					title: meta.title,
					artist: meta.artist || null,
					album: meta.album || null,
					duration: meta.duration,
					bpm: null,
					key: null,
					genre: null,
					energy: null,
					rating: null,
					tags: null,
					youtubeId: null,
					localPath: filePath,
					status: "downloaded",
					matchConfidence: null,
					matchReason: null,
					sourceType: null,
					sourceUrl: null,
					addedToSpotifyAt: null,
					matchedAt: null,
					downloadedAt: new Date().toISOString(),
					importedAt: null
				});

				items.push({
					trackId,
					title: meta.title,
					artist: meta.artist || "",
					album: meta.album || "",
					duration: meta.duration,
					localPath: filePath
				});
			} catch (e) {
				console.warn(`Failed to process watched file ${filePath}:`, e);
			}
		}

		if (items.length > 0) {
			const batch = await pipelineStore.createLocalBatchJob({ items });
			executor.startBatch(batch.id);

			activityStore.addEntry("watch_folder_import", `Watch folder imported ${items.length} file${items.length > 1 ? "s" : ""}`, {
				batchId: batch.id
			});
		}

		const importedCount = items.length;
		if (importedCount > 0 || skippedCount > 0) {
			const parts = [];
			if (importedCount > 0) parts.push(`imported ${importedCount} file${importedCount > 1 ? "s" : ""}`);
			if (skippedCount > 0) parts.push(`${skippedCount} skipped (duplicate${skippedCount > 1 ? "s" : ""})`);
			notify.info(parts.join(", "), { title: "Watch folder" });
		}
	}

	return {
		isWatching: readonly(isWatching),
		startWatching,
		stopWatching
	};
}
