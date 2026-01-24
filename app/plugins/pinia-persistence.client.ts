import { load, type Store } from '@tauri-apps/plugin-store'
import type { PiniaPluginContext } from 'pinia'
import type { Track, SyncHistory, PersistedStoreData, SettingsKey } from '~/types/track'
import { TIMING } from '~/constants'

let tauriStore: Store | null = null
let saveTimeout: ReturnType<typeof setTimeout> | null = null

// Debounce delay for saving to prevent excessive writes
const SAVE_DEBOUNCE_MS = 100

async function getTauriStore(): Promise<Store> {
  if (!tauriStore) {
    tauriStore = await load('mixvault-data.json', { autoSave: false, defaults: {} })
    // Initialize with defaults if empty
    const tracks = await tauriStore.get<Record<string, Track>>('tracks')
    if (!tracks) {
      await tauriStore.set('tracks', {})
    }
    const syncHistory = await tauriStore.get<SyncHistory[]>('syncHistory')
    if (!syncHistory) {
      await tauriStore.set('syncHistory', [])
    }
    const settings = await tauriStore.get<Record<string, string>>('settings')
    if (!settings) {
      await tauriStore.set('settings', {})
    }
    await tauriStore.save()
  }
  return tauriStore
}

// Debounced save to prevent excessive writes during rapid updates
function debouncedSave() {
  if (saveTimeout) {
    clearTimeout(saveTimeout)
  }
  saveTimeout = setTimeout(async () => {
    try {
      const store = await getTauriStore()
      await store.save()
    }
    catch (e) {
      console.error('Failed to save to Tauri store:', e)
    }
  }, SAVE_DEBOUNCE_MS)
}

// Load data from Tauri store
export async function loadPersistedData(): Promise<{
  tracks: Track[]
  settings: Record<string, string>
  syncHistory: SyncHistory[]
}> {
  const store = await getTauriStore()

  const tracksRecord = await store.get<Record<string, Track>>('tracks') || {}
  const tracks = Object.values(tracksRecord)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

  const settings = await store.get<Record<string, string>>('settings') || {}
  const syncHistory = await store.get<SyncHistory[]>('syncHistory') || []

  return { tracks, settings, syncHistory }
}

// Persistence operations for tracks
export async function persistTrack(track: Track): Promise<void> {
  const store = await getTauriStore()
  const tracks = await store.get<Record<string, Track>>('tracks') || {}
  tracks[track.id] = track
  await store.set('tracks', tracks)
  debouncedSave()
}

export async function persistTrackUpdate(id: string, updates: Partial<Track>): Promise<void> {
  const store = await getTauriStore()
  const tracks = await store.get<Record<string, Track>>('tracks') || {}
  if (tracks[id]) {
    tracks[id] = { ...tracks[id], ...updates }
    await store.set('tracks', tracks)
    debouncedSave()
  }
}

export async function persistTrackDelete(id: string): Promise<void> {
  const store = await getTauriStore()
  const tracks = await store.get<Record<string, Track>>('tracks') || {}
  delete tracks[id]
  await store.set('tracks', tracks)
  debouncedSave()
}

// Persistence operations for settings
export async function persistSetting(key: SettingsKey | string, value: string): Promise<void> {
  const store = await getTauriStore()
  const settings = await store.get<Record<string, string>>('settings') || {}
  settings[key] = value
  await store.set('settings', settings)
  debouncedSave()
}

export async function getSetting(key: SettingsKey | string): Promise<string | null> {
  const store = await getTauriStore()
  const settings = await store.get<Record<string, string>>('settings') || {}
  return settings[key] || null
}

// Persistence operations for sync history
export async function persistSyncHistory(entry: Omit<SyncHistory, 'id'>): Promise<void> {
  const store = await getTauriStore()
  const history = await store.get<SyncHistory[]>('syncHistory') || []
  history.unshift({
    ...entry,
    id: Date.now(),
  })
  // Keep only last entries
  await store.set('syncHistory', history.slice(0, TIMING.MAX_SYNC_HISTORY))
  debouncedSave()
}

// Query helpers
export async function getTrackByTitleArtist(title: string, artist: string): Promise<Track | null> {
  const store = await getTauriStore()
  const tracks = await store.get<Record<string, Track>>('tracks') || {}
  const lowerTitle = title.toLowerCase()
  const lowerArtist = artist.toLowerCase()
  return Object.values(tracks).find(
    t => t.title.toLowerCase() === lowerTitle && (t.artist || '').toLowerCase() === lowerArtist,
  ) || null
}

export async function getLastSyncForPlaylist(playlistId: string): Promise<SyncHistory | null> {
  const store = await getTauriStore()
  const history = await store.get<SyncHistory[]>('syncHistory') || []
  return history.find(h => h.playlistId === playlistId) || null
}

// Define the Nuxt plugin
export default defineNuxtPlugin(() => {
  // This plugin runs on client-side only due to .client.ts suffix
  // The actual persistence is handled through the exported functions above
  // which are called by the tracks store
})
