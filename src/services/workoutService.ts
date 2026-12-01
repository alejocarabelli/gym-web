import {
  type AppData,
  type Exercise,
  LIMITS,
  LOAD_TYPE_META,
  type PerformedExercise,
  type SessionTemplate,
  type SetEntry,
  type Workout,
  newId,
} from '../models/types'
import { decideAutoClose } from './autoClose'
import { preloadValues, previousSetsForExercise } from './preload'
import { orderedPlannedExercises } from './routineService'
import { type WorkoutSummary, makeWorkoutSummary } from './workoutSummary'

/**
 * Active workout lifecycle and mutations (RF-10 to RF-23, RF-35, RF-38, D-113, D-114, D-116, D-129).
 * Templates are never modified when training: everything is copied.
 */

export function getActiveWorkout(data: AppData): Workout | null {
  const candidates = data.workouts
    .filter((w) => w.endedAt === null && !w.isManualEntry)
    .sort((a, b) => b.startedAt - a.startedAt)
  return candidates[0] ?? null
}

export function orderedPerformedExercises(workout: Workout): PerformedExercise[] {
  return [...workout.exercises].sort((a, b) => a.order - b.order)
}

export function orderedSets(performed: PerformedExercise): SetEntry[] {
  return [...performed.sets].sort((a, b) => a.order - b.order)
}

export function completedSetsOfWorkout(workout: Workout): SetEntry[] {
  return orderedPerformedExercises(workout).flatMap((p) =>
    orderedSets(p).filter((s) => s.isCompleted),
  )
}

export function pendingSetsOfWorkout(workout: Workout): SetEntry[] {
  return orderedPerformedExercises(workout).flatMap((p) =>
    orderedSets(p).filter((s) => !s.isCompleted),
  )
}

export function buildPerformedExercise(
  exercise: Exercise,
  order: number,
  setCount: number,
  targetReps: number,
  restSeconds: number,
  workouts: Workout[],
  excludingWorkoutId?: string,
): PerformedExercise {
  const previous = previousSetsForExercise(exercise.id, workouts, excludingWorkoutId)
  const values = preloadValues(setCount, targetReps, exercise.loadType, previous)
  const sets: SetEntry[] = values.map((v, idx) => ({
    id: newId(),
    order: idx,
    weightKg: v.weightKg,
    reps: v.reps,
    isCompleted: false,
    completedAt: null,
  }))
  return {
    id: newId(),
    order,
    restSeconds,
    exerciseId: exercise.id,
    sets,
  }
}

