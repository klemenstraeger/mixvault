import { invoke } from '@tauri-apps/api/core'

export type CueType = 'memory_cue' | 'hot_cue' | 'loop' | { unknown: number }

export interface CuePoint {
  id: string
  content_id: string
  cue_type: CueType
  time_ms: number
  loop_end_ms: number | null
  color: number
  color_rgb: [number, number, number] | null
  name: string | null
  hot_cue_number: number | null
}

export interface TrackWithCues {
  id: string
  title: string
  artist: string
  duration: number | null
  bpm: number | null
  cuepoints: CuePoint[]
}

// Rekordbox color palette
export const CUE_COLORS = [
  { index: 1, name: 'Red', hex: '#e81d25', rgb: [232, 29, 37] },
  { index: 2, name: 'Orange', hex: '#f46d21', rgb: [244, 109, 33] },
  { index: 3, name: 'Yellow', hex: '#ffda29', rgb: [255, 218, 41] },
  { index: 4, name: 'Lime', hex: '#86c43f', rgb: [134, 196, 63] },
  { index: 5, name: 'Green', hex: '#22a347', rgb: [34, 163, 71] },
  { index: 6, name: 'Aqua', hex: '#20b691', rgb: [32, 182, 145] },
  { index: 7, name: 'Light Blue', hex: '#00acea', rgb: [0, 172, 234] },
  { index: 8, name: 'Blue', hex: '#1e83d2', rgb: [30, 131, 210] },
  { index: 9, name: 'Purple', hex: '#7d4bab', rgb: [125, 75, 171] },
  { index: 10, name: 'Pink', hex: '#d4358f', rgb: [212, 53, 143] },
] as const

export function useCuepoints() {
  const isLoading = ref(false)
  const error = ref<string | null>(null)

  /**
   * Get all cue points for a specific track
   */
  async function getTrackCuepoints(trackId: string): Promise<CuePoint[]> {
    isLoading.value = true
    error.value = null

    try {
      return await invoke<CuePoint[]>('get_track_cuepoints', { trackId })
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
   * Get all cue points from all tracks
   */
  async function getAllCuepoints(): Promise<CuePoint[]> {
    isLoading.value = true
    error.value = null

    try {
      return await invoke<CuePoint[]>('get_all_cuepoints')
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
   * Get a track with all its cue points
   */
  async function getTrackWithCues(trackId: string): Promise<TrackWithCues> {
    isLoading.value = true
    error.value = null

    try {
      return await invoke<TrackWithCues>('get_track_with_cues', { trackId })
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
   * Format time in milliseconds to mm:ss.ms format
   */
  function formatTime(ms: number): string {
    const totalSeconds = Math.floor(ms / 1000)
    const minutes = Math.floor(totalSeconds / 60)
    const seconds = totalSeconds % 60
    const milliseconds = Math.floor((ms % 1000) / 10)
    return `${minutes}:${seconds.toString().padStart(2, '0')}.${milliseconds.toString().padStart(2, '0')}`
  }

  /**
   * Get cue type display name
   */
  function getCueTypeName(cueType: CueType): string {
    if (typeof cueType === 'string') {
      switch (cueType) {
        case 'memory_cue':
          return 'Memory Cue'
        case 'hot_cue':
          return 'Hot Cue'
        case 'loop':
          return 'Loop'
        default:
          return 'Unknown'
      }
    }
    return `Unknown (${cueType.unknown})`
  }

  /**
   * Get color hex value from color index
   */
  function getColorHex(colorIndex: number): string {
    const color = CUE_COLORS.find(c => c.index === colorIndex)
    return color?.hex || '#808080'
  }

  /**
   * Group cuepoints by type
   */
  function groupByType(cuepoints: CuePoint[]): Record<string, CuePoint[]> {
    return cuepoints.reduce((acc, cue) => {
      const type = typeof cue.cue_type === 'string' ? cue.cue_type : 'unknown'
      if (!acc[type])
        acc[type] = []
      acc[type].push(cue)
      return acc
    }, {} as Record<string, CuePoint[]>)
  }

  /**
   * Sort cuepoints by time
   */
  function sortByTime(cuepoints: CuePoint[]): CuePoint[] {
    return [...cuepoints].sort((a, b) => a.time_ms - b.time_ms)
  }

  return {
    isLoading,
    error,
    getTrackCuepoints,
    getAllCuepoints,
    getTrackWithCues,
    formatTime,
    getCueTypeName,
    getColorHex,
    groupByType,
    sortByTime,
    CUE_COLORS,
  }
}
