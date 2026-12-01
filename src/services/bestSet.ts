import { LOAD_TYPE_META, type Exercise, type PerformedExercise, type SetValues, type Workout } from '../models/types'

/**
 * L-06 + RF-28 + RF-29 · Best mark and exercise history.
 */

export function bestSetOf(sets: SetValues[], usesWeight: boolean): SetValues | null {
  if (sets.length === 0) return null
  let best = sets[0]
  for (let i = 1; i < sets.length; i++) {
    const cur = sets[i]
    if (usesWeight) {
      if (cur.weightKg > best.weightKg || (cur.weightKg === best.weightKg && cur.reps > best.reps)) {
        best = cur
      }
    } else if (cur.reps > best.reps) {
      best = cur
    }
  }
  return best
}

export function isRecordImprovement(
  candidate: SetValues,
  best: SetValues | null,
  usesWeight: boolean,
): boolean {
  if (!best) return false
  if (usesWeight) {
    return (
      candidate.weightKg > best.weightKg ||
      (candidate.weightKg === best.weightKg && candidate.reps > best.reps)
    )
  }
  return candidate.reps > best.reps
}

export interface ExerciseSessionHistory {
  workoutId: string
  startedAt: number
  performed: PerformedExercise
  completedSets: SetValues[]
}

export function exerciseSessions(
  exerciseId: string,
  workouts: Workout[],
  excludingWorkoutId?: string,
  limit?: number,
): ExerciseSessionHistory[] {
  const result: ExerciseSessionHistory[] = []

  for (const w of workouts) {
    if (w.endedAt === null) continue
    if (excludingWorkoutId && w.id === excludingWorkoutId) continue

    for (const performed of w.exercises) {
      if (performed.exerciseId !== exerciseId) continue
      const completed = [...performed.sets]
        .sort((a, b) => a.order - b.order)
        .filter((s) => s.isCompleted)
        .map((s) => ({ weightKg: s.weightKg, reps: s.reps }))
      if (completed.length === 0) continue

      result.push({
        workoutId: w.id,
        startedAt: w.startedAt,
        performed,
        completedSets: completed,
      })
    }
  }

  result.sort((a, b) => b.startedAt - a.startedAt)
  return limit !== undefined ? result.slice(0, limit) : result
}

export function bestForExercise(
  exercise: Exercise,
  workouts: Workout[],
  excludingWorkoutId?: string,
): SetValues | null {
  const sessions = exerciseSessions(exercise.id, workouts, excludingWorkoutId)
  const allSets = sessions.flatMap((s) => s.completedSets)
  return bestSetOf(allSets, LOAD_TYPE_META[exercise.loadType].usesWeight)
}
