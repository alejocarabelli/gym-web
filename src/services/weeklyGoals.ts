import { LIMITS, type WeeklyGoal, newId } from '../models/types'
import { startOfWeek } from './calendar'

/**
 * L-05 + D-118 · Weekly goal lookup and mutation without rewriting past weeks.
 */

export const FALLBACK_GOAL_DAYS = 3

export function goalForWeekStarting(
  weekStart: number,
  goals: WeeklyGoal[],
  weekStartsOnMonday: boolean,
): number {
  if (goals.length === 0) return FALLBACK_GOAL_DAYS
  const sorted = [...goals].sort((a, b) => a.effectiveFrom - b.effectiveFrom)
  let applicable: WeeklyGoal | undefined
  for (const goal of sorted) {
    const goalWeek = startOfWeek(goal.effectiveFrom, weekStartsOnMonday)
    if (goalWeek <= weekStart) {
      applicable = goal
    }
  }
  // D-118: weeks before the first recorded goal use the first goal.
  return (applicable ?? sorted[0]).days
}

export function setWeeklyGoal(
  goals: WeeklyGoal[],
  days: number,
  weekStartsOnMonday: boolean,
  now: number = Date.now(),
): WeeklyGoal[] {
  const clamped = Math.min(Math.max(Math.round(days), LIMITS.goalDaysMin), LIMITS.goalDaysMax)
  const weekStart = startOfWeek(now, weekStartsOnMonday)

  const existingIndex = goals.findIndex(
    (g) => startOfWeek(g.effectiveFrom, weekStartsOnMonday) === weekStart,
  )
  if (existingIndex !== -1) {
    return goals.map((g, i) => (i === existingIndex ? { ...g, days: clamped } : g))
  }
  return [...goals, { id: newId(), effectiveFrom: weekStart, days: clamped }]
}
