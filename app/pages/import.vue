<template>
	<div class="py-6">
		<div class="mb-6">
			<h1 class="text-2xl font-bold mb-2">Import Tracks</h1>
			<p class="text-muted">Import tracks from Spotify, match with YouTube, and download.</p>
		</div>

		<!-- Stepper -->
		<div class="mb-6">
			<UStepper v-model="currentStep" :items="steps" />
		</div>

		<!-- Step Content -->
		<UCard class="min-h-[400px]">
			<!-- Step 1: Playlist -->
			<ImportStepPlaylist
				v-if="currentStep === 0"
				:is-authenticated="spotify.isAuthenticated.value"
				:is-connecting="spotify.isLoading.value"
				:is-loading="loadingPlaylists"
				:playlists="playlists"
				:selected-playlist="selectedPlaylist"
				:show-selector="showPlaylistSelector"
				:is-default-playlist="hasDefaultPlaylist"
				@connect="spotify.openLoginWindow()"
				@refresh="loadPlaylists"
				@select="selectPlaylist"
				@show-selector="showPlaylistSelector = true"
				@hide-selector="showPlaylistSelector = false"
			/>

			<!-- Step 2: Tracks -->
			<ImportStepTracks
				v-if="currentStep === 1"
				:tracks="spotifyTracks"
				:selected-ids="selectedTracks"
				:library-keys="libraryTrackKeys"
				:is-loading="loadingTracks"
				:is-loading-more="loadingMoreTracks"
				:has-more="hasMoreTracks"
				:remaining-count="remainingTracksCount"
				:total-in-playlist="totalTracksInPlaylist"
				:page-size="TRACKS_PAGE_SIZE"
				:playlist-name="selectedPlaylist?.name || ''"
				@toggle="toggleTrack"
				@select-all="selectAllTracks"
				@deselect-all="deselectAllTracks"
				@load-more="loadMoreTracks"
			/>

			<!-- Step 3: Matching -->
			<ImportStepMatching
				v-if="currentStep === 2"
				:is-matching="matcher.isMatching.value"
				:progress="matcher.progress.value"
				:results="matchResultsArray"
				:stats="matchStats"
			/>

			<!-- Step 4: Download -->
			<ImportStepDownload
				v-if="currentStep === 3"
				:is-downloading="downloader.isDownloading.value"
				:progress="downloadProgress"
				:current-download-progress="downloader.currentDownload.value?.progress"
				:download-path="downloadPath"
			/>

			<!-- Step 5: Rekordbox -->
			<ImportStepRekordbox
				v-if="currentStep === 4"
				:is-importing="importProgress.isImporting"
				:is-checking-status="rekordbox.isLoading.value"
				:is-complete="importComplete"
				:status="rekordbox.status.value"
				:error="importError"
				:tracks-count="downloadedTrackIds.length"
				:completed-count="importProgress.completed"
				@refresh-status="checkRekordboxStatus"
				@reset="resetImport"
			/>
		</UCard>

		<!-- Navigation -->
		<ImportWizardNavigation
			v-if="!importComplete"
			:show-back="currentStep > 0"
			:show-next="currentStep < steps.length - 1 || currentStep === 4"
			:can-proceed="canProceed"
			:loading="isProcessing"
			:disabled="isProcessing"
			:next-label="getNextButtonText()"
			:next-icon="currentStep === 4 ? 'lucide:disc-3' : 'lucide:arrow-right'"
			@back="previousStep"
			@next="nextStep"
		/>

		<!-- Quality Review Modal -->
		<QualityReviewModal
			:show="showQualityReview"
			:track-title="qualityReviewTrack?.title || ''"
			:track-artist="qualityReviewTrack?.artist || ''"
			:file-path="qualityReviewTrack?.localPath || ''"
			@approve="handleQualityApprove"
			@reject="handleQualityReject"
			@close="handleQualityClose"
		/>
	</div>
</template>

<script lang="ts" setup>
import type { SpotifyPlaylist, SpotifyTrack, YouTubeSearchResult, AIMatchResult } from '~/types/track'
import { SETTINGS_KEYS } from '~/types/track'
import type { MatchResultItem } from '~/components/Import/StepMatching.vue'

const tracksStore = useTracksStore()
const spotify = useSpotify()
const youtube = useYouTube()
const matcher = useAIMatcher()
const downloader = useDownloader()
const rekordbox = useRekordbox()

// Default playlist from settings
const hasDefaultPlaylist = ref(false)
const showPlaylistSelector = ref(false)

const currentStep = ref(0)
const steps = [
	{ title: 'Select Playlist', icon: 'lucide:list-music' },
	{ title: 'Choose Tracks', icon: 'lucide:check-square' },
	{ title: 'Match & Review', icon: 'lucide:brain' },
	{ title: 'Download', icon: 'lucide:download' },
	{ title: 'Import to Rekordbox', icon: 'lucide:disc-3' }
]

