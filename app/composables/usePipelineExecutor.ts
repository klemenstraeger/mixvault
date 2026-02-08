import type { PipelineConcurrency, TaskItem } from "~/types/pipeline";
import { invoke } from "@tauri-apps/api/core";
import { PIPELINE, TIMING } from "~/constants";
import { SETTINGS_KEYS } from "~/types/track";

interface AudioAnalysis {
	bpm: number | null
	key: string | null
	key_numerical: string | null
	bpm_confidence: number | null
	key_confidence: number | null
	energy: string | null
	energy_db: number | null
}

// Module-level singleton state — survives page navigation
const runningBatches = new Map<string, { abort: AbortController }>();
const artistGenreCache = new Map<string, string[]>();
let retryInterval: ReturnType<typeof setInterval> | null = null;

export function usePipelineExecutor() {
	const pipelineStore = usePipelineStore();
	const tracksStore = useTracksStore();
	const activityStore = useActivityStore();
	const duplicateDetection = useDuplicateDetection();
	const youtube = useYouTube();
	const matcher = useAIMatcher();
	const downloader = useDownloader();
	const rekordbox = useRekordbox();
	const spectrogram = useSpectrogram();
	const spotify = useSpotify();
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

		activityStore.addEntry("batch_started", `Batch "${batch.playlistName}" started`, {
			detail: `${batch.itemIds.length} tracks`,
			batchId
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
		const hasAwaiting = items.some((i) => i.status === "awaiting_review");
		const allDone = items.every((i) =>
			i.status === "completed" || i.status === "failed" || i.status === "skipped" || i.status === "awaiting_review"
		);

		if (allDone && !hasAwaiting) {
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
				activityStore.addEntry("batch_failed", `Batch "${batch.playlistName}" completed with errors`, {
					detail: `${failedCount} failed out of ${items.length} tracks`,
					batchId
				});
			} else {
				notify.success(`All ${items.length} tracks imported successfully`, {
					title: batch.playlistName
				});
				activityStore.addEntry("batch_completed", `Batch "${batch.playlistName}" completed`, {
					detail: `${items.length} tracks imported`,
					batchId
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
						+ pipelineStore.getItemsByStageAndStatus(batchId, "matching", "in_progress").length
						+ pipelineStore.getItemsByStageAndStatus(batchId, "matching", "awaiting_review").length;
					if (matchingActive > 0) {
						await sleep(500);
						continue;
					}
				} else if (stage === "importing") {
					const priorActive = pipelineStore.getItemsByStageAndStatus(batchId, "matching", "pending").length
						+ pipelineStore.getItemsByStageAndStatus(batchId, "matching", "in_progress").length
						+ pipelineStore.getItemsByStageAndStatus(batchId, "matching", "awaiting_review").length
						+ pipelineStore.getItemsByStageAndStatus(batchId, "downloading", "pending").length
						+ pipelineStore.getItemsByStageAndStatus(batchId, "downloading", "in_progress").length;
					// For local-only batches, skip upstream check entirely
					const allItems = pipelineStore.getItemsForBatch(batchId);
					const allLocalImport = allItems.every((i) => i.sourceType === "local");
					if (priorActive > 0 && !allLocalImport) {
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
		// Check for duplicates before searching YouTube
		const dupResult = duplicateDetection.checkDuplicate(item.title, item.artist, item.spotifyTrackId);
		if (dupResult.isDuplicate && dupResult.existingTrack && dupResult.existingTrack.id !== item.trackId) {
			await pipelineStore.updateTaskItem(item.id, {
				status: "skipped",
				matchReason: `Duplicate of "${dupResult.existingTrack.title}"`,
				completedAt: new Date().toISOString()
			});
			return;
		}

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
				albumArt: null,
				artistId: item.spotifyArtistId || null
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

		// Check review threshold setting
		const threshold = await tracksStore.getSetting(SETTINGS_KEYS.AUTO_APPROVE_THRESHOLD) || "high";
		const shouldReview = needsReview(matchResult.confidence, threshold);

		if (shouldReview) {
			await pipelineStore.updateTaskItem(item.id, {
				status: "awaiting_review",
				youtubeId: youtubeResult.id,
				matchConfidence: matchResult.confidence,
				matchReason: matchResult.reason
			});

			// Still update the track in the tracks store with the match info
			const trackId = item.trackId;
			const existingTrack = tracksStore.tracks.find((t) => t.id === trackId);
			if (existingTrack) {
				await tracksStore.setMatch(trackId, youtubeResult.id, matchResult.confidence, matchResult.reason);
			}
			return;
		}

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

		activityStore.addEntry("track_matched", `Matched "${item.title}" by ${item.artist}`, {
			detail: `Confidence: ${matchResult.confidence}`,
			trackId: item.trackId,
			batchId: item.batchId
		});

		// Fetch genre from Spotify artist data
		if (item.spotifyArtistId) {
			try {
				let genres = artistGenreCache.get(item.spotifyArtistId);
				if (!genres) {
					genres = await spotify.getArtistGenres(item.spotifyArtistId);
					artistGenreCache.set(item.spotifyArtistId, genres);
				}
				if (genres.length > 0) {
					await tracksStore.updateTrack(item.trackId, { genre: genres.slice(0, 3).join(", ") });
				}
			} catch (e) {
				console.warn("Genre fetch error (continuing):", e);
			}
		}
	}

	function needsReview(confidence: "high" | "medium" | "low", threshold: string): boolean {
		if (threshold === "all") return false;
		if (threshold === "high_medium") return confidence === "low";
		// Default "high" threshold: only high auto-advances
		return confidence !== "high";
	}

	async function processDownloading(item: TaskItem): Promise<void> {
		if (!item.youtubeId && !item.sourceUrl) {
			await pipelineStore.updateTaskItem(item.id, {
				status: "failed",
				lastError: "No YouTube ID or source URL for download"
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
			energy: null,
			rating: null,
			tags: null,
			youtubeId: item.youtubeId,
			localPath: null,
			status: "matched" as const,
			matchConfidence: item.matchConfidence,
			matchReason: item.matchReason,
			sourceType: item.sourceType === "url" ? (detectSourceType(item.sourceUrl || "") as any) : undefined,
			sourceUrl: item.sourceUrl || null,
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

		// Analyze BPM, key, and energy (non-fatal — failures just skip analysis)
		try {
			const analysis = await invoke<AudioAnalysis>("analyze_track", { path: localPath });
			if (analysis.bpm || analysis.key || analysis.energy) {
				const key = tracksStore.keyNotation === "numerical"
					? analysis.key_numerical
					: analysis.key;
				await tracksStore.updateTrack(item.trackId, {
					bpm: analysis.bpm,
					key,
					energy: (analysis.energy as import("~/types/track").EnergyLevel) || null
				});
			}
		} catch (e) {
			console.warn("Audio analysis error (continuing):", e);
		}

		activityStore.addEntry("track_downloaded", `Downloaded "${item.title}" by ${item.artist}`, {
			trackId: item.trackId,
			batchId: item.batchId
		});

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

		// For local file imports, run audio analysis before Rekordbox import
		if (item.sourceType === "local") {
			try {
				const analysis = await invoke<AudioAnalysis>("analyze_track", { path: item.localPath });
				if (analysis.bpm || analysis.key || analysis.energy) {
					const key = tracksStore.keyNotation === "numerical"
						? analysis.key_numerical
						: analysis.key;
					await tracksStore.updateTrack(item.trackId, {
						bpm: analysis.bpm,
						key,
						energy: (analysis.energy as import("~/types/track").EnergyLevel) || null
					});
				}
			} catch (e) {
				console.warn("Audio analysis error for local file (continuing):", e);
			}
		}

		const importResult = await rekordbox.importToRekordbox([track]);

		// Store assigned Rekordbox ID from import result
		const importedInfo = importResult.imported_tracks?.find((t) => t.local_path === track.localPath);
		const rekordboxId = importedInfo?.rekordbox_id || track.rekordboxId;

		await tracksStore.updateTrack(item.trackId, {
			status: "imported",
			importedAt: new Date().toISOString(),
			...(rekordboxId ? { rekordboxId } : {})
		});

		// Add to target Rekordbox playlist if configured
		if (rekordboxId) {
			const batch = pipelineStore.getBatchById(item.batchId);
			if (batch) {
				let playlistId = batch.targetPlaylistId;

				// Create playlist if needed (first track triggers creation)
				if (!playlistId && batch.targetPlaylistName) {
					try {
						const newPlaylist = await rekordbox.createPlaylist(batch.targetPlaylistName);
						playlistId = newPlaylist.id;
						// Store the created playlist ID on the batch so subsequent tracks reuse it
						await pipelineStore.updateBatchJob(batch.id, { targetPlaylistId: playlistId });
					} catch (e) {
						console.warn("Failed to create target playlist:", e);
					}
				}

				if (playlistId) {
					try {
						await rekordbox.addToPlaylist(playlistId, [rekordboxId]);
					} catch (e) {
						console.warn("Failed to add track to playlist:", e);
					}
				}
			}
		}

		await pipelineStore.updateTaskItem(item.id, {
			status: "completed",
			completedAt: new Date().toISOString()
		});

		activityStore.addEntry("track_imported", `Imported "${item.title}" by ${item.artist}`, {
			trackId: item.trackId,
			batchId: item.batchId
		});
	}

	function detectSourceType(url: string): "youtube" | "soundcloud" | "bandcamp" | "url" {
		if (/youtube\.com|youtu\.be|music\.youtube\.com/i.test(url)) return "youtube";
		if (/soundcloud\.com/i.test(url)) return "soundcloud";
		if (/\.bandcamp\.com/i.test(url)) return "bandcamp";
		return "url";
	}

	async function handleItemFailure(item: TaskItem, errorMsg: string): Promise<void> {
		const newRetryCount = item.retryCount + 1;
		if (newRetryCount >= item.maxRetries) {
			activityStore.addEntry("track_failed", `Failed "${item.title}" by ${item.artist}`, {
				detail: errorMsg,
				trackId: item.trackId,
				batchId: item.batchId
			});
		}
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
