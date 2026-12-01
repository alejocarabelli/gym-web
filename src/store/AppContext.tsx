import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import catalogJson from '../data/exercises.json'
import { type AppData, type Exercise, createEmptyAppData } from '../models/types'
import { type CatalogFile, syncCatalog } from '../services/catalogSync'
import { applyAutoClose, getActiveWorkout } from '../services/workoutService'
import {
  isIOSSafariBrowser,
  isStandaloneMode,
  loadFromIdb,
  loadSync,
  requestPersistentStorage,
  saveImmediate,
} from '../storage/persistence'

const catalog = catalogJson as CatalogFile

export type AppTab = 'today' | 'routines' | 'progress'

export interface AppContextValue {
  data: AppData
  /** Immediately mutate state and synchronously persist to localStorage + IndexedDB. */
  commit: (updater: (prev: AppData) => AppData) => AppData
  /** Replace full state (used for backup restore) and persist immediately. */
  replaceData: (next: AppData) => void
  exerciseById: Map<string, Exercise>
  selectedTab: AppTab
  setSelectedTab: (tab: AppTab) => void
  presentedWorkoutId: string | null
  setPresentedWorkoutId: (id: string | null) => void
  pendingNewRoutine: boolean
  requestNewRoutine: () => void
  clearNewRoutineRequest: () => void
  storagePersisted: boolean
  isStandalone: boolean
  isIOSSafari: boolean
}

const AppContext = createContext<AppContextValue | null>(null)

function initializeData(): AppData {
  const existing = loadSync()
  const base = existing ?? createEmptyAppData()
  const synced = syncCatalog(base, catalog)
  const cleaned = applyAutoClose(synced)
  if (!existing || cleaned !== base) {
    saveImmediate(cleaned)
  }
  return cleaned
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppData>(() => initializeData())
  const latestDataRef = useRef<AppData>(data)
  latestDataRef.current = data

  const [selectedTab, setSelectedTab] = useState<AppTab>('today')
  const [presentedWorkoutId, setPresentedWorkoutId] = useState<string | null>(null)
  const [pendingNewRoutine, setPendingNewRoutine] = useState(false)
  const [storagePersisted, setStoragePersisted] = useState(false)
  const [isStandalone] = useState(() => isStandaloneMode())
  const [isIOSSafari] = useState(() => isIOSSafariBrowser())

  const commit = useCallback((updater: (prev: AppData) => AppData): AppData => {
    const next = updater(latestDataRef.current)
    if (next !== latestDataRef.current) {
      latestDataRef.current = next
      saveImmediate(next)
      setData(next)
    }
    return next
  }, [])

  const replaceData = useCallback((next: AppData) => {
    const synced = syncCatalog(next, catalog)
    const cleaned = applyAutoClose(synced)
    latestDataRef.current = cleaned
    saveImmediate(cleaned)
    setData(cleaned)
    setPresentedWorkoutId(null)
  }, [])

  // Request persistent storage and reconcile IndexedDB mirror on boot.
  useEffect(() => {
    let active = true
    requestPersistentStorage().then((granted) => {
      if (active) setStoragePersisted(granted)
    })

    loadFromIdb().then((idbData) => {
      if (!active || !idbData) return
      const current = latestDataRef.current
      // Recover from IndexedDB if it holds a strictly newer snapshot or localStorage had no user data.
      const currentHasUserData =
        current.weeklyGoals.length > 0 ||
        current.routines.length > 0 ||
        current.workouts.length > 0
      const idbHasUserData =
        idbData.weeklyGoals.length > 0 ||
        idbData.routines.length > 0 ||
        idbData.workouts.length > 0

      if ((idbHasUserData && !currentHasUserData) || idbData.updatedAt > current.updatedAt) {
        const reconciled = applyAutoClose(syncCatalog(idbData, catalog))
        latestDataRef.current = reconciled
        saveImmediate(reconciled)
        setData(reconciled)
      }
    })

    return () => {
      active = false
    }
  }, [])

  // L-08 on foreground return + RNF-05 immediate flush on background / pagehide.
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        saveImmediate(latestDataRef.current)
      } else if (document.visibilityState === 'visible') {
        const next = applyAutoClose(latestDataRef.current)
        if (next !== latestDataRef.current) {
          latestDataRef.current = next
          saveImmediate(next)
          setData(next)
          const stillActive = getActiveWorkout(next)
          setPresentedWorkoutId((prev) => (prev && stillActive?.id === prev ? prev : null))
        }
      }
    }

    const handlePageHide = () => {
      saveImmediate(latestDataRef.current)
    }

    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('pagehide', handlePageHide)
    window.addEventListener('beforeunload', handlePageHide)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('pagehide', handlePageHide)
      window.removeEventListener('beforeunload', handlePageHide)
    }
  }, [])

  // Ensure presentedWorkoutId clears if the workout was deleted or finished.
  useEffect(() => {
    if (!presentedWorkoutId) return
    const w = data.workouts.find((item) => item.id === presentedWorkoutId)
    if (!w) {
      setPresentedWorkoutId(null)
    }
  }, [data.workouts, presentedWorkoutId])

  const exerciseById = useMemo(
    () => new Map(data.exercises.map((ex) => [ex.id, ex])),
    [data.exercises],
  )

  const requestNewRoutine = useCallback(() => {
    setSelectedTab('routines')
    setPendingNewRoutine(true)
  }, [])

  const clearNewRoutineRequest = useCallback(() => {
    setPendingNewRoutine(false)
  }, [])

  const value = useMemo<AppContextValue>(
    () => ({
      data,
      commit,
      replaceData,
      exerciseById,
      selectedTab,
      setSelectedTab,
      presentedWorkoutId,
      setPresentedWorkoutId,
      pendingNewRoutine,
      requestNewRoutine,
      clearNewRoutineRequest,
      storagePersisted,
      isStandalone,
      isIOSSafari,
    }),
    [
      data,
      commit,
      replaceData,
      exerciseById,
      selectedTab,
      presentedWorkoutId,
      pendingNewRoutine,
      requestNewRoutine,
      clearNewRoutineRequest,
      storagePersisted,
      isStandalone,
      isIOSSafari,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}