// Step 1 state
const playlists = ref<SpotifyPlaylist[]>([])
const loadingPlaylists = ref(false)
const selectedPlaylist = ref<SpotifyPlaylist | null>(null)

// Step 2 state
const TRACKS_PAGE_SIZE = 50
const spotifyTracks = ref<SpotifyTrack[]>([])
const loadingTracks = ref(false)
const loadingMoreTracks = ref(false)
const selectedTracks = ref<string[]>([])
const libraryTrackKeys = ref<Set<string>>(new Set())
const totalTracksInPlaylist = ref(0)
const previousOffset = ref<number | null>(null)

// Step 3 state
const matchResults = ref<Map<string, { youtubeResult: YouTubeSearchResult | null, matchResult: AIMatchResult }>>(new Map())

// Step 4 state
const downloadProgress = reactive({ completed: 0, total: 0 })
const downloadPath = ref('')

// Quality review state
const showQualityReview = ref(false)
const qualityReviewTrack = ref<{ id: string; title: string; artist: string; localPath: string } | null>(null)
const pendingQualityReviews = ref<Array<{ id: string; title: string; artist: string; localPath: string }>>([])
const qualityCheckEnabled = computed(() => tracksStore.qualityCheckEnabled)

// Step 5 state
const importProgress = reactive({ completed: 0, total: 0, isImporting: false })
const downloadedTrackIds = ref<string[]>([])
const importComplete = ref(false)
const importError = ref<string | null>(null)

const isProcessing = computed(() =>
	loadingPlaylists.value || loadingTracks.value || loadingMoreTracks.value || matcher.isMatching.value || downloader.isDownloading.value || importProgress.isImporting
)

const hasMoreTracks = computed(() =>
	previousOffset.value !== null && previousOffset.value > 0
)

const remainingTracksCount = computed(() =>
	previousOffset.value ?? 0
)

const matchResultsArray = computed((): MatchResultItem[] => {
	return Array.from(matchResults.value.entries()).map(([trackId, match]) => ({
		trackId,
		spotifyTrack: spotifyTracks.value.find(t => t.id === trackId),
		youtubeResult: match.youtubeResult,
		matchResult: match.matchResult
	}))
})

const matchStats = computed(() => {
	const stats = { high: 0, medium: 0, low: 0 }
	for (const match of matchResultsArray.value) {
		if (match.matchResult?.confidence === 'high') stats.high++
		else if (match.matchResult?.confidence === 'medium') stats.medium++
		else stats.low++
	}
	return stats
})

const canProceed = computed(() => {
	switch (currentStep.value) {
		case 0: return selectedPlaylist.value !== null
		case 1: return selectedTracks.value.length > 0
		case 2: return matchResults.value.size > 0 && !matcher.isMatching.value
		case 3: return downloadProgress.completed > 0 && !downloader.isDownloading.value
		case 4:
			return !rekordbox.status.value?.rekordbox_running &&
				rekordbox.status.value?.database_accessible &&
				downloadedTrackIds.value.length > 0 &&
				!importComplete.value
		default: return false
	}
})

onMounted(async () => {
	const isAuth = await spotify.checkAuth()
	if (isAuth) {
		await loadPlaylists()
	}

	await tracksStore.loadTracks()
	libraryTrackKeys.value = new Set(
		tracksStore.tracks.map(t => `${t.title.toLowerCase()}|${(t.artist || '').toLowerCase()}`)
	)

	downloadPath.value = await downloader.getDownloadPath()

	const defaultPlaylistId = await tracksStore.getSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_ID)
	const defaultPlaylistName = await tracksStore.getSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_NAME)
	const defaultPlaylistImage = await tracksStore.getSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_IMAGE)

	if (defaultPlaylistId && defaultPlaylistName) {
		hasDefaultPlaylist.value = true
		const fullPlaylist = playlists.value.find(p => p.id === defaultPlaylistId)
		if (fullPlaylist) {
			selectedPlaylist.value = fullPlaylist
		} else {
			selectedPlaylist.value = {
				id: defaultPlaylistId,
				name: defaultPlaylistName,
				imageUrl: defaultPlaylistImage || null,
				description: null,
				trackCount: 0,
				owner: ''
			}
		}
	}
})

async function loadPlaylists() {
	loadingPlaylists.value = true
	try {
		playlists.value = await spotify.getPlaylists()
	} finally {
		loadingPlaylists.value = false
	}
}

function selectPlaylist(playlist: SpotifyPlaylist) {
	selectedPlaylist.value = playlist
	showPlaylistSelector.value = false
}

