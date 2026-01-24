import { invoke } from '@tauri-apps/api/core'
import { convertFileSrc } from '@tauri-apps/api/core'

export interface SpectrogramResult {
  image_path: string
  sample_rate: number
  duration_secs: number
  rolloff_hz: number
  quality_ok: boolean
  quality_message: string
  estimated_format: string
}

export interface QualityCheckState {
  isAnalyzing: boolean
  result: SpectrogramResult | null
  error: string | null
  imageSrc: string | null
}

export function useSpectrogram() {
  const state = reactive<QualityCheckState>({
    isAnalyzing: false,
    result: null,
    error: null,
    imageSrc: null,
  })

  /**
   * Analyze audio quality and generate spectrogram image
   * @param filePath Path to the audio file
   * @param outputDir Optional directory for the spectrogram image
   */
  async function analyzeQuality(
    filePath: string,
    outputDir?: string,
  ): Promise<SpectrogramResult> {
    state.isAnalyzing = true
    state.error = null
    state.result = null
    state.imageSrc = null

    try {
      const result = await invoke<SpectrogramResult>('analyze_audio_quality', {
        filePath,
        outputDir: outputDir ?? null,
      })

      state.result = result

      // Convert file path to URL that can be displayed in the app
      if (result.image_path) {
        state.imageSrc = convertFileSrc(result.image_path)
      }

      return result
    }
    catch (e) {
      state.error = e instanceof Error ? e.message : String(e)
      throw e
    }
    finally {
      state.isAnalyzing = false
    }
  }

  /**
   * Quick quality check without generating image (faster)
   * @param filePath Path to the audio file
   */
  async function quickCheck(filePath: string): Promise<SpectrogramResult> {
    state.isAnalyzing = true
    state.error = null

    try {
      const result = await invoke<SpectrogramResult>('quick_quality_check', {
        filePath,
      })

      state.result = result
      return result
    }
    catch (e) {
      state.error = e instanceof Error ? e.message : String(e)
      throw e
    }
    finally {
      state.isAnalyzing = false
    }
  }

  /**
   * Get quality badge color based on rolloff frequency
   */
  function getQualityColor(rolloffHz: number): string {
    if (rolloffHz >= 19000) return 'green'
    if (rolloffHz >= 17000) return 'yellow'
    if (rolloffHz >= 15000) return 'orange'
    return 'red'
  }

  /**
   * Get quality label based on rolloff frequency
   */
  function getQualityLabel(rolloffHz: number): string {
    if (rolloffHz >= 20000) return 'Excellent'
    if (rolloffHz >= 19000) return 'Very Good'
    if (rolloffHz >= 18000) return 'Good'
    if (rolloffHz >= 16000) return 'Fair'
    if (rolloffHz >= 14000) return 'Poor'
    return 'Very Poor'
  }

  /**
   * Format rolloff frequency for display
   */
  function formatRolloff(hz: number): string {
    if (hz >= 1000) {
      return `${(hz / 1000).toFixed(1)} kHz`
    }
    return `${Math.round(hz)} Hz`
  }

  function reset() {
    state.isAnalyzing = false
    state.result = null
    state.error = null
    state.imageSrc = null
  }

  return {
    state,
    analyzeQuality,
    quickCheck,
    getQualityColor,
    getQualityLabel,
    formatRolloff,
    reset,
  }
}
