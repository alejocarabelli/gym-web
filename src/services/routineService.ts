import {
  type AppData,
  type Exercise,
  LIMITS,
  type LoadType,
  type Muscle,
  type PlannedExercise,
  type Routine,
  type SessionTemplate,
  newId,
} from '../models/types'

/**
 * Routine, SessionTemplate, PlannedExercise, and Exercise management (RF-03 to RF-08, D-108, D-112).
 */

export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

const SEARCH_ALIASES: Record<string, string> = {
  'pec-deck': 'pec deck peck deck mariposa',
  'triceps-pushdown': 'pushdown polea triceps',
  'hip-abduction': 'abductores abductor',
  'hip-adduction': 'aductores aductor',
  'skull-crusher': 'press frances rompecraneos',
  'close-grip-lat-pulldown': 'triangulo agarre cerrado jalon',
  'lat-pulldown': 'barra larga jalon pecho dorsalera',
  'incline-dumbbell-curl': 'curl inclinado',
  'seated-leg-curl': 'curl femoral',
  'lying-leg-curl': 'curl femoral',
  'overhead-triceps-extension': 'extension sobre la cabeza',
}

export function matchesExercise(exercise: Exercise, query: string, muscle: Muscle | null): boolean {
  if (muscle && exercise.primaryMuscle !== muscle) return false
  const trimmed = query.trim()
  if (!trimmed) return true
  const needle = foldText(trimmed)
  if (foldText(exercise.name).includes(needle)) return true
  if (exercise.catalogKey) {
    const keyWords = exercise.catalogKey.replace(/-/g, ' ')
    if (foldText(keyWords).includes(needle)) return true
    const alias = SEARCH_ALIASES[exercise.catalogKey]
    if (alias && foldText(alias).includes(needle)) return true
  }
  return false
}

export function defaultSessionName(existingCount: number): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  return existingCount < letters.length ? letters[existingCount] : `Sesión ${existingCount + 1}`
}

export function orderedSessions(routine: Routine): SessionTemplate[] {
  return [...routine.sessions].sort((a, b) => a.order - b.order)
}

export function orderedPlannedExercises(session: SessionTemplate): PlannedExercise[] {
  return [...session.exercises].sort((a, b) => a.order - b.order)
}

export function exerciseHasHistory(data: AppData, exerciseId: string): boolean {
  return data.workouts.some((w) =>
    w.exercises.some((p) => p.exerciseId === exerciseId),
  )
}

/** D-112: A new routine starts with session "A" and activates automatically if no other routine is active. */
export function createRoutine(
  data: AppData,
  rawName: string,
  now: number = Date.now(),
): { data: AppData; routine: Routine } {
  const name = rawName.trim() || 'Mi rutina'
  const hasActive = data.routines.some((r) => r.isActive && !r.isArchived)
  const routine: Routine = {
    id: newId(),
    name,
    isActive: !hasActive,
    isArchived: false,
    createdAt: now,
    sessions: [
      {
        id: newId(),
        name: defaultSessionName(0),
        order: 0,
        exercises: [],
      },
    ],
  }
  return {
    routine,
    data: {
      ...data,
      updatedAt: now,
      routines: [...data.routines, routine],
    },
  }
}

export function renameRoutine(data: AppData, routineId: string, rawName: string, now = Date.now()): AppData {
  const name = rawName.trim()
  if (!name) return data
  return {
    ...data,
    updatedAt: now,
    routines: data.routines.map((r) => (r.id === routineId ? { ...r, name } : r)),
  }
}

/** RF-04: Only one active routine at a time. Activating an archived routine also restores it. */
export function activateRoutine(data: AppData, routineId: string, now = Date.now()): AppData {
  return {
    ...data,
    updatedAt: now,
    routines: data.routines.map((r) =>
      r.id === routineId
        ? { ...r, isActive: true, isArchived: false }
        : { ...r, isActive: false },
    ),
  }
}

/** D-108: Archiving also deactivates. */
export function archiveRoutine(data: AppData, routineId: string, now = Date.now()): AppData {
  return {
    ...data,
    updatedAt: now,
    routines: data.routines.map((r) =>
      r.id === routineId ? { ...r, isArchived: true, isActive: false } : r,
    ),
  }
}

export function unarchiveRoutine(data: AppData, routineId: string, now = Date.now()): AppData {
  return {
    ...data,
    updatedAt: now,
    routines: data.routines.map((r) => (r.id === routineId ? { ...r, isArchived: false } : r)),
  }
}