async function loadPlaylistTracks() {
	if (!selectedPlaylist.value) return

	loadingTracks.value = true
	try {
		spotifyTracks.value = []
		previousOffset.value = null
		totalTracksInPlaylist.value = 0

		const initialPage = await spotify.getPlaylistTracksPage(selectedPlaylist.value.id, 0, 1)
		totalTracksInPlaylist.value = initialPage.total

		const lastPageOffset = Math.max(0, initialPage.total - TRACKS_PAGE_SIZE)
		const page = await spotify.getPlaylistTracksPage(selectedPlaylist.value.id, lastPageOffset, TRACKS_PAGE_SIZE)
		spotifyTracks.value = page.tracks

		previousOffset.value = lastPageOffset
		sortTracksByDate()

		selectedTracks.value = spotifyTracks.value
			.filter(t => !isTrackInLibrary(t))
			.map(t => t.id)
	} finally {
		loadingTracks.value = false
	}
}

function isTrackInLibrary(track: SpotifyTrack): boolean {
	const key = `${track.title.toLowerCase()}|${track.artist.toLowerCase()}`
	return libraryTrackKeys.value.has(key)
}

function toggleTrack(trackId: string) {
	const index = selectedTracks.value.indexOf(trackId)
	if (index >= 0) {
		selectedTracks.value.splice(index, 1)
	} else {
		selectedTracks.value.push(trackId)
	}
}

function selectAllTracks() {
	selectedTracks.value = spotifyTracks.value
		.filter(t => !isTrackInLibrary(t))
		.map(t => t.id)
}

function deselectAllTracks() {
	selectedTracks.value = []
}

async function loadMoreTracks() {
	if (!selectedPlaylist.value || previousOffset.value === null || previousOffset.value <= 0 || loadingMoreTracks.value) return

	loadingMoreTracks.value = true
	try {
		const fetchSize = Math.min(TRACKS_PAGE_SIZE, previousOffset.value)
		const newOffset = previousOffset.value - fetchSize

		const page = await spotify.getPlaylistTracksPage(
			selectedPlaylist.value.id,
			newOffset,
			fetchSize
		)

		spotifyTracks.value.push(...page.tracks)
		previousOffset.value = newOffset
		sortTracksByDate()

		const newTrackIds = page.tracks
			.filter(t => !isTrackInLibrary(t))
			.map(t => t.id)
		selectedTracks.value.push(...newTrackIds)
	} finally {
		loadingMoreTracks.value = false
	}
}

function sortTracksByDate() {
	spotifyTracks.value.sort((a, b) =>
		new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime()
	)
}

function getTrackById(id: string): SpotifyTrack | undefined {
	return spotifyTracks.value.find(t => t.id === id)
}

async function startMatching() {
	const tracksToMatch = spotifyTracks.value.filter(t => selectedTracks.value.includes(t.id))
	matchResults.value = await matcher.matchTracks(tracksToMatch, youtube.searchTrack)
}

async function startDownload() {
	const tracksToDownload: any[] = []
	downloadedTrackIds.value = []
	pendingQualityReviews.value = []

	for (const [trackId, match] of matchResults.value) {
		if (!match.youtubeResult) continue

		const spotifyTrack = getTrackById(trackId)
		if (!spotifyTrack) continue

		const id = `sp_${spotifyTrack.id}_${Date.now()}`
		await tracksStore.addTrack({
			id,
			spotifyId: spotifyTrack.id,
			rekordboxId: null,
			title: spotifyTrack.title,
			artist: spotifyTrack.artist,
			album: spotifyTrack.album,
			duration: spotifyTrack.duration,
			bpm: null,
			key: null,
			genre: null,
			youtubeId: match.youtubeResult.id,
			localPath: null,
			status: 'matched',
			matchConfidence: match.matchResult.confidence,
			matchReason: match.matchResult.reason,
			addedToSpotifyAt: spotifyTrack.addedAt,
			matchedAt: new Date().toISOString(),
			downloadedAt: null,
			importedAt: null,
		})

		tracksToDownload.push({
			...tracksStore.tracks.find(t => t.id === id),
			id,
			youtubeId: match.youtubeResult.id
		})
	}

	downloadProgress.total = tracksToDownload.length
	downloadProgress.completed = 0

	await downloader.downloadTracks(
		tracksToDownload,
		(track, path, error) => {
			downloadProgress.completed++
			if (path) {
				if (qualityCheckEnabled.value) {
					pendingQualityReviews.value.push({
						id: track.id,
						title: track.title,
						artist: track.artist || 'Unknown Artist',
						localPath: path
					})
				} else {
					downloadedTrackIds.value.push(track.id)
				}
			} else {
				console.warn(`Download failed for ${track.title}:`, error)
			}
		}
	)

	if (qualityCheckEnabled.value && pendingQualityReviews.value.length > 0) {
		showNextQualityReview()
	}
}

