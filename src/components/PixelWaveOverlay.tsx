import React, { useEffect, useRef } from 'react'

export interface PixelWaveOrigin {
  /** Normalized horizontal origin (0..1) inside the card, leaning toward press location. */
  x: number
  /** Normalized vertical origin (0..1) inside the card (e.g. 0.92 from bottom CTA button). */
  y: number
}

interface PixelWaveOverlayProps {
  /** Incrementing numeric trigger; whenever > 0 and changed, fires a crisp Pixel Wave sweep. */
  triggerKey: number
  /** Duration of the pixel wave sweep in ms. */
  durationMs?: number
  /** Square pixel cell size in CSS px (3.5–6px). */
  pixelSize?: number
  /** Wave geometry: 'from-origin' erupts from the pressed button across the card; 'left-to-right' sweeps a row. */
  direction?: 'from-origin' | 'left-to-right'
  /** Press origin for 'from-origin' waves (normalized 0..1 inside parent card). */
  origin?: PixelWaveOrigin | null
  /** Intensity preset: 'subtle' for set rows, 'card' for action cards, 'celebrate' for completion moments. */
  variant?: 'subtle' | 'card' | 'celebrate'
}

/** 4×4 Bayer ordered dither matrix normalized to 0..1 for authentic crisp Pixel Wave edges. */
const BAYER_4X4 = [
  [0 / 16, 8 / 16, 2 / 16, 10 / 16],
  [12 / 16, 4 / 16, 14 / 16, 6 / 16],
  [3 / 16, 11 / 16, 1 / 16, 9 / 16],
  [15 / 16, 7 / 16, 13 / 16, 5 / 16],
]

/**
 * UX Pilot Labs–inspired Pixel Wave component overlay.
 * Launches an ordered-dither square-pixel wavefront directly from where the user tapped a button
 * (leaning toward the press point) and sweeps cleanly across the card to carry it into its next state.
 * Shuts down its rAF loop immediately on completion so idle CPU/GPU cost is zero.
 */