/** Deleting a routine preserves all past workouts (nullifying sourceSessionId). */
export function deleteRoutine(data: AppData, routineId: string, now = Date.now()): AppData {
  const target = data.routines.find((r) => r.id === routineId)
  if (!target) return data
  const removedSessionIds = new Set(target.sessions.map((s) => s.id))
  return {
    ...data,
    updatedAt: now,
    routines: data.routines.filter((r) => r.id !== routineId),
    workouts: data.workouts.map((w) =>
      w.sourceSessionId && removedSessionIds.has(w.sourceSessionId)
        ? { ...w, sourceSessionId: null }
        : w,
    ),
  }
}

export function addSession(data: AppData, routineId: string, now = Date.now()): AppData {
  return {
    ...data,
    updatedAt: now,
    routines: data.routines.map((r) => {
      if (r.id !== routineId) return r
      const existing = orderedSessions(r)
      const nextOrder = existing.length > 0 ? existing[existing.length - 1].order + 1 : 0
      const session: SessionTemplate = {
        id: newId(),
        name: defaultSessionName(existing.length),
        order: nextOrder,
        exercises: [],
      }
      return { ...r, sessions: [...r.sessions, session] }
    }),
  }
}

export function renameSession(
  data: AppData,
  routineId: string,
  sessionId: string,
  rawName: string,
  now = Date.now(),
): AppData {
  const name = rawName.trim()
  if (!name) return data
  return {
    ...data,
    updatedAt: now,
    routines: data.routines.map((r) =>
      r.id === routineId
        ? {
            ...r,
            sessions: r.sessions.map((s) => (s.id === sessionId ? { ...s, name } : s)),
          }
        : r,
    ),
  }
}

export function moveSession(
  data: AppData,
  routineId: string,
  fromIndex: number,
  toIndex: number,
  now = Date.now(),
): AppData {
  return {
    ...data,
    updatedAt: now,
    routines: data.routines.map((r) => {
      if (r.id !== routineId) return r
      const list = orderedSessions(r)
      if (fromIndex < 0 || fromIndex >= list.length || toIndex < 0 || toIndex >= list.length) {
        return r
      }
      const [moved] = list.splice(fromIndex, 1)
      list.splice(toIndex, 0, moved)
      return {
        ...r,
        sessions: list.map((s, idx) => ({ ...s, order: idx })),
      }
    }),
  }
}

export function deleteSession(
  data: AppData,
  routineId: string,
  sessionId: string,
  now = Date.now(),
): AppData {
  return {
    ...data,
    updatedAt: now,
    routines: data.routines.map((r) => {
      if (r.id !== routineId) return r
      const remaining = orderedSessions(r)
        .filter((s) => s.id !== sessionId)
        .map((s, idx) => ({ ...s, order: idx }))
      return { ...r, sessions: remaining }
    }),
    workouts: data.workouts.map((w) =>
      w.sourceSessionId === sessionId ? { ...w, sourceSessionId: null } : w,
    ),
  }
}

export function addExercisesToSession(
  data: AppData,
  routineId: string,
  sessionId: string,
  exerciseIds: string[],
  now = Date.now(),
): AppData {
  const defaultRest = data.preferences.defaultRestSeconds
  return {
    ...data,
    updatedAt: now,
    routines: data.routines.map((r) => {
      if (r.id !== routineId) return r
      return {
        ...r,
        sessions: r.sessions.map((s) => {
          if (s.id !== sessionId) return s
          const existing = orderedPlannedExercises(s)
          let nextOrder = existing.length > 0 ? existing[existing.length - 1].order + 1 : 0
          const additions: PlannedExercise[] = exerciseIds.map((exId) => ({
            id: newId(),
            order: nextOrder++,
            targetSets: 3,
            targetReps: 10,
            restSeconds: defaultRest,
            exerciseId: exId,
          }))
          return { ...s, exercises: [...existing, ...additions] }
        }),
      }
    }),
  }
}

export function updatePlannedExercise(
  data: AppData,
  routineId: string,
  sessionId: string,
  plannedId: string,
  patch: Partial<Pick<PlannedExercise, 'targetSets' | 'targetReps' | 'restSeconds'>>,
  now = Date.now(),
): AppData {
  const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max)
  return {
    ...data,
    updatedAt: now,
    routines: data.routines.map((r) => {
      if (r.id !== routineId) return r
      return {
        ...r,
        sessions: r.sessions.map((s) => {
          if (s.id !== sessionId) return s
          return {
            ...s,
            exercises: s.exercises.map((p) => {
              if (p.id !== plannedId) return p
              return {
                ...p,
                targetSets:
                  patch.targetSets !== undefined
                    ? clamp(patch.targetSets, LIMITS.setsMin, LIMITS.setsMax)
                    : p.targetSets,
                targetReps:
                  patch.targetReps !== undefined
                    ? clamp(patch.targetReps, LIMITS.repsMin, LIMITS.repsMax)
                    : p.targetReps,
                restSeconds:
                  patch.restSeconds !== undefined
                    ? clamp(patch.restSeconds, LIMITS.restMin, LIMITS.restMax)
                    : p.restSeconds,
              }
            }),
          }
        }),
      }
    }),
  }
}

