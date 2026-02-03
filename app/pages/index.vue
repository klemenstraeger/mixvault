<template>
	<div class="py-8">
		<!-- Background Blobs -->
		<DesignTopBlob />
		<DesignBottomBlob />

		<!-- Header with Welcome -->
		<div class="mb-8">
			<div class="flex items-center gap-3 mb-3">
				<div class="size-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
					<UIcon name="lucide:disc-3" class="size-7 text-white" />
				</div>
				<div>
					<h1 class="text-3xl font-bold bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">
						Dashboard
					</h1>
					<p class="text-sm text-muted mt-0.5">
						Welcome to MixVault - DJ Audio Import Automation
					</p>
				</div>
			</div>
		</div>

		<!-- Enhanced Stats Cards -->
		<div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
			<UCard class="hover:shadow-lg transition-shadow duration-200">
				<div class="relative">
					<div class="flex items-center justify-between mb-3">
						<div class="size-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 flex items-center justify-center">
							<UIcon name="lucide:music" class="size-5 text-indigo-600 dark:text-indigo-400" />
						</div>
					</div>
					<div class="text-3xl font-bold text-gray-900 dark:text-white mb-1">
						{{ stats.total }}
					</div>
					<div class="text-sm font-medium text-muted">
						Total Tracks
					</div>
				</div>
			</UCard>
			<UCard class="hover:shadow-lg transition-shadow duration-200">
				<div class="relative">
					<div class="flex items-center justify-between mb-3">
						<div class="size-10 rounded-xl bg-amber-50 dark:bg-amber-950/30 flex items-center justify-center">
							<UIcon name="lucide:plus-circle" class="size-5 text-amber-600 dark:text-amber-400" />
						</div>
					</div>
					<div class="text-3xl font-bold text-gray-900 dark:text-white mb-1">
						{{ stats.new }}
					</div>
					<div class="text-sm font-medium text-muted">
						New Tracks
					</div>
				</div>
			</UCard>
			<UCard class="hover:shadow-lg transition-shadow duration-200">
				<div class="relative">
					<div class="flex items-center justify-between mb-3">
						<div class="size-10 rounded-xl bg-blue-50 dark:bg-blue-950/30 flex items-center justify-center">
							<UIcon name="lucide:target" class="size-5 text-blue-600 dark:text-blue-400" />
						</div>
					</div>
					<div class="text-3xl font-bold text-gray-900 dark:text-white mb-1">
						{{ stats.matched }}
					</div>
					<div class="text-sm font-medium text-muted">
						Matched
					</div>
				</div>
			</UCard>
			<UCard class="hover:shadow-lg transition-shadow duration-200">
				<div class="relative">
					<div class="flex items-center justify-between mb-3">
						<div class="size-10 rounded-xl bg-green-50 dark:bg-green-950/30 flex items-center justify-center">
							<UIcon name="lucide:download" class="size-5 text-green-600 dark:text-green-400" />
						</div>
					</div>
					<div class="text-3xl font-bold text-gray-900 dark:text-white mb-1">
						{{ stats.downloaded }}
					</div>
					<div class="text-sm font-medium text-muted">
						Downloaded
					</div>
				</div>
			</UCard>
		</div>

		<!-- Quick Actions -->
		<div class="grid lg:grid-cols-2 gap-6 mb-8">
			<!-- Spotify Connection -->
			<UCard class="overflow-hidden">
				<template #header>
					<div class="flex items-center gap-3">
						<div class="size-9 rounded-xl bg-green-50 dark:bg-green-950/30 flex items-center justify-center">
							<UIcon name="logos:spotify-icon" class="size-5" />
						</div>
						<span class="font-semibold text-lg">Spotify Connection</span>
					</div>
				</template>
				<div v-if="spotify.isAuthenticated.value" class="space-y-5">
					<div class="flex items-center gap-4 p-4 rounded-xl bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-950/20 dark:to-emerald-950/20 border border-green-100 dark:border-green-900/30">
						<UAvatar
							v-if="spotify.user.value?.imageUrl"
							:src="spotify.user.value.imageUrl"
							size="lg"
						/>
						<div class="flex-1 min-w-0">
							<div class="font-semibold text-gray-900 dark:text-white">
								{{ spotify.user.value?.displayName }}
							</div>
							<div class="text-sm text-muted truncate">
								{{ spotify.user.value?.email }}
							</div>
						</div>
						<UBadge color="success" variant="subtle" size="sm">
							Connected
						</UBadge>
					</div>
					<div class="flex gap-2">
						<UButton to="/import" icon="lucide:download" size="lg" class="flex-1">
							Import Tracks
						</UButton>
						<UButton variant="outline" size="lg" @click="spotify.logout()">
							Disconnect
						</UButton>
					</div>
				</div>
				<div v-else class="space-y-5">
					<div class="p-4 rounded-xl bg-gray-50 dark:bg-gray-900/30 border border-gray-200 dark:border-gray-800">
						<p class="text-sm text-muted">
							Connect your Spotify account to import tracks from your playlists. Once connected, you'll be able to browse your playlists and import tracks directly into MixVault.
						</p>
					</div>
					<UButton
						icon="logos:spotify-icon"
						size="lg"
						color="success"
						:loading="spotify.isLoading.value"
						class="w-full"
						@click="spotify.openLoginWindow()"
					>
						Connect Spotify
					</UButton>
				</div>
			</UCard>

			<!-- System Status -->
			<UCard>
				<template #header>
					<div class="flex items-center gap-3">
						<div class="size-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 flex items-center justify-center">
							<UIcon name="lucide:activity" class="size-5 text-indigo-600 dark:text-indigo-400" />
						</div>
						<span class="font-semibold text-lg">System Status</span>
					</div>
				</template>
				<div class="space-y-3">
					<div class="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-900/30 transition-colors">
						<span class="flex items-center gap-3">
							<div class="size-8 rounded-lg bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
								<UIcon name="lucide:terminal" class="size-4" />
							</div>
							<span class="font-medium">yt-dlp</span>
						</span>
						<UBadge :color="systemStatus.ytdlp ? 'success' : 'error'" variant="subtle">
							{{ systemStatus.ytdlp ? 'Installed' : 'Not Found' }}
						</UBadge>
					</div>
					<div class="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-900/30 transition-colors">
						<span class="flex items-center gap-3">
							<div class="size-8 rounded-lg bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
								<UIcon name="lucide:film" class="size-4" />
							</div>
							<span class="font-medium">ffmpeg</span>
						</span>
						<UBadge :color="systemStatus.ffmpeg ? 'success' : 'error'" variant="subtle">
							{{ systemStatus.ffmpeg ? 'Installed' : 'Not Found' }}
						</UBadge>
					</div>
					<div class="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-900/30 transition-colors">
						<span class="flex items-center gap-3">
							<div class="size-8 rounded-lg bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
								<UIcon name="lucide:music" class="size-4" />
							</div>
							<span class="font-medium">ytmusicapi</span>
						</span>
						<UBadge :color="systemStatus.ytmusic ? 'success' : 'error'" variant="subtle">
							{{ systemStatus.ytmusic ? 'Installed' : 'Not Found' }}
						</UBadge>
					</div>
					<div class="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-900/30 transition-colors">
						<span class="flex items-center gap-3">
							<div class="size-8 rounded-lg bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
								<UIcon name="lucide:key" class="size-4" />
							</div>
							<span class="font-medium">OpenAI API</span>
						</span>
						<UBadge :color="systemStatus.openai ? 'success' : 'warning'" variant="subtle">
							{{ systemStatus.openai ? 'Configured' : 'Not Set' }}
						</UBadge>
					</div>
				</div>
			</UCard>
		</div>

		<!-- Active Pipeline -->
		<UCard v-if="pipelineStore.hasActiveBatch" class="mb-8 border-l-4 border-l-indigo-500">
			<template #header>
				<div class="flex items-center justify-between">
					<div class="flex items-center gap-3">
						<div class="size-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 flex items-center justify-center">
							<UIcon name="lucide:zap" class="size-5 text-indigo-600 dark:text-indigo-400 animate-pulse" />
						</div>
						<div>
							<span class="font-semibold text-lg">Active Pipeline</span>
							<p class="text-xs text-muted mt-0.5">
								Processing your tracks
							</p>
						</div>
					</div>
					<UButton to="/tasks" variant="link" size="sm" trailing-icon="lucide:arrow-right">
						View All Tasks
					</UButton>
				</div>
			</template>
			<div class="space-y-3">
				<div
					v-for="batch in pipelineStore.activeBatches"
					:key="batch.id"
					class="flex items-center justify-between p-4 rounded-xl bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-indigo-950/20 dark:to-purple-950/20 border border-indigo-100 dark:border-indigo-900/30 hover:shadow-md transition-all"
				>
					<div class="flex items-center gap-4 min-w-0 flex-1">
						<img
							v-if="batch.playlistImageUrl"
							:src="batch.playlistImageUrl"
							class="size-12 rounded-lg object-cover shadow-sm"
						>
						<div class="min-w-0 flex-1">
							<div class="font-semibold truncate text-gray-900 dark:text-white">
								{{ batch.playlistName }}
							</div>
							<div class="text-sm text-muted mt-0.5">
								{{ batch.progress.total }} tracks • {{ batch.progress.completed }} completed
							</div>
						</div>
					</div>
					<UBadge :color="batch.status === 'running' ? 'info' : 'warning'" variant="subtle">
						{{ batch.status }}
					</UBadge>
				</div>
			</div>
		</UCard>

		<!-- Recent Activity -->
		<UCard>
			<template #header>
				<div class="flex items-center justify-between">
					<div class="flex items-center gap-3">
						<div class="size-9 rounded-xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
							<UIcon name="lucide:clock" class="size-5" />
						</div>
						<div>
							<span class="font-semibold text-lg">Recent Tracks</span>
							<p class="text-xs text-muted mt-0.5">
								Your latest imports
							</p>
						</div>
					</div>
					<UButton v-if="recentTracks.length > 0" to="/library" variant="link" size="sm" trailing-icon="lucide:arrow-right">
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
					class="flex items-center justify-between p-4 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-900/30 transition-colors group"
				>
					<div class="flex items-center gap-4 min-w-0 flex-1">
						<div class="size-10 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shrink-0">
							<UIcon :name="trackStatus.getStatusIcon(track.status)" class="size-5 text-white" />
						</div>
						<div class="min-w-0 flex-1">
							<div class="font-medium truncate text-gray-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
								{{ track.title }}
							</div>
							<div class="text-sm text-muted truncate mt-0.5">
								{{ track.artist }}
							</div>
						</div>
					</div>
					<UBadge :color="trackStatus.getStatusBadgeColor(track.status)" variant="subtle">
						{{ track.status }}
					</UBadge>
				</div>
			</div>
		</UCard>
	</div>
</template>

<script lang="ts" setup>
	const tracksStore = useTracksStore();
	const pipelineStore = usePipelineStore();
	const spotify = useSpotify();
	const youtube = useYouTube();
	const downloader = useDownloader();
	const matcher = useAIMatcher();
	const trackStatus = useTrackStatus();

	const stats = computed(() => tracksStore.stats);
	const recentTracks = computed(() => tracksStore.tracks.slice(0, 5));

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
