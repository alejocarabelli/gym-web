import type { Routine, SessionTemplate, Workout } from '../models/types'

/**
 * L-01 · Next suggested session in the active routine's rotation (A -> B -> C -> A).
 */
export function suggestNextSession(
  routine: Routine | undefined,
  workouts: Workout[],
): SessionTemplate | null {
  if (!routine) return null
  const sorted = [...routine.sessions].sort((a, b) => a.order - b.order)
  if (sorted.length === 0) return null

  const ids = new Set(sorted.map((s) => s.id))
  let lastWorkout: Workout | null = null

  for (const w of workouts) {
    if (w.endedAt === null) continue
    if (!w.sourceSessionId || !ids.has(w.sourceSessionId)) continue
    if (!lastWorkout || w.startedAt > lastWorkout.startedAt) {
      lastWorkout = w
    }
  }

  if (!lastWorkout || !lastWorkout.sourceSessionId) {
    return sorted[0]
  }

  const index = sorted.findIndex((s) => s.id === lastWorkout!.sourceSessionId)
  if (index === -1) return sorted[0]
  return sorted[(index + 1) % sorted.length]
}