export function movePlannedExercise(
  data: AppData,
  routineId: string,
  sessionId: string,
  fromIndex: number,
  toIndex: number,
  now = Date.now(),
): AppData {
  return {
    ...data,
    updatedAt: now,
    routines: data.routines.map((r) => {
      if (r.id !== routineId) return r
      return {
        ...r,
        sessions: r.sessions.map((s) => {
          if (s.id !== sessionId) return s
          const list = orderedPlannedExercises(s)
          if (fromIndex < 0 || fromIndex >= list.length || toIndex < 0 || toIndex >= list.length) {
            return s
          }
          const [moved] = list.splice(fromIndex, 1)
          list.splice(toIndex, 0, moved)
          return {
            ...s,
            exercises: list.map((p, idx) => ({ ...p, order: idx })),
          }
        }),
      }
    }),
  }
}

export function deletePlannedExercise(
  data: AppData,
  routineId: string,
  sessionId: string,
  plannedId: string,
  now = Date.now(),
): AppData {
  return {
    ...data,
    updatedAt: now,
    routines: data.routines.map((r) => {
      if (r.id !== routineId) return r
      return {
        ...r,
        sessions: r.sessions.map((s) => {
          if (s.id !== sessionId) return s
          const remaining = orderedPlannedExercises(s)
            .filter((p) => p.id !== plannedId)
            .map((p, idx) => ({ ...p, order: idx }))
          return { ...s, exercises: remaining }
        }),
      }
    }),
  }
}

export function createCustomExercise(
  data: AppData,
  input: { name: string; primaryMuscle: Muscle; loadType: LoadType; weightStep: number },
  now = Date.now(),
): { data: AppData; exercise: Exercise } {
  const exercise: Exercise = {
    id: newId(),
    catalogKey: null,
    name: input.name.trim(),
    primaryMuscle: input.primaryMuscle,
    secondaryMuscles: [],
    loadType: input.loadType,
    weightStep: input.weightStep,
    isCustom: true,
    isArchived: false,
    imageName: null,
    techniqueCues: [],
    weightStepOverride: null,
  }
  return {
    exercise,
    data: {
      ...data,
      updatedAt: now,
      exercises: [...data.exercises, exercise],
    },
  }
}

/** RF-08: Archive if used in any workout; otherwise delete completely including template references. */
export function removeExercise(
  data: AppData,
  exerciseId: string,
  now = Date.now(),
): { data: AppData; result: 'archived' | 'deleted' } {
  if (exerciseHasHistory(data, exerciseId)) {
    return {
      result: 'archived',
      data: {
        ...data,
        updatedAt: now,
        exercises: data.exercises.map((ex) =>
          ex.id === exerciseId ? { ...ex, isArchived: true } : ex,
        ),
      },
    }
  }

  return {
    result: 'deleted',
    data: {
      ...data,
      updatedAt: now,
      exercises: data.exercises.filter((ex) => ex.id !== exerciseId),
      routines: data.routines.map((r) => ({
        ...r,
        sessions: r.sessions.map((s) => ({
          ...s,
          exercises: orderedPlannedExercises(s)
            .filter((p) => p.exerciseId !== exerciseId)
            .map((p, idx) => ({ ...p, order: idx })),
        })),
      })),
    },
  }
}

export function restoreExercise(data: AppData, exerciseId: string, now = Date.now()): AppData {
  return {
    ...data,
    updatedAt: now,
    exercises: data.exercises.map((ex) =>
      ex.id === exerciseId ? { ...ex, isArchived: false } : ex,
    ),
  }
}

/** RF-31: Edit user weight step override without touching catalog default. */
export function setExerciseWeightStepOverride(
  data: AppData,
  exerciseId: string,
  override: number | null,
  now = Date.now(),
): AppData {
  return {
    ...data,
    updatedAt: now,
    exercises: data.exercises.map((ex) =>
      ex.id === exerciseId ? { ...ex, weightStepOverride: override } : ex,
    ),
  }
}
