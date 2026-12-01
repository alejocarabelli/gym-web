import { LOAD_TYPE_META, type LoadType, type SetValues, type Workout } from '../models/types'

/**
 * L-02 · Preload weight and reps from the most recent completed performance of an exercise.
 */
export function preloadValues(
  setCount: number,
  targetReps: number,
  loadType: LoadType,
  previous: SetValues[],
): SetValues[] {
  if (setCount <= 0) return []
  const meta = LOAD_TYPE_META[loadType]

  if (previous.length === 0) {
    const weightKg = meta.usesWeight ? meta.initialWeightKg : 0
    return Array.from({ length: setCount }, () => ({ weightKg, reps: targetReps }))
  }

  const last = previous[previous.length - 1]
  return Array.from({ length: setCount }, (_, idx) =>
    idx < previous.length ? { ...previous[idx] } : { ...last },
  )
}

/**
 * Find the most recent finished workout where `exerciseId` has at least one completed set.
 */
export function previousSetsForExercise(
  exerciseId: string,
  workouts: Workout[],
  excludingWorkoutId?: string,
): SetValues[] {
  let latestStartedAt = -Infinity
  let latestSets: SetValues[] = []

  for (const workout of workouts) {
    if (workout.endedAt === null) continue
    if (excludingWorkoutId && workout.id === excludingWorkoutId) continue

    for (const performed of workout.exercises) {
      if (performed.exerciseId !== exerciseId) continue
      const completed = [...performed.sets]
        .sort((a, b) => a.order - b.order)
        .filter((s) => s.isCompleted)
      if (completed.length === 0) continue

      if (workout.startedAt > latestStartedAt) {
        latestStartedAt = workout.startedAt
        latestSets = completed.map((s) => ({ weightKg: s.weightKg, reps: s.reps }))
      }
    }
  }

  return latestSets
}
