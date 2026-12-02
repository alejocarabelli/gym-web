import type { SetValues } from '../models/types'
import { addDays, isSameDay } from './calendar'

/**
 * UI formatters in Rioplatense Spanish (es-AR), matching Format.swift.
 */

const weightFormatter = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

const volumeFormatter = new Intl.NumberFormat('es-AR', {
  maximumFractionDigits: 0,
})

/** 42.5 -> "42,5" · 40 -> "40" */
export function formatWeight(kg: number): string {
  const clean = Math.round(kg * 1000) / 1000
  return weightFormatter.format(clean)
}

/** 42.5 -> "42,5 kg" */
export function formatWeightWithUnit(kg: number): string {
  return `${formatWeight(kg)} kg`
}

/** VoiceOver / aria: 42.5 -> "42,5 kilos" (RNF-10) */
export function formatWeightSpoken(kg: number): string {
  return `${formatWeight(kg)} kilos`
}

/** 90 -> "1:30" */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const mins = Math.floor(s / 60)
  const secs = s % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}

/** Live elapsed stopwatch: 65 -> "1:05", 3665 -> "1:01:05" */
export function formatElapsed(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }
  return `${m}:${String(s).padStart(2, '0')}`
}

/** 90 -> "1 min 30 s" */
export function formatSpokenDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const m = Math.floor(s / 60)
  const rem = s % 60
  if (m === 0) return `${rem} segundos`
  if (rem === 0) return m === 1 ? '1 minuto' : `${m} minutos`
  return `${m} min ${rem} s`
}

/** 3900000 ms -> "1 h 05 min" · 1500000 ms -> "25 min" */
export function formatDuration(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(ms / 60000))
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`
}

/** 1250 -> "1.250 kg" */
export function formatVolume(kg: number): string {
  return `${volumeFormatter.format(Math.round(kg))} kg`
}

/** "Hoy", "Ayer" or "mar, 24 sep" */
export function formatDay(timestamp: number, now: number = Date.now()): string {
  if (isSameDay(timestamp, now)) return 'Hoy'
  if (isSameDay(timestamp, addDays(now, -1))) return 'Ayer'

  const d = new Date(timestamp)
  const n = new Date(now)
  const sameYear = d.getFullYear() === n.getFullYear()

  const formatter = new Intl.DateTimeFormat('es-AR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
  return formatter.format(d).replace(/\./g, '')
}

/** Always shows the weekday ("Hoy · mié, 2 dic", "Ayer · mar, 1 dic", "lun, 30 nov"). */
export function formatDayWithWeekday(timestamp: number, now: number = Date.now()): string {
  const d = new Date(timestamp)
  const n = new Date(now)
  const sameYear = d.getFullYear() === n.getFullYear()
  const base = new Intl.DateTimeFormat('es-AR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
    .format(d)
    .replace(/\./g, '')

  if (isSameDay(timestamp, now)) return `Hoy · ${base}`
  if (isSameDay(timestamp, addDays(now, -1))) return `Ayer · ${base}`
  return base
}

/** Best mark: "60 kg × 8" · bodyweight: "12 reps" */
export function formatSetSummary(values: SetValues, usesWeight: boolean, isPerHand = false): string {
  if (!usesWeight) return `${values.reps} reps`
  return `${formatWeight(values.weightKg)} kg${isPerHand ? ' c/u' : ''} × ${values.reps}`
}

/** Short previous set summary: "60 × 8" · bodyweight: "12 reps" */
export function formatSetShort(values: SetValues, usesWeight: boolean): string {
  if (!usesWeight) return `${values.reps} reps`
  return `${formatWeight(values.weightKg)} × ${values.reps}`
}
