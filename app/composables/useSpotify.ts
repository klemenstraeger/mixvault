import { open } from '@tauri-apps/plugin-shell'
import { load, type Store } from '@tauri-apps/plugin-store'
import type { SpotifyPlaylist, SpotifyTrack } from '~/types/track'
import { SPOTIFY, TIMING, PAGINATION } from '~/constants'

export interface SpotifyTrackPage {
  tracks: SpotifyTrack[]
  total: number
  hasMore: boolean
  nextOffset: number | null
}

interface SpotifyTokens {
  accessToken: string
  refreshToken: string
  expiresAt: number
}

interface SpotifyUser {
  id: string
  displayName: string
  email: string
  imageUrl: string | null
}

// Singleton store for Spotify auth (separate from main app data)
let spotifyStorePromise: Promise<Store> | null = null

async function getSpotifyStore(): Promise<Store> {
  if (!spotifyStorePromise) {
    spotifyStorePromise = load('spotify-auth.json', { autoSave: false, defaults: {} })
  }
  return spotifyStorePromise
}

export function useSpotify() {
  const config = useRuntimeConfig()

  const isAuthenticated = ref(false)
  const isLoading = ref(false)
  const user = ref<SpotifyUser | null>(null)
  const error = ref<string | null>(null)

  // PKCE helpers
  function generateRandomString(length: number): string {
    const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
    const values = crypto.getRandomValues(new Uint8Array(length))
    return Array.from(values).map(x => possible[x % possible.length]).join('')
  }

  async function sha256(plain: string): Promise<ArrayBuffer> {
    const encoder = new TextEncoder()
    const data = encoder.encode(plain)
    return crypto.subtle.digest('SHA-256', data)
  }

  function base64urlencode(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer)
    let binary = ''
    for (const byte of bytes) {
      binary += String.fromCharCode(byte)
    }
    return btoa(binary)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')
  }

  async function generateCodeChallenge(verifier: string): Promise<string> {
    const hashed = await sha256(verifier)
    return base64urlencode(hashed)
  }

  // Token management
  async function saveTokens(tokens: SpotifyTokens): Promise<void> {
    const store = await getSpotifyStore()
    await store.set('tokens', tokens)
    await store.save()
  }

  async function loadTokens(): Promise<SpotifyTokens | null> {
    try {
      const store = await getSpotifyStore()
      const tokens = await store.get<SpotifyTokens>('tokens')
      return tokens ?? null
    }
    catch {
      return null
    }
  }

  async function clearTokens(): Promise<void> {
    const store = await getSpotifyStore()
    await store.delete('tokens')
    await store.save()
  }

  async function getValidAccessToken(): Promise<string | null> {
    const tokens = await loadTokens()
    if (!tokens)
      return null

    // Check if token is expired (with buffer)
    if (Date.now() >= tokens.expiresAt - TIMING.TOKEN_REFRESH_BUFFER) {
      // Refresh the token
      const refreshed = await refreshAccessToken(tokens.refreshToken)
      if (refreshed)
        return refreshed.accessToken
      return null
    }

    return tokens.accessToken
  }

  async function refreshAccessToken(refreshToken: string): Promise<SpotifyTokens | null> {
    try {
      const response = await fetch(SPOTIFY.TOKEN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
          client_id: config.public.spotifyClientId,
        }),
      })

      if (!response.ok)
        return null

      const data = await response.json()
      const tokens: SpotifyTokens = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token || refreshToken,
        expiresAt: Date.now() + data.expires_in * 1000,
      }

      await saveTokens(tokens)
      return tokens
    }
    catch {
      return null
    }
  }

  // Auth flow
  async function initiateLogin(): Promise<{ url: string; codeVerifier: string }> {
    const codeVerifier = generateRandomString(64)
    const codeChallenge = await generateCodeChallenge(codeVerifier)
    const state = generateRandomString(16)

    const params = new URLSearchParams({
      client_id: config.public.spotifyClientId,
      response_type: 'code',
      redirect_uri: config.public.spotifyRedirectUri,
      scope: SPOTIFY.SCOPES.join(' '),
      state,
      code_challenge_method: 'S256',
      code_challenge: codeChallenge,
    })

    const url = `${SPOTIFY.AUTH_URL}?${params.toString()}`

    // Store verifier for later exchange
    const store = await getSpotifyStore()
    await store.set('codeVerifier', codeVerifier)
    await store.set('authState', state)
    await store.save()

    return { url, codeVerifier }
  }

  async function openLoginWindow(): Promise<void> {
    const { url } = await initiateLogin()
    await open(url)
  }

  async function handleCallback(code: string, state: string): Promise<boolean> {
    try {
      isLoading.value = true
      error.value = null

      const store = await getSpotifyStore()
      const savedState = await store.get<string>('authState')
      if (state !== savedState) {
        error.value = 'Invalid state parameter'
        return false
      }

      const codeVerifier = await store.get<string>('codeVerifier')
      if (!codeVerifier) {
        error.value = 'No code verifier found'
        return false
      }

      const response = await fetch(SPOTIFY.TOKEN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: config.public.spotifyRedirectUri,
          client_id: config.public.spotifyClientId,
          code_verifier: codeVerifier,
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        error.value = errorData.error_description || 'Failed to exchange code'
        return false
      }

      const data = await response.json()
      const tokens: SpotifyTokens = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiresAt: Date.now() + data.expires_in * 1000,
      }

      await saveTokens(tokens)
      await store.delete('codeVerifier')
      await store.delete('authState')
      await store.save()

      isAuthenticated.value = true
      await fetchUser()
      return true
    }
    catch (e) {
      error.value = e instanceof Error ? e.message : 'Authentication failed'
      return false
    }
    finally {
      isLoading.value = false
    }
  }

  async function logout(): Promise<void> {
    await clearTokens()
    isAuthenticated.value = false
    user.value = null
  }

  // API calls
  async function spotifyFetch<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const accessToken = await getValidAccessToken()
    if (!accessToken) {
      throw new Error('Not authenticated')
    }

    const response = await fetch(`${SPOTIFY.API_URL}${endpoint}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...options.headers,
      },
    })

    if (!response.ok) {
      if (response.status === 401) {
        isAuthenticated.value = false
        throw new Error('Authentication expired')
      }
      throw new Error(`Spotify API error: ${response.status}`)
    }

    return response.json()
  }

  async function fetchUser(): Promise<void> {
    try {
      const data = await spotifyFetch<any>('/me')
      user.value = {
        id: data.id,
        displayName: data.display_name,
        email: data.email,
        imageUrl: data.images?.[0]?.url || null,
      }
    }
    catch (e) {
      error.value = e instanceof Error ? e.message : 'Failed to fetch user'
    }
  }

  async function checkAuth(): Promise<boolean> {
    const tokens = await loadTokens()
    if (!tokens)
      return false

    try {
      const accessToken = await getValidAccessToken()
      if (!accessToken)
        return false

      isAuthenticated.value = true
      await fetchUser()
      return true
    }
    catch {
      return false
    }
  }

  async function getPlaylists(): Promise<SpotifyPlaylist[]> {
    const playlists: SpotifyPlaylist[] = []
    let url = '/me/playlists?limit=50'

    while (url) {
      const data = await spotifyFetch<any>(url)
      for (const item of data.items) {
        playlists.push({
          id: item.id,
          name: item.name,
          description: item.description,
          imageUrl: item.images?.[0]?.url || null,
          trackCount: item.tracks.total,
          owner: item.owner.display_name,
        })
      }
      url = data.next ? data.next.replace(SPOTIFY.API_URL, '') : null
    }

    return playlists
  }

  async function getPlaylistTracks(
    playlistId: string,
    sinceDate?: Date,
  ): Promise<SpotifyTrack[]> {
    const tracks: SpotifyTrack[] = []
    let url = `/playlists/${playlistId}/tracks?limit=100`

    while (url) {
      const data = await spotifyFetch<any>(url)
      for (const item of data.items) {
        if (!item.track)
          continue

        const addedAt = new Date(item.added_at)

        // If sinceDate is provided, skip tracks added before that date
        if (sinceDate && addedAt < sinceDate)
          continue

        tracks.push({
          id: item.track.id,
          title: item.track.name,
          artist: item.track.artists.map((a: any) => a.name).join(', '),
          album: item.track.album.name,
          duration: item.track.duration_ms,
          addedAt: item.added_at,
          previewUrl: item.track.preview_url,
          albumArt: item.track.album.images?.[0]?.url || null,
        })
      }
      url = data.next ? data.next.replace(SPOTIFY.API_URL, '') : null
    }

    // Sort by added date, newest first
    tracks.sort((a, b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime())

    return tracks
  }

  async function getPlaylistTracksPage(
    playlistId: string,
    offset: number = 0,
    limit: number = PAGINATION.SPOTIFY_TRACKS_PAGE_SIZE,
  ): Promise<SpotifyTrackPage> {
    const url = `/playlists/${playlistId}/tracks?offset=${offset}&limit=${limit}`
    const data = await spotifyFetch<any>(url)

    const tracks: SpotifyTrack[] = []
    for (const item of data.items) {
      if (!item.track)
        continue

      tracks.push({
        id: item.track.id,
        title: item.track.name,
        artist: item.track.artists.map((a: any) => a.name).join(', '),
        album: item.track.album.name,
        duration: item.track.duration_ms,
        addedAt: item.added_at,
        previewUrl: item.track.preview_url,
        albumArt: item.track.album.images?.[0]?.url || null,
      })
    }

    const nextOffset = data.next ? offset + limit : null

    return {
      tracks,
      total: data.total,
      hasMore: data.next !== null,
      nextOffset,
    }
  }

  return {
    // State
    isAuthenticated,
    isLoading,
    user,
    error,
    // Auth
    openLoginWindow,
    handleCallback,
    logout,
    checkAuth,
    // API
    getPlaylists,
    getPlaylistTracks,
    getPlaylistTracksPage,
  }
}
