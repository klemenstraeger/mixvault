<template>
	<div class="py-6">
		<div class="mb-6">
			<h1 class="text-2xl font-bold mb-2">
				Tasks
			</h1>
			<p class="text-muted">
				Monitor and manage your import pipeline batches.
			</p>
		</div>

		<!-- Review Queue -->
		<div v-if="awaitingReviewItems.length > 0" class="space-y-4 mb-8">
			<h2 class="text-lg font-semibold flex items-center gap-2">
				<UIcon name="lucide:clock" class="size-5 text-warning" />
				Awaiting Review
				<UBadge color="warning" variant="subtle" size="sm">
					{{ awaitingReviewItems.length }}
				</UBadge>
			</h2>
			<TasksReviewQueue
				:items="awaitingReviewItems"
				@approve="handleApproveReview"
				@reject="handleRejectReview"
				@rematch="handleRematch"
				@approve-all="handleApproveAll"
				@reject-all="handleRejectAll"
			/>
		</div>

		<!-- Active Batches -->
		<div v-if="activeBatches.length > 0" class="space-y-4 mb-8">
			<h2 class="text-lg font-semibold flex items-center gap-2">
				<UIcon name="lucide:activity" class="size-5 text-primary" />
				Active
			</h2>
			<TasksBatchJobCard
				v-for="batch in activeBatches"
				:key="batch.id"
				:batch="batch"
				:items="getItems(batch.id)"
				@pause="handlePause"
				@resume="handleResume"
				@retry-failed="handleRetryFailed"
				@retry-item="handleRetryItem"
				@remove-batch="requestRemoveBatch"
				@remove-item="requestRemoveItem"
				@rematch="handleRematch"
				@reorder="handleReorder"
			/>
		</div>

		<!-- Completed Batches -->
		<div v-if="completedBatches.length > 0" class="space-y-4">
			<h2 class="text-lg font-semibold flex items-center gap-2">
				<UIcon name="lucide:check-circle" class="size-5 text-muted" />
				Completed
			</h2>
			<TasksBatchJobCard
				v-for="batch in completedBatches"
				:key="batch.id"
				:batch="batch"
				:items="getItems(batch.id)"
				@retry-failed="handleRetryFailed"
				@retry-item="handleRetryItem"
				@remove-batch="requestRemoveBatch"
				@remove-item="requestRemoveItem"
				@rematch="handleRematch"
				@reorder="handleReorder"
			/>
		</div>

		<!-- Empty State -->
		<EmptyState
			v-if="allBatches.length === 0"
			icon="lucide:list-todo"
			title="No tasks yet"
			description="Import tracks from Spotify to start a pipeline batch."
		>
			<template #actions>
				<UButton to="/import" icon="lucide:download">
					Import Tracks
				</UButton>
			</template>
		</EmptyState>

		<!-- Manual Match Modal -->
		<TasksManualMatchModal
			:open="manualMatchOpen"
			:title="manualMatchItem?.title || ''"
			:artist="manualMatchItem?.artist || ''"
			:duration="manualMatchItem?.duration || 0"
			:current-youtube-id="manualMatchItem?.youtubeId || undefined"
			:current-confidence="manualMatchItem?.matchConfidence || undefined"
			@close="manualMatchOpen = false"
			@select="handleManualMatchSelect"
		/>

		<!-- Confirm removal modal -->
		<ModalConfirm
			v-model="confirmOpen"
			:title="confirmTitle"
			:message="confirmMessage"
			:description="confirmDescription"
			confirm-label="Remove"
			confirm-color="error"
			@confirm="handleConfirmRemove"
		/>
	</div>
</template>

