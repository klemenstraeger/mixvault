import type {
	BatchJob,
	BatchProgress,
	PipelineConcurrency,
	PipelineStage,
	StageProgress,
	TaskItem,
	TaskItemStatus
} from "~/types/pipeline";
import { defineStore } from "pinia";
import { PIPELINE } from "~/constants";
import {
	loadPipelineData,
	persistBatchJob,
	persistBatchJobUpdate,
	persistTaskItemBatch,
	persistTaskItemUpdate,
	deleteBatchJob,
	deleteTaskItems
} from "~/plugins/pipeline-persistence.client";

function emptyStageProgress(): StageProgress {
	return { pending: 0, inProgress: 0, completed: 0, failed: 0, skipped: 0 };
}

function emptyBatchProgress(): BatchProgress {
	return {
		total: 0,
		matching: emptyStageProgress(),
		downloading: emptyStageProgress(),
		importing: emptyStageProgress()
	};
}

export const usePipelineStore = defineStore("pipeline", () => {
	const batchJobs = ref<BatchJob[]>([]);
	const taskItems = ref<TaskItem[]>([]);
	const isLoaded = ref(false);

	// Computed
	const activeBatches = computed(() =>
		batchJobs.value.filter((b) => b.status === "running" || b.status === "paused")
	);

	const completedBatches = computed(() =>
		batchJobs.value.filter((b) => b.status === "completed" || b.status === "failed")
	);

	const hasActiveBatch = computed(() => activeBatches.value.length > 0);

	const activeBatchCount = computed(() =>
		batchJobs.value.filter((b) => b.status === "running").length
	);

	// Getters
	function getItemsForBatch(batchId: string): TaskItem[] {
		return taskItems.value.filter((item) => item.batchId === batchId);
	}

	function getItemsByStageAndStatus(
		batchId: string,
		stage: PipelineStage,
		status: TaskItemStatus
	): TaskItem[] {
		return taskItems.value.filter(
			(item) => item.batchId === batchId && item.stage === stage && item.status === status
		);
	}

	function getBatchById(id: string): BatchJob | undefined {
		return batchJobs.value.find((b) => b.id === id);
	}

	function getTaskItemById(id: string): TaskItem | undefined {
		return taskItems.value.find((i) => i.id === id);
	}

	// Actions
	async function loadPipeline(): Promise<void> {
		if (isLoaded.value) return;
		try {
			const data = await loadPipelineData();
			batchJobs.value = data.batchJobs;
			taskItems.value = data.taskItems;
			isLoaded.value = true;
		} catch (e) {
			console.error("Failed to load pipeline data:", e);
		}
	}

	async function createBatchJob(params: {
		playlistId: string
		playlistName: string
		playlistImageUrl: string | null
		items: Array<{
			trackId: string
			spotifyTrackId: string
			title: string
			artist: string
			album: string
			duration: number
			addedAt: string
		}>
		concurrency?: Partial<PipelineConcurrency>
	}): Promise<BatchJob> {
		const batchId = `batch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
		const now = new Date().toISOString();

		const concurrency: PipelineConcurrency = {
			matching: params.concurrency?.matching ?? PIPELINE.DEFAULT_MATCHING_CONCURRENCY,
			downloading: params.concurrency?.downloading ?? PIPELINE.DEFAULT_DOWNLOAD_CONCURRENCY,
			importing: params.concurrency?.importing ?? PIPELINE.DEFAULT_IMPORT_CONCURRENCY
		};

		// Create task items
		const newItems: TaskItem[] = params.items.map((item) => {
			const itemId = `task_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
			return {
				id: itemId,
				batchId,
				trackId: item.trackId,
				spotifyTrackId: item.spotifyTrackId,
				title: item.title,
				artist: item.artist,
				album: item.album,
				duration: item.duration,
				addedAt: item.addedAt,
				stage: "matching" as const,
				status: "pending" as const,
				youtubeId: null,
				matchConfidence: null,
				matchReason: null,
				localPath: null,
				downloadProgress: 0,
				retryCount: 0,
				maxRetries: PIPELINE.MAX_RETRIES,
				lastError: null,
				nextRetryAt: null,
				createdAt: now,
				startedAt: null,
				completedAt: null
			};
		});

		const job: BatchJob = {
			id: batchId,
			status: "pending",
			playlistId: params.playlistId,
			playlistName: params.playlistName,
			playlistImageUrl: params.playlistImageUrl,
			concurrency,
			itemIds: newItems.map((i) => i.id),
			progress: {
				...emptyBatchProgress(),
				total: newItems.length,
				matching: { ...emptyStageProgress(), pending: newItems.length }
			},
			createdAt: now,
			startedAt: null,
			completedAt: null
		};

		// Update local state
		batchJobs.value.unshift(job);
		taskItems.value.push(...newItems);

		// Persist
		await persistBatchJob(job);
		await persistTaskItemBatch(newItems);

		return job;
	}

	async function updateTaskItem(id: string, updates: Partial<TaskItem>): Promise<void> {
		const item = taskItems.value.find((i) => i.id === id);
		if (!item) return;

		Object.assign(item, updates);
		await persistTaskItemUpdate(id, updates);
	}

	async function updateBatchJob(id: string, updates: Partial<BatchJob>): Promise<void> {
		const job = batchJobs.value.find((b) => b.id === id);
		if (!job) return;

		Object.assign(job, updates);
		await persistBatchJobUpdate(id, updates);
	}

	async function pauseBatch(batchId: string): Promise<void> {
		await updateBatchJob(batchId, { status: "paused" });
	}

	async function resumeBatch(batchId: string): Promise<void> {
		await updateBatchJob(batchId, { status: "running" });
	}

	async function retryTaskItem(itemId: string): Promise<void> {
		const item = taskItems.value.find((i) => i.id === itemId);
		if (!item || item.status !== "failed") return;

		await updateTaskItem(itemId, {
			status: "pending",
			lastError: null,
			nextRetryAt: null
		});
	}

	async function retryAllFailed(batchId: string): Promise<void> {
		const failedItems = taskItems.value.filter(
			(i) => i.batchId === batchId && i.status === "failed"
		);
		for (const item of failedItems) {
			await retryTaskItem(item.id);
		}
	}

	async function removeBatchJob(batchId: string): Promise<void> {
		const batch = batchJobs.value.find((b) => b.id === batchId);
		if (!batch) return;

		const itemIds = batch.itemIds;

		// Remove from reactive state
		batchJobs.value = batchJobs.value.filter((b) => b.id !== batchId);
		taskItems.value = taskItems.value.filter((i) => i.batchId !== batchId);

		// Remove from persistence
		await deleteBatchJob(batchId);
		await deleteTaskItems(itemIds);
	}

	async function removeTaskItem(itemId: string): Promise<void> {
		const item = taskItems.value.find((i) => i.id === itemId);
		if (!item) return;

		const batchId = item.batchId;

		// Remove item from reactive state
		taskItems.value = taskItems.value.filter((i) => i.id !== itemId);

		// Update parent batch's itemIds
		const batch = batchJobs.value.find((b) => b.id === batchId);
		if (batch) {
			batch.itemIds = batch.itemIds.filter((id) => id !== itemId);

			if (batch.itemIds.length === 0) {
				// Auto-remove empty batch
				batchJobs.value = batchJobs.value.filter((b) => b.id !== batchId);
				await deleteBatchJob(batchId);
			} else {
				// Recompute progress
				batch.progress = computeBatchProgress(batchId);
				await persistBatchJobUpdate(batchId, {
					itemIds: batch.itemIds,
					progress: batch.progress
				});
			}
		}

		// Remove item from persistence
		await deleteTaskItems([itemId]);
	}

	function computeBatchProgress(batchId: string): BatchProgress {
		const items = getItemsForBatch(batchId);
		const stageOrder: PipelineStage[] = ["matching", "downloading", "importing"];
		const progress: BatchProgress = {
			total: items.length,
			matching: emptyStageProgress(),
			downloading: emptyStageProgress(),
			importing: emptyStageProgress()
		};

		for (const item of items) {
			const currentStageIndex = stageOrder.indexOf(item.stage);

			// Items that advanced past earlier stages count as completed there
			for (let i = 0; i < currentStageIndex; i++) {
				progress[stageOrder[i]].completed++;
			}

			// Count current stage status
			const stageProgress = progress[item.stage];
			switch (item.status) {
				case "pending":
					stageProgress.pending++;
					break;
				case "in_progress":
				case "retrying":
					stageProgress.inProgress++;
					break;
				case "completed":
					stageProgress.completed++;
					break;
				case "failed":
					stageProgress.failed++;
					break;
				case "skipped":
					stageProgress.skipped++;
					break;
			}
		}

		return progress;
	}

	return {
		// State
		batchJobs,
		taskItems,
		isLoaded,
		// Computed
		activeBatches,
		completedBatches,
		hasActiveBatch,
		activeBatchCount,
		// Getters
		getItemsForBatch,
		getItemsByStageAndStatus,
		getBatchById,
		getTaskItemById,
		// Actions
		loadPipeline,
		createBatchJob,
		updateTaskItem,
		updateBatchJob,
		pauseBatch,
		resumeBatch,
		retryTaskItem,
		retryAllFailed,
		removeBatchJob,
		removeTaskItem,
		computeBatchProgress
	};
});
