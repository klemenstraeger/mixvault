<template>
	<div>
		<LoadingState
			v-if="isLoading"
			:message="`Loading tracks from ${playlistName}...`"
		/>

		<div v-else class="space-y-4">
			<!-- Sync mode banner -->
			<div v-if="syncMode === 'new_only'" class="p-3 rounded-lg bg-info/10 border border-info/20">
				<div class="flex items-center gap-2 text-sm">
					<UIcon name="lucide:filter" class="size-4 text-info" />
					<span>Showing only tracks added since last sync</span>
				</div>
			</div>

			<div class="flex items-center justify-between">
				<div>
					<h3 class="text-lg font-semibold">
						Select Tracks to Import
					</h3>
					<p class="text-sm text-muted">
						{{ selectedCount }} of {{ totalCount }} selected
						<span v-if="skippedCount > 0">({{ skippedCount }} already in library)</span>
					</p>
				</div>
				<div class="flex gap-2">
					<UButton variant="outline" size="sm" @click="$emit('selectAll')">
						Select All New
					</UButton>
					<UButton variant="outline" size="sm" @click="$emit('deselectAll')">
						Deselect All
					</UButton>
				</div>
			</div>

			<div class="text-xs text-muted">
				Loaded {{ totalCount }} of {{ totalInPlaylist }} tracks
			</div>

			<div ref="trackListRef" class="max-h-[400px] overflow-y-auto space-y-2">
				<div
					v-for="(track, index) in tracks"
					:key="track.id"
					draggable="true"
					class="flex items-center gap-4 p-3 rounded-lg border"
					:class="[
						getDuplicateResult(track)?.isDuplicate ? 'opacity-50 border-muted' : 'border-muted hover:border-primary/50',
						draggedIndex === index ? 'opacity-30' : ''
					]"
					@dragstart="onDragStart(index, $event)"
					@dragover="onDragOver($event)"
					@drop="onDrop(index)"
					@dragend="onDragEnd"
				>
					<UIcon
						name="lucide:grip-vertical"
						class="size-4 text-muted cursor-grab shrink-0"
					/>
					<UCheckbox
						:model-value="isSelected(track.id)"
						:disabled="getDuplicateResult(track)?.isDuplicate ?? false"
						@update:model-value="$emit('toggle', track.id)"
					/>
					<img
						v-if="track.albumArt"
						:src="track.albumArt"
						class="size-12 rounded object-cover"
					>
					<div class="flex-1 min-w-0">
						<div class="font-medium truncate">
							{{ track.title }}
						</div>
						<div class="text-sm text-muted truncate">
							{{ track.artist }}
						</div>
					</div>
					<div class="text-sm text-muted">
						{{ formatDuration(track.duration) }}
					</div>
					<UBadge
						v-if="getDuplicateResult(track)?.isDuplicate"
						:variant="getDuplicateResult(track)?.matchType === 'fuzzy' ? 'solid' : 'subtle'"
						:color="getDuplicateResult(track)?.matchType === 'fuzzy' ? 'warning' : 'neutral'"
						size="sm"
					>
						{{ getDuplicateResult(track)?.matchType === 'fuzzy' ? 'Possible Duplicate' : 'In Library' }}
					</UBadge>
				</div>

				<!-- Load More Button -->
				<div v-if="hasMore" class="pt-4 pb-2">
					<UButton
						variant="outline"
						block
						:loading="isLoadingMore"
						@click="$emit('loadMore')"
					>
						Load {{ Math.min(pageSize, remainingCount) }} older tracks
						({{ remainingCount }} remaining)
					</UButton>
				</div>
			</div>
		</div>
	</div>
</template>

<script lang="ts" setup>
	import type { SpotifyTrack } from "~/types/track";
	import type { DuplicateResult } from "~/composables/useDuplicateDetection";

	const props = defineProps<{
		tracks: SpotifyTrack[]
		selectedIds: string[]
		duplicateMap: Map<string, DuplicateResult>
		isLoading: boolean
		isLoadingMore: boolean
		hasMore: boolean
		remainingCount: number
		totalInPlaylist: number
		pageSize: number
		playlistName: string
		syncMode?: "all" | "new_only"
	}>();

	const emit = defineEmits<{
		toggle: [trackId: string]
		selectAll: []
		deselectAll: []
		loadMore: []
		reorder: [trackIds: string[]]
	}>();

	const trackListRef = ref<HTMLElement | null>(null);

	// Drag-and-drop via native HTML5 drag
	const draggedIndex = ref<number | null>(null);

	function onDragStart(index: number, e: DragEvent) {
		draggedIndex.value = index;
		if (e.dataTransfer) {
			e.dataTransfer.effectAllowed = "move";
		}
	}

	function onDragOver(e: DragEvent) {
		e.preventDefault();
		if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
	}

	function onDrop(targetIndex: number) {
		if (draggedIndex.value === null || draggedIndex.value === targetIndex) return;
		emit("reorder", reorderArray(props.tracks.map((t) => t.id), draggedIndex.value, targetIndex));
		draggedIndex.value = null;
	}

	function onDragEnd() {
		draggedIndex.value = null;
	}

	function reorderArray(ids: string[], from: number, to: number): string[] {
		const result = [...ids];
		const [moved] = result.splice(from, 1);
		if (moved !== undefined) result.splice(to, 0, moved);
		return result;
	}

	const totalCount = computed(() => props.tracks.length);
	const selectedCount = computed(() => props.selectedIds.length);
	const skippedCount = computed(() =>
		props.tracks.filter((t) => getDuplicateResult(t)?.isDuplicate).length
	);

	function isSelected(trackId: string): boolean {
		return props.selectedIds.includes(trackId);
	}

	function getDuplicateResult(track: SpotifyTrack): DuplicateResult | undefined {
		return props.duplicateMap.get(track.id);
	}

	function formatDuration(ms: number): string {
		const seconds = Math.floor(ms / 1000);
		const minutes = Math.floor(seconds / 60);
		const remainingSeconds = seconds % 60;
		return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
	}
</script>
