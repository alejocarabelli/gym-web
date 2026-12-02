/**
 * Local-time calendar utilities mirroring GymCalendar.swift.
 * All activity grid and weekly streak calculations operate in local calendar days (L-04, L-05).
 */

export function startOfDay(timestamp: number): number {
  const d = new Date(timestamp)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime()
}

export function addDays(timestamp: number, days: number): number {
  const d = new Date(timestamp)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()).getTime()
}

export function addWeeks(timestamp: number, weeks: number): number {
  return addDays(timestamp, weeks * 7)
}

export function startOfWeek(timestamp: number, weekStartsOnMonday: boolean): number {
  const d = new Date(timestamp)
  const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0)
  const jsDay = dayStart.getDay() // 0 = Sun, 1 = Mon, ... 6 = Sat
  const diff = weekStartsOnMonday ? (jsDay === 0 ? 6 : jsDay - 1) : jsDay
  dayStart.setDate(dayStart.getDate() - diff)
  return dayStart.getTime()
}

export function isSameDay(a: number, b: number): boolean {
  const da = new Date(a)
  const db = new Date(b)
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  )
}

/** Stable local YYYY-MM-DD key so DST transitions never break Map/Set lookups. */
export function dayKey(timestamp: number): string {
  const d = new Date(timestamp)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function isValidLocalDateInput(yyyyMmDd: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(yyyyMmDd)) return false
  const [y, m, d] = yyyyMmDd.split('-').map(Number)
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return false
  if (y < 1970 || m < 1 || m > 12 || d < 1 || d > 31) return false
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}

export function parseLocalDateInput(yyyyMmDd: string): number {
  const [y, m, d] = yyyyMmDd.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0).getTime()
}

export function toLocalDateInput(timestamp: number): string {
  return dayKey(timestamp)
}
