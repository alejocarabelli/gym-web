/**
 * Subtle tactile / audio feedback for web & iOS Safari PWA.
 * - Unlocks AudioContext on first user interaction so the rest-finished chime and
 *   optional mechanical dial detent ticks play with zero latency.
 * - Tactile slider sound preference is stored separately in localStorage (`gym_tactile_sound_v1`)
 *   so AppData backup schema remains 100% untouched.
 */

const TACTILE_SOUND_KEY = 'gym_tactile_sound_v1'

let audioCtx: AudioContext | null = null
let lastDetentAt = 0

export function isTactileSoundEnabled(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return true
  try {
    const raw = window.localStorage.getItem(TACTILE_SOUND_KEY)
    return raw === null ? true : raw === '1'
  } catch {
    return true
  }
}

export function setTactileSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  try {
    window.localStorage.setItem(TACTILE_SOUND_KEY, enabled ? '1' : '0')
  } catch {
    // Ignore storage quota errors
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  if (!audioCtx) {
    try {
      audioCtx = new Ctx()
    } catch {
      return null
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

/** Call inside a user tap/touch handler to keep AudioContext unlocked on iOS. */
export function unlockAudio(): void {
  const ctx = getAudioContext()
  if (!ctx) return
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {})
  }
}

export function vibrate(pattern: number | number[]): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern)
    } catch {
      // Ignore on unsupported browsers (iOS Safari does not expose navigator.vibrate)
    }
  }
}

/**
 * Skeuomorphic precision dial micro-tick (inspired by knurled studio console knobs).
 * Ultra-short 5ms damped click with subtle woody/metallic pitch; throttled to <= 28 Hz.
 */
export function playDetentTick(pitch = 1): void {
  if (!isTactileSoundEnabled()) return
  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()
  if (nowMs - lastDetentAt < 32) return
  lastDetentAt = nowMs

  const ctx = getAudioContext()
  if (!ctx || ctx.state !== 'running') return

  try {
    const t = ctx.currentTime
    const osc = ctx.createOscillator()
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()

    osc.type = 'triangle'
    const baseFreq = 1350 * pitch
    osc.frequency.setValueAtTime(baseFreq, t)
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.38, t + 0.008)

    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(1600 * pitch, t)
    filter.Q.setValueAtTime(2.4, t)

    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.linearRampToValueAtTime(0.042, t + 0.0012)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.009)

    osc.connect(filter)
    filter.connect(gain)
    gain.connect(ctx.destination)

    osc.start(t)
    osc.stop(t + 0.011)
  } catch {
    // Ignore audio synthesis errors
  }
}

/** Subtle two-tone chime when the rest timer finishes while the screen is open. */
export function playRestFinishedFeedback(): void {
  vibrate([40, 60, 40])
  const ctx = getAudioContext()
  if (!ctx) return

  try {
    const now = ctx.currentTime
    const freqs = [660, 880]
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + idx * 0.12)
      gain.gain.setValueAtTime(0.001, now + idx * 0.12)
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.12 + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.22)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + idx * 0.12)
      osc.stop(now + idx * 0.12 + 0.24)
    })
  } catch {
    // Ignore audio errors
  }
}
