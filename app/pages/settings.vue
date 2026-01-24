<template>
	<div class="py-6">
		<div class="mb-6">
			<h1 class="text-2xl font-bold mb-2">Settings</h1>
			<p class="text-muted">Configure MixVault preferences</p>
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
								/>
								<div v-else class="size-12 rounded bg-muted flex items-center justify-center">
									<UIcon name="lucide:music" class="size-6 text-muted" />
								</div>
								<div class="flex-1 min-w-0">
									<div class="font-medium truncate">{{ defaultPlaylist.name }}</div>
									<div class="text-sm text-muted">Default playlist</div>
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
								@click="showPlaylistModal = true"
								:loading="loadingPlaylists"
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
							<div class="font-medium">Auto-match tracks</div>
							<div class="text-sm text-muted">Automatically match new tracks using AI</div>
						</div>
						<USwitch v-model="settings.autoMatch" />
					</div>

					<div class="flex items-center justify-between">
						<div>
							<div class="font-medium">Auto-download high confidence matches</div>
							<div class="text-sm text-muted">Automatically download tracks with high confidence matches</div>
						</div>
						<USwitch v-model="settings.autoDownload" />
					</div>

					<div class="flex items-center justify-between">
						<div>
							<div class="font-medium">Quality check after download</div>
							<div class="text-sm text-muted">Show spectrogram to verify audio quality before saving</div>
						</div>
						<USwitch v-model="settings.qualityCheckEnabled" />
					</div>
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
							<div class="font-medium">Rekordbox Status</div>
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
							<div class="font-medium">Database Access</div>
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
						<h3 class="font-semibold">Install {{ installGuideFor }}</h3>
					</template>
					<div class="space-y-4">
						<div v-if="installGuideFor === 'ytdlp'">
							<p class="mb-4">Install yt-dlp using Homebrew:</p>
							<pre class="bg-muted p-4 rounded text-sm overflow-x-auto">brew install yt-dlp</pre>
						</div>
						<div v-else-if="installGuideFor === 'ffmpeg'">
							<p class="mb-4">Install ffmpeg using Homebrew:</p>
							<pre class="bg-muted p-4 rounded text-sm overflow-x-auto">brew install ffmpeg</pre>
						</div>
					</div>
					<template #footer>
						<UButton @click="showInstallModal = false">Close</UButton>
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
							<h3 class="font-semibold">Select Default Playlist</h3>
							<UButton
								variant="ghost"
								size="sm"
								icon="lucide:refresh-cw"
								@click="loadPlaylists"
								:loading="loadingPlaylists"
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
								/>
								<div v-else class="size-12 rounded bg-muted flex items-center justify-center">
									<UIcon name="lucide:music" class="size-6 text-muted" />
								</div>
								<div class="flex-1 min-w-0">
									<div class="font-medium truncate">{{ playlist.name }}</div>
									<div class="text-sm text-muted">{{ playlist.trackCount }} tracks</div>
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
						<UButton variant="outline" @click="showPlaylistModal = false">Cancel</UButton>
					</template>
				</UCard>
			</template>
		</UModal>
	</div>
</template>

<script lang="ts" setup>
import { open as shellOpen } from '@tauri-apps/plugin-shell'
import { open as dialogOpen } from '@tauri-apps/plugin-dialog'
import type { SpotifyPlaylist } from '~/types/track'
import { SETTINGS_KEYS } from '~/types/track'

const tracksStore = useTracksStore()
const downloader = useDownloader()
const rekordbox = useRekordbox()
const spotify = useSpotify()
const notify = useNotifications()

const showOpenaiKey = ref(false)
const saving = ref(false)

const showInstallModal = ref(false)
const installGuideFor = ref('')

// Playlist selection state
const showPlaylistModal = ref(false)
const loadingPlaylists = ref(false)
const playlists = ref<SpotifyPlaylist[]>([])
const defaultPlaylist = ref<{ id: string; name: string; imageUrl: string | null } | null>(null)

const settings = reactive({
	openaiApiKey: '',
	downloadPath: '',
	audioFormat: 'mp3',
	audioBitrate: '320',
	autoMatch: false,
	autoDownload: false,
	qualityCheckEnabled: true
})

const systemStatus = reactive({
	ytdlp: false,
	ffmpeg: false
})

const audioFormatOptions = [
	{ label: 'MP3', value: 'mp3' },
	{ label: 'FLAC', value: 'flac' },
	{ label: 'WAV', value: 'wav' },
	{ label: 'AAC', value: 'aac' }
]

