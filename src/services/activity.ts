import type { Workout } from '../models/types'
import { addDays, addWeeks, dayKey, startOfDay, startOfWeek } from './calendar'

/**
 * L-04 · Activity grid calculations.
 */

export function countedWorkouts(workouts: Workout[]): Workout[] {
  return workouts.filter((w) => {
    if (w.endedAt === null) return false
    return w.exercises.some((ex) => ex.sets.some((s) => s.isCompleted))
  })
}

export function setsPerDay(workouts: Workout[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const w of countedWorkouts(workouts)) {
    const completedCount = w.exercises.reduce(
      (sum, ex) => sum + ex.sets.filter((s) => s.isCompleted).length,
      0,
    )
    if (completedCount === 0) continue
    const key = dayKey(w.startedAt)
    counts.set(key, (counts.get(key) ?? 0) + completedCount)
  }
  return counts
}

/** Local start-of-day timestamps that have at least one finished workout with completed sets. */
export function activeDayTimestamps(workouts: Workout[]): number[] {
  const seen = new Map<string, number>()
  for (const w of countedWorkouts(workouts)) {
    const key = dayKey(w.startedAt)
    if (!seen.has(key)) {
      seen.set(key, startOfDay(w.startedAt))
    }
  }
  return Array.from(seen.values())
}

/** Generate `count` weeks ending with the week containing `endingAt`. Each week has 7 day timestamps. */
export function buildWeeks(
  count: number,
  endingAt: number,
  weekStartsOnMonday: boolean,
): number[][] {
  const thisWeek = startOfWeek(endingAt, weekStartsOnMonday)
  const weeks: number[][] = []
  for (let offset = count - 1; offset >= 0; offset--) {
    const weekStart = addWeeks(thisWeek, -offset)
    const days: number[] = []
    for (let d = 0; d < 7; d++) {
      days.push(addDays(weekStart, d))
    }
    weeks.push(days)
  }
  return weeks
}

/** 0 = inactive, 1 = 1-10 sets, 2 = 11-20 sets, 3 = 21+ sets (L-04, D-120). */
export function activityLevel(sets: number | undefined): 0 | 1 | 2 | 3 {
  if (!sets || sets <= 0) return 0
  if (sets <= 10) return 1
  if (sets <= 20) return 2
  return 3
}

/** Active days in the week containing `timestamp`. */
export function activeDaysInWeekOf(
  timestamp: number,
  workouts: Workout[],
  weekStartsOnMonday: boolean,
): number {
  const weekStart = startOfWeek(timestamp, weekStartsOnMonday)
  const weekEnd = addDays(weekStart, 7)
  const keys = new Set<string>()
  for (const w of countedWorkouts(workouts)) {
    const day = startOfDay(w.startedAt)
    if (day >= weekStart && day < weekEnd) {
      keys.add(dayKey(day))
    }
  }
  return keys.size
}
