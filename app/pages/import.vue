<template>
	<div class="py-6">
		<div class="mb-6">
			<h1 class="text-2xl font-bold mb-2">
				Import Tracks
			</h1>
			<p class="text-muted">
				Import tracks from Spotify, match with YouTube, and download.
			</p>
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

			<!-- Step 3: Configure & Submit -->
			<ImportStepSubmit
				v-if="currentStep === 2"
				v-model:matching-concurrency="matchingConcurrency"
				v-model:download-concurrency="downloadConcurrency"
				:tracks-count="selectedTracks.length"
				:playlist-name="selectedPlaylist?.name || ''"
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
	</div>
</template>

<script lang="ts" setup>
	import type { SpotifyPlaylist, SpotifyTrack } from "~/types/track";
	import { PIPELINE } from "~/constants";
	import { SETTINGS_KEYS } from "~/types/track";

	const tracksStore = useTracksStore();
	const pipelineStore = usePipelineStore();
	const spotify = useSpotify();
	const executor = usePipelineExecutor();
	const router = useRouter();

	// Default playlist from settings
	const hasDefaultPlaylist = ref(false);
	const showPlaylistSelector = ref(false);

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
	const libraryTrackKeys = ref<Set<string>>(new Set());
	const totalTracksInPlaylist = ref(0);
	const previousOffset = ref<number | null>(null);

	// Step 3 state
	const matchingConcurrency = ref(PIPELINE.DEFAULT_MATCHING_CONCURRENCY);
	const downloadConcurrency = ref(PIPELINE.DEFAULT_DOWNLOAD_CONCURRENCY);
	const isSubmitting = ref(false);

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
		libraryTrackKeys.value = new Set(
			tracksStore.tracks.map((t) => `${t.title.toLowerCase()}|${(t.artist || "").toLowerCase()}`)
		);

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

	function selectPlaylist(playlist: SpotifyPlaylist) {
		selectedPlaylist.value = playlist;
		showPlaylistSelector.value = false;
	}

	async function loadPlaylistTracks() {
		if (!selectedPlaylist.value) return;

		loadingTracks.value = true;
		try {
			spotifyTracks.value = [];
			previousOffset.value = null;
			totalTracksInPlaylist.value = 0;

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
		const key = `${track.title.toLowerCase()}|${track.artist.toLowerCase()}`;
		return libraryTrackKeys.value.has(key);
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
					addedAt: track.addedAt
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
				}
			});

			// Start execution
			executor.startBatch(batch.id);

			// Navigate to tasks page
			router.push("/tasks");
		} finally {
			isSubmitting.value = false;
		}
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
