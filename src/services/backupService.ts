import {
  type AppData,
  DEFAULT_PREFERENCES,
  type Exercise,
  LIMITS,
  LOAD_TYPE_META,
  type LoadType,
  type Muscle,
  type PlannedExercise,
  type Routine,
  type SessionTemplate,
  newId,
} from '../models/types'
import { activateRoutine, foldText } from './routineService'

/**
 * Backup export/import + D-128 RoutineImporter JSON compatibility.
 * Allows users to export all their data to a JSON file, restore it on another device
 * (or transfer from Safari browser to Home Screen PWA), or import a routine JSON.
 */

export interface BackupEnvelope {
  format: 'gym-web-backup'
  version: 1
  exportedAt: string
  data: AppData
}

interface RoutineImportFile {
  name: string
  sessions: {
    name: string
    exercises: {
      catalogKey?: string
      custom?: {
        name: string
        primaryMuscle: Muscle
        loadType: LoadType
        weightStep?: number
      }
      sets: number
      reps: number
      restSeconds?: number
    }[]
  }[]
}

export function serializeBackup(data: AppData): string {
  const envelope: BackupEnvelope = {
    format: 'gym-web-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
  }
  return JSON.stringify(envelope, null, 2)
}

export type ImportResult =
  | { kind: 'fullBackup'; data: AppData }
  | { kind: 'routineImported'; data: AppData; routineName: string }
  | { kind: 'error'; message: string }

export function parseAndApplyImport(
  rawJson: string,
  currentData: AppData,
  now: number = Date.now(),
): ImportResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    return { kind: 'error', message: 'El archivo no es un JSON válido.' }
  }

  if (!parsed || typeof parsed !== 'object') {
    return { kind: 'error', message: 'Formato de archivo no reconocido.' }
  }

  const obj = parsed as Record<string, unknown>

  // Case 1: Full backup envelope
  if (obj.format === 'gym-web-backup' && obj.data && typeof obj.data === 'object') {
    const candidate = obj.data as Partial<AppData>
    if (
      Array.isArray(candidate.exercises) &&
      Array.isArray(candidate.routines) &&
      Array.isArray(candidate.workouts) &&
      Array.isArray(candidate.weeklyGoals)
    ) {
      const restored: AppData = {
        schemaVersion: 1,
        updatedAt: now,
        exercises: candidate.exercises,
        routines: candidate.routines,
        workouts: candidate.workouts,
        weeklyGoals: candidate.weeklyGoals,
        preferences: {
          ...DEFAULT_PREFERENCES,
          ...(candidate.preferences ?? {}),
        },
      }
      return { kind: 'fullBackup', data: restored }
    }
    return { kind: 'error', message: 'El respaldo está incompleto o dañado.' }
  }

  // Case 2: D-128 RoutineImporter JSON ({ name, sessions: [...] })
  if (typeof obj.name === 'string' && Array.isArray(obj.sessions)) {
    return importRoutineFile(obj as unknown as RoutineImportFile, currentData, now)
  }

  return {
    kind: 'error',
    message: 'No se reconoce el archivo. Elegí una copia de seguridad o una rutina JSON.',
  }
}

function importRoutineFile(
  file: RoutineImportFile,
  data: AppData,
  now: number,
): ImportResult {
  const byKey = new Map<string, Exercise>()
  const customByName = new Map<string, Exercise>()
  for (const ex of data.exercises) {
    if (ex.catalogKey) byKey.set(ex.catalogKey, ex)
    if (ex.isCustom) customByName.set(foldText(ex.name), ex)
  }

  const newCustomExercises: Exercise[] = []
  const sessions: SessionTemplate[] = []
  const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max)

  for (let sIdx = 0; sIdx < file.sessions.length; sIdx++) {
    const sFile = file.sessions[sIdx]
    const planned: PlannedExercise[] = []
    for (let eIdx = 0; eIdx < (sFile.exercises ?? []).length; eIdx++) {
      const item = sFile.exercises[eIdx]
      let exercise: Exercise | undefined

      if (item.catalogKey) {
        exercise = byKey.get(item.catalogKey)
        if (!exercise) {
          return {
            kind: 'error',
            message: `Ejercicio desconocido en el catálogo: "${item.catalogKey}".`,
          }
        }
      } else if (item.custom) {
        const folded = foldText(item.custom.name)
        exercise = customByName.get(folded)
        if (!exercise) {
          exercise = {
            id: newId(),
            catalogKey: null,
            name: item.custom.name.trim(),
            primaryMuscle: item.custom.primaryMuscle,
            secondaryMuscles: [],
            loadType: item.custom.loadType,
            weightStep:
              item.custom.weightStep ?? LOAD_TYPE_META[item.custom.loadType].suggestedWeightStep,
            isCustom: true,
            isArchived: false,
            imageName: null,
            techniqueCues: [],
            weightStepOverride: null,
          }
          customByName.set(folded, exercise)
          newCustomExercises.push(exercise)
        }
      } else {
        return { kind: 'error', message: 'Falta definir un ejercicio en la rutina.' }
      }

      planned.push({
        id: newId(),
        order: eIdx,
        targetSets: clamp(item.sets || 3, LIMITS.setsMin, LIMITS.setsMax),
        targetReps: clamp(item.reps || 10, LIMITS.repsMin, LIMITS.repsMax),
        restSeconds: clamp(
          item.restSeconds ?? data.preferences.defaultRestSeconds,
          LIMITS.restMin,
          LIMITS.restMax,
        ),
        exerciseId: exercise.id,
      })
    }

    sessions.push({
      id: newId(),
      name: sFile.name || `Sesión ${sIdx + 1}`,
      order: sIdx,
      exercises: planned,
    })
  }

  const routine: Routine = {
    id: newId(),
    name: file.name.trim() || 'Rutina importada',
    isActive: false,
    isArchived: false,
    createdAt: now,
    sessions,
  }

  const withRoutine: AppData = {
    ...data,
    updatedAt: now,
    exercises: [...data.exercises, ...newCustomExercises],
    routines: [...data.routines, routine],
  }

  return {
    kind: 'routineImported',
    routineName: routine.name,
    data: activateRoutine(withRoutine, routine.id, now),
  }
}
