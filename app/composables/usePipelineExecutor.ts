import type { PipelineConcurrency, TaskItem } from "~/types/pipeline";
import { PIPELINE, TIMING } from "~/constants";

// Module-level singleton state — survives page navigation
const runningBatches = new Map<string, { abort: AbortController }>();
let retryInterval: ReturnType<typeof setInterval> | null = null;

export function usePipelineExecutor() {
	const pipelineStore = usePipelineStore();
	const tracksStore = useTracksStore();
	const youtube = useYouTube();
	const matcher = useAIMatcher();
	const downloader = useDownloader();
	const rekordbox = useRekordbox();
	const spectrogram = useSpectrogram();
	const notify = useNotifications();

	function isRunning(batchId: string): boolean {
		return runningBatches.has(batchId);
	}

	async function startBatch(batchId: string): Promise<void> {
		const batch = pipelineStore.getBatchById(batchId);
		if (!batch) return;
		if (runningBatches.has(batchId)) return;

		const abort = new AbortController();
		runningBatches.set(batchId, { abort });

		await pipelineStore.updateBatchJob(batchId, {
			status: "running",
			startedAt: batch.startedAt || new Date().toISOString()
		});

		startRetryScheduler();

		// Run all three stage processors concurrently
		try {
			await Promise.all([
				processStage(batchId, "matching", batch.concurrency, abort.signal),
				processStage(batchId, "downloading", batch.concurrency, abort.signal),
				processStage(batchId, "importing", batch.concurrency, abort.signal)
			]);
		} catch (e) {
			if (!(e instanceof DOMException && e.name === "AbortError")) {
				console.error(`Batch ${batchId} error:`, e);
			}
		}

		runningBatches.delete(batchId);

		// Determine final status
		const items = pipelineStore.getItemsForBatch(batchId);
		const hasFailed = items.some((i) => i.status === "failed");
		const allDone = items.every((i) =>
			i.status === "completed" || i.status === "failed" || i.status === "skipped"
		);

		if (allDone) {
			const finalStatus = hasFailed ? "failed" : "completed";
			await pipelineStore.updateBatchJob(batchId, {
				status: finalStatus,
				completedAt: new Date().toISOString(),
				progress: pipelineStore.computeBatchProgress(batchId)
			});

			if (hasFailed) {
				const failedCount = items.filter((i) => i.status === "failed").length;
				notify.warning(`Batch completed with ${failedCount} failed item${failedCount > 1 ? "s" : ""}`, {
					title: batch.playlistName
				});
			} else {
				notify.success(`All ${items.length} tracks imported successfully`, {
					title: batch.playlistName
				});
			}
		}

		stopRetrySchedulerIfIdle();
	}

	function stopBatch(batchId: string): void {
		const entry = runningBatches.get(batchId);
		if (entry) {
			entry.abort.abort();
			runningBatches.delete(batchId);
		}
		stopRetrySchedulerIfIdle();
	}

	async function processStage(
		batchId: string,
		stage: "matching" | "downloading" | "importing",
		concurrency: PipelineConcurrency,
		signal: AbortSignal
	): Promise<void> {
		const maxConcurrent = concurrency[stage];

		while (true) {
			if (signal.aborted) return;

			const batch = pipelineStore.getBatchById(batchId);
			if (!batch || batch.status === "paused") {
				// Wait and re-check when paused
				await sleep(1000);
				continue;
			}

			// Find pending items for this stage
			const pending = pipelineStore.getItemsByStageAndStatus(batchId, stage, "pending");
			const inProgress = pipelineStore.getItemsByStageAndStatus(batchId, stage, "in_progress");

			if (pending.length === 0 && inProgress.length === 0) {
				// Check if there are items still flowing from a previous stage
				if (stage === "downloading") {
					const matchingActive = pipelineStore.getItemsByStageAndStatus(batchId, "matching", "pending").length
						+ pipelineStore.getItemsByStageAndStatus(batchId, "matching", "in_progress").length;
					if (matchingActive > 0) {
						await sleep(500);
						continue;
					}
				} else if (stage === "importing") {
					const priorActive = pipelineStore.getItemsByStageAndStatus(batchId, "matching", "pending").length
						+ pipelineStore.getItemsByStageAndStatus(batchId, "matching", "in_progress").length
						+ pipelineStore.getItemsByStageAndStatus(batchId, "downloading", "pending").length
						+ pipelineStore.getItemsByStageAndStatus(batchId, "downloading", "in_progress").length;
					if (priorActive > 0) {
						await sleep(500);
						continue;
					}
				}
				// No more work for this stage
				return;
			}

			// Respect concurrency limit
			const availableSlots = maxConcurrent - inProgress.length;
			if (availableSlots <= 0) {
				await sleep(200);
				continue;
			}

			const itemsToProcess = pending.slice(0, availableSlots);

			// Process items concurrently within available slots
			await Promise.all(
				itemsToProcess.map((item) => processItem(batchId, item, stage, signal))
			);

			// Update batch progress
			await pipelineStore.updateBatchJob(batchId, {
				progress: pipelineStore.computeBatchProgress(batchId)
			});
		}
	}

	async function processItem(
		batchId: string,
		item: TaskItem,
		stage: "matching" | "downloading" | "importing",
		signal: AbortSignal
	): Promise<void> {
		if (signal.aborted) return;

		await pipelineStore.updateTaskItem(item.id, {
			status: "in_progress",
			startedAt: item.startedAt || new Date().toISOString()
		});

		try {
			switch (stage) {
				case "matching":
					await processMatching(item);
					break;
				case "downloading":
					await processDownloading(item);
					break;
				case "importing":
					await processImporting(item);
					break;
			}
		} catch (e) {
			const errorMsg = e instanceof Error ? e.message : "Unknown error";
			await handleItemFailure(item, errorMsg);
		}
	}

	async function processMatching(item: TaskItem): Promise<void> {
		// Rate limit
		await sleep(TIMING.MATCH_DELAY);

		// Search YouTube
		const youtubeResults = await youtube.searchTrack(item.title, item.artist);

		// Match using AI
		const matchResult = await matcher.matchTrack(
			{
				id: item.spotifyTrackId,
				title: item.title,
				artist: item.artist,
				album: item.album,
				duration: item.duration,
				addedAt: item.addedAt,
				previewUrl: null,
				albumArt: null
			},
			youtubeResults
		);

		if (matchResult.match === 0 || !youtubeResults[matchResult.match - 1]) {
			// No match found — skip download/import stages
			await pipelineStore.updateTaskItem(item.id, {
				status: "skipped",
				matchConfidence: matchResult.confidence,
				matchReason: matchResult.reason || "No suitable match found",
				completedAt: new Date().toISOString()
			});
			return;
		}

		const youtubeResult = youtubeResults[matchResult.match - 1]!;

		// Update task item and advance to downloading stage
		await pipelineStore.updateTaskItem(item.id, {
			status: "pending",
			stage: "downloading",
			youtubeId: youtubeResult.id,
			matchConfidence: matchResult.confidence,
			matchReason: matchResult.reason
		});

		// Also update the track in the tracks store
		const trackId = item.trackId;
		const existingTrack = tracksStore.tracks.find((t) => t.id === trackId);
		if (existingTrack) {
			await tracksStore.setMatch(trackId, youtubeResult.id, matchResult.confidence, matchResult.reason);
		}
	}

	async function processDownloading(item: TaskItem): Promise<void> {
		if (!item.youtubeId) {
			await pipelineStore.updateTaskItem(item.id, {
				status: "failed",
				lastError: "No YouTube ID for download"
			});
			return;
		}

		// Build a minimal Track object for the downloader
		const trackForDownload = {
			id: item.trackId,
			spotifyId: item.spotifyTrackId,
			rekordboxId: null,
			title: item.title,
			artist: item.artist,
			album: item.album,
			duration: item.duration,
			bpm: null,
			key: null,
			genre: null,
			youtubeId: item.youtubeId,
			localPath: null,
			status: "matched" as const,
			matchConfidence: item.matchConfidence,
			matchReason: item.matchReason,
			addedToSpotifyAt: item.addedAt,
			matchedAt: new Date().toISOString(),
			downloadedAt: null,
			importedAt: null,
			createdAt: item.createdAt
		};

		const localPath = await downloader.downloadTrack(
			trackForDownload,
			(progress) => {
				// Update download progress (fire-and-forget)
				pipelineStore.updateTaskItem(item.id, { downloadProgress: progress });
			}
		);

		// Update tracks store
		await tracksStore.setDownloaded(item.trackId, localPath);

		// Quality check if enabled
		if (tracksStore.qualityCheckEnabled) {
			try {
				const result = await spectrogram.quickCheck(localPath);
				if (!result.quality_ok) {
					await pipelineStore.updateTaskItem(item.id, {
						status: "failed",
						lastError: `Quality check failed: ${result.quality_message}`,
						localPath,
						downloadProgress: 100
					});
					return;
				}
			} catch (e) {
				// Quality check failure is non-fatal — continue with import
				console.warn("Quality check error (continuing):", e);
			}
		}

		// Advance to importing stage
		await pipelineStore.updateTaskItem(item.id, {
			status: "pending",
			stage: "importing",
			localPath,
			downloadProgress: 100
		});
	}

	async function processImporting(item: TaskItem): Promise<void> {
		if (!item.localPath) {
			await pipelineStore.updateTaskItem(item.id, {
				status: "failed",
				lastError: "No local file path for import"
			});
			return;
		}

		const track = tracksStore.tracks.find((t) => t.id === item.trackId);
		if (!track) {
			await pipelineStore.updateTaskItem(item.id, {
				status: "failed",
				lastError: "Track not found in store"
			});
			return;
		}

		await rekordbox.importToRekordbox([track]);
		await tracksStore.updateTrack(item.trackId, {
			status: "imported",
			importedAt: new Date().toISOString()
		});

		await pipelineStore.updateTaskItem(item.id, {
			status: "completed",
			completedAt: new Date().toISOString()
		});
	}

	async function handleItemFailure(item: TaskItem, errorMsg: string): Promise<void> {
		const newRetryCount = item.retryCount + 1;
		if (newRetryCount < item.maxRetries) {
			const delay = PIPELINE.RETRY_BASE_DELAY_MS * 2 ** item.retryCount;
			const nextRetryAt = new Date(Date.now() + delay).toISOString();

			await pipelineStore.updateTaskItem(item.id, {
				status: "retrying",
				retryCount: newRetryCount,
				lastError: errorMsg,
				nextRetryAt
			});
		} else {
			await pipelineStore.updateTaskItem(item.id, {
				status: "failed",
				retryCount: newRetryCount,
				lastError: errorMsg,
				nextRetryAt: null
			});
		}
	}

	function startRetryScheduler(): void {
		if (retryInterval) return;

		retryInterval = setInterval(() => {
			const now = Date.now();
			const retryingItems = pipelineStore.taskItems.filter(
				(i) => i.status === "retrying" && i.nextRetryAt && new Date(i.nextRetryAt).getTime() <= now
			);

			for (const item of retryingItems) {
				pipelineStore.updateTaskItem(item.id, {
					status: "pending",
					nextRetryAt: null
				});
			}
		}, PIPELINE.RETRY_CHECK_INTERVAL_MS);
	}

	function stopRetrySchedulerIfIdle(): void {
		if (runningBatches.size === 0 && retryInterval) {
			clearInterval(retryInterval);
			retryInterval = null;
		}
	}

	function sleep(ms: number): Promise<void> {
		return new Promise((resolve) => setTimeout(resolve, ms));
	}

	return {
		startBatch,
		stopBatch,
		isRunning
	};
}
