/**
 * @deprecated This composable is deprecated. Use useTracksStore() instead for all operations.
 *
 * Migration guide:
 * - For tracks: useTracksStore().addTrack(), updateTrack(), removeTrack(), etc.
 * - For settings: useTracksStore().setSetting(), getSetting(), or reactive getters like store.openaiApiKey
 * - For sync history: useTracksStore().addSyncHistory(), getLastSyncForPlaylist()
 *
 * This file is kept temporarily for backwards compatibility during migration.
 */

import { load, type Store } from '@tauri-apps/plugin-store'
import type { Track, SyncHistory, TrackStatus, SettingsKey } from '~/types/track'

let store: Store | null = null

interface StoreData {
  tracks: Record<string, Track>
  syncHistory: SyncHistory[]
  settings: Record<string, string>
}

export function useDatabase() {
  const isInitialized = ref(false)
  const error = ref<string | null>(null)

  async function initDatabase(): Promise<void> {
    if (store) {
      isInitialized.value = true
      return
    }

    try {
      store = await load('mixvault-data.json', { autoSave: false, defaults: {} })
      // Initialize with defaults if empty
      const tracks = await store.get<Record<string, Track>>('tracks')
      if (!tracks) {
        await store.set('tracks', {})
      }
      const syncHistory = await store.get<SyncHistory[]>('syncHistory')
      if (!syncHistory) {
        await store.set('syncHistory', [])
      }
      const settings = await store.get<Record<string, string>>('settings')
      if (!settings) {
        await store.set('settings', {})
      }
      await store.save()
      isInitialized.value = true
    }
    catch (e) {
      error.value = e instanceof Error ? e.message : 'Failed to initialize database'
      throw e
    }
  }

  async function ensureStore(): Promise<Store> {
    if (!store) {
      await initDatabase()
    }
    return store!
  }

  // Track read operations - kept for backwards compatibility
  /** @deprecated Use useTracksStore().tracks instead */
  async function getTrackById(id: string): Promise<Track | null> {
    const s = await ensureStore()
    const tracks = await s.get<Record<string, Track>>('tracks') || {}
    return tracks[id] || null
  }

  /** @deprecated Use useTracksStore().tracks.find() instead */
  async function getTrackBySpotifyId(spotifyId: string): Promise<Track | null> {
    const s = await ensureStore()
    const tracks = await s.get<Record<string, Track>>('tracks') || {}
    return Object.values(tracks).find(t => t.spotifyId === spotifyId) || null
  }

  /** @deprecated Use useTracksStore().checkTrackExists() instead */
  async function getTrackByTitleArtist(title: string, artist: string): Promise<Track | null> {
    const s = await ensureStore()
    const tracks = await s.get<Record<string, Track>>('tracks') || {}
    const lowerTitle = title.toLowerCase()
    const lowerArtist = artist.toLowerCase()
    return Object.values(tracks).find(
      t => t.title.toLowerCase() === lowerTitle && (t.artist || '').toLowerCase() === lowerArtist,
    ) || null
  }

  /** @deprecated Use useTracksStore().tracksByStatus instead */
  async function getTracksByStatus(status: TrackStatus): Promise<Track[]> {
    const s = await ensureStore()
    const tracks = await s.get<Record<string, Track>>('tracks') || {}
    return Object.values(tracks)
      .filter(t => t.status === status)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  }

  /** @deprecated Use useTracksStore().tracks instead */
  async function getAllTracks(): Promise<Track[]> {
    const s = await ensureStore()
    const tracks = await s.get<Record<string, Track>>('tracks') || {}
    return Object.values(tracks)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  }

  // Track write operations - DEPRECATED, use store actions instead
  /** @deprecated Use useTracksStore().addTrack() instead */
  async function createTrack(track: Omit<Track, 'createdAt'>): Promise<void> {
    console.warn('useDatabase().createTrack is deprecated. Use useTracksStore().addTrack() instead.')
    const s = await ensureStore()
    const tracks = await s.get<Record<string, Track>>('tracks') || {}
    tracks[track.id] = {
      ...track,
      createdAt: new Date().toISOString(),
    }
    await s.set('tracks', tracks)
    await s.save()
  }

  /** @deprecated Use useTracksStore().updateStatus() instead */
  async function updateTrackStatus(id: string, status: TrackStatus): Promise<void> {
    console.warn('useDatabase().updateTrackStatus is deprecated. Use useTracksStore().updateStatus() instead.')
    const s = await ensureStore()
    const tracks = await s.get<Record<string, Track>>('tracks') || {}
    if (tracks[id]) {
      tracks[id].status = status
      const now = new Date().toISOString()
      if (status === 'matched')
        tracks[id].matchedAt = now
      if (status === 'downloaded')
        tracks[id].downloadedAt = now
      if (status === 'imported')
        tracks[id].importedAt = now
      await s.set('tracks', tracks)
      await s.save()
    }
  }

  /** @deprecated Use useTracksStore().setMatch() instead */
  async function updateTrackMatch(
    id: string,
    youtubeId: string,
    confidence: string,
    reason: string,
  ): Promise<void> {
    console.warn('useDatabase().updateTrackMatch is deprecated. Use useTracksStore().setMatch() instead.')
    const s = await ensureStore()
    const tracks = await s.get<Record<string, Track>>('tracks') || {}
    if (tracks[id]) {
      tracks[id].youtubeId = youtubeId
      tracks[id].matchConfidence = confidence as any
      tracks[id].matchReason = reason
      tracks[id].status = 'matched'
      tracks[id].matchedAt = new Date().toISOString()
      await s.set('tracks', tracks)
      await s.save()
    }
  }

  /** @deprecated Use useTracksStore().setDownloaded() instead */
  async function updateTrackDownload(id: string, localPath: string): Promise<void> {
    console.warn('useDatabase().updateTrackDownload is deprecated. Use useTracksStore().setDownloaded() instead.')
    const s = await ensureStore()
    const tracks = await s.get<Record<string, Track>>('tracks') || {}
    if (tracks[id]) {
      tracks[id].localPath = localPath
      tracks[id].status = 'downloaded'
      tracks[id].downloadedAt = new Date().toISOString()
      await s.set('tracks', tracks)
      await s.save()
    }
  }

  /** @deprecated Use useTracksStore().updateTrack() instead */
  async function updateTrack(id: string, updates: Partial<Track>): Promise<void> {
    console.warn('useDatabase().updateTrack is deprecated. Use useTracksStore().updateTrack() instead.')
    const s = await ensureStore()
    const tracks = await s.get<Record<string, Track>>('tracks') || {}
    if (tracks[id]) {
      tracks[id] = { ...tracks[id], ...updates }
      await s.set('tracks', tracks)
      await s.save()
    }
  }

  /** @deprecated Use useTracksStore().removeTrack() instead */
  async function deleteTrack(id: string): Promise<void> {
    console.warn('useDatabase().deleteTrack is deprecated. Use useTracksStore().removeTrack() instead.')
    const s = await ensureStore()
    const tracks = await s.get<Record<string, Track>>('tracks') || {}
    delete tracks[id]
    await s.set('tracks', tracks)
    await s.save()
  }

  // Sync history operations - DEPRECATED
  /** @deprecated Use useTracksStore().addSyncHistory() instead */
  async function addSyncHistory(
    playlistId: string,
    playlistName: string,
    tracksAdded: number,
    tracksSkipped: number,
  ): Promise<void> {
    console.warn('useDatabase().addSyncHistory is deprecated. Use useTracksStore().addSyncHistory() instead.')
    const s = await ensureStore()
    const history = await s.get<SyncHistory[]>('syncHistory') || []
    history.unshift({
      id: Date.now(),
      playlistId,
      playlistName,
      syncedAt: new Date().toISOString(),
      tracksAdded,
      tracksSkipped,
    })
    await s.set('syncHistory', history.slice(0, 50))
    await s.save()
  }

  /** @deprecated Use store persistence plugin directly */
  async function getSyncHistory(): Promise<SyncHistory[]> {
    const s = await ensureStore()
    return await s.get<SyncHistory[]>('syncHistory') || []
  }

  /** @deprecated Use useTracksStore().getLastSyncForPlaylist() instead */
  async function getLastSyncForPlaylist(playlistId: string): Promise<SyncHistory | null> {
    const s = await ensureStore()
    const history = await s.get<SyncHistory[]>('syncHistory') || []
    return history.find(h => h.playlistId === playlistId) || null
  }

  // Settings operations - DEPRECATED
  /** @deprecated Use useTracksStore().getSetting() or reactive getters instead */
  async function getSetting(key: SettingsKey | string): Promise<string | null> {
    const s = await ensureStore()
    const settings = await s.get<Record<string, string>>('settings') || {}
    return settings[key] || null
  }

  /** @deprecated Use useTracksStore().setSetting() instead */
  async function setSetting(key: SettingsKey | string, value: string): Promise<void> {
    console.warn('useDatabase().setSetting is deprecated. Use useTracksStore().setSetting() instead.')
    const s = await ensureStore()
    const settings = await s.get<Record<string, string>>('settings') || {}
    settings[key] = value
    await s.set('settings', settings)
    await s.save()
  }

  // Stats
  /** @deprecated Use useTracksStore().stats instead */
  async function getTrackStats(): Promise<Record<TrackStatus, number>> {
    const s = await ensureStore()
    const tracks = await s.get<Record<string, Track>>('tracks') || {}
    const stats: Record<TrackStatus, number> = {
      existing: 0,
      new: 0,
      matched: 0,
      downloaded: 0,
      imported: 0,
    }
    for (const track of Object.values(tracks)) {
      if (stats[track.status] !== undefined) {
        stats[track.status]++
      }
    }
    return stats
  }

  return {
    isInitialized,
    error,
    initDatabase,
    // Tracks - all deprecated
    createTrack,
    getTrackById,
    getTrackBySpotifyId,
    getTrackByTitleArtist,
    getTracksByStatus,
    getAllTracks,
    updateTrackStatus,
    updateTrackMatch,
    updateTrackDownload,
    updateTrack,
    deleteTrack,
    // Sync history - all deprecated
    addSyncHistory,
    getSyncHistory,
    getLastSyncForPlaylist,
    // Settings - all deprecated
    getSetting,
    setSetting,
    // Stats - deprecated
    getTrackStats,
  }
}
