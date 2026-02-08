<template>
	<div class="py-6">
		<div class="mb-6">
			<h1 class="text-2xl font-bold mb-2">
				Import Tracks
			</h1>
			<p class="text-muted">
				Import tracks from Spotify, local files, or URLs.
			</p>
		</div>

		<!-- Import Mode Tabs -->
		<UTabs v-model="importMode" :items="importModes" class="mb-6" />

		<!-- Spotify Playlist Mode -->
		<template v-if="importMode === 'spotify'">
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
					:sync-history="syncHistory"
					:sync-mode="syncMode"
					@connect="spotify.openLoginWindow()"
					@refresh="loadPlaylists"
					@select="selectPlaylist"
					@show-selector="showPlaylistSelector = true"
					@hide-selector="showPlaylistSelector = false"
					@update:sync-mode="syncMode = $event"
				/>

				<!-- Step 2: Tracks -->
				<ImportStepTracks
					v-if="currentStep === 1"
					:tracks="spotifyTracks"
					:selected-ids="selectedTracks"
					:duplicate-map="duplicateMap"
					:is-loading="loadingTracks"
					:is-loading-more="loadingMoreTracks"
					:has-more="hasMoreTracks"
					:remaining-count="remainingTracksCount"
					:total-in-playlist="totalTracksInPlaylist"
					:page-size="TRACKS_PAGE_SIZE"
					:playlist-name="selectedPlaylist?.name || ''"
					:sync-mode="syncMode"
					@toggle="toggleTrack"
					@select-all="selectAllTracks"
					@deselect-all="deselectAllTracks"
					@load-more="loadMoreTracks"
					@reorder="reorderTracks"
				/>

			<!-- Step 3: Configure & Submit -->
			<ImportStepSubmit
				v-if="currentStep === 2"
				v-model:matching-concurrency="matchingConcurrency"
				v-model:download-concurrency="downloadConcurrency"
				:tracks-count="selectedTracks.length"
				:playlist-name="selectedPlaylist?.name || ''"
				:audio-format="tracksStore.audioFormat"
				:audio-quality="tracksStore.audioQuality"
				:quality-check-enabled="tracksStore.qualityCheckEnabled"
				:auto-approve-threshold="tracksStore.settings[SETTINGS_KEYS.AUTO_APPROVE_THRESHOLD] || 'high'"
				:normalization-enabled="tracksStore.normalizationEnabled"
				:normalization-target-lufs="tracksStore.settings[SETTINGS_KEYS.NORMALIZATION_TARGET_LUFS] || '-14'"
				@apply-preset="applyPreset"
				@update:target-playlist-id="targetPlaylistId = $event"
				@update:target-playlist-name="targetPlaylistName = $event"
			/>
		</UCard>

		<!-- Navigation -->
		<ImportWizardNavigation
			:show-back="currentStep > 0"
			:show-next="true"
			:can-proceed="canProceed"
			:loading="isProcessing"
			:disabled="isProcessing"
			:next-label="getNextButtonText()"
			:next-icon="currentStep === 2 ? 'lucide:rocket' : 'lucide:arrow-right'"
			@back="previousStep"
			@next="nextStep"
		/>
		</template>

		<!-- Local Files Mode -->
		<ImportLocalFileImport
			v-else-if="importMode === 'local'"
		/>

		<!-- URL Import Mode -->
		<ImportUrlImport
			v-else-if="importMode === 'url'"
		/>
	</div>
</template>

