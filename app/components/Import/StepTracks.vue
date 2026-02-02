<template>
	<div>
		<LoadingState
			v-if="isLoading"
			:message="`Loading tracks from ${playlistName}...`"
		/>

		<div v-else class="space-y-4">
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

			<div class="max-h-[400px] overflow-y-auto space-y-2">
				<div
					v-for="track in tracks"
					:key="track.id"
					class="flex items-center gap-4 p-3 rounded-lg border"
					:class="isInLibrary(track) ? 'opacity-50 border-muted' : 'border-muted hover:border-primary/50'"
				>
					<UCheckbox
						:model-value="isSelected(track.id)"
						:disabled="isInLibrary(track)"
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
					<UBadge v-if="isInLibrary(track)" variant="subtle" size="sm">
						In Library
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

	const props = defineProps<{
		tracks: SpotifyTrack[]
		selectedIds: string[]
		libraryKeys: Set<string>
		isLoading: boolean
		isLoadingMore: boolean
		hasMore: boolean
		remainingCount: number
		totalInPlaylist: number
		pageSize: number
		playlistName: string
	}>();

	defineEmits<{
		toggle: [trackId: string]
		selectAll: []
		deselectAll: []
		loadMore: []
	}>();

	const totalCount = computed(() => props.tracks.length);
	const selectedCount = computed(() => props.selectedIds.length);
	const skippedCount = computed(() =>
		props.tracks.filter((t) => isInLibrary(t)).length
	);

	function isSelected(trackId: string): boolean {
		return props.selectedIds.includes(trackId);
	}

	function isInLibrary(track: SpotifyTrack): boolean {
		const key = `${track.title.toLowerCase()}|${track.artist.toLowerCase()}`;
		return props.libraryKeys.has(key);
	}

	function formatDuration(ms: number): string {
		const seconds = Math.floor(ms / 1000);
		const minutes = Math.floor(seconds / 60);
		const remainingSeconds = seconds % 60;
		return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
	}
</script>
