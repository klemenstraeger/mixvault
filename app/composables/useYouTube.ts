import { Command } from '@tauri-apps/plugin-shell'
import type { YouTubeSearchResult } from '~/types/track'
import { DEFAULTS } from '~/constants'

export class YouTubeSearchError extends Error {
  public readonly originalCause?: unknown

  constructor(message: string, cause?: unknown) {
    super(message)
    this.name = 'YouTubeSearchError'
    this.originalCause = cause
  }
}

export function useYouTube() {
  const isSearching = ref(false)
  const error = ref<string | null>(null)

  async function searchTrack(
    title: string,
    artist: string,
    limit: number = DEFAULTS.YOUTUBE_SEARCH_LIMIT,
  ): Promise<YouTubeSearchResult[]> {
    isSearching.value = true
    error.value = null

    try {
      const query = `${artist} ${title}`.trim()

      // Use yt-dlp to search YouTube
      const cmd = Command.create('yt-dlp', [
        `ytsearch${limit}:${query}`,
        '--dump-json',
        '--flat-playlist',
        '--no-warnings',
        '--no-check-certificates',
      ])

      const output = await cmd.execute()

      if (output.code !== 0) {
        const errorMsg = output.stderr || 'yt-dlp search failed'
        error.value = errorMsg
        throw new YouTubeSearchError(errorMsg)
      }

      // yt-dlp outputs one JSON object per line
      const lines = output.stdout.trim().split('\n').filter(line => line.trim())
      const results: YouTubeSearchResult[] = []

      for (const line of lines) {
        try {
          const item = JSON.parse(line)

          // Extract duration in seconds
          let duration = 0
          if (item.duration) {
            duration = Math.round(item.duration)
          }

          results.push({
            id: item.id || item.url?.split('v=')[1] || '',
            title: item.title || '',
            artist: item.channel || item.uploader || '',
            duration,
            thumbnail: item.thumbnail || item.thumbnails?.[0]?.url || null,
            viewCount: item.view_count || null,
          })
        }
        catch (parseError) {
          // Log but continue processing other results
          console.warn('Failed to parse yt-dlp output line:', line, parseError)
        }
      }

      return results
    }
    catch (e) {
      // Set error state for any exception
      const errorMsg = e instanceof Error ? e.message : 'Search failed'
      error.value = errorMsg

      // Re-throw YouTubeSearchError as-is, wrap others
      if (e instanceof YouTubeSearchError) {
        throw e
      }
      throw new YouTubeSearchError(errorMsg, e)
    }
    finally {
      isSearching.value = false
    }
  }

  async function getVideoDetails(videoId: string): Promise<YouTubeSearchResult | null> {
    try {
      const cmd = Command.create('yt-dlp', [
        `https://www.youtube.com/watch?v=${videoId}`,
        '--dump-json',
        '--no-download',
        '--no-warnings',
        '--no-check-certificates',
      ])

      const output = await cmd.execute()

      if (output.code !== 0) {
        const errorMsg = output.stderr || 'Failed to get video details'
        throw new YouTubeSearchError(errorMsg)
      }

      const item = JSON.parse(output.stdout.trim())

      return {
        id: item.id || videoId,
        title: item.title || '',
        artist: item.channel || item.uploader || '',
        duration: Math.round(item.duration || 0),
        thumbnail: item.thumbnail || item.thumbnails?.[0]?.url || null,
        viewCount: item.view_count || null,
      }
    }
    catch (e) {
      // Log error but return null for graceful degradation
      console.error('Failed to get video details:', e)
      return null
    }
  }

  async function checkYtDlpInstalled(): Promise<boolean> {
    try {
      const cmd = Command.create('yt-dlp', ['--version'])
      const output = await cmd.execute()
      return output.code === 0
    }
    catch {
      return false
    }
  }

  async function getYtDlpVersion(): Promise<string | null> {
    try {
      const cmd = Command.create('yt-dlp', ['--version'])
      const output = await cmd.execute()
      if (output.code === 0) {
        return output.stdout.trim()
      }
      return null
    }
    catch {
      return null
    }
  }

  return {
    isSearching,
    error,
    searchTrack,
    getVideoDetails,
    checkYtDlpInstalled,
    getYtDlpVersion,
  }
}