function showNextQualityReview() {
	const nextTrack = pendingQualityReviews.value[0]
	if (nextTrack) {
		qualityReviewTrack.value = nextTrack
		showQualityReview.value = true
	}
}

async function handleQualityApprove() {
	if (!qualityReviewTrack.value) return

	downloadedTrackIds.value.push(qualityReviewTrack.value.id)
	pendingQualityReviews.value.shift()
	qualityReviewTrack.value = null
	showQualityReview.value = false

	if (pendingQualityReviews.value.length > 0) {
		await nextTick()
		showNextQualityReview()
	}
}

async function handleQualityReject() {
	if (!qualityReviewTrack.value) return

	try {
		const { remove } = await import('@tauri-apps/plugin-fs')
		await remove(qualityReviewTrack.value.localPath)
	} catch (e) {
		console.error('Failed to delete file:', e)
	}

	await tracksStore.removeTrack(qualityReviewTrack.value.id)
	pendingQualityReviews.value.shift()
	qualityReviewTrack.value = null
	showQualityReview.value = false

	if (pendingQualityReviews.value.length > 0) {
		await nextTick()
		showNextQualityReview()
	}
}

function handleQualityClose() {
	if (qualityReviewTrack.value) {
		downloadedTrackIds.value.push(qualityReviewTrack.value.id)
		pendingQualityReviews.value.shift()
	}
	qualityReviewTrack.value = null
	showQualityReview.value = false

	if (pendingQualityReviews.value.length > 0) {
		nextTick(() => showNextQualityReview())
	}
}

async function nextStep() {
	if (currentStep.value === 0) {
		await loadPlaylistTracks()
	} else if (currentStep.value === 1) {
		await startMatching()
	} else if (currentStep.value === 2) {
		await startDownload()
	} else if (currentStep.value === 3) {
		await checkRekordboxStatus()
	} else if (currentStep.value === 4) {
		await startRekordboxImport()
		return
	}

	currentStep.value++
}

function previousStep() {
	currentStep.value--
}

async function resetImport() {
	currentStep.value = 0
	spotifyTracks.value = []
	selectedTracks.value = []
	totalTracksInPlaylist.value = 0
	previousOffset.value = null
	matchResults.value = new Map()
	downloadProgress.completed = 0
	downloadProgress.total = 0
	downloadedTrackIds.value = []
	importProgress.completed = 0
	importProgress.total = 0
	importProgress.isImporting = false
	importComplete.value = false
	importError.value = null
	showPlaylistSelector.value = false

	const defaultPlaylistId = await tracksStore.getSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_ID)
	const defaultPlaylistName = await tracksStore.getSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_NAME)
	const defaultPlaylistImage = await tracksStore.getSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_IMAGE)

	if (defaultPlaylistId && defaultPlaylistName) {
		hasDefaultPlaylist.value = true
		const fullPlaylist = playlists.value.find(p => p.id === defaultPlaylistId)
		if (fullPlaylist) {
			selectedPlaylist.value = fullPlaylist
		} else {
			selectedPlaylist.value = {
				id: defaultPlaylistId,
				name: defaultPlaylistName,
				imageUrl: defaultPlaylistImage || null,
				description: null,
				trackCount: 0,
				owner: ''
			}
		}
	} else {
		hasDefaultPlaylist.value = false
		selectedPlaylist.value = null
	}
}

async function checkRekordboxStatus() {
	try {
		await rekordbox.checkStatus()
	} catch (e) {
		console.error('Failed to check Rekordbox status:', e)
	}
}

async function startRekordboxImport() {
	await tracksStore.loadTracks()

	const tracksToImport = tracksStore.tracks.filter(t =>
		downloadedTrackIds.value.includes(t.id) && t.localPath
	)

	if (tracksToImport.length === 0) {
		importError.value = 'No tracks with downloaded files found. Downloads may have failed.'
		return
	}

	importError.value = null

	if (rekordbox.status.value?.rekordbox_running) {
		return
	}

	importProgress.isImporting = true
	importProgress.total = tracksToImport.length
	importProgress.completed = 0

	try {
		await rekordbox.importToRekordbox(tracksToImport)

		for (const track of tracksToImport) {
			await tracksStore.updateTrack(track.id, {
				status: 'imported',
				importedAt: new Date().toISOString()
			})
		}

		importProgress.completed = tracksToImport.length
		importComplete.value = true
	} catch (e) {
		console.error('Failed to import to Rekordbox:', e)
		importError.value = e instanceof Error ? e.message : 'Failed to import to Rekordbox'
	} finally {
		importProgress.isImporting = false
	}
}

function getNextButtonText(): string {
	switch (currentStep.value) {
		case 0: return 'Load Tracks'
		case 1: return 'Start Matching'
		case 2: return 'Download All'
		case 3: return 'Import to Rekordbox'
		case 4: return 'Start Import'
		default: return 'Next'
	}
}
</script>
