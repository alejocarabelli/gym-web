import {
  type AppData,
  LIMITS,
  LOAD_TYPE_META,
  type PerformedExercise,
  type SessionTemplate,
  type SetEntry,
  type Workout,
  newId,
} from '../models/types'
import { isSameDay, startOfDay } from './calendar'
import { orderedPlannedExercises } from './routineService'
import { buildPerformedExercise, orderedPerformedExercises, orderedSets } from './workoutService'

/**
 * RF-27, RF-36, RF-37, D-121, D-122 · Manual past workout logging and editing.
 */

export function createManualWorkout(
  data: AppData,
  selectedDateMs: number,
  session: SessionTemplate | null,
  now: number = Date.now(),
): { data: AppData; workout: Workout } {
  const clamped = Math.min(selectedDateMs, now)
  let start: number
  if (isSameDay(clamped, now)) {
    start = now
  } else {
    const d = new Date(clamped)
    start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0, 0).getTime()
  }

  const byId = new Map(data.exercises.map((e) => [e.id, e]))
  const workoutId = newId()
  const exercises: PerformedExercise[] = []
  let order = 0

  if (session) {
    for (const planned of orderedPlannedExercises(session)) {
      if (!planned.exerciseId) continue
      const ex = byId.get(planned.exerciseId)
      if (!ex) continue
      const perf = buildPerformedExercise(
        ex,
        order++,
        planned.targetSets,
        planned.targetReps,
        planned.restSeconds,
        data.workouts,
        workoutId,
      )
      exercises.push({
        ...perf,
        sets: perf.sets.map((s) => ({ ...s, isCompleted: true, completedAt: start })),
      })
    }
  }

  const workout: Workout = {
    id: workoutId,
    startedAt: start,
    endedAt: start,
    sessionName: session?.name || 'Entrenamiento',
    sourceSessionId: session?.id ?? null,
    exercises,
    restEndsAt: null,
    isManualEntry: true,
  }

  return {
    workout,
    data: {
      ...data,
      updatedAt: now,
      workouts: [...data.workouts, workout],
    },
  }
}

export function addExerciseToPastWorkout(
  data: AppData,
  workoutId: string,
  exerciseId: string,
  now: number = Date.now(),
): AppData {
  const ex = data.exercises.find((e) => e.id === exerciseId)
  const workout = data.workouts.find((w) => w.id === workoutId)
  if (!ex || !workout) return data

  const ordered = orderedPerformedExercises(workout)
  const nextOrder = ordered.length > 0 ? ordered[ordered.length - 1].order + 1 : 0
  const perf = buildPerformedExercise(
    ex,
    nextOrder,
    1,
    10,
    data.preferences.defaultRestSeconds,
    data.workouts,
    workoutId,
  )
  const completedPerf: PerformedExercise = {
    ...perf,
    sets: perf.sets.map((s) => ({ ...s, isCompleted: true, completedAt: workout.startedAt })),
  }

  return {
    ...data,
    updatedAt: now,
    workouts: data.workouts.map((w) =>
      w.id === workoutId ? { ...w, exercises: [...w.exercises, completedPerf] } : w,
    ),
  }
}

export function addSetToPastExercise(
  data: AppData,
  workoutId: string,
  performedId: string,
  now: number = Date.now(),
): AppData {
  const byId = new Map(data.exercises.map((e) => [e.id, e]))
  return {
    ...data,
    updatedAt: now,
    workouts: data.workouts.map((w) => {
      if (w.id !== workoutId) return w
      return {
        ...w,
        exercises: w.exercises.map((p) => {
          if (p.id !== performedId) return p
          const sets = orderedSets(p)
          const last = sets[sets.length - 1]
          const ex = p.exerciseId ? byId.get(p.exerciseId) : undefined
          const newSet: SetEntry = {
            id: newId(),
            order: last ? last.order + 1 : 0,
            weightKg: last?.weightKg ?? (ex ? LOAD_TYPE_META[ex.loadType].initialWeightKg : 0),
            reps: last?.reps ?? 10,
            isCompleted: true,
            completedAt: w.startedAt,
          }
          return { ...p, sets: [...sets, newSet] }
        }),
      }
    }),
  }
}

