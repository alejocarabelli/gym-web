/**
 * Core data models mirroring GymApp SwiftData schema (SPEC.md + DECISIONES.md).
 * Templates (Routine -> SessionTemplate -> PlannedExercise) and workout logs
 * (Workout -> PerformedExercise -> SetEntry) are separate trees so editing a routine
 * never mutates historical workouts.
 */

export const MUSCLES = [
  'chest',
  'upperBack',
  'lats',
  'lowerBack',
  'frontDelts',
  'sideDelts',
  'rearDelts',
  'biceps',
  'triceps',
  'forearms',
  'abs',
  'obliques',
  'glutes',
  'quads',
  'hamstrings',
  'adductors',
  'calves',
] as const

export type Muscle = (typeof MUSCLES)[number]

export const MUSCLE_LABELS: Record<Muscle, string> = {
  chest: 'Pecho',
  upperBack: 'Espalda alta',
  lats: 'Dorsales',
  lowerBack: 'Lumbares',
  frontDelts: 'Hombro frontal',
  sideDelts: 'Hombro lateral',
  rearDelts: 'Hombro posterior',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  forearms: 'Antebrazos',
  abs: 'Abdominales',
  obliques: 'Oblicuos',
  glutes: 'Glúteos',
  quads: 'Cuádriceps',
  hamstrings: 'Femorales',
  adductors: 'Aductores',
  calves: 'Gemelos',
}

export const LOAD_TYPES = [
  'barbell',
  'dumbbell',
  'machine',
  'cable',
  'bodyweight',
  'weightedBodyweight',
] as const

export type LoadType = (typeof LOAD_TYPES)[number]

export interface LoadTypeMeta {
  displayName: string
  /** bodyweight has no weight ruler, only reps (L-02). */
  usesWeight: boolean
  /** dumbbell weight is per hand: UI appends "c/u" (L-02). */
  isPerHand: boolean
  /** Default starting weight in kg when there is no history (L-02). */
  initialWeightKg: number
  /** Suggested step for new custom exercises. */
  suggestedWeightStep: number
}

export const LOAD_TYPE_META: Record<LoadType, LoadTypeMeta> = {
  barbell: {
    displayName: 'Barra',
    usesWeight: true,
    isPerHand: false,
    initialWeightKg: 20,
    suggestedWeightStep: 2.5,
  },
  dumbbell: {
    displayName: 'Mancuernas',
    usesWeight: true,
    isPerHand: true,
    initialWeightKg: 5,
    suggestedWeightStep: 2,
  },
  machine: {
    displayName: 'Máquina',
    usesWeight: true,
    isPerHand: false,
    initialWeightKg: 10,
    suggestedWeightStep: 5,
  },
  cable: {
    displayName: 'Polea',
    usesWeight: true,
    isPerHand: false,
    initialWeightKg: 10,
    suggestedWeightStep: 2.5,
  },
  bodyweight: {
    displayName: 'Peso corporal',
    usesWeight: false,
    isPerHand: false,
    initialWeightKg: 0,
    suggestedWeightStep: 2.5,
  },
  weightedBodyweight: {
    displayName: 'Peso corporal con lastre',
    usesWeight: true,
    isPerHand: false,
    initialWeightKg: 0,
    suggestedWeightStep: 2.5,
  },
}

export const WEIGHT_STEP_OPTIONS = [0.5, 1, 1.25, 2, 2.5, 5, 10] as const

export const LIMITS = {
  setsMin: 1,
  setsMax: 10,
  repsMin: 1,
  repsMax: 50,
  workoutRepsMin: 1,
  workoutRepsMax: 100,
  restMin: 15,
  restMax: 600,
  goalDaysMin: 1,
  goalDaysMax: 7,
} as const

export interface SetValues {
  weightKg: number
  reps: number
}

export interface Exercise {
  id: string
  catalogKey: string | null
  name: string
  primaryMuscle: Muscle
  secondaryMuscles: string[]
  loadType: LoadType
  /** Catalog step in kg. Effective step is weightStepOverride ?? weightStep. */
  weightStep: number
  isCustom: boolean
  /** Never deleted if used in workouts: archived instead (RF-08). */
  isArchived: boolean
  /** Prefix of technique WebP frames: <imageName>-1.webp / <imageName>-2.webp (+ -dark). */
  imageName: string | null
  /** Up to 3 concise technique cues. */
  techniqueCues: string[]
  /** User-chosen weight step (RF-31). Catalog sync never overwrites this (L-09). */
  weightStepOverride: number | null
}

export interface PlannedExercise {
  id: string
  order: number
  targetSets: number
  targetReps: number
  restSeconds: number
  exerciseId: string | null
}

export interface SessionTemplate {
  id: string
  name: string
  order: number
  exercises: PlannedExercise[]
}

export interface Routine {
  id: string
  name: string
  isActive: boolean
  isArchived: boolean
  createdAt: number
  sessions: SessionTemplate[]
}

export interface SetEntry {
  id: string
  order: number
  weightKg: number
  reps: number
  isCompleted: boolean
  completedAt: number | null
}

export interface PerformedExercise {
  id: string
  order: number
  restSeconds: number
  exerciseId: string | null
  sets: SetEntry[]
}

export interface Workout {
  id: string
  startedAt: number
  /** null means workout is currently in progress. */
  endedAt: number | null
  /** Copied from SessionTemplate so deleting a routine/session preserves history. */
  sessionName: string
  sourceSessionId: string | null
  exercises: PerformedExercise[]
  /** Absolute epoch ms when current rest ends (RF-17, D-103). */
  restEndsAt: number | null
  /** true when logged manually on another date (RF-36). */
  isManualEntry: boolean
}

export interface WeeklyGoal {
  id: string
  /** Epoch ms for start of week when this goal became effective (L-05). */
  effectiveFrom: number
  days: number
}

export interface Preferences {
  defaultRestSeconds: number
  weekStartsOnMonday: boolean
  lastCatalogVersion: string
}

export interface AppData {
  schemaVersion: 1
  updatedAt: number
  exercises: Exercise[]
  routines: Routine[]
  workouts: Workout[]
  weeklyGoals: WeeklyGoal[]
  preferences: Preferences
}

export const DEFAULT_PREFERENCES: Preferences = {
  defaultRestSeconds: 90,
  weekStartsOnMonday: true,
  lastCatalogVersion: '',
}

export function effectiveWeightStep(exercise: Pick<Exercise, 'weightStep' | 'weightStepOverride'>): number {
  return exercise.weightStepOverride ?? exercise.weightStep
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

export function createEmptyAppData(now: number = Date.now()): AppData {
  return {
    schemaVersion: 1,
    updatedAt: now,
    exercises: [],
    routines: [],
    workouts: [],
    weeklyGoals: [],
    preferences: { ...DEFAULT_PREFERENCES },
  }
}
