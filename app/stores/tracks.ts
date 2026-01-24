import { defineStore } from 'pinia'
import type { Track, TrackStatus, SpotifyPlaylist, DownloadProgress, DownloadStatus, SyncHistory, SettingsKey } from '~/types/track'
import { SETTINGS_KEYS } from '~/types/track'
import {
  loadPersistedData,
  persistTrack,
  persistTrackUpdate,
  persistTrackDelete,
  persistSetting,
  getSetting as getPersistedSetting,
  persistSyncHistory,
  getTrackByTitleArtist as queryTrackByTitleArtist,
  getLastSyncForPlaylist as queryLastSyncForPlaylist,
} from '~/plugins/pinia-persistence.client'

export const useTracksStore = defineStore('tracks', () => {
  // State
  const tracks = ref<Track[]>([])
  const selectedPlaylist = ref<SpotifyPlaylist | null>(null)
  const downloadQueue = ref<DownloadProgress[]>([])
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  // Settings state - reactive for UI binding
  const settings = ref<Record<string, string>>({})

  // Computed - tracks by status
  const tracksByStatus = computed(() => {
    const grouped: Record<TrackStatus, Track[]> = {
      existing: [],
      new: [],
      matched: [],
      downloaded: [],
      imported: [],
    }
    for (const track of tracks.value) {
      grouped[track.status].push(track)
    }
    return grouped
  })

  const newTracks = computed(() => tracksByStatus.value.new)
  const matchedTracks = computed(() => tracksByStatus.value.matched)
  const downloadedTracks = computed(() => tracksByStatus.value.downloaded)
  const existingTracks = computed(() => tracksByStatus.value.existing)
  const importedTracks = computed(() => tracksByStatus.value.imported)

  const pendingDownloads = computed(() =>
    downloadQueue.value.filter(d => d.status === 'pending' || d.status === 'downloading'),
  )

  const stats = computed(() => ({
    total: tracks.value.length,
    new: newTracks.value.length,
    matched: matchedTracks.value.length,
    downloaded: downloadedTracks.value.length,
    existing: existingTracks.value.length,
    imported: importedTracks.value.length,
  }))

  // Settings computed getters for type-safe access
  const openaiApiKey = computed(() => settings.value[SETTINGS_KEYS.OPENAI_API_KEY] || null)
  const downloadPath = computed(() => settings.value[SETTINGS_KEYS.DOWNLOAD_PATH] || null)
  const audioFormat = computed(() => (settings.value[SETTINGS_KEYS.AUDIO_FORMAT] as 'mp3' | 'flac') || 'mp3')
  const audioQuality = computed(() => settings.value[SETTINGS_KEYS.AUDIO_QUALITY] || '0')
  const qualityCheckEnabled = computed(() => {
    const val = settings.value[SETTINGS_KEYS.QUALITY_CHECK_ENABLED]
    // Default to true if not set
    return val === undefined || val === null || val === '' ? true : val === 'true'
  })

  // Actions
  async function loadTracks(): Promise<void> {
    isLoading.value = true
    error.value = null
    try {
      const data = await loadPersistedData()
      tracks.value = data.tracks
      settings.value = data.settings
    }
    catch (e) {
      error.value = e instanceof Error ? e.message : 'Failed to load tracks'
    }
    finally {
      isLoading.value = false
    }
  }

  async function addTrack(track: Omit<Track, 'createdAt'>): Promise<void> {
    const newTrack: Track = {
      ...track,
      createdAt: new Date().toISOString(),
    }

    // Update local state first
    const index = tracks.value.findIndex(t => t.id === track.id)
    if (index >= 0) {
      tracks.value[index] = newTrack
    }
    else {
      tracks.value.unshift(newTrack)
    }

    // Persist asynchronously
    await persistTrack(newTrack)
  }

  async function updateStatus(id: string, status: TrackStatus): Promise<void> {
    const track = tracks.value.find(t => t.id === id)
    if (!track) return

    // Update local state
    track.status = status
    const now = new Date().toISOString()
    if (status === 'matched') track.matchedAt = now
    if (status === 'downloaded') track.downloadedAt = now
    if (status === 'imported') track.importedAt = now

    // Persist
    await persistTrackUpdate(id, {
      status,
      matchedAt: track.matchedAt,
      downloadedAt: track.downloadedAt,
      importedAt: track.importedAt,
    })
  }

  async function setMatch(
    id: string,
    youtubeId: string,
    confidence: 'high' | 'medium' | 'low',
    reason: string,
  ): Promise<void> {
    const track = tracks.value.find(t => t.id === id)
    if (!track) return

    // Update local state
    track.youtubeId = youtubeId
    track.matchConfidence = confidence
    track.matchReason = reason
    track.status = 'matched'
    track.matchedAt = new Date().toISOString()

    // Persist
    await persistTrackUpdate(id, {
      youtubeId,
      matchConfidence: confidence,
      matchReason: reason,
      status: 'matched',
      matchedAt: track.matchedAt,
    })
  }

  async function setDownloaded(id: string, localPath: string): Promise<void> {
    const track = tracks.value.find(t => t.id === id)
    if (!track) return

    // Update local state
    track.localPath = localPath
    track.status = 'downloaded'
    track.downloadedAt = new Date().toISOString()

    // Persist
    await persistTrackUpdate(id, {
      localPath,
      status: 'downloaded',
      downloadedAt: track.downloadedAt,
    })
  }

  async function updateTrack(id: string, updates: Partial<Track>): Promise<void> {
    const track = tracks.value.find(t => t.id === id)
    if (!track) return

    // Update local state
    Object.assign(track, updates)

    // Persist
    await persistTrackUpdate(id, updates)
  }

  async function removeTrack(id: string): Promise<void> {
    const index = tracks.value.findIndex(t => t.id === id)
    if (index >= 0) {
      tracks.value.splice(index, 1)
    }
    await persistTrackDelete(id)
  }

  async function checkTrackExists(title: string, artist: string): Promise<boolean> {
    // First check local state
    const lowerTitle = title.toLowerCase()
    const lowerArtist = artist.toLowerCase()
    const localMatch = tracks.value.find(
      t => t.title.toLowerCase() === lowerTitle && (t.artist || '').toLowerCase() === lowerArtist,
    )
    if (localMatch) return true

    // Fall back to persisted data check
    const existing = await queryTrackByTitleArtist(title, artist)
    return existing !== null
  }

  // Download queue management
  function addToDownloadQueue(trackId: string): void {
    if (!downloadQueue.value.find(d => d.trackId === trackId)) {
      downloadQueue.value.push({
        trackId,
        progress: 0,
        status: 'pending',
      })
    }
  }

  function updateDownloadProgress(trackId: string, progress: number, status: DownloadStatus): void {
    const item = downloadQueue.value.find(d => d.trackId === trackId)
    if (item) {
      item.progress = progress
      item.status = status
    }
  }

  function removeFromDownloadQueue(trackId: string): void {
    const index = downloadQueue.value.findIndex(d => d.trackId === trackId)
    if (index >= 0) {
      downloadQueue.value.splice(index, 1)
    }
  }

  // Settings management
  async function setSetting(key: SettingsKey | string, value: string): Promise<void> {
    settings.value[key] = value
    await persistSetting(key, value)
  }

  async function getSetting(key: SettingsKey | string): Promise<string | null> {
    // First check local state
    if (settings.value[key]) {
      return settings.value[key]
    }
    // Fall back to persisted data
    return await getPersistedSetting(key)
  }

  // Sync history
  async function addSyncHistory(
    playlistId: string,
    playlistName: string,
    tracksAdded: number,
    tracksSkipped: number,
  ): Promise<void> {
    await persistSyncHistory({
      playlistId,
      playlistName,
      syncedAt: new Date().toISOString(),
      tracksAdded,
      tracksSkipped,
    })
  }

  async function getLastSyncForPlaylist(playlistId: string): Promise<SyncHistory | null> {
    return await queryLastSyncForPlaylist(playlistId)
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
    pendingDownloads,
    stats,
    // Computed - settings
    openaiApiKey,
    downloadPath,
    audioFormat,
    audioQuality,
    qualityCheckEnabled,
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
    // Actions - sync history
    addSyncHistory,
    getLastSyncForPlaylist,
  }
})
