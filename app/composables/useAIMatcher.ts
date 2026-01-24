import OpenAI from 'openai'
import type { SpotifyTrack, YouTubeSearchResult, AIMatchResult } from '~/types/track'
import { TIMING, MATCH_TOLERANCE } from '~/constants'

// Cache OpenAI client with the API key it was created with
let cachedClient: { client: OpenAI; apiKey: string } | null = null

export function useAIMatcher() {
  const tracksStore = useTracksStore()
  const isMatching = ref(false)
  const error = ref<string | null>(null)
  const progress = ref({ current: 0, total: 0 })

  function getOpenAIClient(): OpenAI {
    // Get current API key from store
    const apiKey = tracksStore.openaiApiKey
    if (!apiKey) {
      throw new Error('OpenAI API key not configured. Please add it in Settings.')
    }

    // If cached client exists with same API key, reuse it
    if (cachedClient && cachedClient.apiKey === apiKey) {
      return cachedClient.client
    }

    // Create new client with current API key
    const client = new OpenAI({
      apiKey,
      dangerouslyAllowBrowser: true, // Required for Tauri apps
    })

    // Cache for reuse
    cachedClient = { client, apiKey }
    return client
  }

  function formatDuration(ms: number): string {
    const seconds = Math.floor(ms / 1000)
    const minutes = Math.floor(seconds / 60)
    const remainingSeconds = seconds % 60
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`
  }

  async function matchTrack(
    spotifyTrack: SpotifyTrack,
    youtubeResults: YouTubeSearchResult[],
  ): Promise<AIMatchResult> {
    if (youtubeResults.length === 0) {
      return { match: 0, confidence: 'low', reason: 'No YouTube results found' }
    }

    const client = getOpenAIClient()

    const prompt = `You are a music matching expert. Given a Spotify track and YouTube Music search results, identify the best match.

Spotify Track:
- Title: "${spotifyTrack.title}"
- Artist: "${spotifyTrack.artist}"
- Album: "${spotifyTrack.album}"
- Duration: ${formatDuration(spotifyTrack.duration)}

YouTube Music Results:
${youtubeResults.map((r, i) => `${i + 1}. "${r.title}" by ${r.artist} (${formatDuration(r.duration * 1000)})`).join('\n')}

Instructions:
1. Match based on: exact title match > artist match > similar duration (within 10 seconds) > remix/cover detection
2. Return 0 if no good match exists (e.g., wrong song, cover version when original is wanted, significantly different duration)
3. Prefer exact matches over remixes/edits unless the Spotify track is itself a remix

Respond ONLY with valid JSON in this exact format:
{"match": <1-${youtubeResults.length} or 0>, "confidence": "high"|"medium"|"low", "reason": "<brief explanation>"}`

    try {
      const response = await client.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'You are a precise music matching assistant. Always respond with valid JSON only.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.1,
        max_tokens: 150,
      })

      const content = response.choices[0]?.message?.content?.trim() || ''

      // Parse JSON response
      try {
        const result = JSON.parse(content) as AIMatchResult
        // Validate the response
        if (
          typeof result.match !== 'number'
          || !['high', 'medium', 'low'].includes(result.confidence)
          || typeof result.reason !== 'string'
        ) {
          throw new Error('Invalid response format')
        }
        return result
      }
      catch {
        // Try to extract JSON from response if wrapped in text
        const jsonMatch = content.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          return JSON.parse(jsonMatch[0]) as AIMatchResult
        }
        throw new Error('Could not parse AI response')
      }
    }
    catch (e) {
      console.error('AI matching error:', e)
      // Fallback to simple matching
      return simpleMatch(spotifyTrack, youtubeResults)
    }
  }

  function simpleMatch(
    spotifyTrack: SpotifyTrack,
    youtubeResults: YouTubeSearchResult[],
  ): AIMatchResult {
    const spotifyTitle = spotifyTrack.title.toLowerCase()
    const spotifyArtist = spotifyTrack.artist.toLowerCase()
    const spotifyDuration = spotifyTrack.duration / 1000 // Convert to seconds

    for (let i = 0; i < youtubeResults.length; i++) {
      const result = youtubeResults[i]
      if (!result) continue

      const ytTitle = result.title.toLowerCase()
      const ytArtist = result.artist.toLowerCase()
      const durationDiff = Math.abs(result.duration - spotifyDuration)

      // Check for title and artist match
      const titleMatch = ytTitle.includes(spotifyTitle) || spotifyTitle.includes(ytTitle)
      const artistMatch = ytArtist.includes(spotifyArtist.split(',')[0]?.trim() ?? '')
        || spotifyArtist.includes(ytArtist.split(',')[0]?.trim() ?? '')

      if (titleMatch && artistMatch && durationDiff <= MATCH_TOLERANCE.STRICT) {
        return {
          match: i + 1,
          confidence: 'high',
          reason: 'Title, artist, and duration match (fallback)',
        }
      }

      if (titleMatch && artistMatch) {
        return {
          match: i + 1,
          confidence: 'medium',
          reason: 'Title and artist match, duration differs (fallback)',
        }
      }
    }

    // Check for partial matches
    for (let i = 0; i < youtubeResults.length; i++) {
      const result = youtubeResults[i]
      if (!result) continue

      const ytTitle = result.title.toLowerCase()
      const durationDiff = Math.abs(result.duration - spotifyDuration)

      if (ytTitle.includes(spotifyTitle) && durationDiff <= MATCH_TOLERANCE.RELAXED) {
        return {
          match: i + 1,
          confidence: 'low',
          reason: 'Partial title match with similar duration (fallback)',
        }
      }
    }

    return {
      match: 0,
      confidence: 'low',
      reason: 'No suitable match found (fallback)',
    }
  }

  async function matchTracks(
    spotifyTracks: SpotifyTrack[],
    searchFn: (title: string, artist: string) => Promise<YouTubeSearchResult[]>,
    onProgress?: (current: number, total: number, track: SpotifyTrack, result: AIMatchResult | null) => void,
  ): Promise<Map<string, { youtubeResult: YouTubeSearchResult | null; matchResult: AIMatchResult }>> {
    isMatching.value = true
    error.value = null
    progress.value = { current: 0, total: spotifyTracks.length }

    const results = new Map<string, { youtubeResult: YouTubeSearchResult | null; matchResult: AIMatchResult }>()

    try {
      for (let i = 0; i < spotifyTracks.length; i++) {
        const track = spotifyTracks[i]
        if (!track) continue

        progress.value.current = i + 1

        try {
          // Search YouTube
          const youtubeResults = await searchFn(track.title, track.artist)

          // Match using AI
          const matchResult = await matchTrack(track, youtubeResults)

          const youtubeResult = matchResult.match > 0
            ? youtubeResults[matchResult.match - 1] ?? null
            : null

          results.set(track.id, { youtubeResult, matchResult })

          onProgress?.(i + 1, spotifyTracks.length, track, matchResult)
        }
        catch (e) {
          console.error(`Error matching track ${track.title}:`, e)
          results.set(track.id, {
            youtubeResult: null,
            matchResult: { match: 0, confidence: 'low', reason: `Error: ${e instanceof Error ? e.message : 'Unknown'}` },
          })
          onProgress?.(i + 1, spotifyTracks.length, track, null)
        }

        // Rate limiting - wait between requests
        if (i < spotifyTracks.length - 1) {
          await new Promise(resolve => setTimeout(resolve, TIMING.MATCH_DELAY))
        }
      }
    }
    catch (e) {
      error.value = e instanceof Error ? e.message : 'Matching failed'
    }
    finally {
      isMatching.value = false
    }

    return results
  }

  function checkOpenAIConfigured(): boolean {
    // Synchronous check using reactive store value
    return !!tracksStore.openaiApiKey
  }

  return {
    isMatching,
    error,
    progress,
    matchTrack,
    matchTracks,
    simpleMatch,
    checkOpenAIConfigured,
  }
}