export const PixelWaveOverlay: React.FC<PixelWaveOverlayProps> = ({
  triggerKey,
  durationMs = 740,
  pixelSize = 4.5,
  direction = 'from-origin',
  origin = null,
  variant = 'card',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const originX = origin ? Math.max(0.05, Math.min(0.95, origin.x)) : 0.5
  const originY = origin ? Math.max(0.05, Math.min(0.98, origin.y)) : 0.92

  useEffect(() => {
    if (triggerKey <= 0) return
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return
    }

    const canvas = canvasRef.current
    const parent = canvas?.parentElement
    if (!canvas || !parent) return

    const rect = parent.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return

    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.max(1, Math.round(rect.width * dpr))
    canvas.height = Math.max(1, Math.round(rect.height * dpr))
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const isDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true
    // Lagoon / Petrol Pixel Wave color ramp (deep petrol -> vibrant petrol -> luminous cyan -> crisp ice spark)
    const palette: [number, number, number][] = isDark
      ? [
          [32, 92, 112], // deep lagoon petrol (trailing wake)
          [86, 168, 188], // signature Gym petrol accent (mid wave)
          [134, 224, 244], // luminous lagoon cyan (upper crest)
          [232, 252, 255], // crisp ice sparkle (leading edge)
        ]
      : [
          [24, 58, 72], // deep slate petrol
          [36, 80, 95], // signature Gym petrol
          [68, 152, 174], // clear lagoon cyan
          [166, 232, 246], // luminous ice crest
        ]

    const step = pixelSize + 1.5
    const cols = Math.ceil(rect.width / step)
    const rows = Math.ceil(rect.height / step)
    const baseAlpha =
      variant === 'celebrate'
        ? isDark
          ? 0.86
          : 0.68
        : variant === 'card'
          ? isDark
            ? 0.82
            : 0.64
          : isDark
            ? 0.72
            : 0.54
    const bandWidth = variant === 'celebrate' ? 0.46 : variant === 'card' ? 0.42 : 0.36

    // Deterministic organic cell jitter mixed softly with ordered Bayer 4x4 dithering.
    const cellNoise = (c: number, r: number): number => {
      const n = Math.sin(c * 127.1 + r * 311.7 + triggerKey * 19.3) * 43758.5453
      return n - Math.floor(n)
    }

    // Precompute aspect-corrected max distance from press origin for 'from-origin' waves.
    const aspect = rect.width / Math.max(1, rect.height)
    const oxPx = originX * rect.width
    const oyPx = originY * rect.height
    const corners = [
      [0, 0],
      [rect.width, 0],
      [0, rect.height],
      [rect.width, rect.height],
    ]
    let maxDist = 1
    for (const [cx, cy] of corners) {
      // Slightly wider horizontal reach gives the arched UX Pilot Labs wave contour.
      const dx = (cx - oxPx) / Math.max(0.75, Math.min(1.45, aspect * 0.95))
      const dy = cy - oyPx
      const d = Math.hypot(dx, dy)
      if (d > maxDist) maxDist = d
    }

    const start = performance.now()
    let rafId = 0

    const draw = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs)
      ctx.clearRect(0, 0, rect.width, rect.height)

      if (t >= 1) return

      // Balanced S-curve wave progression so the pixel curtain swells out of the tap
      // and sweeps visibly and cleanly across the full card (UX Pilot Labs cadence).
      const smooth = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
      const eased = t * 0.3 + smooth * 0.7
      const head = -0.02 + eased * (1.06 + bandWidth)
      const globalFade = t < 0.78 ? 1 : 1 - (t - 0.78) / 0.22

      for (let r = 0; r < rows; r++) {
        const py = r * step
        const cy = py + pixelSize * 0.5
        for (let c = 0; c < cols; c++) {
          const px = c * step
          const cx = px + pixelSize * 0.5

          let progressPos: number
          if (direction === 'from-origin') {
            const dx = (cx - oxPx) / Math.max(0.75, Math.min(1.45, aspect * 0.95))
            const dy = cy - oyPx
            // Gentle undulating crest ripple along the expanding wave arc
            const ripple = Math.sin(c * 0.38 + r * 0.22 - t * 6.5) * 0.028
            progressPos = Math.hypot(dx, dy) / maxDist + ripple
          } else {
            const rowSkew =
              Math.sin(r * 0.52 + t * 5.6) * 0.05 + (r / Math.max(1, rows)) * 0.07
            progressPos = c / Math.max(1, cols) + rowSkew
          }

          const dist = head - progressPos
          if (dist < -0.04 || dist > bandWidth) continue

          // Bell-shaped wave density: crisp leading crest, ordered Bayer dithered tail
          const bandNorm = dist < 0 ? 1 + dist / 0.04 : 1 - dist / bandWidth
          const density = Math.pow(Math.max(0, bandNorm), 1.08)

          const bayer = BAYER_4X4[r & 3][c & 3]
          const jitter = cellNoise(c, r)
          const threshold = bayer * 0.68 + jitter * 0.32
          if (threshold > density * 0.98) continue

          const colorIdx =
            dist < bandWidth * 0.22
              ? jitter > 0.3
                ? 3
                : 2
              : dist < bandWidth * 0.56
                ? jitter > 0.42
                  ? 2
                  : 1
                : 0

          const [cr, cg, cb] = palette[colorIdx]
          const alpha = baseAlpha * Math.min(1, density * 1.12) * globalFade
          if (alpha <= 0.02) continue

          ctx.fillStyle = `rgba(${cr},${cg},${cb},${alpha.toFixed(3)})`
          ctx.fillRect(Math.round(px), Math.round(py), pixelSize, pixelSize)
        }
      }

      rafId = window.requestAnimationFrame(draw)
    }

    rafId = window.requestAnimationFrame(draw)
    return () => {
      window.cancelAnimationFrame(rafId)
      ctx.clearRect(0, 0, rect.width, rect.height)
    }
  }, [triggerKey, durationMs, pixelSize, direction, originX, originY, variant])

  if (triggerKey <= 0) return null

  return (
    <div className="pixel-wave-clip" aria-hidden="true">
      <canvas ref={canvasRef} className="pixel-wave-canvas" />
    </div>
  )
}

/**
 * Crisp square-pixel checkmark disc (11×11 dot-matrix grid) inspired by UX Pilot Labs' Pixel Art UI Kit.
 * Used as the pixel-art arrival badge on completed exercise cards and workout summary.
 */
const PIXEL_DISC_ROWS = [
  '00011111000',
  '00111111100',
  '01111111110',
  '11111110111',
  '11111100111',
  '11011001111',
  '11000011111',
  '11100111111',
  '01111111110',
  '00111111100',
  '00011111000',
]

export const PixelCheckBadge: React.FC<{ size?: number; className?: string }> = ({
  size = 24,
  className,
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 11 11"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={className}
    >
      {PIXEL_DISC_ROWS.map((row, y) =>
        row.split('').map((cell, x) =>
          cell === '1' ? (
            <rect
              key={`${x}-${y}`}
              x={x + 0.08}
              y={y + 0.08}
              width={0.84}
              height={0.84}
              fill="currentColor"
            />
          ) : null,
        ),
      )}
    </svg>
  )
}