/** RF-12 & RF-13: Copy session template into a new Workout with preloaded sets. RF-38: null if one active. */
export function startSessionWorkout(
  data: AppData,
  session: SessionTemplate,
  now: number = Date.now(),
): { data: AppData; workout: Workout | null } {
  if (getActiveWorkout(data)) return { data, workout: null }

  const byId = new Map(data.exercises.map((e) => [e.id, e]))
  const workoutId = newId()
  const exercises: PerformedExercise[] = []
  let order = 0

  for (const planned of orderedPlannedExercises(session)) {
    if (!planned.exerciseId) continue
    const exercise = byId.get(planned.exerciseId)
    if (!exercise) continue
    exercises.push(
      buildPerformedExercise(
        exercise,
        order++,
        planned.targetSets,
        planned.targetReps,
        planned.restSeconds,
        data.workouts,
        workoutId,
      ),
    )
  }

  const workout: Workout = {
    id: workoutId,
    startedAt: now,
    endedAt: null,
    sessionName: session.name || 'Entrenamiento',
    sourceSessionId: session.id,
    exercises,
    restEndsAt: null,
    isManualEntry: false,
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

/** RF-11: Empty free workout without template. */
export function startEmptyWorkout(
  data: AppData,
  now: number = Date.now(),
): { data: AppData; workout: Workout | null } {
  if (getActiveWorkout(data)) return { data, workout: null }

  const workout: Workout = {
    id: newId(),
    startedAt: now,
    endedAt: null,
    sessionName: 'Entrenamiento libre',
    sourceSessionId: null,
    exercises: [],
    restEndsAt: null,
    isManualEntry: false,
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

export function addExerciseToWorkout(
  data: AppData,
  workoutId: string,
  exerciseId: string,
  options?: { setCount?: number; targetReps?: number; restSeconds?: number },
  now: number = Date.now(),
): { data: AppData; performed: PerformedExercise | null } {
  const exercise = data.exercises.find((e) => e.id === exerciseId)
  const workout = data.workouts.find((w) => w.id === workoutId)
  if (!exercise || !workout) return { data, performed: null }

  const ordered = orderedPerformedExercises(workout)
  const nextOrder = ordered.length > 0 ? ordered[ordered.length - 1].order + 1 : 0
  const performed = buildPerformedExercise(
    exercise,
    nextOrder,
    options?.setCount ?? 3,
    options?.targetReps ?? 10,
    options?.restSeconds ?? data.preferences.defaultRestSeconds,
    data.workouts,
    workoutId,
  )

  return {
    performed,
    data: {
      ...data,
      updatedAt: now,
      workouts: data.workouts.map((w) =>
        w.id === workoutId ? { ...w, exercises: [...w.exercises, performed] } : w,
      ),
    },
  }
}

/**
 * RF-20 + D-116: Replace an exercise during a workout.
 * - If 0 completed sets: swap exercise in place and re-preload.
 * - If >= 1 completed sets: keep completed sets on original, drop pending sets, insert new exercise right below.
 */
export function replaceExerciseInWorkout(
  data: AppData,
  workoutId: string,
  performedId: string,
  newExerciseId: string,
  now: number = Date.now(),
): { data: AppData; focusPerformedId: string } {
  const newExercise = data.exercises.find((e) => e.id === newExerciseId)
  const workout = data.workouts.find((w) => w.id === workoutId)
  if (!newExercise || !workout) return { data, focusPerformedId: performedId }

  const ordered = orderedPerformedExercises(workout)
  const targetIndex = ordered.findIndex((p) => p.id === performedId)
  if (targetIndex === -1) return { data, focusPerformedId: performedId }

  const target = ordered[targetIndex]
  const sets = orderedSets(target)
  const completed = sets.filter((s) => s.isCompleted)
  const pending = sets.filter((s) => !s.isCompleted)
  const targetReps = pending[0]?.reps ?? 10

  if (completed.length === 0) {
    const previous = previousSetsForExercise(newExercise.id, data.workouts, workoutId)
    const values = preloadValues(
      Math.max(1, pending.length),
      targetReps,
      newExercise.loadType,
      previous,
    )
    const nextSets: SetEntry[] = values.map((v, idx) => ({
      id: newId(),
      order: idx,
      weightKg: v.weightKg,
      reps: v.reps,
      isCompleted: false,
      completedAt: null,
    }))
    const updatedTarget: PerformedExercise = {
      ...target,
      exerciseId: newExercise.id,
      sets: nextSets,
    }
    const nextExercises = ordered.map((p, idx) => (idx === targetIndex ? updatedTarget : p))
    return {
      focusPerformedId: performedId,
      data: {
        ...data,
        updatedAt: now,
        workouts: data.workouts.map((w) =>
          w.id === workoutId ? { ...w, exercises: nextExercises } : w,
        ),
      },
    }
  }

  // Keep completed sets on original, insert replacement directly after.
  const keptOriginal: PerformedExercise = {
    ...target,
    sets: completed.map((s, idx) => ({ ...s, order: idx })),
  }
  const replacement = buildPerformedExercise(
    newExercise,
    targetIndex + 1,
    Math.max(1, pending.length),
    targetReps,
    target.restSeconds,
    data.workouts,
    workoutId,
  )

  const nextList = [
    ...ordered.slice(0, targetIndex),
    keptOriginal,
    replacement,
    ...ordered.slice(targetIndex + 1),
  ].map((p, idx) => ({ ...p, order: idx }))

  return {
    focusPerformedId: replacement.id,
    data: {
      ...data,
      updatedAt: now,
      workouts: data.workouts.map((w) =>
        w.id === workoutId ? { ...w, exercises: nextList } : w,
      ),
    },
  }
}

export function removeExerciseFromWorkout(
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

export function addSetToPerformed(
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
          const nextOrder = last ? last.order + 1 : 0
          const newSet: SetEntry = {
            id: newId(),
            order: nextOrder,
            weightKg: last?.weightKg ?? (ex ? LOAD_TYPE_META[ex.loadType].initialWeightKg : 0),
            reps: last?.reps ?? 10,
            isCompleted: false,
            completedAt: null,
          }
          return { ...p, sets: [...sets, newSet] }
        }),
      }
    }),
  }
}

