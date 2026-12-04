import { formatDuration, formatVolume, formatWeight } from './format'
import { formatPctDelta, type WeeklyWrappedData } from './weeklyWrapped'

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/**
 * Renders a crisp 1080×1920 Obsidian Liquid Glass Weekly Wrapped poster PNG via Canvas 2D
 * and shares it via native iOS Web Share Sheet (or downloads it on desktop browsers).
 */
export async function shareWrappedPoster(data: WeeklyWrappedData): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const W = 1080
  const H = 1920
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return 'cancelled'

  // Pitch obsidian backdrop with studio petrol aurora glows
  ctx.fillStyle = '#000000'
  ctx.fillRect(0, 0, W, H)

  const g1 = ctx.createRadialGradient(840, 340, 40, 840, 340, 720)
  g1.addColorStop(0, 'rgba(86, 168, 188, 0.34)')
  g1.addColorStop(0.55, 'rgba(36, 80, 95, 0.14)')
  g1.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = g1
  ctx.fillRect(0, 0, W, H)

  const g2 = ctx.createRadialGradient(220, 1480, 30, 220, 1480, 660)
  g2.addColorStop(0, 'rgba(66, 152, 174, 0.24)')
  g2.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = g2
  ctx.fillRect(0, 0, W, H)

  const fontSans = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif'

  // Header badge + week range
  ctx.fillStyle = 'rgba(86, 168, 188, 0.2)'
  drawRoundedRect(ctx, 84, 118, 330, 56, 28)
  ctx.fill()
  ctx.strokeStyle = 'rgba(130, 214, 232, 0.36)'
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.fillStyle = '#7ED5EA'
  ctx.font = `700 24px ${fontSans}`
  ctx.fillText('TU SEMANA EN GYM', 120, 155)

  ctx.fillStyle = '#8F9AA5'
  ctx.font = `600 30px ${fontSans}`
  ctx.fillText(data.rangeLabel.toUpperCase(), 84, 232)

  // Vibe hero headline
  ctx.fillStyle = '#F5F7FA'
  ctx.font = `800 84px ${fontSans}`
  ctx.fillText(data.vibeTitle, 84, 334)

  ctx.fillStyle = '#9BA7B4'
  ctx.font = `500 34px ${fontSans}`
  ctx.fillText(data.vibeSubtitle, 84, 392)

  // 2×2 Main Stats Glass Card
  drawRoundedRect(ctx, 84, 464, W - 168, 430, 48)
  ctx.fillStyle = 'rgba(18, 23, 29, 0.86)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)'
  ctx.lineWidth = 2
  ctx.stroke()

  const stats = [
    {
      label: 'TIEMPO EN GYM',
      val: data.totalDurationMs > 0 ? formatDuration(data.totalDurationMs) : `${data.activeDays} días`,
      sub: data.durationDeltaPct !== null ? `${formatPctDelta(data.durationDeltaPct)} vs ant.` : `${data.activeDays} de ${data.goalDays} días`,
    },
    {
      label: 'REPETICIONES',
      val: new Intl.NumberFormat('es-AR').format(data.totalReps),
      sub: data.repsDeltaPct !== null ? `${formatPctDelta(data.repsDeltaPct)} vs ant.` : `${data.totalSets} series`,
    },
    {
      label: 'VOLUMEN TOTAL',
      val: formatVolume(data.totalVolumeKg),
      sub: data.volumeDeltaPct !== null ? `${formatPctDelta(data.volumeDeltaPct)} vs ant.` : data.volumeComparison,
    },
    {
      label: 'RACHA ACTIVA',
      val: `${data.dailyStreakCurrent} ${data.dailyStreakCurrent === 1 ? 'día' : 'días'}`,
      sub: data.prCount > 0 ? `${data.prCount} ${data.prCount === 1 ? 'récord nuevo' : 'récords nuevos'}` : data.favoriteTimeTag,
    },
  ]

  stats.forEach((st, idx) => {
    const col = idx % 2
    const row = Math.floor(idx / 2)
    const sx = 136 + col * 448
    const sy = 532 + row * 196
    ctx.fillStyle = '#8F9AA5'
    ctx.font = `700 22px ${fontSans}`
    ctx.fillText(st.label, sx, sy)
    ctx.fillStyle = '#FFFFFF'
    ctx.font = `800 58px ${fontSans}`
    ctx.fillText(st.val, sx, sy + 68)
    ctx.fillStyle = '#6CC4D8'
    ctx.font = `600 26px ${fontSans}`
    ctx.fillText(st.sub.slice(0, 26), sx, sy + 112)
  })

  // Top Exercise Progress Card
  const topExercises = data.exercises.slice(0, 4)
  drawRoundedRect(ctx, 84, 944, W - 168, 560, 48)
  ctx.fillStyle = 'rgba(18, 23, 29, 0.86)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)'
  ctx.stroke()

  ctx.fillStyle = '#8F9AA5'
  ctx.font = `700 24px ${fontSans}`
  ctx.fillText('PROGRESO POR EJERCICIO', 136, 1012)

  topExercises.forEach((ex, i) => {
    const ry = 1094 + i * 106
    ctx.fillStyle = '#F5F7FA'
    ctx.font = `700 34px ${fontSans}`
    const title = ex.name.length > 26 ? `${ex.name.slice(0, 25)}…` : ex.name
    ctx.fillText(title, 136, ry)

    const detail = ex.usesWeight
      ? `${formatWeight(ex.bestWeightKg)} kg · ${ex.totalReps} reps`
      : `${ex.totalReps} reps · ${ex.setsCount} series`
    ctx.fillStyle = '#8F9AA5'
    ctx.font = `500 26px ${fontSans}`
    ctx.fillText(detail, 136, ry + 40)

    const badgeText =
      ex.usesWeight && ex.weightDeltaPct !== null
        ? formatPctDelta(ex.weightDeltaPct)
        : ex.repsDeltaPct !== null
          ? `${formatPctDelta(ex.repsDeltaPct)} reps`
          : ex.isPR
            ? 'PR'
            : 'Base'

    const isPositive =
      (ex.usesWeight && ex.weightDeltaPct !== null && ex.weightDeltaPct > 0) ||
      (!ex.usesWeight && ex.repsDeltaPct !== null && ex.repsDeltaPct > 0) ||
      ex.isPR

    ctx.font = `700 28px ${fontSans}`
    const bw = Math.max(124, ctx.measureText(badgeText).width + 44)
    const bx = W - 136 - bw
    drawRoundedRect(ctx, bx, ry - 32, bw, 54, 27)
    ctx.fillStyle = isPositive ? 'rgba(86, 168, 188, 0.28)' : 'rgba(255, 255, 255, 0.08)'
    ctx.fill()
    ctx.fillStyle = isPositive ? '#8BE3F6' : '#CBD5E1'
    ctx.textAlign = 'center'
    ctx.fillText(badgeText, bx + bw / 2, ry + 4)
    ctx.textAlign = 'left'
  })

  // Top muscles strip
  if (data.topMuscles.length > 0) {
    ctx.fillStyle = '#8F9AA5'
    ctx.font = `700 24px ${fontSans}`
    ctx.fillText('FOCO MUSCULAR', 84, 1586)

    const strip = data.topMuscles
      .slice(0, 3)
      .map((m) => `${m.label} ${m.pct}%`)
      .join('   ·   ')
    ctx.fillStyle = '#E2EEF2'
    ctx.font = `700 34px ${fontSans}`
    ctx.fillText(strip, 84, 1642)
  }

  // Footer signature
  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)'
  ctx.font = `600 28px ${fontSans}`
  ctx.fillText('GYM · RESUMEN SEMANAL', 84, 1822)

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 0.95),
  )
  if (!blob) return 'cancelled'

  const fileName = `gym-semana-${data.weekKey}.png`
  const file = new File([blob], fileName, { type: 'image/png' })

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: `Mi semana en Gym · ${data.vibeTitle}`,
        files: [file],
      })
      return 'shared'
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled'
      }
      // Fall through to direct download when Web Share is unavailable or disallowed
    }
  }

  // Fallback download on desktop / browsers without file Web Share
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
  return 'downloaded'
}