<script lang="ts" setup>
	import type { SpotifyPlaylist, SpotifyTrack, SyncHistory } from "~/types/track";
	import type { PipelinePreset } from "~/types/pipeline";
	import { PIPELINE } from "~/constants";
	import { SETTINGS_KEYS } from "~/types/track";

	import type { DuplicateResult } from "~/composables/useDuplicateDetection";

	const tracksStore = useTracksStore();
	const pipelineStore = usePipelineStore();
	const spotify = useSpotify();
	const executor = usePipelineExecutor();
	const duplicates = useDuplicateDetection();
	const router = useRouter();

	// Import mode tabs
	const importMode = ref("spotify");
	const importModes = [
		{ label: "Spotify Playlist", value: "spotify", icon: "logos:spotify-icon" },
		{ label: "Local Files", value: "local", icon: "lucide:folder-open" },
		{ label: "URL Import", value: "url", icon: "lucide:link" }
	];

	// Default playlist from settings
	const hasDefaultPlaylist = ref(false);
	const showPlaylistSelector = ref(false);

	// Sync mode
	const syncMode = ref<"all" | "new_only">("all");
	const syncHistory = ref<SyncHistory | null>(null);

	const currentStep = ref(0);
	const steps = [
		{ title: "Select Playlist", icon: "lucide:list-music" },
		{ title: "Choose Tracks", icon: "lucide:check-square" },
		{ title: "Configure & Submit", icon: "lucide:rocket" }
	];

	// Step 1 state
	const playlists = ref<SpotifyPlaylist[]>([]);
	const loadingPlaylists = ref(false);
	const selectedPlaylist = ref<SpotifyPlaylist | null>(null);

	// Step 2 state
	const TRACKS_PAGE_SIZE = 50;
	const spotifyTracks = ref<SpotifyTrack[]>([]);
	const loadingTracks = ref(false);
	const loadingMoreTracks = ref(false);
	const selectedTracks = ref<string[]>([]);
	const totalTracksInPlaylist = ref(0);
	const previousOffset = ref<number | null>(null);

	// Step 3 state
	const matchingConcurrency = ref(PIPELINE.DEFAULT_MATCHING_CONCURRENCY);
	const downloadConcurrency = ref(PIPELINE.DEFAULT_DOWNLOAD_CONCURRENCY);
	const isSubmitting = ref(false);
	const targetPlaylistId = ref<string | null>(null);
	const targetPlaylistName = ref<string | null>(null);

	const duplicateMap = computed(() => {
		const map = new Map<string, DuplicateResult>();
		for (const track of spotifyTracks.value) {
			map.set(track.id, duplicates.checkDuplicate(track.title, track.artist, track.id));
		}
		return map;
	});

	const isProcessing = computed(() =>
		loadingPlaylists.value || loadingTracks.value || loadingMoreTracks.value || isSubmitting.value
	);

	const hasMoreTracks = computed(() =>
		previousOffset.value !== null && previousOffset.value > 0
	);

	const remainingTracksCount = computed(() =>
		previousOffset.value ?? 0
	);

	const canProceed = computed(() => {
		switch (currentStep.value) {
		case 0: return selectedPlaylist.value !== null;
		case 1: return selectedTracks.value.length > 0;
		case 2: return selectedTracks.value.length > 0 && !isSubmitting.value;
		default: return false;
		}
	});

	onMounted(async () => {
		const isAuth = await spotify.checkAuth();
		if (isAuth) {
			await loadPlaylists();
		}

		await tracksStore.loadTracks();

		const defaultPlaylistId = await tracksStore.getSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_ID);
		const defaultPlaylistName = await tracksStore.getSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_NAME);
		const defaultPlaylistImage = await tracksStore.getSetting(SETTINGS_KEYS.DEFAULT_PLAYLIST_IMAGE);

		if (defaultPlaylistId && defaultPlaylistName) {
			hasDefaultPlaylist.value = true;
			const fullPlaylist = playlists.value.find((p) => p.id === defaultPlaylistId);
			if (fullPlaylist) {
				selectedPlaylist.value = fullPlaylist;
			} else {
				selectedPlaylist.value = {
					id: defaultPlaylistId,
					name: defaultPlaylistName,
					imageUrl: defaultPlaylistImage || null,
					description: null,
					trackCount: 0,
					owner: ""
				};
			}
		}
	});

	async function loadPlaylists() {
		loadingPlaylists.value = true;
		try {
			playlists.value = await spotify.getPlaylists();
		} finally {
			loadingPlaylists.value = false;
		}
	}

	async function selectPlaylist(playlist: SpotifyPlaylist) {
		selectedPlaylist.value = playlist;
		showPlaylistSelector.value = false;

		// Look up sync history for this playlist
		const history = await tracksStore.getLastSyncForPlaylist(playlist.id);
		syncHistory.value = history;
		// Default to "new_only" if there's sync history
		syncMode.value = history ? "new_only" : "all";
	}

	async function loadPlaylistTracks() {
		if (!selectedPlaylist.value) return;

		loadingTracks.value = true;
		try {
			spotifyTracks.value = [];
			previousOffset.value = null;
			totalTracksInPlaylist.value = 0;

			// When syncing new tracks only, use the sinceDate filter
			if (syncMode.value === "new_only" && syncHistory.value) {
				const sinceDate = new Date(syncHistory.value.syncedAt);
				const allTracks = await spotify.getPlaylistTracks(selectedPlaylist.value.id, sinceDate);
				spotifyTracks.value = allTracks;
				totalTracksInPlaylist.value = allTracks.length;
				previousOffset.value = 0; // No pagination needed — all loaded

				selectedTracks.value = spotifyTracks.value
					.filter((t) => !isTrackInLibrary(t))
					.map((t) => t.id);
				return;
			}

			const initialPage = await spotify.getPlaylistTracksPage(selectedPlaylist.value.id, 0, 1);
			totalTracksInPlaylist.value = initialPage.total;

			const lastPageOffset = Math.max(0, initialPage.total - TRACKS_PAGE_SIZE);
			const page = await spotify.getPlaylistTracksPage(selectedPlaylist.value.id, lastPageOffset, TRACKS_PAGE_SIZE);
			spotifyTracks.value = page.tracks;

			previousOffset.value = lastPageOffset;
			sortTracksByDate();

			selectedTracks.value = spotifyTracks.value
				.filter((t) => !isTrackInLibrary(t))
				.map((t) => t.id);
		} finally {
			loadingTracks.value = false;
		}
	}

	function isTrackInLibrary(track: SpotifyTrack): boolean {
		return duplicateMap.value.get(track.id)?.isDuplicate ?? false;
	}

	function toggleTrack(trackId: string) {
		const index = selectedTracks.value.indexOf(trackId);
		if (index >= 0) {
			selectedTracks.value.splice(index, 1);
		} else {
			selectedTracks.value.push(trackId);
		}
	}

	function selectAllTracks() {
		selectedTracks.value = spotifyTracks.value
			.filter((t) => !isTrackInLibrary(t))
			.map((t) => t.id);
	}

	function deselectAllTracks() {
		selectedTracks.value = [];
	}

	async function loadMoreTracks() {
		if (!selectedPlaylist.value || previousOffset.value === null || previousOffset.value <= 0 || loadingMoreTracks.value) return;

		loadingMoreTracks.value = true;
		try {
			const fetchSize = Math.min(TRACKS_PAGE_SIZE, previousOffset.value);
			const newOffset = previousOffset.value - fetchSize;

			const page = await spotify.getPlaylistTracksPage(
				selectedPlaylist.value.id,
				newOffset,
				fetchSize
			);

			spotifyTracks.value.push(...page.tracks);
			previousOffset.value = newOffset;
			sortTracksByDate();

			const newTrackIds = page.tracks
				.filter((t) => !isTrackInLibrary(t))
				.map((t) => t.id);
			selectedTracks.value.push(...newTrackIds);
		} finally {
			loadingMoreTracks.value = false;
		}
	}

	function reorderTracks(trackIds: string[]) {
		const trackMap = new Map(spotifyTracks.value.map((t) => [t.id, t]));
		spotifyTracks.value = trackIds
			.map((id) => trackMap.get(id))
			.filter((t): t is SpotifyTrack => t !== undefined);
	}

	function sortTracksByDate() {
		spotifyTracks.value.sort((a, b) =>
			new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime()
		);
	}

	async function submitPipeline() {
		if (!selectedPlaylist.value || selectedTracks.value.length === 0) return;

		isSubmitting.value = true;
		try {
			const tracksToSubmit = spotifyTracks.value.filter((t) => selectedTracks.value.includes(t.id));

			// Create track records in the tracks store first
			const items = [];
			for (const track of tracksToSubmit) {
				const trackId = `sp_${track.id}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;

				await tracksStore.addTrack({
					id: trackId,
					spotifyId: track.id,
					rekordboxId: null,
					title: track.title,
					artist: track.artist,
					album: track.album,
					duration: track.duration,
					bpm: null,
					key: null,
					genre: null,
					energy: null,
					rating: null,
					tags: null,
					youtubeId: null,
					localPath: null,
					status: "new",
					matchConfidence: null,
					matchReason: null,
					addedToSpotifyAt: track.addedAt,
					matchedAt: null,
					downloadedAt: null,
					importedAt: null
				});

				items.push({
					trackId,
					spotifyTrackId: track.id,
					title: track.title,
					artist: track.artist,
					album: track.album,
					duration: track.duration,
					addedAt: track.addedAt,
					spotifyArtistId: track.artistId || null
				});
			}

			// Create the batch job
			const batch = await pipelineStore.createBatchJob({
				playlistId: selectedPlaylist.value.id,
				playlistName: selectedPlaylist.value.name,
				playlistImageUrl: selectedPlaylist.value.imageUrl,
				items,
				concurrency: {
					matching: matchingConcurrency.value,
					downloading: downloadConcurrency.value,
					importing: PIPELINE.DEFAULT_IMPORT_CONCURRENCY
				},
				targetPlaylistId: targetPlaylistId.value,
				targetPlaylistName: targetPlaylistName.value
			});

			// Start execution
			executor.startBatch(batch.id);

			// Navigate to tasks page
			router.push("/tasks");
		} finally {
			isSubmitting.value = false;
		}
	}

	async function applyPreset(preset: PipelinePreset) {
		// Apply settings from preset to the store (they'll be saved when the user clicks Save Settings)
		await tracksStore.setSetting(SETTINGS_KEYS.AUDIO_FORMAT, preset.audioFormat);
		await tracksStore.setSetting("audio_bitrate", preset.audioQuality);
		await tracksStore.setSetting(SETTINGS_KEYS.QUALITY_CHECK_ENABLED, preset.qualityCheckEnabled.toString());
		await tracksStore.setSetting(SETTINGS_KEYS.AUTO_APPROVE_THRESHOLD, preset.autoApproveThreshold);
		await tracksStore.setSetting(SETTINGS_KEYS.NORMALIZATION_ENABLED, preset.normalizationEnabled.toString());
		await tracksStore.setSetting(SETTINGS_KEYS.NORMALIZATION_TARGET_LUFS, preset.normalizationTargetLufs);
	}

	async function nextStep() {
		if (currentStep.value === 0) {
			await loadPlaylistTracks();
		} else if (currentStep.value === 2) {
			await submitPipeline();
			return;
		}

		currentStep.value++;
	}

	function previousStep() {
		currentStep.value--;
	}

	function getNextButtonText(): string {
		switch (currentStep.value) {
		case 0: return "Load Tracks";
		case 1: return "Configure Import";
		case 2: return "Start Pipeline";
		default: return "Next";
		}
	}
</script>
