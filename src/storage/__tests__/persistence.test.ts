import { beforeEach, describe, expect, it } from 'vitest'
import { createEmptyAppData } from '../../models/types'
import { createRoutine } from '../../services/routineService'
import { loadSync, saveImmediate } from '../persistence'

class MemoryStorage implements Storage {
  private store = new Map<string, string>()
  get length() {
    return this.store.size
  }
  clear() {
    this.store.clear()
  }
  getItem(key: string) {
    return this.store.get(key) ?? null
  }
  key(index: number) {
    return Array.from(this.store.keys())[index] ?? null
  }
  removeItem(key: string) {
    this.store.delete(key)
  }
  setItem(key: string, value: string) {
    this.store.set(key, value)
  }
}

describe('Persistence layer (RNF-05, RF-21)', () => {
  let mem: MemoryStorage

  beforeEach(() => {
    mem = new MemoryStorage()
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: mem },
      writable: true,
      configurable: true,
    })
  })

  it('saves immediately to primary and shadow keys and restores identically', () => {
    const base = createEmptyAppData(1000)
    const { data } = createRoutine(base, 'PPL', 2000)

    expect(saveImmediate(data)).toBe(true)
    const loaded = loadSync()
    expect(loaded).not.toBeNull()
    expect(loaded!.routines.length).toBe(1)
    expect(loaded!.routines[0].name).toBe('PPL')
    expect(loaded!.updatedAt).toBe(2000)
  })

  it('recovers cleanly from shadow copy if primary key is corrupted or truncated', () => {
    const base = createEmptyAppData(1000)
    const { data } = createRoutine(base, 'Fuerza', 5000)
    saveImmediate(data)

    // Simulate primary corruption (e.g., partial write on abrupt crash)
    mem.setItem('gym_app_data_v1', '{broken-json')

    const recovered = loadSync()
    expect(recovered).not.toBeNull()
    expect(recovered!.routines[0].name).toBe('Fuerza')
  })

  it('prefers the snapshot with the newer updatedAt timestamp', () => {
    const older = createRoutine(createEmptyAppData(1000), 'Vieja', 1000).data
    const newer = createRoutine(createEmptyAppData(2000), 'Nueva', 2000).data

    mem.setItem('gym_app_data_v1', JSON.stringify(older))
    mem.setItem('gym_app_data_v1_shadow', JSON.stringify(newer))

    const loaded = loadSync()
    expect(loaded!.routines[0].name).toBe('Nueva')
  })
})
