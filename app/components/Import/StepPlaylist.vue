<template>
	<div>
		<!-- Not authenticated -->
		<div v-if="!isAuthenticated" class="text-center py-12">
			<UIcon name="logos:spotify-icon" class="size-16 mx-auto mb-4" />
			<h3 class="text-xl font-semibold mb-2">
				Connect to Spotify
			</h3>
			<p class="text-muted mb-6">
				Sign in with your Spotify account to access your playlists.
			</p>
			<UButton
				icon="logos:spotify-icon"
				size="lg"
				:loading="isConnecting"
				@click="$emit('connect')"
			>
				Connect Spotify
			</UButton>
		</div>

		<!-- Authenticated -->
		<div v-else class="space-y-6">
			<!-- Selected playlist view -->
			<div v-if="selectedPlaylist && !showSelector" class="space-y-4">
				<div class="flex items-center justify-between">
					<h3 class="text-lg font-semibold">
						Selected Playlist
					</h3>
					<UButton variant="ghost" size="sm" @click="$emit('showSelector')">
						<UIcon name="lucide:repeat" class="size-4 mr-2" />
						Change Playlist
					</UButton>
				</div>

				<div class="flex items-center gap-4 p-4 rounded-lg border border-primary bg-primary/5">
					<img
						v-if="selectedPlaylist.imageUrl"
						:src="selectedPlaylist.imageUrl"
						class="size-20 rounded object-cover"
					>
					<div v-else class="size-20 rounded bg-muted flex items-center justify-center">
						<UIcon name="lucide:music" class="size-10 text-muted" />
					</div>
					<div class="flex-1 min-w-0">
						<div class="text-lg font-medium truncate">
							{{ selectedPlaylist.name }}
						</div>
						<div class="text-sm text-muted">
							{{ selectedPlaylist.trackCount }} tracks
						</div>
						<div v-if="isDefaultPlaylist" class="mt-1">
							<UBadge variant="subtle" size="sm">
								Default Playlist
							</UBadge>
						</div>
					</div>
					<UIcon name="lucide:check-circle" class="size-8 text-primary shrink-0" />
				</div>

				<!-- Sync history info -->
				<div v-if="syncHistory" class="p-3 rounded-lg bg-info/10 border border-info/20">
					<div class="flex items-center gap-2 text-sm">
						<UIcon name="lucide:clock" class="size-4 text-info" />
						<span>Last synced {{ formatSyncDate(syncHistory.syncedAt) }} — {{ syncHistory.tracksAdded }} tracks added</span>
					</div>
				</div>

				<!-- Sync mode selector -->
				<div v-if="syncHistory" class="space-y-2">
					<label class="text-sm font-medium">Import Mode</label>
					<div class="flex gap-3">
						<label class="flex items-center gap-2 cursor-pointer">
							<input
								type="radio"
								:checked="localSyncMode === 'new_only'"
								class="accent-primary"
								@change="updateSyncMode('new_only')"
							>
							<span class="text-sm">New tracks only</span>
						</label>
						<label class="flex items-center gap-2 cursor-pointer">
							<input
								type="radio"
								:checked="localSyncMode === 'all'"
								class="accent-primary"
								@change="updateSyncMode('all')"
							>
							<span class="text-sm">All tracks</span>
						</label>
					</div>
				</div>

				<p class="text-sm text-muted">
					Click "Load Tracks" to continue, or change playlist if needed.
				</p>
			</div>

			<!-- Playlist selector -->
			<div v-else>
				<div class="flex items-center justify-between">
					<h3 class="text-lg font-semibold">
						Select a Playlist
					</h3>
					<div class="flex gap-2">
						<UButton
							v-if="isDefaultPlaylist && showSelector"
							variant="ghost"
							size="sm"
							@click="$emit('hideSelector')"
						>
							Cancel
						</UButton>
						<UButton variant="ghost" size="sm" :loading="isLoading" @click="$emit('refresh')">
							<UIcon name="lucide:refresh-cw" class="size-4" />
							Refresh
						</UButton>
					</div>
				</div>

				<LoadingState v-if="isLoading" message="Loading playlists..." />

				<EmptyState
					v-else-if="playlists.length === 0"
					icon="lucide:list-music"
					title="No playlists found"
					description="Create some playlists in Spotify to get started."
				/>

				<div v-else class="grid gap-3 max-h-[400px] overflow-y-auto mt-4">
					<div
						v-for="playlist in playlists"
						:key="playlist.id"
						class="flex items-center gap-4 p-4 rounded-lg border cursor-pointer transition-colors"
						:class="selectedPlaylist?.id === playlist.id ? 'border-primary bg-primary/5' : 'border-muted hover:border-primary/50'"
						@click="$emit('select', playlist)"
					>
						<img
							v-if="playlist.imageUrl"
							:src="playlist.imageUrl"
							class="size-16 rounded object-cover"
						>
						<div v-else class="size-16 rounded bg-muted flex items-center justify-center">
							<UIcon name="lucide:music" class="size-8 text-muted" />
						</div>
						<div class="flex-1 min-w-0">
							<div class="font-medium truncate">
								{{ playlist.name }}
							</div>
							<div class="text-sm text-muted">
								{{ playlist.trackCount }} tracks
							</div>
							<div class="text-xs text-muted truncate">
								{{ playlist.owner }}
							</div>
						</div>
						<UIcon
							v-if="selectedPlaylist?.id === playlist.id"
							name="lucide:check-circle"
							class="size-6 text-primary shrink-0"
						/>
					</div>
				</div>
			</div>
		</div>
	</div>
</template>

<script lang="ts" setup>
	import type { SpotifyPlaylist, SyncHistory } from "~/types/track";

	const props = defineProps<{
		isAuthenticated: boolean
		isConnecting: boolean
		isLoading: boolean
		playlists: SpotifyPlaylist[]
		selectedPlaylist: SpotifyPlaylist | null
		showSelector: boolean
		isDefaultPlaylist: boolean
		syncHistory: SyncHistory | null
		syncMode: "all" | "new_only"
	}>();

	const emit = defineEmits<{
		connect: []
		refresh: []
		select: [playlist: SpotifyPlaylist]
		showSelector: []
		hideSelector: []
		"update:syncMode": [mode: "all" | "new_only"]
	}>();

	const localSyncMode = computed(() => props.syncMode);

	function updateSyncMode(mode: "all" | "new_only") {
		emit("update:syncMode", mode);
	}

	function formatSyncDate(dateStr: string): string {
		const date = new Date(dateStr);
		return date.toLocaleDateString(undefined, {
			month: "short",
			day: "numeric",
			year: "numeric",
			hour: "2-digit",
			minute: "2-digit"
		});
	}
</script>
