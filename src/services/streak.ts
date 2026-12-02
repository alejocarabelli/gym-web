import type { WeeklyGoal, Workout } from '../models/types'
import { activeDayTimestamps } from './activity'
import { addDays, addWeeks, dayKey, startOfDay, startOfWeek } from './calendar'
import { goalForWeekStarting } from './weeklyGoals'

export interface StreakResult {
  current: number
  best: number
}

/**
 * Daily streak calculation (consecutive local calendar days with >= 1 finished workout & completed sets).
 * - If today is already active, counts backwards from today.
 * - If today is not active yet, counts backwards from yesterday so the streak stays alive all day.
 * - `best` scans all chronological active days using DST-safe `addDays` + `dayKey`.
 */
export function computeDailyStreak(
  workouts: Workout[],
  today: number = Date.now(),
): StreakResult {
  const activeDays = activeDayTimestamps(workouts)
  if (activeDays.length === 0) return { current: 0, best: 0 }

  const todayStart = startOfDay(today)
  const activeSet = new Set<string>()
  const sortedDays: number[] = []

  for (const ts of activeDays) {
    const key = dayKey(ts)
    if (!activeSet.has(key)) {
      activeSet.add(key)
      sortedDays.push(ts)
    }
  }
  sortedDays.sort((a, b) => a - b)

  // Current streak: start at today if active, else yesterday if active.
  let current = 0
  const todayKey = dayKey(todayStart)
  const yesterday = addDays(todayStart, -1)
  let cursor = activeSet.has(todayKey)
    ? todayStart
    : activeSet.has(dayKey(yesterday))
      ? yesterday
      : null

  while (cursor !== null && activeSet.has(dayKey(cursor))) {
    current += 1
    cursor = addDays(cursor, -1)
  }

  // Best streak ever across all active days.
  let best = 0
  let run = 0
  let prevDay: number | null = null
  for (const day of sortedDays) {
    if (prevDay !== null && dayKey(addDays(prevDay, 1)) === dayKey(day)) {
      run += 1
    } else {
      run = 1
    }
    if (run > best) best = run
    prevDay = day
  }

  return { current, best: Math.max(best, current) }
}

/**
 * L-05 · Weekly streak calculation.
 * Current streak counts backwards from last week; current week adds +1 if already met
 * and does NOT break the streak if not met yet.
 */
export function computeStreak(
  workouts: Workout[],
  goals: WeeklyGoal[],
  weekStartsOnMonday: boolean,
  today: number = Date.now(),
): StreakResult {
  const activeDays = activeDayTimestamps(workouts)
  const thisWeek = startOfWeek(today, weekStartsOnMonday)
  const thisWeekKey = dayKey(thisWeek)

  const daysPerWeek = new Map<string, { weekStart: number; count: number }>()
  let firstWeekStart = Infinity

  for (const day of activeDays) {
    const ws = startOfWeek(day, weekStartsOnMonday)
    const wk = dayKey(ws)
    const entry = daysPerWeek.get(wk)
    if (entry) {
      entry.count += 1
    } else {
      daysPerWeek.set(wk, { weekStart: ws, count: 1 })
    }
    if (ws < firstWeekStart) firstWeekStart = ws
  }

  if (!Number.isFinite(firstWeekStart) || firstWeekStart > thisWeek) {
    return { current: 0, best: 0 }
  }

  const meets = (weekStart: number): boolean => {
    const wk = dayKey(weekStart)
    const count = daysPerWeek.get(wk)?.count ?? 0
    const goal = goalForWeekStarting(weekStart, goals, weekStartsOnMonday)
    return count >= goal
  }

  let current = meets(thisWeek) ? 1 : 0
  let week = addWeeks(thisWeek, -1)
  while (week >= firstWeekStart && meets(week)) {
    current += 1
    week = addWeeks(week, -1)
  }

  let best = 0
  let run = 0
  week = firstWeekStart
  while (dayKey(week) !== thisWeekKey && week < thisWeek) {
    run = meets(week) ? run + 1 : 0
    if (run > best) best = run
    week = addWeeks(week, 1)
  }

  return { current, best: Math.max(best, current) }
}
