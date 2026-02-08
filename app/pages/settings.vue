<template>
	<div class="py-6">
		<div class="mb-6">
			<h1 class="text-2xl font-bold mb-2">
				Settings
			</h1>
			<p class="text-muted">
				Configure MixVault preferences
			</p>
		</div>

		<div class="space-y-6 max-w-2xl">
			<!-- API Keys -->
			<UCard>
				<template #header>
					<div class="flex items-center gap-2">
						<UIcon name="lucide:key" class="size-5" />
						<span class="font-semibold">API Keys</span>
					</div>
				</template>
				<div class="space-y-4">
					<UFormField label="OpenAI API Key" hint="Required for AI-powered track matching">
						<div class="flex gap-2">
							<UInput
								v-model="settings.openaiApiKey"
								:type="showOpenaiKey ? 'text' : 'password'"
								placeholder="sk-..."
								class="flex-1"
							/>
							<UButton
								variant="ghost"
								:icon="showOpenaiKey ? 'lucide:eye-off' : 'lucide:eye'"
								@click="showOpenaiKey = !showOpenaiKey"
							/>
						</div>
					</UFormField>
				</div>
			</UCard>

			<!-- Download Settings -->
			<UCard>
				<template #header>
					<div class="flex items-center gap-2">
						<UIcon name="lucide:download" class="size-5" />
						<span class="font-semibold">Download Settings</span>
					</div>
				</template>
				<div class="space-y-4">
					<UFormField label="Download Path">
						<div class="flex gap-2">
							<UInput
								v-model="settings.downloadPath"
								placeholder="~/Music/MixVault"
								class="flex-1"
							/>
							<UButton variant="outline" @click="browseDownloadPath">
								Browse
							</UButton>
						</div>
					</UFormField>

					<UFormField label="Audio Format">
						<USelect
							v-model="settings.audioFormat"
							:items="audioFormatOptions"
						/>
					</UFormField>

					<UFormField label="Audio Quality (Bitrate)">
						<USelect
							v-model="settings.audioBitrate"
							:items="bitrateOptions"
						/>
					</UFormField>

					<div class="flex items-center justify-between">
						<div>
							<div class="font-medium">
								Audio Normalization
							</div>
							<div class="text-sm text-muted">
								Normalize audio loudness after download (EBU R128)
							</div>
						</div>
						<USwitch v-model="settings.normalizationEnabled" />
					</div>

					<UFormField
						v-if="settings.normalizationEnabled"
						label="Target Loudness (LUFS)"
						hint="Lower values are quieter, higher values are louder"
					>
						<USelect
							v-model="settings.normalizationTargetLufs"
							:items="normalizationLufsOptions"
						/>
					</UFormField>
				</div>
			</UCard>

			<!-- Import Settings -->
			<UCard>
				<template #header>
					<div class="flex items-center gap-2">
						<UIcon name="lucide:list-music" class="size-5" />
						<span class="font-semibold">Import Settings</span>
					</div>
				</template>
				<div class="space-y-4">
					<UFormField label="Default Playlist" hint="Tracks will be imported from this playlist by default">
						<div v-if="!spotify.isAuthenticated.value" class="text-sm text-muted">
							<UButton
								variant="outline"
								size="sm"
								icon="logos:spotify-icon"
								@click="spotify.openLoginWindow()"
							>
								Connect Spotify to select playlist
							</UButton>
						</div>
						<div v-else class="space-y-3">
							<div v-if="defaultPlaylist" class="flex items-center gap-3 p-3 rounded-lg border border-primary bg-primary/5">
								<img
									v-if="defaultPlaylist.imageUrl"
									:src="defaultPlaylist.imageUrl"
									class="size-12 rounded object-cover"
								>
								<div v-else class="size-12 rounded bg-muted flex items-center justify-center">
									<UIcon name="lucide:music" class="size-6 text-muted" />
								</div>
								<div class="flex-1 min-w-0">
									<div class="font-medium truncate">
										{{ defaultPlaylist.name }}
									</div>
									<div class="text-sm text-muted">
										Default playlist
									</div>
								</div>
								<UButton
									variant="ghost"
									size="sm"
									icon="lucide:x"
									@click="clearDefaultPlaylist"
								/>
							</div>
							<UButton
								variant="outline"
								:loading="loadingPlaylists"
								@click="showPlaylistModal = true"
							>
								<UIcon name="lucide:list-music" class="size-4 mr-2" />
								{{ defaultPlaylist ? 'Change Playlist' : 'Select Playlist' }}
							</UButton>
						</div>
					</UFormField>
				</div>
			</UCard>

			<!-- Automation -->
			<UCard>
				<template #header>
					<div class="flex items-center gap-2">
						<UIcon name="lucide:zap" class="size-5" />
						<span class="font-semibold">Automation</span>
					</div>
				</template>
				<div class="space-y-4">
					<div class="flex items-center justify-between">
						<div>
							<div class="font-medium">
								Quality check after download
							</div>
							<div class="text-sm text-muted">
								Show spectrogram to verify audio quality before saving
							</div>
						</div>
						<USwitch v-model="settings.qualityCheckEnabled" />
					</div>

					<UFormField label="Key Notation" hint="How detected musical keys are displayed and stored">
						<USelect
							v-model="settings.keyNotation"
							:items="keyNotationOptions"
						/>
					</UFormField>

					<UFormField label="Match Review Threshold" hint="Confidence level below which matches require manual review">
						<USelect
							v-model="settings.autoApproveThreshold"
							:items="reviewThresholdOptions"
						/>
					</UFormField>

					<UFormField label="Source Preference" hint="Which sources to search when matching tracks">
						<USelect
							v-model="settings.sourcePreference"
							:items="sourcePreferenceOptions"
						/>
					</UFormField>
				</div>
			</UCard>

			<!-- Pipeline Presets -->
			<UCard>
				<template #header>
					<div class="flex items-center gap-2">
						<UIcon name="lucide:bookmark" class="size-5" />
						<span class="font-semibold">Pipeline Presets</span>
					</div>
				</template>
				<div class="space-y-4">
					<p class="text-sm text-muted">
						Saved pipeline configurations for quick reuse during imports.
					</p>
					<div v-if="pipelinePresets.length === 0" class="text-sm text-muted py-4 text-center">
						No presets saved yet. Create one from the import page.
					</div>
					<div v-else class="space-y-2">
						<div
							v-for="preset in pipelinePresets"
							:key="preset.id"
							class="flex items-center justify-between p-3 rounded-lg border"
						>
							<div class="min-w-0">
								<div class="font-medium truncate">
									{{ preset.name }}
								</div>
								<div class="text-xs text-muted">
									{{ preset.audioFormat.toUpperCase() }} · {{ preset.audioQuality }}kbps · Match {{ preset.concurrency.matching }}x · DL {{ preset.concurrency.downloading }}x
									<template v-if="preset.normalizationEnabled">
										· {{ preset.normalizationTargetLufs }} LUFS
									</template>
								</div>
							</div>
							<UButton
								variant="ghost"
								size="sm"
								color="error"
								icon="lucide:trash-2"
								@click="deletePreset(preset.id)"
							/>
						</div>
					</div>
				</div>
			</UCard>

		<!-- Scheduled Sync -->
			<UCard>
				<template #header>
					<div class="flex items-center gap-2">
						<UIcon name="lucide:clock" class="size-5" />
						<span class="font-semibold">Scheduled Sync</span>
					</div>
				</template>
				<div class="space-y-4">
					<div class="flex items-center justify-between">
						<div>
							<div class="font-medium">
								Auto-sync playlists
							</div>
							<div class="text-sm text-muted">
								Periodically check watched playlists for new tracks
							</div>
						</div>
						<USwitch v-model="autoSyncSettings.enabled" />
					</div>

					<template v-if="autoSyncSettings.enabled">
						<UFormField label="Sync Interval">
							<USelect
								v-model="autoSyncSettings.interval"
								:items="syncIntervalOptions"
							/>
						</UFormField>

						<UFormField label="Watched Playlists">
							<div class="space-y-2">
								<div v-if="autoSyncPlaylists.length === 0" class="text-sm text-muted">
									No playlists selected.
								</div>
								<div v-else class="space-y-1">
									<div
										v-for="pl in autoSyncPlaylists"
										:key="pl.id"
										class="flex items-center gap-2 p-2 rounded border text-sm"
									>
										<img
											v-if="pl.imageUrl"
											:src="pl.imageUrl"
											class="size-6 rounded object-cover"
										>
										<span class="flex-1 truncate">{{ pl.name }}</span>
										<UButton
											variant="ghost"
											size="xs"
											icon="lucide:x"
											@click="removeWatchedPlaylist(pl.id)"
										/>
									</div>
								</div>
								<UButton
									variant="outline"
									size="sm"
									icon="lucide:plus"
									:loading="loadingPlaylists"
									@click="showSyncPlaylistModal = true"
								>
									Add Playlist
								</UButton>
							</div>
						</UFormField>

						<UFormField label="Pipeline Preset" hint="Preset to use for auto-synced batches">
							<USelect
								v-model="autoSyncSettings.presetId"
								:items="presetOptionsForSync"
								placeholder="Default settings"
							/>
						</UFormField>

						<div class="flex items-center justify-between p-3 rounded-lg bg-muted/30">
							<div class="text-sm">
								<template v-if="autoSync.isEnabled.value">
									<span v-if="autoSync.isSyncing.value" class="text-primary">Syncing now...</span>
									<span v-else-if="autoSync.nextRunTime.value">
										Next sync: {{ formatTimeUntil(autoSync.nextRunTime.value) }}
									</span>
									<span v-else class="text-muted">Waiting...</span>
								</template>
								<span v-else class="text-muted">Disabled</span>
							</div>
							<UButton
								variant="outline"
								size="sm"
								icon="lucide:refresh-cw"
								:loading="autoSync.isSyncing.value"
								:disabled="!autoSync.isEnabled.value"
								@click="autoSync.syncNow()"
							>
								Sync Now
							</UButton>
						</div>
					</template>
				</div>
			</UCard>

			<!-- Watch Folder -->
			<UCard>
				<template #header>
					<div class="flex items-center gap-2">
						<UIcon name="lucide:folder-search" class="size-5" />
						<span class="font-semibold">Watch Folder</span>
					</div>
				</template>
				<div class="space-y-4">
					<div class="flex items-center justify-between">
						<div>
							<div class="font-medium">
								Monitor folder for new audio files
							</div>
							<div class="text-sm text-muted">
								Auto-import files dropped into a watched directory
							</div>
						</div>
						<USwitch v-model="watchFolderSettings.enabled" />
					</div>

					<template v-if="watchFolderSettings.enabled">
						<UFormField label="Folder Path">
							<div class="flex gap-2">
								<UInput
									v-model="watchFolderSettings.path"
									placeholder="/path/to/watch"
									class="flex-1"
								/>
								<UButton variant="outline" @click="browseWatchFolder">
									Browse
								</UButton>
							</div>
						</UFormField>

						<div class="flex items-center justify-between">
							<div>
								<div class="font-medium">
									Auto-start on launch
								</div>
								<div class="text-sm text-muted">
									Begin watching when the app opens
								</div>
							</div>
							<USwitch v-model="watchFolderSettings.autoStart" />
						</div>

						<div class="flex items-center justify-between p-3 rounded-lg bg-muted/30">
							<div class="flex items-center gap-2">
								<span class="text-sm">Status:</span>
								<UBadge
									:color="watchFolder.isWatching.value ? 'success' : 'neutral'"
									variant="subtle"
									size="sm"
								>
									{{ watchFolder.isWatching.value ? 'Watching' : 'Stopped' }}
								</UBadge>
							</div>
							<UButton
								v-if="watchFolder.isWatching.value"
								variant="outline"
								size="sm"
								color="error"
								@click="watchFolder.stopWatching()"
							>
								Stop
							</UButton>
							<UButton
								v-else
								variant="outline"
								size="sm"
								:disabled="!watchFolderSettings.path"
								@click="watchFolder.startWatching(watchFolderSettings.path)"
							>
								Start
							</UButton>
						</div>
					</template>
				</div>
			</UCard>

		<!-- System Requirements -->
			<UCard>
				<template #header>
					<div class="flex items-center gap-2">
						<UIcon name="lucide:terminal" class="size-5" />
						<span class="font-semibold">System Requirements</span>
					</div>
				</template>
				<div class="space-y-4">
					<div class="flex items-center justify-between">
						<div class="flex items-center gap-2">
							<span>yt-dlp</span>
							<UBadge :color="systemStatus.ytdlp ? 'success' : 'error'" variant="subtle" size="sm">
								{{ systemStatus.ytdlp ? 'Installed' : 'Not Found' }}
							</UBadge>
						</div>
						<UButton
							v-if="!systemStatus.ytdlp"
							variant="outline"
							size="sm"
							@click="openInstallGuide('ytdlp')"
						>
							Install Guide
						</UButton>
					</div>

					<div class="flex items-center justify-between">
						<div class="flex items-center gap-2">
							<span>ffmpeg</span>
							<UBadge :color="systemStatus.ffmpeg ? 'success' : 'error'" variant="subtle" size="sm">
								{{ systemStatus.ffmpeg ? 'Installed' : 'Not Found' }}
							</UBadge>
						</div>
						<UButton
							v-if="!systemStatus.ffmpeg"
							variant="outline"
							size="sm"
							@click="openInstallGuide('ffmpeg')"
						>
							Install Guide
						</UButton>
					</div>

					<UAlert
						v-if="hasMissingDeps"
						color="warning"
						icon="lucide:alert-triangle"
						title="Missing Dependencies"
						description="Some features won't work until all dependencies are installed. Use Homebrew and pip to install missing tools."
					/>
				</div>
			</UCard>

			<!-- Rekordbox -->
			<UCard>
				<template #header>
					<div class="flex items-center gap-2">
						<UIcon name="lucide:disc-3" class="size-5" />
						<span class="font-semibold">Rekordbox Integration</span>
					</div>
				</template>
				<div class="space-y-4">
					<div class="flex items-center justify-between">
						<div>
							<div class="font-medium">
								Rekordbox Status
							</div>
							<div class="text-sm text-muted">
								{{ rekordbox.status.value?.rekordbox_running ? 'Currently running' : 'Not running' }}
							</div>
						</div>
						<UBadge
							:color="rekordbox.status.value?.rekordbox_running ? 'warning' : 'success'"
							variant="subtle"
						>
							{{ rekordbox.status.value?.rekordbox_running ? 'Running' : 'Closed' }}
						</UBadge>
					</div>

					<div class="flex items-center justify-between">
						<div>
							<div class="font-medium">
								Database Access
							</div>
							<div class="text-sm text-muted">
								{{ rekordbox.status.value?.database_accessible
									? `${rekordbox.status.value?.track_count || 0} tracks in Rekordbox`
									: rekordbox.status.value?.error || 'Cannot access database'
								}}
							</div>
						</div>
						<UBadge
							:color="rekordbox.status.value?.database_accessible ? 'success' : 'error'"
							variant="subtle"
						>
							{{ rekordbox.status.value?.database_accessible ? 'Connected' : 'Unavailable' }}
						</UBadge>
					</div>

					<UButton
						variant="outline"
						:loading="rekordbox.isLoading.value"
						@click="checkRekordboxStatus"
					>
						<UIcon name="lucide:refresh-cw" class="size-4 mr-2" />
						Refresh Status
					</UButton>
				</div>
			</UCard>

			<!-- Keyboard Shortcuts -->
			<UCard>
				<template #header>
					<div class="flex items-center gap-2">
						<UIcon name="lucide:keyboard" class="size-5" />
						<span class="font-semibold">Keyboard Shortcuts</span>
					</div>
				</template>
				<div class="space-y-3">
					<div class="grid grid-cols-2 gap-y-2 gap-x-6 text-sm">
						<div class="flex items-center justify-between">
							<span class="text-muted">Command Palette</span>
							<div class="flex gap-0.5">
								<UKbd value="meta" />
								<UKbd>K</UKbd>
							</div>
						</div>
						<div class="flex items-center justify-between">
							<span class="text-muted">Import</span>
							<div class="flex gap-0.5">
								<UKbd value="meta" />
								<UKbd>I</UKbd>
							</div>
						</div>
						<div class="flex items-center justify-between">
							<span class="text-muted">Library</span>
							<div class="flex gap-0.5">
								<UKbd value="meta" />
								<UKbd>L</UKbd>
							</div>
						</div>
						<div class="flex items-center justify-between">
							<span class="text-muted">Tasks</span>
							<div class="flex gap-0.5">
								<UKbd value="meta" />
								<UKbd>T</UKbd>
							</div>
						</div>
						<div class="flex items-center justify-between">
							<span class="text-muted">Settings</span>
							<div class="flex gap-0.5">
								<UKbd value="meta" />
								<UKbd>,</UKbd>
							</div>
						</div>
						<div class="flex items-center justify-between">
							<span class="text-muted">Select All (Library)</span>
							<div class="flex gap-0.5">
								<UKbd value="meta" />
								<UKbd>A</UKbd>
							</div>
						</div>
						<div class="flex items-center justify-between">
							<span class="text-muted">Delete Selected (Library)</span>
							<UKbd>Delete</UKbd>
						</div>
					</div>
				</div>
			</UCard>

			<!-- Save Button -->
			<div class="flex justify-end">
				<UButton
					size="lg"
					:loading="saving"
					@click="saveSettings"
				>
					<UIcon name="lucide:save" class="size-4 mr-2" />
					Save Settings
				</UButton>
			</div>
		</div>

		<!-- Install Guide Modal -->
		<UModal v-model:open="showInstallModal">
			<template #content>
				<UCard>
					<template #header>
						<h3 class="font-semibold">
							Install {{ installGuideFor }}
						</h3>
					</template>
					<div class="space-y-4">
						<div v-if="installGuideFor === 'ytdlp'">
							<p class="mb-4">
								Install yt-dlp using Homebrew:
							</p>
							<pre class="bg-muted p-4 rounded text-sm overflow-x-auto">brew install yt-dlp</pre>
						</div>
						<div v-else-if="installGuideFor === 'ffmpeg'">
							<p class="mb-4">
								Install ffmpeg using Homebrew:
							</p>
							<pre class="bg-muted p-4 rounded text-sm overflow-x-auto">brew install ffmpeg</pre>
						</div>
					</div>
					<template #footer>
						<UButton @click="showInstallModal = false">
							Close
						</UButton>
					</template>
				</UCard>
			</template>
		</UModal>

		<!-- Playlist Selector Modal -->
		<UModal v-model:open="showPlaylistModal">
			<template #content>
				<UCard class="w-full max-w-lg">
					<template #header>
						<div class="flex items-center justify-between">
							<h3 class="font-semibold">
								Select Default Playlist
							</h3>
							<UButton
								variant="ghost"
								size="sm"
								icon="lucide:refresh-cw"
								:loading="loadingPlaylists"
								@click="loadPlaylists"
							/>
						</div>
					</template>
					<div class="max-h-[400px] overflow-y-auto">
						<div v-if="loadingPlaylists" class="flex justify-center py-8">
							<UIcon name="lucide:loader-2" class="size-8 animate-spin" />
						</div>
						<div v-else-if="playlists.length === 0" class="text-center py-8 text-muted">
							<p>No playlists found.</p>
						</div>
						<div v-else class="space-y-2">
							<div
								v-for="playlist in playlists"
								:key="playlist.id"
								class="flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors hover:border-primary/50"
								:class="defaultPlaylist?.id === playlist.id ? 'border-primary bg-primary/5' : 'border-muted'"
								@click="selectDefaultPlaylist(playlist)"
							>
								<img
									v-if="playlist.imageUrl"
									:src="playlist.imageUrl"
									class="size-12 rounded object-cover"
								>
								<div v-else class="size-12 rounded bg-muted flex items-center justify-center">
									<UIcon name="lucide:music" class="size-6 text-muted" />
								</div>
								<div class="flex-1 min-w-0">
									<div class="font-medium truncate">
										{{ playlist.name }}
									</div>
									<div class="text-sm text-muted">
										{{ playlist.trackCount }} tracks
									</div>
								</div>
								<UIcon
									v-if="defaultPlaylist?.id === playlist.id"
									name="lucide:check-circle"
									class="size-5 text-primary shrink-0"
								/>
							</div>
						</div>
					</div>
					<template #footer>
						<UButton variant="outline" @click="showPlaylistModal = false">
							Cancel
						</UButton>
					</template>
				</UCard>
			</template>
		</UModal>

		<!-- Sync Playlist Selector Modal -->
		<UModal v-model:open="showSyncPlaylistModal">
			<template #content>
				<UCard class="w-full max-w-lg">
					<template #header>
						<div class="flex items-center justify-between">
							<h3 class="font-semibold">
								Add Playlist to Watch
							</h3>
							<UButton
								variant="ghost"
								size="sm"
								icon="lucide:refresh-cw"
								:loading="loadingPlaylists"
								@click="loadPlaylists"
							/>
						</div>
					</template>
					<div class="max-h-[400px] overflow-y-auto">
						<div v-if="loadingPlaylists" class="flex justify-center py-8">
							<UIcon name="lucide:loader-2" class="size-8 animate-spin" />
						</div>
						<div v-else-if="playlists.length === 0" class="text-center py-8 text-muted">
							<p>No playlists found.</p>
						</div>
						<div v-else class="space-y-2">
							<div
								v-for="playlist in availableSyncPlaylists"
								:key="playlist.id"
								class="flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors hover:border-primary/50 border-muted"
								@click="addWatchedPlaylist(playlist)"
							>
								<img
									v-if="playlist.imageUrl"
									:src="playlist.imageUrl"
									class="size-12 rounded object-cover"
								>
								<div v-else class="size-12 rounded bg-muted flex items-center justify-center">
									<UIcon name="lucide:music" class="size-6 text-muted" />
								</div>
								<div class="flex-1 min-w-0">
									<div class="font-medium truncate">
										{{ playlist.name }}
									</div>
									<div class="text-sm text-muted">
										{{ playlist.trackCount }} tracks
									</div>
								</div>
								<UIcon name="lucide:plus-circle" class="size-5 text-muted shrink-0" />
							</div>
						</div>
					</div>
					<template #footer>
						<UButton variant="outline" @click="showSyncPlaylistModal = false">
							Done
						</UButton>
					</template>
				</UCard>
			</template>
		</UModal>
	</div>
