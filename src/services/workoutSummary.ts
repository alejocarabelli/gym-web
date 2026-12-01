import type { SetValues, Workout } from '../models/types'

/**
 * L-07 · Workout summary metrics.
 */
export interface WorkoutSummary {
  durationMs: number
  completedSets: number
  volumeKg: number
}

export function makeWorkoutSummaryFromValues(
  startedAt: number,
  endedAt: number,
  completed: SetValues[],
): WorkoutSummary {
  return {
    durationMs: Math.max(0, endedAt - startedAt),
    completedSets: completed.length,
    volumeKg: completed.reduce((acc, s) => acc + s.weightKg * s.reps, 0),
  }
}

export function makeWorkoutSummary(workout: Workout, now: number = Date.now()): WorkoutSummary {
  const completed: SetValues[] = []
  for (const ex of workout.exercises) {
    for (const s of ex.sets) {
      if (s.isCompleted) completed.push({ weightKg: s.weightKg, reps: s.reps })
    }
  }
  return makeWorkoutSummaryFromValues(workout.startedAt, workout.endedAt ?? now, completed)
}
