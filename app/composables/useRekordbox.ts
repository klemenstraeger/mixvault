import type { Track, RekordboxPlaylist, CuePoint } from "~/types/track";
import { invoke } from "@tauri-apps/api/core";
import { SETTINGS_KEYS } from "~/types/track";

interface RekordboxTrack {
	rekordbox_id: string
	title: string
	artist: string
	album: string
	local_path: string
	duration: number | null
	bpm: number | null
}

interface RekordboxStatus {
	rekordbox_running: boolean
	database_accessible: boolean
	track_count: number
	error: string | null
}

interface ImportTrack {
	title: string
	artist: string
	album: string
	local_path: string
	genre: string | null
	key: string | null
	bpm: number | null
}

interface ImportedTrackInfo {
	local_path: string
	rekordbox_id: string
}

interface ImportResult {
	success: boolean
	imported_count: number
	failed_count: number
	message: string
	errors: string[]
	imported_tracks: ImportedTrackInfo[]
}

// Result type for syncFromRekordbox - returns data instead of updating store directly
interface SyncResult {
	tracks: Omit<Track, "createdAt">[]
	addedCount: number
	removedCount: number
}

export function useRekordbox() {
	const tracksStore = useTracksStore();
	const activityStore = useActivityStore();
	const duplicateDetection = useDuplicateDetection();

	const isLoading = ref(false);
	const error = ref<string | null>(null);
	const status = ref<RekordboxStatus | null>(null);

	async function isRekordboxRunning(): Promise<boolean> {
		try {
			return await invoke<boolean>("is_rekordbox_running");
		} catch {
			return false;
		}
	}

	async function checkStatus(): Promise<RekordboxStatus> {
		isLoading.value = true;
		error.value = null;

		try {
			const result = await invoke<RekordboxStatus>("check_rekordbox_status");
			status.value = result;
			return result;
		} catch (e) {
			error.value = e instanceof Error ? e.message : String(e);
			throw e;
		} finally {
			isLoading.value = false;
		}
	}

	async function readRekordboxTracks(): Promise<RekordboxTrack[]> {
		isLoading.value = true;
		error.value = null;

		try {
			const tracks = await invoke<RekordboxTrack[]>("get_rekordbox_tracks");
			return tracks;
		} catch (e) {
			error.value = e instanceof Error ? e.message : String(e);
			throw e;
		} finally {
			isLoading.value = false;
		}
	}

	/**
	 * Sync tracks from Rekordbox.
	 * Returns the tracks to be added - caller is responsible for adding them to the store.
	 */
	async function syncFromRekordbox(): Promise<SyncResult> {
		isLoading.value = true;
		error.value = null;

		try {
			// Check if Rekordbox is running
			const running = await isRekordboxRunning();
			if (running) {
				throw new Error("Please close Rekordbox before syncing");
			}

			// Read tracks from Rekordbox using rbox
			const rekordboxTracks = await readRekordboxTracks();
			const tracksToAdd: Omit<Track, "createdAt">[] = [];

			// Build list of tracks to add (excluding existing ones)
			for (const rbTrack of rekordboxTracks) {
				// Check if we already have this track using duplicate detection
				const dupResult = duplicateDetection.checkDuplicate(rbTrack.title, rbTrack.artist);
				if (dupResult.isDuplicate) continue;

				// Create a unique ID
				const id = `rb_${rbTrack.rekordbox_id}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

				tracksToAdd.push({
					id,
					spotifyId: null,
					rekordboxId: rbTrack.rekordbox_id,
					title: rbTrack.title,
					artist: rbTrack.artist,
					album: rbTrack.album,
					duration: rbTrack.duration,
					bpm: rbTrack.bpm,
					key: null,
					genre: null,
					energy: null,
					rating: null,
					tags: null,
					youtubeId: null,
					localPath: rbTrack.local_path,
					status: "existing",
					matchConfidence: null,
					matchReason: null,
					addedToSpotifyAt: null,
					matchedAt: null,
					downloadedAt: null,
					importedAt: null
				});
			}

			// Detect tracks removed from Rekordbox
			const rekordboxIds = new Set(rekordboxTracks.map((t) => t.rekordbox_id));
			let removedCount = 0;
			for (const track of tracksStore.tracks) {
				if (
					track.rekordboxId
					&& (track.status === "imported" || track.status === "existing")
					&& !rekordboxIds.has(track.rekordboxId)
				) {
					await tracksStore.updateTrack(track.id, { status: "deleted_from_rekordbox" as any });
					removedCount++;
				}
			}

			return {
				tracks: tracksToAdd,
				addedCount: tracksToAdd.length,
				removedCount
			};
		} catch (e) {
			error.value = e instanceof Error ? e.message : String(e);
			throw e;
		} finally {
			isLoading.value = false;
		}
	}

	/**
	 * Add synced tracks to the store and save sync timestamp.
	 * This is a convenience method that combines syncFromRekordbox with store updates.
	 */
	async function syncAndSave(): Promise<{ addedCount: number; removedCount: number }> {
		const result = await syncFromRekordbox();

		// Add tracks to store
		for (const track of result.tracks) {
			await tracksStore.addTrack(track);
		}

		// Save sync timestamp
		await tracksStore.setSetting(SETTINGS_KEYS.REKORDBOX_SYNCED_AT, new Date().toISOString());

		activityStore.addEntry("rekordbox_sync", `Synced from Rekordbox`, {
			detail: `${result.addedCount} added, ${result.removedCount} removed`
		});

		return { addedCount: result.addedCount, removedCount: result.removedCount };
	}

	async function getLastSyncDate(): Promise<Date | null> {
		const timestamp = await tracksStore.getSetting(SETTINGS_KEYS.REKORDBOX_SYNCED_AT);
		return timestamp ? new Date(timestamp) : null;
	}

	async function importToRekordbox(tracks: Track[]): Promise<ImportResult> {
		isLoading.value = true;
		error.value = null;

		try {
			// Check if Rekordbox is running
			const running = await isRekordboxRunning();
			if (running) {
				throw new Error("Please close Rekordbox before importing");
			}

			// Convert tracks to import format
			const importTracks: ImportTrack[] = tracks
				.filter((t) => t.localPath) // Only tracks with local files
				.map((t) => ({
					title: t.title,
					artist: t.artist || "",
					album: t.album || "",
					local_path: t.localPath!,
					genre: t.genre || null,
					key: t.key || null,
					bpm: t.bpm || null
				}));

			if (importTracks.length === 0) {
				return {
					success: false,
					imported_count: 0,
					failed_count: 0,
					message: "No tracks with local files to import",
					errors: []
				};
			}

			// Call Rust command to import tracks
			const result = await invoke<ImportResult>("import_tracks_to_rekordbox", {
				tracks: importTracks
			});

			// Store assigned rekordboxId on each track
			for (const info of result.imported_tracks) {
				const track = tracks.find((t) => t.localPath === info.local_path);
				if (track) {
					await tracksStore.updateTrack(track.id, { rekordboxId: info.rekordbox_id });
				}
			}

			activityStore.addEntry("rekordbox_export", `Exported ${result.imported_count} tracks to Rekordbox`, {
				detail: result.failed_count > 0 ? `${result.failed_count} failed` : undefined
			});

			return result;
		} catch (e) {
			error.value = e instanceof Error ? e.message : String(e);
			throw e;
		} finally {
			isLoading.value = false;
		}
	}

	async function getPlaylists(): Promise<RekordboxPlaylist[]> {
		isLoading.value = true;
		error.value = null;

		try {
			const running = await isRekordboxRunning();
			if (running) {
				throw new Error("Please close Rekordbox before accessing playlists");
			}
			return await invoke<RekordboxPlaylist[]>("get_rekordbox_playlists");
		} catch (e) {
			error.value = e instanceof Error ? e.message : String(e);
			throw e;
		} finally {
			isLoading.value = false;
		}
	}

	async function createPlaylist(name: string, parentId?: string): Promise<RekordboxPlaylist> {
		isLoading.value = true;
		error.value = null;

		try {
			const running = await isRekordboxRunning();
			if (running) {
				throw new Error("Please close Rekordbox before creating playlists");
			}
			return await invoke<RekordboxPlaylist>("create_rekordbox_playlist", {
				name,
				parentId: parentId || null
			});
		} catch (e) {
			error.value = e instanceof Error ? e.message : String(e);
			throw e;
		} finally {
			isLoading.value = false;
		}
	}

	async function addToPlaylist(playlistId: string, contentIds: string[]): Promise<number> {
		isLoading.value = true;
		error.value = null;

		try {
			const running = await isRekordboxRunning();
			if (running) {
				throw new Error("Please close Rekordbox before modifying playlists");
			}
			return await invoke<number>("add_tracks_to_rekordbox_playlist", {
				playlistId,
				contentIds
			});
		} catch (e) {
			error.value = e instanceof Error ? e.message : String(e);
			throw e;
		} finally {
			isLoading.value = false;
		}
	}

	async function removeFromPlaylist(playlistId: string, contentId: string): Promise<void> {
		isLoading.value = true;
		error.value = null;

		try {
			const running = await isRekordboxRunning();
			if (running) {
				throw new Error("Please close Rekordbox before modifying playlists");
			}
			await invoke("remove_track_from_rekordbox_playlist", { playlistId, contentId });
		} catch (e) {
			error.value = e instanceof Error ? e.message : String(e);
			throw e;
		} finally {
			isLoading.value = false;
		}
	}

	async function pushMetadataToRekordbox(track: Track): Promise<void> {
		isLoading.value = true;
		error.value = null;

		try {
			const running = await isRekordboxRunning();
			if (running) {
				throw new Error("Please close Rekordbox before pushing metadata");
			}

			if (!track.rekordboxId) {
				throw new Error("Track has no Rekordbox ID");
			}

			await invoke("update_rekordbox_track", {
				update: {
					rekordbox_id: track.rekordboxId,
					title: track.title || null,
					artist: track.artist || null,
					album: track.album || null,
					genre: track.genre || null,
					key: track.key || null,
					bpm: track.bpm || null,
					comment: track.tags?.length ? track.tags.join(", ") : null,
					rating: track.rating || null
				}
			});
		} catch (e) {
			error.value = e instanceof Error ? e.message : String(e);
			throw e;
		} finally {
			isLoading.value = false;
		}
	}

	async function pushBulkMetadataToRekordbox(tracks: Track[]): Promise<{ success: number; failed: number }> {
		isLoading.value = true;
		error.value = null;

		try {
			const running = await isRekordboxRunning();
			if (running) {
				throw new Error("Please close Rekordbox before pushing metadata");
			}

			let success = 0;
			let failed = 0;

			for (const track of tracks) {
				if (!track.rekordboxId) {
					failed++;
					continue;
				}
				try {
					await invoke("update_rekordbox_track", {
						update: {
							rekordbox_id: track.rekordboxId,
							title: track.title || null,
							artist: track.artist || null,
							album: track.album || null,
							genre: track.genre || null,
							key: track.key || null,
							bpm: track.bpm || null,
							comment: track.tags?.length ? track.tags.join(", ") : null,
							rating: track.rating || null
						}
					});
					success++;
				} catch {
					failed++;
				}
			}

			activityStore.addEntry("rekordbox_push", `Pushed metadata to Rekordbox`, {
				detail: `${success} updated${failed > 0 ? `, ${failed} failed` : ""}`
			});

			return { success, failed };
		} catch (e) {
			error.value = e instanceof Error ? e.message : String(e);
			throw e;
		} finally {
			isLoading.value = false;
		}
	}

	async function getCuePoints(rekordboxId: string): Promise<CuePoint[]> {
		try {
			const running = await isRekordboxRunning();
			if (running) {
				throw new Error("Please close Rekordbox before reading cue points");
			}
			return await invoke<CuePoint[]>("get_track_cue_points", { rekordboxId });
		} catch (e) {
			error.value = e instanceof Error ? e.message : String(e);
			throw e;
		}
	}

	async function setCuePoint(rekordboxId: string, cue: CuePoint): Promise<void> {
		try {
			const running = await isRekordboxRunning();
			if (running) {
				throw new Error("Please close Rekordbox before editing cue points");
			}
			await invoke("set_track_cue_point", { rekordboxId, cue });
		} catch (e) {
			error.value = e instanceof Error ? e.message : String(e);
			throw e;
		}
	}

	async function deleteCuePoint(rekordboxId: string, cueId: number): Promise<void> {
		try {
			const running = await isRekordboxRunning();
			if (running) {
				throw new Error("Please close Rekordbox before deleting cue points");
			}
			await invoke("delete_track_cue_point", { rekordboxId, cueId });
		} catch (e) {
			error.value = e instanceof Error ? e.message : String(e);
			throw e;
		}
	}

	return {
		isLoading,
		error,
		status,
		isRekordboxRunning,
		checkStatus,
		readRekordboxTracks,
		syncFromRekordbox,
		syncAndSave,
		getLastSyncDate,
		importToRekordbox,
		getPlaylists,
		createPlaylist,
		addToPlaylist,
		removeFromPlaylist,
		pushMetadataToRekordbox,
		pushBulkMetadataToRekordbox,
		getCuePoints,
		setCuePoint,
		deleteCuePoint
	};
}
