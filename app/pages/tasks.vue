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
	</div>
</template>

<script lang="ts" setup>
	const pipelineStore = usePipelineStore();
	const executor = usePipelineExecutor();

	const activeBatches = computed(() => pipelineStore.activeBatches);
	const completedBatches = computed(() => pipelineStore.completedBatches);
	const allBatches = computed(() => pipelineStore.batchJobs);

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
</script>
