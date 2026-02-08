import { SETTINGS_KEYS } from "~/types/track";

interface WatchedPlaylist {
	id: string
	name: string
	imageUrl: string | null
}

// Module-level singleton state — survives page navigation
let syncTimerId: ReturnType<typeof setInterval> | null = null;

const isSyncing = ref(false);
const nextRunTime = ref<Date | null>(null);
const isEnabled = ref(false);
const watchedPlaylists = ref<WatchedPlaylist[]>([]);

export function useAutoSync() {
	const tracksStore = useTracksStore();
	const pipelineStore = usePipelineStore();
	const activityStore = useActivityStore();
	const executor = usePipelineExecutor();
	const spotify = useSpotify();
	const duplicates = useDuplicateDetection();
	const notify = useNotifications();

	async function startAutoSync(): Promise<void> {
		// Load settings
		const enabled = tracksStore.settings[SETTINGS_KEYS.AUTO_SYNC_ENABLED];
		if (enabled !== "true") {
			isEnabled.value = false;
			return;
		}

		isEnabled.value = true;
		const intervalHours = parseInt(tracksStore.settings[SETTINGS_KEYS.AUTO_SYNC_INTERVAL] || "6") || 6;
		const intervalMs = intervalHours * 60 * 60 * 1000;

		// Load watched playlists
		try {
			const raw = tracksStore.settings[SETTINGS_KEYS.AUTO_SYNC_PLAYLISTS];
			watchedPlaylists.value = raw ? JSON.parse(raw) : [];
		} catch {
			watchedPlaylists.value = [];
		}

		if (watchedPlaylists.value.length === 0) return;

		// Check if sync is overdue
		const lastRun = tracksStore.settings[SETTINGS_KEYS.AUTO_SYNC_LAST_RUN];
		const lastRunTime = lastRun ? new Date(lastRun).getTime() : 0;
		const now = Date.now();

		if (now >= lastRunTime + intervalMs) {
			// Overdue — run immediately
			nextRunTime.value = new Date();
			executeSyncCycle();
		} else {
			nextRunTime.value = new Date(lastRunTime + intervalMs);
		}

		// Set up check interval (every 60s)
		if (syncTimerId) clearInterval(syncTimerId);
		syncTimerId = setInterval(() => {
			if (!isEnabled.value) return;
			if (isSyncing.value) return;

			const nextTime = nextRunTime.value;
			if (nextTime && Date.now() >= nextTime.getTime()) {
				executeSyncCycle();
			}
		}, 60_000);
	}

	function stopAutoSync(): void {
		if (syncTimerId) {
			clearInterval(syncTimerId);
			syncTimerId = null;
		}
		isEnabled.value = false;
		nextRunTime.value = null;
	}

	async function executeSyncCycle(): Promise<void> {
		if (isSyncing.value) return;

		// Check Spotify auth
		const isAuth = spotify.isAuthenticated.value || await spotify.checkAuth();
		if (!isAuth) {
			notify.warning("Auto-sync skipped: Spotify not connected");
			scheduleNextRun();
			return;
		}

		isSyncing.value = true;
		let totalTracksImported = 0;
		let playlistsSynced = 0;

		try {
			for (const playlist of watchedPlaylists.value) {
				try {
					// Get last sync time for this playlist
					const lastSync = await tracksStore.getLastSyncForPlaylist(playlist.id);
					const sinceDate = lastSync ? new Date(lastSync.syncedAt) : undefined;

					// Fetch new tracks
					const newTracks = await spotify.getPlaylistTracks(playlist.id, sinceDate);
					if (newTracks.length === 0) {
						await tracksStore.addSyncHistory(playlist.id, playlist.name, 0, 0);
						continue;
					}

					// Filter duplicates
					const uniqueTracks = newTracks.filter((t) => {
						const dup = duplicates.checkDuplicate(t.title, t.artist, t.id);
						return !dup.isDuplicate;
					});

					if (uniqueTracks.length === 0) {
						await tracksStore.addSyncHistory(playlist.id, playlist.name, 0, newTracks.length);
						continue;
					}

					// Create track records
					const items = [];
					for (const track of uniqueTracks) {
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

					// Create batch job (optionally use preset concurrency)
					const presetId = tracksStore.settings[SETTINGS_KEYS.AUTO_SYNC_PRESET];
					let concurrency;
					if (presetId) {
						const preset = tracksStore.getPresets().find((p) => p.id === presetId);
						if (preset) concurrency = preset.concurrency;
					}

					const batch = await pipelineStore.createBatchJob({
						playlistId: playlist.id,
						playlistName: `Auto: ${playlist.name}`,
						playlistImageUrl: playlist.imageUrl,
						items,
						concurrency
					});

					executor.startBatch(batch.id);

					// Record sync history
					await tracksStore.addSyncHistory(
						playlist.id,
						playlist.name,
						uniqueTracks.length,
						newTracks.length - uniqueTracks.length
					);

					totalTracksImported += uniqueTracks.length;
					playlistsSynced++;
				} catch (e) {
					const msg = e instanceof Error ? e.message : "Unknown error";
					if (msg.includes("401") || msg.includes("Authentication expired")) {
						notify.warning("Auto-sync stopped: Spotify authentication expired");
						break;
					}
					console.error(`Auto-sync error for playlist ${playlist.name}:`, e);
				}
			}

			// Update last run time
			await tracksStore.setSetting(SETTINGS_KEYS.AUTO_SYNC_LAST_RUN, new Date().toISOString());

			if (totalTracksImported > 0) {
				notify.success(
					`Imported ${totalTracksImported} track${totalTracksImported > 1 ? "s" : ""} from ${playlistsSynced} playlist${playlistsSynced > 1 ? "s" : ""}`,
					{ title: "Auto-sync complete" }
				);
				activityStore.addEntry("auto_sync", `Auto-sync completed`, {
					detail: `${totalTracksImported} tracks from ${playlistsSynced} playlist${playlistsSynced > 1 ? "s" : ""}`
				});
			}
		} catch (e) {
			console.error("Auto-sync cycle error:", e);
			notify.warning("Auto-sync cycle failed — will retry next interval");
		} finally {
			isSyncing.value = false;
			scheduleNextRun();
		}
	}

	function scheduleNextRun(): void {
		const intervalHours = parseInt(tracksStore.settings[SETTINGS_KEYS.AUTO_SYNC_INTERVAL] || "6") || 6;
		nextRunTime.value = new Date(Date.now() + intervalHours * 60 * 60 * 1000);
	}

	async function syncNow(): Promise<void> {
		await executeSyncCycle();
	}

	return {
		isSyncing: readonly(isSyncing),
		nextRunTime: readonly(nextRunTime),
		isEnabled: readonly(isEnabled),
		watchedPlaylists: readonly(watchedPlaylists),
		startAutoSync,
		stopAutoSync,
		syncNow
	};
}
