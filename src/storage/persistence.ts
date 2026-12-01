import { type AppData, DEFAULT_PREFERENCES } from '../models/types'

/**
 * Dual-layer persistence engine engineered for iOS Safari Home Screen PWAs (RNF-05, RF-21):
 *
 * 1. Synchronous immediate write to `localStorage` (+ rolling shadow key) on EVERY mutation,
 *    so even an instant iOS swipe-kill or crash loses zero data.
 * 2. Asynchronous mirror to `IndexedDB` so large histories remain durable and backed by
 *    `navigator.storage.persist()`.
 * 3. On boot, loads `localStorage` synchronously (< 5ms) and reconciles against `IndexedDB`,
 *    automatically recovering whichever snapshot has the newer `updatedAt`.
 */

const LS_KEY = 'gym_app_data_v1'
const LS_SHADOW_KEY = 'gym_app_data_v1_shadow'
const IDB_NAME = 'gym_app_db'
const IDB_STORE = 'snapshots'
const IDB_RECORD_KEY = 'current'

function isValidAppData(value: unknown): value is AppData {
  if (!value || typeof value !== 'object') return false
  const obj = value as Partial<AppData>
  return (
    obj.schemaVersion === 1 &&
    Array.isArray(obj.exercises) &&
    Array.isArray(obj.routines) &&
    Array.isArray(obj.workouts) &&
    Array.isArray(obj.weeklyGoals)
  )
}

function normalizeAppData(raw: AppData): AppData {
  return {
    ...raw,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
    preferences: {
      ...DEFAULT_PREFERENCES,
      ...(raw.preferences ?? {}),
    },
  }
}

function readLocalKey(key: string): AppData | null {
  if (typeof window === 'undefined' || !window.localStorage) return null
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return isValidAppData(parsed) ? normalizeAppData(parsed) : null
  } catch {
    return null
  }
}

/** Synchronous instant read on app startup. Falls back to shadow key if primary was truncated. */
export function loadSync(): AppData | null {
  const primary = readLocalKey(LS_KEY)
  const shadow = readLocalKey(LS_SHADOW_KEY)
  if (primary && shadow) {
    return primary.updatedAt >= shadow.updatedAt ? primary : shadow
  }
  return primary ?? shadow
}

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE)
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

export async function loadFromIdb(): Promise<AppData | null> {
  const db = await openIdb()
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly')
      const req = tx.objectStore(IDB_STORE).get(IDB_RECORD_KEY)
      req.onsuccess = () => {
        const val = req.result
        resolve(isValidAppData(val) ? normalizeAppData(val) : null)
      }
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

async function writeToIdb(data: AppData): Promise<void> {
  const db = await openIdb()
  if (!db) return
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite')
      tx.objectStore(IDB_STORE).put(data, IDB_RECORD_KEY)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch {
      resolve()
    }
  })
}

/**
 * Persist immediately:
 * - Synchronous write to localStorage primary + shadow copy
 * - Asynchronous write to IndexedDB
 */
export function saveImmediate(data: AppData): boolean {
  let savedLocal = false
  if (typeof window !== 'undefined' && window.localStorage) {
    const serialized = JSON.stringify(data)
    try {
      window.localStorage.setItem(LS_KEY, serialized)
      savedLocal = true
    } catch {
      // Quota or private mode; IndexedDB mirror still attempted below
    }
    try {
      window.localStorage.setItem(LS_SHADOW_KEY, serialized)
    } catch {
      // Non-fatal if shadow hits quota
    }
  }
  void writeToIdb(data)
  return savedLocal
}

/** Request persistent storage from the browser (supported on iOS 17+ Home Screen web apps). */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage) return false
  try {
    if (typeof navigator.storage.persisted === 'function') {
      const already = await navigator.storage.persisted()
      if (already) return true
    }
    if (typeof navigator.storage.persist === 'function') {
      return await navigator.storage.persist()
    }
  } catch {
    // Ignore
  }
  return false
}

export function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false
  const nav = window.navigator as Navigator & { standalone?: boolean }
  return (
    nav.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches
  )
}

export function isIOSSafariBrowser(): boolean {
  if (typeof window === 'undefined') return false
  const ua = window.navigator.userAgent
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return isIOS && !isStandaloneMode()
}