export function removeLastSetFromPerformed(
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
      return {
        ...w,
        exercises: w.exercises.map((p) => {
          if (p.id !== performedId) return p
          const sets = orderedSets(p)
          if (sets.length === 0) return p
          return { ...p, sets: sets.slice(0, -1) }
        }),
      }
    }),
  }
}

/** D-114: Changing a set's weight cascades to following pending sets that had the exact same old weight. */
export function setWeightOfSet(
  data: AppData,
  workoutId: string,
  performedId: string,
  setId: string,
  weightKg: number,
  now: number = Date.now(),
): AppData {
  const safeWeight = Math.max(0, weightKg)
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
          const idx = sets.findIndex((s) => s.id === setId)
          if (idx === -1) return p
          const oldWeight = sets[idx].weightKg
          const nextSets = sets.map((s, i) => {
            if (i === idx) return { ...s, weightKg: safeWeight }
            if (i > idx && !s.isCompleted && s.weightKg === oldWeight) {
              return { ...s, weightKg: safeWeight }
            }
            return s
          })
          return { ...p, sets: nextSets }
        }),
      }
    }),
  }
}

export function setRepsOfSet(
  data: AppData,
  workoutId: string,
  performedId: string,
  setId: string,
  reps: number,
  now: number = Date.now(),
): AppData {
  const safeReps = Math.min(Math.max(Math.round(reps), LIMITS.workoutRepsMin), LIMITS.workoutRepsMax)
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
            sets: p.sets.map((s) => (s.id === setId ? { ...s, reps: safeReps } : s)),
          }
        }),
      }
    }),
  }
}

/** RF-16 & RF-17: Toggle set completion; completing starts rest timer against restEndsAt (D-103). */
export function toggleSetCompletion(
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
      let nextRestEndsAt = w.restEndsAt
      const nextExercises = w.exercises.map((p) => {
        if (p.id !== performedId) return p
        return {
          ...p,
          sets: p.sets.map((s) => {
            if (s.id !== setId) return s
            if (s.isCompleted) {
              return { ...s, isCompleted: false, completedAt: null }
            }
            if (w.endedAt === null) {
              nextRestEndsAt = now + p.restSeconds * 1000
            }
            return { ...s, isCompleted: true, completedAt: now }
          }),
        }
      })
      return { ...w, restEndsAt: nextRestEndsAt, exercises: nextExercises }
    }),
  }
}

export function adjustWorkoutRest(
  data: AppData,
  workoutId: string,
  deltaSeconds: number,
  now: number = Date.now(),
): AppData {
  return {
    ...data,
    updatedAt: now,
    workouts: data.workouts.map((w) => {
      if (w.id !== workoutId || w.restEndsAt === null) return w
      const adjusted = Math.max(w.restEndsAt, now) + deltaSeconds * 1000
      return { ...w, restEndsAt: adjusted > now ? adjusted : null }
    }),
  }
}

export function skipWorkoutRest(
  data: AppData,
  workoutId: string,
  now: number = Date.now(),
): AppData {
  return {
    ...data,
    updatedAt: now,
    workouts: data.workouts.map((w) =>
      w.id === workoutId ? { ...w, restEndsAt: null } : w,
    ),
  }
}