<script lang="ts" setup>
	import type { TaskItem } from "~/types/pipeline";
	import type { YouTubeSearchResult } from "~/types/track";

	const pipelineStore = usePipelineStore();
	const tracksStore = useTracksStore();
	const executor = usePipelineExecutor();

	const activeBatches = computed(() => pipelineStore.activeBatches);
	const completedBatches = computed(() => pipelineStore.completedBatches);
	const allBatches = computed(() => pipelineStore.batchJobs);
	const awaitingReviewItems = computed(() => pipelineStore.getAwaitingReviewItems());

	// Manual match modal state
	const manualMatchOpen = ref(false);
	const manualMatchItem = ref<TaskItem | null>(null);

	// Confirmation modal state
	const confirmOpen = ref(false);
	const confirmTitle = ref("");
	const confirmMessage = ref("");
	const confirmDescription = ref("");
	const pendingAction = ref<(() => Promise<void>) | null>(null);

	function getItems(batchId: string) {
		return pipelineStore.getItemsForBatch(batchId);
	}

	// Refresh progress periodically for active batches
	let refreshInterval: ReturnType<typeof setInterval> | null = null;

	onMounted(() => {
		refreshInterval = setInterval(() => {
			for (const batch of activeBatches.value) {
				pipelineStore.updateBatchJob(batch.id, {
					progress: pipelineStore.computeBatchProgress(batch.id)
				});
			}
		}, 2000);
	});

	onUnmounted(() => {
		if (refreshInterval) {
			clearInterval(refreshInterval);
		}
	});

	async function handlePause(batchId: string) {
		await pipelineStore.pauseBatch(batchId);
	}

	async function handleResume(batchId: string) {
		await pipelineStore.resumeBatch(batchId);
		executor.startBatch(batchId);
	}

	async function handleRetryFailed(batchId: string) {
		await pipelineStore.retryAllFailed(batchId);
		const batch = pipelineStore.getBatchById(batchId);
		if (batch && (batch.status === "completed" || batch.status === "failed")) {
			await pipelineStore.updateBatchJob(batchId, { status: "running", completedAt: null });
			executor.startBatch(batchId);
		}
	}

	async function handleRetryItem(itemId: string) {
		const item = pipelineStore.getTaskItemById(itemId);
		if (!item) return;

		await pipelineStore.retryTaskItem(itemId);

		const batch = pipelineStore.getBatchById(item.batchId);
		if (batch && (batch.status === "completed" || batch.status === "failed")) {
			await pipelineStore.updateBatchJob(item.batchId, { status: "running", completedAt: null });
			executor.startBatch(item.batchId);
		}
	}

	function requestRemoveBatch(batchId: string) {
		const batch = pipelineStore.getBatchById(batchId);
		if (!batch) return;

		confirmTitle.value = "Remove Batch";
		confirmMessage.value = `Remove "${batch.playlistName}" and all its tasks?`;
		confirmDescription.value = batch.status === "running"
			? "This batch is currently running and will be stopped."
			: "";
		pendingAction.value = async () => {
			if (executor.isRunning(batchId)) {
				executor.stopBatch(batchId);
			}
			await pipelineStore.removeBatchJob(batchId);
		};
		confirmOpen.value = true;
	}

	function requestRemoveItem(itemId: string) {
		const item = pipelineStore.getTaskItemById(itemId);
		if (!item) return;

		confirmTitle.value = "Remove Task";
		confirmMessage.value = `Remove "${item.title}" by ${item.artist}?`;
		confirmDescription.value = item.status === "in_progress"
			? "This task is currently running. The batch will be stopped."
			: "";
		pendingAction.value = async () => {
			if (item.status === "in_progress") {
				executor.stopBatch(item.batchId);
			}
			await pipelineStore.removeTaskItem(itemId);
		};
		confirmOpen.value = true;
	}

	async function handleConfirmRemove() {
		if (pendingAction.value) {
			await pendingAction.value();
			pendingAction.value = null;
		}
		confirmOpen.value = false;
	}

	function handleRematch(itemId: string) {
		const item = pipelineStore.getTaskItemById(itemId);
		if (!item) return;
		manualMatchItem.value = item;
		manualMatchOpen.value = true;
	}

	async function handleManualMatchSelect(result: YouTubeSearchResult) {
		if (!manualMatchItem.value) return;

		await pipelineStore.overrideMatch(manualMatchItem.value.id, result);

		// Also update the track in the tracks store
		const trackId = manualMatchItem.value.trackId;
		await tracksStore.setMatch(trackId, result.id, "high", "Manual selection");

		// Resume batch if it's completed/paused
		const batch = pipelineStore.getBatchById(manualMatchItem.value.batchId);
		if (batch && (batch.status === "completed" || batch.status === "failed")) {
			await pipelineStore.updateBatchJob(batch.id, { status: "running", completedAt: null });
			executor.startBatch(batch.id);
		}

		manualMatchOpen.value = false;
		manualMatchItem.value = null;
	}

	async function handleReorder(batchId: string, itemIds: string[]) {
		await pipelineStore.reorderItems(batchId, itemIds);
	}

	async function handleApproveReview(itemId: string) {
		await pipelineStore.updateTaskItem(itemId, {
			status: "pending",
			stage: "downloading"
		});
		// Resume batch if needed
		const item = pipelineStore.getTaskItemById(itemId);
		if (item) {
			const batch = pipelineStore.getBatchById(item.batchId);
			if (batch && batch.status !== "running") {
				await pipelineStore.updateBatchJob(batch.id, { status: "running", completedAt: null });
				executor.startBatch(batch.id);
			}
		}
	}

	async function handleRejectReview(itemId: string) {
		await pipelineStore.updateTaskItem(itemId, {
			status: "skipped",
			completedAt: new Date().toISOString()
		});
	}

	async function handleApproveAll() {
		for (const item of awaitingReviewItems.value) {
			await pipelineStore.updateTaskItem(item.id, {
				status: "pending",
				stage: "downloading"
			});
		}
		// Resume all affected batches
		const batchIds = new Set(awaitingReviewItems.value.map((i) => i.batchId));
		for (const batchId of batchIds) {
			const batch = pipelineStore.getBatchById(batchId);
			if (batch && batch.status !== "running") {
				await pipelineStore.updateBatchJob(batchId, { status: "running", completedAt: null });
				executor.startBatch(batchId);
			}
		}
	}

	async function handleRejectAll() {
		for (const item of awaitingReviewItems.value) {
			await pipelineStore.updateTaskItem(item.id, {
				status: "skipped",
				completedAt: new Date().toISOString()
			});
		}
	}
</script>
