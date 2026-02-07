import type { DownloadProgress, DownloadStatus, SettingsKey, SpotifyPlaylist, SyncHistory, Track, TrackStatus } from "~/types/track";
import type { PipelinePreset } from "~/types/pipeline";
import { defineStore } from "pinia";
import {
	getSetting as getPersistedSetting,
	loadPersistedData,
	persistSetting,
	persistSyncHistory,
	persistTrack,
	persistTrackDelete,
	persistTrackUpdate,
	getLastSyncForPlaylist as queryLastSyncForPlaylist,
	getTrackByTitleArtist as queryTrackByTitleArtist
} from "~/plugins/pinia-persistence.client";
import { SETTINGS_KEYS } from "~/types/track";

export const useTracksStore = defineStore("tracks", () => {
	// State
	const tracks = ref<Track[]>([]);
	const selectedPlaylist = ref<SpotifyPlaylist | null>(null);
	const downloadQueue = ref<DownloadProgress[]>([]);
	const isLoading = ref(false);
	const error = ref<string | null>(null);

	// Settings state - reactive for UI binding
	const settings = ref<Record<string, string>>({});

	// Computed - tracks by status
	const tracksByStatus = computed(() => {
		const grouped: Record<TrackStatus, Track[]> = {
			existing: [],
			new: [],
			matched: [],
			downloaded: [],
			imported: [],
			deleted_from_rekordbox: []
		};
		for (const track of tracks.value) {
			if (grouped[track.status]) {
				grouped[track.status].push(track);
			}
		}
		return grouped;
	});

	const newTracks = computed(() => tracksByStatus.value.new);
	const matchedTracks = computed(() => tracksByStatus.value.matched);
	const downloadedTracks = computed(() => tracksByStatus.value.downloaded);
	const existingTracks = computed(() => tracksByStatus.value.existing);
	const importedTracks = computed(() => tracksByStatus.value.imported);

	const pendingDownloads = computed(() =>
		downloadQueue.value.filter((d) => d.status === "pending" || d.status === "downloading")
	);

	const allTags = computed(() => {
		const tagSet = new Set<string>();
		for (const track of tracks.value) {
			if (track.tags) {
				for (const tag of track.tags) {
					tagSet.add(tag);
				}
			}
		}
		return [...tagSet].sort();
	});

	const deletedFromRekordboxTracks = computed(() => tracksByStatus.value.deleted_from_rekordbox);

	const stats = computed(() => ({
		total: tracks.value.length,
		new: newTracks.value.length,
		matched: matchedTracks.value.length,
		downloaded: downloadedTracks.value.length,
		existing: existingTracks.value.length,
		imported: importedTracks.value.length,
		deletedFromRekordbox: deletedFromRekordboxTracks.value.length
	}));

	// Settings computed getters for type-safe access
	const openaiApiKey = computed(() => settings.value[SETTINGS_KEYS.OPENAI_API_KEY] || null);
	const downloadPath = computed(() => settings.value[SETTINGS_KEYS.DOWNLOAD_PATH] || null);
	const audioFormat = computed(() => (settings.value[SETTINGS_KEYS.AUDIO_FORMAT] as "mp3" | "flac") || "mp3");
	const audioQuality = computed(() => settings.value[SETTINGS_KEYS.AUDIO_QUALITY] || "0");
	const qualityCheckEnabled = computed(() => {
		const val = settings.value[SETTINGS_KEYS.QUALITY_CHECK_ENABLED];
		// Default to true if not set
		return val === undefined || val === null || val === "" ? true : val === "true";
	});
	const keyNotation = computed(() => (settings.value[SETTINGS_KEYS.KEY_NOTATION] as "standard" | "numerical") || "standard");
	const normalizationEnabled = computed(() => settings.value[SETTINGS_KEYS.NORMALIZATION_ENABLED] === "true");
	const normalizationTargetLufs = computed(() => parseFloat(settings.value[SETTINGS_KEYS.NORMALIZATION_TARGET_LUFS] || "-14"));

	// Actions
	async function loadTracks(): Promise<void> {
		isLoading.value = true;
		error.value = null;
		try {
			const data = await loadPersistedData();
			tracks.value = data.tracks;
			settings.value = data.settings;
		} catch (e) {
			error.value = e instanceof Error ? e.message : "Failed to load tracks";
		} finally {
			isLoading.value = false;
		}
	}

	async function addTrack(track: Omit<Track, "createdAt">): Promise<void> {
		const newTrack: Track = {
			...track,
			createdAt: new Date().toISOString()
		};

		// Update local state first
		const index = tracks.value.findIndex((t) => t.id === track.id);
		if (index >= 0) {
			tracks.value[index] = newTrack;
		} else {
			tracks.value.unshift(newTrack);
		}

		// Persist asynchronously
		await persistTrack(newTrack);
	}

	async function updateStatus(id: string, status: TrackStatus): Promise<void> {
		const track = tracks.value.find((t) => t.id === id);
		if (!track) return;

		// Update local state
		track.status = status;
		const now = new Date().toISOString();
		if (status === "matched") track.matchedAt = now;
		if (status === "downloaded") track.downloadedAt = now;
		if (status === "imported") track.importedAt = now;

		// Persist
		await persistTrackUpdate(id, {
			status,
			matchedAt: track.matchedAt,
			downloadedAt: track.downloadedAt,
			importedAt: track.importedAt
		});
	}

	async function setMatch(
		id: string,
		youtubeId: string,
		confidence: "high" | "medium" | "low",
		reason: string
	): Promise<void> {
		const track = tracks.value.find((t) => t.id === id);
		if (!track) return;

		// Update local state
		track.youtubeId = youtubeId;
		track.matchConfidence = confidence;
		track.matchReason = reason;
		track.status = "matched";
		track.matchedAt = new Date().toISOString();

		// Persist
		await persistTrackUpdate(id, {
			youtubeId,
			matchConfidence: confidence,
			matchReason: reason,
			status: "matched",
			matchedAt: track.matchedAt
		});
	}

	async function setDownloaded(id: string, localPath: string): Promise<void> {
		const track = tracks.value.find((t) => t.id === id);
		if (!track) return;

		// Update local state
		track.localPath = localPath;
		track.status = "downloaded";
		track.downloadedAt = new Date().toISOString();

		// Persist
		await persistTrackUpdate(id, {
			localPath,
			status: "downloaded",
			downloadedAt: track.downloadedAt
		});
	}

	async function updateTrack(id: string, updates: Partial<Track>): Promise<void> {
		const track = tracks.value.find((t) => t.id === id);
		if (!track) return;

		// Update local state
		Object.assign(track, updates);

		// Persist
		await persistTrackUpdate(id, updates);
	}

	async function removeTrack(id: string): Promise<void> {
		const index = tracks.value.findIndex((t) => t.id === id);
		if (index >= 0) {
			tracks.value.splice(index, 1);
		}
		await persistTrackDelete(id);
	}

	async function checkTrackExists(title: string, artist: string): Promise<boolean> {
		// First check local state
		const lowerTitle = title.toLowerCase();
		const lowerArtist = artist.toLowerCase();
		const localMatch = tracks.value.find(
			(t) => t.title.toLowerCase() === lowerTitle && (t.artist || "").toLowerCase() === lowerArtist
		);
		if (localMatch) return true;

		// Fall back to persisted data check
		const existing = await queryTrackByTitleArtist(title, artist);
		return existing !== null;
	}

	// Download queue management
	function addToDownloadQueue(trackId: string): void {
		if (!downloadQueue.value.find((d) => d.trackId === trackId)) {
			downloadQueue.value.push({
				trackId,
				progress: 0,
				status: "pending"
			});
		}
	}

	function updateDownloadProgress(trackId: string, progress: number, status: DownloadStatus): void {
		const item = downloadQueue.value.find((d) => d.trackId === trackId);
		if (item) {
			item.progress = progress;
			item.status = status;
		}
	}

	function removeFromDownloadQueue(trackId: string): void {
		const index = downloadQueue.value.findIndex((d) => d.trackId === trackId);
		if (index >= 0) {
			downloadQueue.value.splice(index, 1);
		}
	}

	// Settings management
	async function setSetting(key: SettingsKey | string, value: string): Promise<void> {
		settings.value[key] = value;
		await persistSetting(key, value);
	}

	async function getSetting(key: SettingsKey | string): Promise<string | null> {
		// First check local state
		if (settings.value[key]) {
			return settings.value[key];
		}
		// Fall back to persisted data
		return await getPersistedSetting(key);
	}

	// Pipeline presets
	function getPresets(): PipelinePreset[] {
		const raw = settings.value[SETTINGS_KEYS.PIPELINE_PRESETS];
		if (!raw) return [];
		try {
			return JSON.parse(raw) as PipelinePreset[];
		} catch {
			return [];
		}
	}

	async function savePreset(preset: Omit<PipelinePreset, "id" | "createdAt">): Promise<PipelinePreset> {
		const presets = getPresets();
		const newPreset: PipelinePreset = {
			...preset,
			id: `preset_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
			createdAt: new Date().toISOString()
		};
		presets.push(newPreset);
		await setSetting(SETTINGS_KEYS.PIPELINE_PRESETS, JSON.stringify(presets));
		return newPreset;
	}

	async function deletePreset(id: string): Promise<void> {
		const presets = getPresets().filter((p) => p.id !== id);
		await setSetting(SETTINGS_KEYS.PIPELINE_PRESETS, JSON.stringify(presets));
		// Clear default if it was the deleted one
		if (settings.value[SETTINGS_KEYS.DEFAULT_PRESET_ID] === id) {
			await setSetting(SETTINGS_KEYS.DEFAULT_PRESET_ID, "");
		}
	}

	// Sync history
	async function addSyncHistory(
		playlistId: string,
		playlistName: string,
		tracksAdded: number,
		tracksSkipped: number
	): Promise<void> {
		await persistSyncHistory({
			playlistId,
			playlistName,
			syncedAt: new Date().toISOString(),
			tracksAdded,
			tracksSkipped
		});
	}

	async function getLastSyncForPlaylist(playlistId: string): Promise<SyncHistory | null> {
		return await queryLastSyncForPlaylist(playlistId);
	}

	return {
		// State
		tracks,
		selectedPlaylist,
		downloadQueue,
		isLoading,
		error,
		settings,
		// Computed - tracks
		tracksByStatus,
		newTracks,
		matchedTracks,
		downloadedTracks,
		existingTracks,
		importedTracks,
		deletedFromRekordboxTracks,
		pendingDownloads,
		stats,
		allTags,
		// Computed - settings
		openaiApiKey,
		downloadPath,
		audioFormat,
		audioQuality,
		qualityCheckEnabled,
		keyNotation,
		normalizationEnabled,
		normalizationTargetLufs,
		// Actions - tracks
		loadTracks,
		addTrack,
		updateStatus,
		setMatch,
		setDownloaded,
		updateTrack,
		removeTrack,
		checkTrackExists,
		// Actions - download queue
		addToDownloadQueue,
		updateDownloadProgress,
		removeFromDownloadQueue,
		// Actions - settings
		setSetting,
		getSetting,
		// Actions - presets
		getPresets,
		savePreset,
		deletePreset,
		// Actions - sync history
		addSyncHistory,
		getLastSyncForPlaylist
	};
});
