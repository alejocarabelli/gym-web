import { type AppData, type Exercise, type LoadType, type Muscle, newId } from '../models/types'

export interface CatalogEntry {
  catalogKey: string
  name: string
  primaryMuscle: Muscle
  secondaryMuscles?: string[]
  loadType: LoadType
  weightStep: number
  imageName?: string | null
  techniqueCues?: string[]
}

export interface CatalogFile {
  version: string
  exercises: CatalogEntry[]
}

/**
 * L-09 / RF-01 · Synchronize exercises.json without duplicating or overwriting user edits.
 * Never overwrites `weightStepOverride` or `isArchived`, and never deletes exercises removed from JSON.
 */
export function syncCatalog(data: AppData, catalog: CatalogFile, now: number = Date.now()): AppData {
  if (data.preferences.lastCatalogVersion === catalog.version && data.exercises.length > 0) {
    return data
  }

  const byKey = new Map<string, number>()
  const nextExercises: Exercise[] = data.exercises.map((ex, i) => {
    if (ex.catalogKey) byKey.set(ex.catalogKey, i)
    return ex
  })

  for (const entry of catalog.exercises) {
    const existingIndex = byKey.get(entry.catalogKey)
    if (existingIndex !== undefined) {
      const existing = nextExercises[existingIndex]
      nextExercises[existingIndex] = {
        ...existing,
        name: entry.name,
        primaryMuscle: entry.primaryMuscle,
        secondaryMuscles: entry.secondaryMuscles ?? [],
        loadType: entry.loadType,
        weightStep: entry.weightStep,
        imageName: entry.imageName ?? null,
        techniqueCues: entry.techniqueCues ?? [],
        // Preserve user overrides strictly (L-09):
        weightStepOverride: existing.weightStepOverride,
        isArchived: existing.isArchived,
      }
    } else {
      nextExercises.push({
        id: newId(),
        catalogKey: entry.catalogKey,
        name: entry.name,
        primaryMuscle: entry.primaryMuscle,
        secondaryMuscles: entry.secondaryMuscles ?? [],
        loadType: entry.loadType,
        weightStep: entry.weightStep,
        isCustom: false,
        isArchived: false,
        imageName: entry.imageName ?? null,
        techniqueCues: entry.techniqueCues ?? [],
        weightStepOverride: null,
      })
      byKey.set(entry.catalogKey, nextExercises.length - 1)
    }
  }

  return {
    ...data,
    updatedAt: now,
    exercises: nextExercises,
    preferences: {
      ...data.preferences,
      lastCatalogVersion: catalog.version,
    },
  }
}
