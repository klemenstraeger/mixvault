export function usePipelineInit() {
	const pipelineStore = usePipelineStore();
	const executor = usePipelineExecutor();

	async function initialize(): Promise<void> {
		await pipelineStore.loadPipeline();

		// Find batches that were running when the app was closed
		const interruptedBatches = pipelineStore.batchJobs.filter(
			(b) => b.status === "running"
		);

		for (const batch of interruptedBatches) {
			// Reset any in_progress items back to pending so they get re-processed
			const items = pipelineStore.getItemsForBatch(batch.id);
			for (const item of items) {
				if (item.status === "in_progress") {
					await pipelineStore.updateTaskItem(item.id, { status: "pending" });
				}
			}

			// Resume the batch
			executor.startBatch(batch.id);
		}
	}

	return {
		initialize
	};
}