export function updatePastSet(
  data: AppData,
  workoutId: string,
  performedId: string,
  setId: string,
  patch: Partial<Pick<SetEntry, 'weightKg' | 'reps'>>,
  now: number = Date.now(),
): AppData {
  return {
    ...data,
    updatedAt: now,
    workouts: data.workouts.map((w) => {
      if (w.id !== workoutId) return w
      return {
        ...w,
        exercises: w.exercises.map((p) => {
          if (p.id !== performedId) return p
          return {
            ...p,
            sets: p.sets.map((s) => {
              if (s.id !== setId) return s
              return {
                ...s,
                weightKg:
                  patch.weightKg !== undefined ? Math.max(0, patch.weightKg) : s.weightKg,
                reps:
                  patch.reps !== undefined
                    ? Math.min(
                        Math.max(Math.round(patch.reps), LIMITS.workoutRepsMin),
                        LIMITS.workoutRepsMax,
                      )
                    : s.reps,
              }
            }),
          }
        }),
      }
    }),
  }
}

/** RF-37 + D-113: Removing the last set of an exercise removes the exercise from the workout. */
export function deleteSetFromPastWorkout(
  data: AppData,
  workoutId: string,
  performedId: string,
  setId: string,
  now: number = Date.now(),
): AppData {
  return {
    ...data,
    updatedAt: now,
    workouts: data.workouts.map((w) => {
      if (w.id !== workoutId) return w
      const updated = orderedPerformedExercises(w)
        .map((p) => {
          if (p.id !== performedId) return p
          const remainingSets = orderedSets(p)
            .filter((s) => s.id !== setId)
            .map((s, idx) => ({ ...s, order: idx }))
          return { ...p, sets: remainingSets }
        })
        .filter((p) => p.sets.length > 0)
        .map((p, idx) => ({ ...p, order: idx }))
      return { ...w, exercises: updated }
    }),
  }
}

export function deleteExerciseFromPastWorkout(
  data: AppData,
  workoutId: string,
  performedId: string,
  now: number = Date.now(),
): AppData {
  return {
    ...data,
    updatedAt: now,
    workouts: data.workouts.map((w) => {
      if (w.id !== workoutId) return w
      const remaining = orderedPerformedExercises(w)
        .filter((p) => p.id !== performedId)
        .map((p, idx) => ({ ...p, order: idx }))
      return { ...w, exercises: remaining }
    }),
  }
}

export function updateWorkoutDate(
  data: AppData,
  workoutId: string,
  selectedDateMs: number,
  now: number = Date.now(),
): AppData {
  const workout = data.workouts.find((w) => w.id === workoutId)
  if (!workout || workout.endedAt === null || !Number.isFinite(selectedDateMs)) return data

  const clamped = Math.min(selectedDateMs, now)
  if (isSameDay(clamped, workout.startedAt)) return data

  const target = new Date(clamped)
  const ty = target.getFullYear()
  const tm = target.getMonth()
  const td = target.getDate()

  let newStart: number
  let newEnd: number

  if (workout.isManualEntry) {
    if (isSameDay(clamped, now)) {
      newStart = now
      newEnd = now
    } else {
      newStart = new Date(ty, tm, td, 12, 0, 0, 0).getTime()
      newEnd = newStart
    }
  } else {
    const durationMs = Math.max(0, workout.endedAt - workout.startedAt)
    const orig = new Date(workout.startedAt)
    const candidateStart = new Date(
      ty,
      tm,
      td,
      orig.getHours(),
      orig.getMinutes(),
      orig.getSeconds(),
      orig.getMilliseconds(),
    ).getTime()

    if (candidateStart + durationMs <= now) {
      newStart = candidateStart
      newEnd = candidateStart + durationMs
    } else {
      newEnd = now
      newStart = Math.max(startOfDay(clamped), now - durationMs)
    }
  }

  const delta = newStart - workout.startedAt

  return {
    ...data,
    updatedAt: now,
    workouts: data.workouts.map((w) => {
      if (w.id !== workoutId) return w
      return {
        ...w,
        startedAt: newStart,
        endedAt: newEnd,
        exercises: w.exercises.map((p) => ({
          ...p,
          sets: p.sets.map((s) => {
            if (!s.isCompleted) return s
            if (w.isManualEntry || s.completedAt === null) {
              return { ...s, completedAt: newStart }
            }
            const shifted = s.completedAt + delta
            return { ...s, completedAt: Math.min(newEnd, Math.max(newStart, shifted)) }
          }),
        })),
      }
    }),
  }
}

export function deleteWorkout(data: AppData, workoutId: string, now: number = Date.now()): AppData {
  return {
    ...data,
    updatedAt: now,
    workouts: data.workouts.filter((w) => w.id !== workoutId),
  }
}
