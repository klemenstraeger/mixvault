<template>
	<UCard>
		<div class="space-y-4">
			<!-- Bulk actions -->
			<div class="flex items-center justify-between">
				<div class="text-sm text-muted">
					{{ items.length }} match{{ items.length !== 1 ? 'es' : '' }} need{{ items.length === 1 ? 's' : '' }} review
				</div>
				<div class="flex gap-2">
					<UButton variant="outline" size="sm" @click="$emit('approveAll')">
						Approve All
					</UButton>
					<UButton variant="outline" size="sm" color="error" @click="$emit('rejectAll')">
						Reject All
					</UButton>
				</div>
			</div>

			<!-- Review items -->
			<div class="space-y-3 max-h-[400px] overflow-y-auto">
				<div
					v-for="item in items"
					:key="item.id"
					class="flex items-center gap-3 p-3 rounded-lg border border-warning/30 bg-warning/5"
				>
					<!-- YouTube thumbnail -->
					<img
						v-if="item.youtubeId"
						:src="`https://img.youtube.com/vi/${item.youtubeId}/default.jpg`"
						class="w-20 h-15 rounded object-cover shrink-0"
					>
					<div v-else class="w-20 h-15 rounded bg-muted flex items-center justify-center shrink-0">
						<UIcon name="lucide:music" class="size-5 text-muted" />
					</div>

					<!-- Track info -->
					<div class="flex-1 min-w-0">
						<div class="font-medium text-sm truncate">
							{{ item.title }}
						</div>
						<div class="text-xs text-muted truncate">
							{{ item.artist }}
						</div>
						<div class="flex items-center gap-2 mt-1">
							<UBadge
								v-if="item.matchConfidence"
								:color="confidenceColor(item.matchConfidence)"
								variant="subtle"
								size="xs"
							>
								{{ item.matchConfidence }}
							</UBadge>
							<span v-if="item.matchReason" class="text-xs text-muted truncate">
								{{ item.matchReason }}
							</span>
						</div>
					</div>

					<!-- Actions -->
					<div class="flex gap-1 shrink-0">
						<UButton
							variant="outline"
							size="xs"
							color="success"
							icon="lucide:check"
							@click="$emit('approve', item.id)"
						>
							Approve
						</UButton>
						<UButton
							variant="ghost"
							size="xs"
							icon="lucide:search"
							@click="$emit('rematch', item.id)"
						/>
						<UButton
							variant="ghost"
							size="xs"
							color="error"
							icon="lucide:x"
							@click="$emit('reject', item.id)"
						/>
					</div>
				</div>
			</div>
		</div>
	</UCard>
</template>

<script lang="ts" setup>
	import type { TaskItem } from "~/types/pipeline";

	defineProps<{
		items: TaskItem[]
	}>();

	defineEmits<{
		approve: [itemId: string]
		reject: [itemId: string]
		rematch: [itemId: string]
		approveAll: []
		rejectAll: []
	}>();

	function confidenceColor(confidence: string) {
		const map: Record<string, "success" | "warning" | "error" | "neutral"> = {
			high: "success",
			medium: "warning",
			low: "error"
		};
		return map[confidence] || "neutral";
	}
</script>