const bitrateOptions = [
	{ label: '128 kbps', value: '128' },
	{ label: '192 kbps', value: '192' },
	{ label: '256 kbps', value: '256' },
	{ label: '320 kbps (Best)', value: '320' }
]

const hasMissingDeps = computed(() =>
	!systemStatus.ytdlp || !systemStatus.ffmpeg
)

onMounted(async () => {
	await loadSettings()
	await checkDependencies()
	await checkRekordboxStatus()

	// Check Spotify auth and load playlists
	const isAuth = await spotify.checkAuth()
	if (isAuth) {
		await loadPlaylists()
	}

	// Load default playlist from settings
	const savedPlaylistId = await tracksStore.getSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_ID)
	const savedPlaylistName = await tracksStore.getSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_NAME)
	const savedPlaylistImage = await tracksStore.getSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_IMAGE)

	if (savedPlaylistId && savedPlaylistName) {
		defaultPlaylist.value = {
			id: savedPlaylistId,
			name: savedPlaylistName,
			imageUrl: savedPlaylistImage || null
		}
	}
})

async function loadSettings() {
	await tracksStore.loadTracks()

	settings.openaiApiKey = await tracksStore.getSetting('openai_api_key') || ''
	settings.downloadPath = await tracksStore.getSetting('download_path') || await downloader.getDownloadPath()
	settings.audioFormat = await tracksStore.getSetting('audio_format') || 'mp3'
	settings.audioBitrate = await tracksStore.getSetting('audio_bitrate') || '320'
	settings.autoMatch = (await tracksStore.getSetting('auto_match')) === 'true'
	settings.autoDownload = (await tracksStore.getSetting('auto_download')) === 'true'
	const qualityCheck = await tracksStore.getSetting('quality_check_enabled')
	// Default to true (enabled) if not set
	settings.qualityCheckEnabled = qualityCheck === null || qualityCheck === '' ? true : qualityCheck === 'true'
}

async function saveSettings() {
	saving.value = true
	try {
		await tracksStore.setSetting('openai_api_key', settings.openaiApiKey)
		await tracksStore.setSetting('download_path', settings.downloadPath)
		await tracksStore.setSetting('audio_format', settings.audioFormat)
		await tracksStore.setSetting('audio_bitrate', settings.audioBitrate)
		await tracksStore.setSetting('auto_match', settings.autoMatch.toString())
		await tracksStore.setSetting('auto_download', settings.autoDownload.toString())
		await tracksStore.setSetting('quality_check_enabled', settings.qualityCheckEnabled.toString())
		notify.success('Settings saved successfully')
	} catch (e) {
		notify.error('Failed to save settings')
	} finally {
		saving.value = false
	}
}

async function checkDependencies() {
	systemStatus.ytdlp = await downloader.checkYtDlpInstalled()
	systemStatus.ffmpeg = await downloader.checkFfmpegInstalled()
}

async function checkRekordboxStatus() {
	try {
		await rekordbox.checkStatus()
	} catch (e) {
		console.error('Failed to check Rekordbox status:', e)
	}
}

async function browseDownloadPath() {
	const selected = await dialogOpen({
		directory: true,
		multiple: false,
		title: 'Select Download Location'
	})
	if (selected) {
		settings.downloadPath = selected as string
	}
}

function openInstallGuide(tool: string) {
	installGuideFor.value = tool
	showInstallModal.value = true
}

async function loadPlaylists() {
	loadingPlaylists.value = true
	try {
		playlists.value = await spotify.getPlaylists()
	} finally {
		loadingPlaylists.value = false
	}
}

async function selectDefaultPlaylist(playlist: SpotifyPlaylist) {
	defaultPlaylist.value = {
		id: playlist.id,
		name: playlist.name,
		imageUrl: playlist.imageUrl
	}

	// Save to settings
	await tracksStore.setSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_ID, playlist.id)
	await tracksStore.setSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_NAME, playlist.name)
	await tracksStore.setSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_IMAGE, playlist.imageUrl || '')

	showPlaylistModal.value = false
}

async function clearDefaultPlaylist() {
	defaultPlaylist.value = null

	// Clear from settings
	await tracksStore.setSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_ID, '')
	await tracksStore.setSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_NAME, '')
	await tracksStore.setSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_IMAGE, '')
}
</script>