/** D-129: Next exercise with pending sets (searching after current, then wrapping before current). */
export function nextPendingExercise(
  workout: Workout,
  currentPerformedId: string | null,
): PerformedExercise | null {
  const ordered = orderedPerformedExercises(workout)
  const hasPending = (p: PerformedExercise) => p.sets.some((s) => !s.isCompleted)
  const idx = currentPerformedId ? ordered.findIndex((p) => p.id === currentPerformedId) : -1
  if (idx === -1) return ordered.find(hasPending) ?? null
  return (
    ordered.slice(idx + 1).find(hasPending) ??
    ordered.slice(0, idx).find(hasPending) ??
    null
  )
}

/** RF-22 + D-113: Finish workout. Empty workouts are deleted and return summary=null. */
export function finishWorkout(
  data: AppData,
  workoutId: string,
  markPendingAsDone: boolean,
  now: number = Date.now(),
): { data: AppData; summary: WorkoutSummary | null } {
  const workout = data.workouts.find((w) => w.id === workoutId)
  if (!workout) return { data, summary: null }

  const cleanedExercises: PerformedExercise[] = []
  let exOrder = 0

  for (const p of orderedPerformedExercises(workout)) {
    const nextSets: SetEntry[] = []
    let setOrder = 0
    for (const s of orderedSets(p)) {
      if (s.isCompleted) {
        nextSets.push({ ...s, order: setOrder++ })
      } else if (markPendingAsDone) {
        nextSets.push({ ...s, order: setOrder++, isCompleted: true, completedAt: now })
      }
    }
    if (nextSets.length > 0) {
      cleanedExercises.push({ ...p, order: exOrder++, sets: nextSets })
    }
  }

  const totalCompleted = cleanedExercises.reduce((acc, p) => acc + p.sets.length, 0)
  if (totalCompleted === 0) {
    return {
      summary: null,
      data: {
        ...data,
        updatedAt: now,
        workouts: data.workouts.filter((w) => w.id !== workoutId),
      },
    }
  }

  const finished: Workout = {
    ...workout,
    exercises: cleanedExercises,
    endedAt: now,
    restEndsAt: null,
  }
  return {
    summary: makeWorkoutSummary(finished, now),
    data: {
      ...data,
      updatedAt: now,
      workouts: data.workouts.map((w) => (w.id === workoutId ? finished : w)),
    },
  }
}

/** RF-23: Cancel active workout without saving. */
export function cancelWorkout(data: AppData, workoutId: string, now: number = Date.now()): AppData {
  return {
    ...data,
    updatedAt: now,
    workouts: data.workouts.filter((w) => w.id !== workoutId),
  }
}

/** L-08 / RF-35: Auto-close or delete an abandoned workout after 3h of inactivity. */
export function applyAutoClose(data: AppData, now: number = Date.now()): AppData {
  const active = getActiveWorkout(data)
  if (!active) return data

  const completedTimes = completedSetsOfWorkout(active)
    .map((s) => s.completedAt)
    .filter((t): t is number => t !== null)

  const decision = decideAutoClose(active.startedAt, completedTimes, now)
  if (decision.kind === 'keepOpen') return data
  if (decision.kind === 'delete') {
    return cancelWorkout(data, active.id, now)
  }

  // Close with endedAt = lastActivity, dropping pending sets & empty exercises.
  const cleanedExercises: PerformedExercise[] = []
  let exOrder = 0
  for (const p of orderedPerformedExercises(active)) {
    const doneSets = orderedSets(p)
      .filter((s) => s.isCompleted)
      .map((s, idx) => ({ ...s, order: idx }))
    if (doneSets.length > 0) {
      cleanedExercises.push({ ...p, order: exOrder++, sets: doneSets })
    }
  }

  if (cleanedExercises.length === 0) {
    return cancelWorkout(data, active.id, now)
  }

  return {
    ...data,
    updatedAt: now,
    workouts: data.workouts.map((w) =>
      w.id === active.id
        ? { ...w, exercises: cleanedExercises, endedAt: decision.endedAt, restEndsAt: null }
        : w,
    ),
  }
}
