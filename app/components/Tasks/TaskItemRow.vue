<template>
	<div
		class="flex items-center gap-3 p-3 rounded-lg border border-muted"
		:class="{ 'opacity-60': item.status === 'skipped' }"
	>
		<!-- Drag handle for pending items -->
		<UIcon
			v-if="draggable"
			name="lucide:grip-vertical"
			class="size-4 text-muted cursor-grab shrink-0"
		/>

		<!-- Status icon -->
		<div class="shrink-0">
			<UIcon
				v-if="item.status === 'completed'"
				name="lucide:check-circle"
				class="size-5 text-success"
			/>
			<UIcon
				v-else-if="item.status === 'in_progress'"
				name="lucide:loader-2"
				class="size-5 text-primary animate-spin"
			/>
			<UIcon
				v-else-if="item.status === 'failed'"
				name="lucide:alert-circle"
				class="size-5 text-error"
			/>
			<UIcon
				v-else-if="item.status === 'retrying'"
				name="lucide:refresh-cw"
				class="size-5 text-warning animate-spin"
			/>
			<UIcon
				v-else-if="item.status === 'skipped'"
				name="lucide:skip-forward"
				class="size-5 text-muted"
			/>
			<UIcon
				v-else-if="item.status === 'awaiting_review'"
				name="lucide:clock"
				class="size-5 text-warning"
			/>
			<UIcon
				v-else
				name="lucide:circle"
				class="size-5 text-muted"
			/>
		</div>

		<!-- Track info -->
		<div class="flex-1 min-w-0">
			<div class="font-medium truncate text-sm">
				{{ item.title }}
			</div>
			<div class="text-xs text-muted truncate">
				{{ item.artist }}
			</div>
		</div>

		<!-- Stage badge -->
		<UBadge
			:color="stageColor"
			variant="subtle"
			size="sm"
		>
			{{ item.stage }}
		</UBadge>

		<!-- Download progress -->
		<div v-if="item.stage === 'downloading' && item.status === 'in_progress'" class="w-16">
			<UProgress :value="item.downloadProgress" size="sm" />
		</div>

		<!-- Match confidence -->
		<UBadge
			v-if="item.matchConfidence && item.stage !== 'matching'"
			:color="confidenceColor"
			variant="subtle"
			size="sm"
		>
			{{ item.matchConfidence }}
		</UBadge>

		<!-- Awaiting review badge -->
		<UBadge
			v-if="item.status === 'awaiting_review'"
			color="warning"
			variant="subtle"
			size="sm"
		>
			<UIcon name="lucide:clock" class="size-3 mr-1" />
			review
		</UBadge>

		<!-- Error message -->
		<div v-if="item.lastError && item.status === 'failed'" class="text-xs text-error max-w-[200px] truncate" :title="item.lastError">
			{{ item.lastError }}
		</div>

		<!-- Re-match button -->
		<UButton
			v-if="canRematch"
			variant="ghost"
			size="xs"
			icon="lucide:search"
			@click="$emit('rematch', item.id)"
		/>

		<!-- Retry button -->
		<UButton
			v-if="item.status === 'failed'"
			variant="ghost"
			size="xs"
			icon="lucide:refresh-cw"
			@click="$emit('retry', item.id)"
		/>

		<!-- Remove button -->
		<UButton
			variant="ghost"
			size="xs"
			color="error"
			icon="lucide:trash-2"
			@click="$emit('remove', item.id)"
		/>
	</div>
</template>

<script lang="ts" setup>
	import type { TaskItem } from "~/types/pipeline";

	const props = defineProps<{
		item: TaskItem
		draggable?: boolean
	}>();

	defineEmits<{
		retry: [itemId: string]
		remove: [itemId: string]
		rematch: [itemId: string]
	}>();

	const canRematch = computed(() => {
		return (props.item.status === "failed" && props.item.stage === "matching")
			|| props.item.status === "skipped"
			|| props.item.status === "awaiting_review"
			|| props.item.matchConfidence === "low"
			|| props.item.matchConfidence === "medium";
	});

	const stageColor = computed(() => {
		switch (props.item.stage) {
		case "matching": return "info";
		case "downloading": return "warning";
		case "importing": return "success";
		default: return "neutral";
		}
	});

	const confidenceColor = computed(() => {
		switch (props.item.matchConfidence) {
		case "high": return "success";
		case "medium": return "warning";
		case "low": return "error";
		default: return "neutral";
		}
	});
</script>