</template>

<script lang="ts" setup>
	import type { SpotifyPlaylist } from "~/types/track";
	import { open as dialogOpen } from "@tauri-apps/plugin-dialog";
	import { SETTINGS_KEYS } from "~/types/track";

	const tracksStore = useTracksStore();
	const downloader = useDownloader();
	const rekordbox = useRekordbox();
	const spotify = useSpotify();
	const notify = useNotifications();
	const autoSync = useAutoSync();
	const watchFolder = useWatchFolder();

	const showOpenaiKey = ref(false);
	const saving = ref(false);

	const showInstallModal = ref(false);
	const installGuideFor = ref("");

	// Playlist selection state
	const showPlaylistModal = ref(false);
	const showSyncPlaylistModal = ref(false);
	const loadingPlaylists = ref(false);
	const playlists = ref<SpotifyPlaylist[]>([]);
	const defaultPlaylist = ref<{ id: string, name: string, imageUrl: string | null } | null>(null);

	// Auto-sync state
	const autoSyncPlaylists = ref<Array<{ id: string, name: string, imageUrl: string | null }>>([]);
	const autoSyncSettings = reactive({
		enabled: false,
		interval: "6",
		presetId: "__default__"
	});

	// Watch folder state
	const watchFolderSettings = reactive({
		enabled: false,
		path: "",
		autoStart: false
	});

	const settings = reactive({
		openaiApiKey: "",
		downloadPath: "",
		audioFormat: "mp3",
		audioBitrate: "320",
		qualityCheckEnabled: true,
		keyNotation: "standard",
		autoApproveThreshold: "high",
		sourcePreference: "youtube",
		normalizationEnabled: false,
		normalizationTargetLufs: "-14"
	});

	const systemStatus = reactive({
		ytdlp: false,
		ffmpeg: false
	});

	const audioFormatOptions = [
		{ label: "MP3", value: "mp3" },
		{ label: "FLAC", value: "flac" },
		{ label: "WAV", value: "wav" },
		{ label: "AAC", value: "aac" }
	];

	const bitrateOptions = [
		{ label: "128 kbps", value: "128" },
		{ label: "192 kbps", value: "192" },
		{ label: "256 kbps", value: "256" },
		{ label: "320 kbps (Best)", value: "320" }
	];

	const keyNotationOptions = [
		{ label: "Standard (Am, C, F#m)", value: "standard" },
		{ label: "Camelot (8A, 1B, 11A)", value: "numerical" }
	];

	const reviewThresholdOptions = [
		{ label: "High only — review medium + low", value: "high" },
		{ label: "High + Medium — review low only", value: "high_medium" },
		{ label: "All — no review needed", value: "all" }
	];

	const sourcePreferenceOptions = [
		{ label: "YouTube only", value: "youtube" },
		{ label: "YouTube + SoundCloud", value: "youtube_soundcloud" },
		{ label: "All sources", value: "all" }
	];

	const normalizationLufsOptions = [
		{ label: "-8 LUFS (Loud)", value: "-8" },
		{ label: "-11 LUFS (Club)", value: "-11" },
		{ label: "-14 LUFS (Standard)", value: "-14" },
		{ label: "-16 LUFS (Broadcast)", value: "-16" }
	];

	const syncIntervalOptions = [
		{ label: "Every 1 hour", value: "1" },
		{ label: "Every 3 hours", value: "3" },
		{ label: "Every 6 hours", value: "6" },
		{ label: "Every 12 hours", value: "12" },
		{ label: "Every 24 hours", value: "24" }
	];

	const presetOptionsForSync = computed(() => [
		{ label: "Default settings", value: "__default__" },
		...tracksStore.getPresets().map((p) => ({ label: p.name, value: p.id }))
	]);

	const availableSyncPlaylists = computed(() =>
		playlists.value.filter((p) => !autoSyncPlaylists.value.some((wp) => wp.id === p.id))
	);

	// Pipeline presets
	const pipelinePresets = computed(() => tracksStore.getPresets());

	async function deletePreset(id: string) {
		await tracksStore.deletePreset(id);
		notify.success("Preset deleted");
	}

	const hasMissingDeps = computed(() =>
		!systemStatus.ytdlp || !systemStatus.ffmpeg
	);

	onMounted(async () => {
		await loadSettings();
		await checkDependencies();
		await checkRekordboxStatus();

		// Check Spotify auth and load playlists
		const isAuth = await spotify.checkAuth();
		if (isAuth) {
			await loadPlaylists();
		}

		// Load default playlist from settings
		const savedPlaylistId = await tracksStore.getSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_ID);
		const savedPlaylistName = await tracksStore.getSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_NAME);
		const savedPlaylistImage = await tracksStore.getSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_IMAGE);

		if (savedPlaylistId && savedPlaylistName) {
			defaultPlaylist.value = {
				id: savedPlaylistId,
				name: savedPlaylistName,
				imageUrl: savedPlaylistImage || null
			};
		}
	});

	async function loadSettings() {
		await tracksStore.loadTracks();

		settings.openaiApiKey = await tracksStore.getSetting("openai_api_key") || "";
		settings.downloadPath = await tracksStore.getSetting("download_path") || await downloader.getDownloadPath();
		settings.audioFormat = await tracksStore.getSetting("audio_format") || "mp3";
		settings.audioBitrate = await tracksStore.getSetting("audio_bitrate") || "320";
		const qualityCheck = await tracksStore.getSetting("quality_check_enabled");
		// Default to true (enabled) if not set
		settings.qualityCheckEnabled = qualityCheck === null || qualityCheck === "" ? true : qualityCheck === "true";
		settings.keyNotation = await tracksStore.getSetting("key_notation") || "standard";
		settings.autoApproveThreshold = await tracksStore.getSetting(SETTINGS_KEYS.AUTO_APPROVE_THRESHOLD) || "high";
		settings.sourcePreference = await tracksStore.getSetting(SETTINGS_KEYS.SOURCE_PREFERENCE) || "youtube";
		const normEnabled = await tracksStore.getSetting(SETTINGS_KEYS.NORMALIZATION_ENABLED);
		settings.normalizationEnabled = normEnabled === "true";
		settings.normalizationTargetLufs = await tracksStore.getSetting(SETTINGS_KEYS.NORMALIZATION_TARGET_LUFS) || "-14";

		// Auto-sync settings
		autoSyncSettings.enabled = (await tracksStore.getSetting(SETTINGS_KEYS.AUTO_SYNC_ENABLED)) === "true";
		autoSyncSettings.interval = await tracksStore.getSetting(SETTINGS_KEYS.AUTO_SYNC_INTERVAL) || "6";
		autoSyncSettings.presetId = await tracksStore.getSetting(SETTINGS_KEYS.AUTO_SYNC_PRESET) || "__default__";
		try {
			const raw = await tracksStore.getSetting(SETTINGS_KEYS.AUTO_SYNC_PLAYLISTS);
			autoSyncPlaylists.value = raw ? JSON.parse(raw) : [];
		} catch {
			autoSyncPlaylists.value = [];
		}

		// Watch folder settings
		watchFolderSettings.enabled = (await tracksStore.getSetting(SETTINGS_KEYS.WATCH_FOLDER_ENABLED)) === "true";
		watchFolderSettings.path = await tracksStore.getSetting(SETTINGS_KEYS.WATCH_FOLDER_PATH) || "";
		watchFolderSettings.autoStart = (await tracksStore.getSetting(SETTINGS_KEYS.WATCH_FOLDER_AUTO_START)) === "true";
	}

	async function saveSettings() {
		saving.value = true;
		try {
			await tracksStore.setSetting("openai_api_key", settings.openaiApiKey);
			await tracksStore.setSetting("download_path", settings.downloadPath);
			await tracksStore.setSetting("audio_format", settings.audioFormat);
			await tracksStore.setSetting("audio_bitrate", settings.audioBitrate);
			await tracksStore.setSetting("quality_check_enabled", settings.qualityCheckEnabled.toString());
			await tracksStore.setSetting("key_notation", settings.keyNotation);
			await tracksStore.setSetting(SETTINGS_KEYS.AUTO_APPROVE_THRESHOLD, settings.autoApproveThreshold);
			await tracksStore.setSetting(SETTINGS_KEYS.SOURCE_PREFERENCE, settings.sourcePreference);
			await tracksStore.setSetting(SETTINGS_KEYS.NORMALIZATION_ENABLED, settings.normalizationEnabled.toString());
			await tracksStore.setSetting(SETTINGS_KEYS.NORMALIZATION_TARGET_LUFS, settings.normalizationTargetLufs);

			// Auto-sync settings
			await tracksStore.setSetting(SETTINGS_KEYS.AUTO_SYNC_ENABLED, autoSyncSettings.enabled.toString());
			await tracksStore.setSetting(SETTINGS_KEYS.AUTO_SYNC_INTERVAL, autoSyncSettings.interval);
			await tracksStore.setSetting(SETTINGS_KEYS.AUTO_SYNC_PLAYLISTS, JSON.stringify(autoSyncPlaylists.value));
			await tracksStore.setSetting(SETTINGS_KEYS.AUTO_SYNC_PRESET, autoSyncSettings.presetId === "__default__" ? "" : autoSyncSettings.presetId);

			// Watch folder settings
			await tracksStore.setSetting(SETTINGS_KEYS.WATCH_FOLDER_ENABLED, watchFolderSettings.enabled.toString());
			await tracksStore.setSetting(SETTINGS_KEYS.WATCH_FOLDER_PATH, watchFolderSettings.path);
			await tracksStore.setSetting(SETTINGS_KEYS.WATCH_FOLDER_AUTO_START, watchFolderSettings.autoStart.toString());

			// Restart auto-sync with new settings
			autoSync.stopAutoSync();
			if (autoSyncSettings.enabled) {
				await autoSync.startAutoSync();
			}

			notify.success("Settings saved successfully");
		} catch (e) {
			notify.error("Failed to save settings");
		} finally {
			saving.value = false;
		}
	}

	async function checkDependencies() {
		systemStatus.ytdlp = await downloader.checkYtDlpInstalled();
		systemStatus.ffmpeg = await downloader.checkFfmpegInstalled();
	}

	async function checkRekordboxStatus() {
		try {
			await rekordbox.checkStatus();
		} catch (e) {
			console.error("Failed to check Rekordbox status:", e);
		}
	}

	async function browseDownloadPath() {
		const selected = await dialogOpen({
			directory: true,
			multiple: false,
			title: "Select Download Location"
		});
		if (selected) {
			settings.downloadPath = selected as string;
		}
	}

	function openInstallGuide(tool: string) {
		installGuideFor.value = tool;
		showInstallModal.value = true;
	}

	async function loadPlaylists() {
		loadingPlaylists.value = true;
		try {
			playlists.value = await spotify.getPlaylists();
		} finally {
			loadingPlaylists.value = false;
		}
	}

	async function selectDefaultPlaylist(playlist: SpotifyPlaylist) {
		defaultPlaylist.value = {
			id: playlist.id,
			name: playlist.name,
			imageUrl: playlist.imageUrl
		};

		// Save to settings
		await tracksStore.setSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_ID, playlist.id);
		await tracksStore.setSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_NAME, playlist.name);
		await tracksStore.setSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_IMAGE, playlist.imageUrl || "");

		showPlaylistModal.value = false;
	}

	// Auto-sync playlist management
	function addWatchedPlaylist(playlist: SpotifyPlaylist) {
		autoSyncPlaylists.value.push({
			id: playlist.id,
			name: playlist.name,
			imageUrl: playlist.imageUrl
		});
		showSyncPlaylistModal.value = false;
	}

	function removeWatchedPlaylist(id: string) {
		autoSyncPlaylists.value = autoSyncPlaylists.value.filter((p) => p.id !== id);
	}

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

	// Watch folder
	async function browseWatchFolder() {
		const selected = await dialogOpen({
			directory: true,
			multiple: false,
			title: "Select Watch Folder"
		});
		if (selected) {
			watchFolderSettings.path = selected as string;
		}
	}

	async function clearDefaultPlaylist() {
		defaultPlaylist.value = null;

		// Clear from settings
		await tracksStore.setSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_ID, "");
		await tracksStore.setSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_NAME, "");
		await tracksStore.setSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_IMAGE, "");
	}
</script>
