import { invoke } from '@tauri-apps/api/core'
import type { Track } from '~/types/track'
import { SETTINGS_KEYS } from '~/types/track'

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
}

interface ImportResult {
  success: boolean
  imported_count: number
  failed_count: number
  message: string
  errors: string[]
}

// Result type for syncFromRekordbox - returns data instead of updating store directly
interface SyncResult {
  tracks: Omit<Track, 'createdAt'>[]
  addedCount: number
}

export function useRekordbox() {
  const tracksStore = useTracksStore()

  const isLoading = ref(false)
  const error = ref<string | null>(null)
  const status = ref<RekordboxStatus | null>(null)

  async function isRekordboxRunning(): Promise<boolean> {
    try {
      return await invoke<boolean>('is_rekordbox_running')
    }
    catch {
      return false
    }
  }

  async function checkStatus(): Promise<RekordboxStatus> {
    isLoading.value = true
    error.value = null

    try {
      const result = await invoke<RekordboxStatus>('check_rekordbox_status')
      status.value = result
      return result
    }
    catch (e) {
      error.value = e instanceof Error ? e.message : String(e)
      throw e
    }
    finally {
      isLoading.value = false
    }
  }

  async function readRekordboxTracks(): Promise<RekordboxTrack[]> {
    isLoading.value = true
    error.value = null

    try {
      const tracks = await invoke<RekordboxTrack[]>('get_rekordbox_tracks')
      return tracks
    }
    catch (e) {
      error.value = e instanceof Error ? e.message : String(e)
      throw e
    }
    finally {
      isLoading.value = false
    }
  }

  /**
   * Sync tracks from Rekordbox.
   * Returns the tracks to be added - caller is responsible for adding them to the store.
   */
  async function syncFromRekordbox(): Promise<SyncResult> {
    isLoading.value = true
    error.value = null

    try {
      // Check if Rekordbox is running
      const running = await isRekordboxRunning()
      if (running) {
        throw new Error('Please close Rekordbox before syncing')
      }

      // Read tracks from Rekordbox using rbox
      const rekordboxTracks = await readRekordboxTracks()
      const tracksToAdd: Omit<Track, 'createdAt'>[] = []

      // Build list of tracks to add (excluding existing ones)
      for (const rbTrack of rekordboxTracks) {
        // Check if we already have this track using the store
        const exists = await tracksStore.checkTrackExists(rbTrack.title, rbTrack.artist)
        if (exists) continue

        // Create a unique ID
        const id = `rb_${rbTrack.rekordbox_id}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`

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
          youtubeId: null,
          localPath: rbTrack.local_path,
          status: 'existing',
          matchConfidence: null,
          matchReason: null,
          addedToSpotifyAt: null,
          matchedAt: null,
          downloadedAt: null,
          importedAt: null,
        })
      }

      return {
        tracks: tracksToAdd,
        addedCount: tracksToAdd.length,
      }
    }
    catch (e) {
      error.value = e instanceof Error ? e.message : String(e)
      throw e
    }
    finally {
      isLoading.value = false
    }
  }

  /**
   * Add synced tracks to the store and save sync timestamp.
   * This is a convenience method that combines syncFromRekordbox with store updates.
   */
  async function syncAndSave(): Promise<number> {
    const result = await syncFromRekordbox()

    // Add tracks to store
    for (const track of result.tracks) {
      await tracksStore.addTrack(track)
    }

    // Save sync timestamp
    await tracksStore.setSetting(SETTINGS_KEYS.REKORDBOX_SYNCED_AT, new Date().toISOString())

    return result.addedCount
  }

  async function getLastSyncDate(): Promise<Date | null> {
    const timestamp = await tracksStore.getSetting(SETTINGS_KEYS.REKORDBOX_SYNCED_AT)
    return timestamp ? new Date(timestamp) : null
  }

  async function importToRekordbox(tracks: Track[]): Promise<ImportResult> {
    isLoading.value = true
    error.value = null

    try {
      // Check if Rekordbox is running
      const running = await isRekordboxRunning()
      if (running) {
        throw new Error('Please close Rekordbox before importing')
      }

      // Convert tracks to import format
      const importTracks: ImportTrack[] = tracks
        .filter(t => t.localPath) // Only tracks with local files
        .map(t => ({
          title: t.title,
          artist: t.artist || '',
          album: t.album || '',
          local_path: t.localPath!,
          genre: t.genre || null,
          key: t.key || null,
        }))

      if (importTracks.length === 0) {
        return {
          success: false,
          imported_count: 0,
          failed_count: 0,
          message: 'No tracks with local files to import',
          errors: [],
        }
      }

      // Call Rust command to import tracks
      const result = await invoke<ImportResult>('import_tracks_to_rekordbox', {
        tracks: importTracks,
      })

      return result
    }
    catch (e) {
      error.value = e instanceof Error ? e.message : String(e)
      throw e
    }
    finally {
      isLoading.value = false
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
  }
}
