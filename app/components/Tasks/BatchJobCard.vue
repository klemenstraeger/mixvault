<template>
	<UCard>
		<template #header>
			<div class="flex items-center justify-between">
				<div class="flex items-center gap-3 min-w-0">
					<img
						v-if="batch.playlistImageUrl"
						:src="batch.playlistImageUrl"
						class="size-10 rounded object-cover shrink-0"
					>
					<div v-else class="size-10 rounded bg-muted flex items-center justify-center shrink-0">
						<UIcon name="lucide:music" class="size-5 text-muted" />
					</div>
					<div class="min-w-0">
						<div class="font-semibold truncate">
							{{ batch.playlistName }}
						</div>
						<div class="text-xs text-muted">
							{{ batch.progress.total }} tracks &middot;
							{{ formatDate(batch.createdAt) }}
						</div>
					</div>
				</div>
				<UBadge :color="statusColor" variant="subtle">
					{{ batch.status }}
				</UBadge>
			</div>
		</template>

		<!-- Overall progress -->
		<div class="space-y-3">
			<div class="flex items-center justify-between text-sm">
				<span class="text-muted">Overall Progress</span>
				<span class="font-medium">{{ overallCompleted }} / {{ batch.progress.total }}</span>
			</div>
			<UProgress :value="overallPercent" />

			<!-- Per-stage progress -->
			<div class="space-y-2 pt-2">
				<TasksStageProgress
					stage="matching"
					:progress="batch.progress.matching"
					:total="batch.progress.total"
				/>
				<TasksStageProgress
					stage="downloading"
					:progress="batch.progress.downloading"
					:total="batch.progress.total"
				/>
				<TasksStageProgress
					stage="importing"
					:progress="batch.progress.importing"
					:total="batch.progress.total"
				/>
			</div>

			<!-- Controls -->
			<div class="flex items-center gap-2 pt-2">
				<UButton
					v-if="batch.status === 'running'"
					variant="outline"
					size="sm"
					icon="lucide:pause"
					@click="$emit('pause', batch.id)"
				>
					Pause
				</UButton>
				<UButton
					v-if="batch.status === 'paused'"
					variant="outline"
					size="sm"
					icon="lucide:play"
					@click="$emit('resume', batch.id)"
				>
					Resume
				</UButton>
				<UButton
					v-if="failedCount > 0"
					variant="outline"
					size="sm"
					icon="lucide:refresh-cw"
					@click="$emit('retryFailed', batch.id)"
				>
					Retry Failed ({{ failedCount }})
				</UButton>
				<UButton
					variant="ghost"
					size="sm"
					:icon="expanded ? 'lucide:chevron-up' : 'lucide:chevron-down'"
					@click="expanded = !expanded"
				>
					{{ expanded ? 'Hide' : 'Show' }} Tracks
				</UButton>
				<div class="flex-1" />
				<UButton
					variant="ghost"
					size="sm"
					color="error"
					icon="lucide:trash-2"
					@click="$emit('removeBatch', batch.id)"
				>
					Remove
				</UButton>
			</div>

			<!-- Expanded track list -->
			<div v-if="expanded" class="space-y-2 pt-2 max-h-[400px] overflow-y-auto">
				<div
					v-for="(item, index) in batchItems"
					:key="item.id"
					:draggable="item.status === 'pending'"
					:class="draggedItemIndex === index ? 'opacity-30' : ''"
					@dragstart="item.status === 'pending' && onItemDragStart(index, $event)"
					@dragover.prevent
					@drop="onItemDrop(index)"
					@dragend="draggedItemIndex = null"
				>
					<TasksTaskItemRow
						:item="item"
						:draggable="item.status === 'pending'"
						@retry="$emit('retryItem', $event)"
						@remove="$emit('removeItem', $event)"
						@rematch="$emit('rematch', $event)"
					/>
				</div>
			</div>
		</div>
	</UCard>
</template>

<script lang="ts" setup>
	import type { BatchJob, TaskItem } from "~/types/pipeline";

	const props = defineProps<{
		batch: BatchJob
		items: TaskItem[]
	}>();

	const emit = defineEmits<{
		pause: [batchId: string]
		resume: [batchId: string]
		retryFailed: [batchId: string]
		retryItem: [itemId: string]
		removeBatch: [batchId: string]
		removeItem: [itemId: string]
		rematch: [itemId: string]
		reorder: [batchId: string, itemIds: string[]]
	}>();

	const expanded = ref(false);
	const draggedItemIndex = ref<number | null>(null);

	function onItemDragStart(index: number, e: DragEvent) {
		draggedItemIndex.value = index;
		if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
	}

	function onItemDrop(targetIndex: number) {
		if (draggedItemIndex.value === null || draggedItemIndex.value === targetIndex) return;
		const items = batchItems.value;
		// Only allow reorder among pending items
		if (items[draggedItemIndex.value]?.status !== "pending") return;

		const ids = items.map((i) => i.id);
		const [moved] = ids.splice(draggedItemIndex.value, 1);
		if (moved !== undefined) ids.splice(targetIndex, 0, moved);
		emit("reorder", props.batch.id, ids);
		draggedItemIndex.value = null;
	}

	const failedCount = computed(() =>
		props.items.filter((i) => i.status === "failed").length
	);

	const batchItems = computed(() =>
		[...props.items].sort((a, b) => {
			const stageOrder = { matching: 0, downloading: 1, importing: 2 };
			const statusOrder = { in_progress: 0, awaiting_review: 1, retrying: 2, pending: 3, failed: 4, completed: 5, skipped: 6 };
			const stageDiff = stageOrder[a.stage] - stageOrder[b.stage];
			if (stageDiff !== 0) return stageDiff;
			return (statusOrder[a.status] ?? 6) - (statusOrder[b.status] ?? 6);
		})
	);

	const overallCompleted = computed(() => {
		const p = props.batch.progress;
		return p.importing.completed + p.importing.skipped
			+ p.matching.skipped
			+ p.downloading.skipped;
	});

	const overallPercent = computed(() => {
		if (props.batch.progress.total === 0) return 0;
		const done = overallCompleted.value + failedCount.value;
		return Math.round((done / props.batch.progress.total) * 100);
	});

	const statusColor = computed(() => {
		switch (props.batch.status) {
		case "running": return "info";
		case "paused": return "warning";
		case "completed": return "success";
		case "failed": return "error";
		default: return "neutral";
		}
	});

	function formatDate(isoDate: string): string {
		return new Date(isoDate).toLocaleString(undefined, {
			month: "short",
			day: "numeric",
			hour: "2-digit",
			minute: "2-digit"
		});
	}
</script>
