<template>
	<div class="py-6">
		<div class="mb-6">
			<h1 class="text-2xl font-bold mb-2">
				Dashboard
			</h1>
			<p class="text-muted">
				Welcome to MixVault - DJ Audio Import Automation
			</p>
		</div>

		<!-- Stats Cards -->
		<div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
			<UCard>
				<div class="text-center">
					<div class="text-3xl font-bold text-primary">
						{{ stats.total }}
					</div>
					<div class="text-sm text-muted">
						Total Tracks
					</div>
				</div>
			</UCard>
			<UCard>
				<div class="text-center">
					<div class="text-3xl font-bold text-yellow-500">
						{{ stats.new }}
					</div>
					<div class="text-sm text-muted">
						New
					</div>
				</div>
			</UCard>
			<UCard>
				<div class="text-center">
					<div class="text-3xl font-bold text-blue-500">
						{{ stats.matched }}
					</div>
					<div class="text-sm text-muted">
						Matched
					</div>
				</div>
			</UCard>
			<UCard>
				<div class="text-center">
					<div class="text-3xl font-bold text-green-500">
						{{ stats.downloaded }}
					</div>
					<div class="text-sm text-muted">
						Downloaded
					</div>
				</div>
			</UCard>
		</div>

		<!-- Removed from Rekordbox Warning -->
		<UAlert
			v-if="stats.deletedFromRekordbox > 0"
			color="warning"
			icon="lucide:alert-triangle"
			class="mb-6"
			:title="`${stats.deletedFromRekordbox} track${stats.deletedFromRekordbox > 1 ? 's' : ''} removed from Rekordbox`"
			description="These tracks were deleted from Rekordbox but still exist in MixVault. View them in the library to re-import."
		/>

		<!-- Quick Actions -->
		<div class="grid md:grid-cols-2 gap-6 mb-6">
			<!-- Spotify Connection -->
			<UCard>
				<template #header>
					<div class="flex items-center gap-2">
						<UIcon name="logos:spotify-icon" class="size-5" />
						<span class="font-semibold">Spotify</span>
					</div>
				</template>
				<div v-if="spotify.isAuthenticated.value" class="space-y-4">
					<div class="flex items-center gap-3">
						<UAvatar
							v-if="spotify.user.value?.imageUrl"
							:src="spotify.user.value.imageUrl"
							size="md"
						/>
						<div>
							<div class="font-medium">
								{{ spotify.user.value?.displayName }}
							</div>
							<div class="text-sm text-muted">
								{{ spotify.user.value?.email }}
							</div>
						</div>
					</div>
					<div class="flex gap-2">
						<UButton to="/import" icon="lucide:download">
							Import Tracks
						</UButton>
						<UButton variant="outline" @click="spotify.logout()">
							Disconnect
						</UButton>
					</div>
				</div>
				<div v-else class="space-y-4">
					<p class="text-muted">
						Connect your Spotify account to import tracks from your playlists.
					</p>
					<UButton
						icon="logos:spotify-icon"
						:loading="spotify.isLoading.value"
						@click="spotify.openLoginWindow()"
					>
						Connect Spotify
					</UButton>
				</div>
			</UCard>

			<!-- System Status -->
			<UCard>
				<template #header>
					<div class="flex items-center gap-2">
						<UIcon name="lucide:activity" class="size-5" />
						<span class="font-semibold">System Status</span>
					</div>
				</template>
				<div class="space-y-3">
					<div class="flex items-center justify-between">
						<span class="flex items-center gap-2">
							<UIcon name="lucide:terminal" class="size-4" />
							yt-dlp
						</span>
						<UBadge :color="systemStatus.ytdlp ? 'success' : 'error'" variant="subtle">
							{{ systemStatus.ytdlp ? 'Installed' : 'Not Found' }}
						</UBadge>
					</div>
					<div class="flex items-center justify-between">
						<span class="flex items-center gap-2">
							<UIcon name="lucide:film" class="size-4" />
							ffmpeg
						</span>
						<UBadge :color="systemStatus.ffmpeg ? 'success' : 'error'" variant="subtle">
							{{ systemStatus.ffmpeg ? 'Installed' : 'Not Found' }}
						</UBadge>
					</div>
					<div class="flex items-center justify-between">
						<span class="flex items-center gap-2">
							<UIcon name="lucide:music" class="size-4" />
							ytmusicapi
						</span>
						<UBadge :color="systemStatus.ytmusic ? 'success' : 'error'" variant="subtle">
							{{ systemStatus.ytmusic ? 'Installed' : 'Not Found' }}
						</UBadge>
					</div>
					<div class="flex items-center justify-between">
						<span class="flex items-center gap-2">
							<UIcon name="lucide:key" class="size-4" />
							OpenAI API
						</span>
						<UBadge :color="systemStatus.openai ? 'success' : 'warning'" variant="subtle">
							{{ systemStatus.openai ? 'Configured' : 'Not Set' }}
						</UBadge>
					</div>
					<div class="flex items-center justify-between">
						<span class="flex items-center gap-2">
							<UIcon name="lucide:folder-search" class="size-4" />
							Watch Folder
						</span>
						<UBadge :color="watchFolder.isWatching.value ? 'success' : 'neutral'" variant="subtle">
							{{ watchFolder.isWatching.value ? 'Active' : 'Inactive' }}
						</UBadge>
					</div>
				</div>
			</UCard>
		</div>

		<!-- Scheduled Sync Status -->
		<UCard v-if="autoSync.isEnabled.value" class="mb-6">
			<template #header>
				<div class="flex items-center justify-between">
					<div class="flex items-center gap-2">
						<UIcon name="lucide:clock" class="size-5 text-primary" />
						<span class="font-semibold">Scheduled Sync</span>
					</div>
					<UBadge color="success" variant="subtle" size="sm">
						Active
					</UBadge>
				</div>
			</template>
			<div class="space-y-3">
				<div class="flex items-center justify-between text-sm">
					<span class="text-muted">Monitoring</span>
					<span class="font-medium">{{ autoSync.watchedPlaylists.value.length }} playlist{{ autoSync.watchedPlaylists.value.length !== 1 ? 's' : '' }}</span>
				</div>
				<div class="flex items-center justify-between text-sm">
					<span class="text-muted">Next sync</span>
					<span class="font-medium">
						<template v-if="autoSync.isSyncing.value">Syncing now...</template>
						<template v-else-if="autoSync.nextRunTime.value">{{ formatTimeUntil(autoSync.nextRunTime.value) }}</template>
						<template v-else>Waiting...</template>
					</span>
				</div>
				<div v-if="lastSyncInfo" class="flex items-center justify-between text-sm">
					<span class="text-muted">Last sync</span>
					<span class="font-medium">{{ lastSyncInfo }}</span>
				</div>
				<UButton
					variant="outline"
					size="sm"
					icon="lucide:refresh-cw"
					:loading="autoSync.isSyncing.value"
					@click="autoSync.syncNow()"
				>
					Sync Now
				</UButton>
			</div>
		</UCard>

		<!-- Active Pipeline -->
		<UCard v-if="pipelineStore.hasActiveBatch" class="mb-6">
			<template #header>
				<div class="flex items-center justify-between">
					<div class="flex items-center gap-2">
						<UIcon name="lucide:activity" class="size-5 text-primary" />
						<span class="font-semibold">Active Pipeline</span>
					</div>
					<UButton to="/tasks" variant="link" size="sm">
						View Tasks
					</UButton>
				</div>
			</template>
			<div class="space-y-3">
				<div
					v-for="batch in pipelineStore.activeBatches"
					:key="batch.id"
					class="flex items-center justify-between p-3 rounded-lg bg-muted/30"
				>
					<div class="flex items-center gap-3 min-w-0">
						<img
							v-if="batch.playlistImageUrl"
							:src="batch.playlistImageUrl"
							class="size-8 rounded object-cover"
						>
						<div class="min-w-0">
							<div class="font-medium truncate text-sm">
								{{ batch.playlistName }}
							</div>
							<div class="text-xs text-muted">
								{{ batch.progress.total }} tracks
							</div>
						</div>
					</div>
					<UBadge :color="batch.status === 'running' ? 'info' : 'warning'" variant="subtle" size="sm">
						{{ batch.status }}
					</UBadge>
				</div>
			</div>
		</UCard>

		<!-- Statistics Charts -->
		<div v-if="stats.total >= 5" class="grid md:grid-cols-2 gap-6 mb-6">
			<DashboardImportChart />
			<DashboardFormatPieChart />
			<DashboardBpmHistogram />
			<DashboardKeyWheel />
		</div>

		<!-- Recent Activity -->
		<UCard>
			<template #header>
				<div class="flex items-center justify-between">
					<div class="flex items-center gap-2">
						<UIcon name="lucide:clock" class="size-5" />
						<span class="font-semibold">Recent Tracks</span>
					</div>
					<UButton v-if="recentTracks.length > 0" to="/library" variant="link" size="sm">
						View All
					</UButton>
				</div>
			</template>
			<EmptyState
				v-if="recentTracks.length === 0"
				icon="lucide:music"
				description="No tracks yet. Import some from Spotify to get started!"
			/>
			<div v-else class="space-y-2">
				<div
					v-for="track in recentTracks"
					:key="track.id"
					class="flex items-center justify-between p-3 rounded-lg bg-muted/30"
				>
					<div class="flex items-center gap-3 min-w-0">
						<UIcon :name="trackStatus.getStatusIcon(track.status)" :class="trackStatus.getStatusColor(track.status)" class="size-4 shrink-0" />
						<div class="min-w-0">
							<div class="font-medium truncate">
								{{ track.title }}
							</div>
							<div class="text-sm text-muted truncate">
								{{ track.artist }}
							</div>
						</div>
					</div>
					<UBadge :color="trackStatus.getStatusBadgeColor(track.status)" variant="subtle" size="sm">
						{{ track.status }}
					</UBadge>
				</div>
			</div>
		</UCard>
	</div>
