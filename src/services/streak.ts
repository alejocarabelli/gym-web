import type { WeeklyGoal, Workout } from '../models/types'
import { activeDayTimestamps } from './activity'
import { addWeeks, dayKey, startOfWeek } from './calendar'
import { goalForWeekStarting } from './weeklyGoals'

export interface StreakResult {
  current: number
  best: number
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