</template>

<script lang="ts" setup>
	import { SETTINGS_KEYS } from "~/types/track";

	const tracksStore = useTracksStore();
	const pipelineStore = usePipelineStore();
	const spotify = useSpotify();
	const youtube = useYouTube();
	const downloader = useDownloader();
	const matcher = useAIMatcher();
	const trackStatus = useTrackStatus();
	const autoSync = useAutoSync();
	const watchFolder = useWatchFolder();

	const stats = computed(() => tracksStore.stats);
	const recentTracks = computed(() => tracksStore.tracks.slice(0, 5));

	const lastSyncInfo = computed(() => {
		const lastRun = tracksStore.settings[SETTINGS_KEYS.AUTO_SYNC_LAST_RUN];
		if (!lastRun) return null;
		const date = new Date(lastRun);
		const diff = Date.now() - date.getTime();
		const hours = Math.floor(diff / 3600000);
		const minutes = Math.floor((diff % 3600000) / 60000);
		if (hours > 0) return `${hours}h ago`;
		return `${minutes}m ago`;
	});

	function formatTimeUntil(date: Date): string {
		const now = Date.now();
		const diff = date.getTime() - now;
		if (diff <= 0) return "now";
		const minutes = Math.floor(diff / 60000);
		const hours = Math.floor(minutes / 60);
		const mins = minutes % 60;
		if (hours > 0) return `in ${hours}h ${mins}m`;
		return `in ${mins}m`;
	}

	const systemStatus = reactive({
		ytdlp: false,
		ffmpeg: false,
		ytmusic: false,
		openai: false
	});

	onMounted(async () => {
		// Initialize database and load tracks
		await tracksStore.loadTracks();

		// Check Spotify auth
		await spotify.checkAuth();

		// Check system dependencies
		systemStatus.ytdlp = await downloader.checkYtDlpInstalled();
		systemStatus.ffmpeg = await downloader.checkFfmpegInstalled();
		systemStatus.ytmusic = await youtube.checkYtDlpInstalled();
		systemStatus.openai = await matcher.checkOpenAIConfigured();
	});
</script>
