import { describe, expect, it } from 'vitest'
import catalogJson from '../../data/exercises.json'
import { createEmptyAppData, effectiveWeightStep } from '../../models/types'
import { activeDaysInWeekOf, activityLevel, buildWeeks, buildWeeksFromStart, setsPerDay } from '../activity'
import { decideAutoClose } from '../autoClose'
import { parseAndApplyImport, serializeBackup } from '../backupService'
import { bestSetOf, isRecordImprovement } from '../bestSet'
import { dayKey, isSameDay, isValidLocalDateInput, parseLocalDateInput, startOfWeek } from '../calendar'
import { type CatalogFile, syncCatalog } from '../catalogSync'
import { createManualWorkout, deleteSetFromPastWorkout, updateWorkoutDate } from '../historyService'
import { suggestNextSession } from '../nextSession'
import { preloadValues } from '../preload'
import {
  addExercisesToSession,
  addSession,
  createRoutine,
  deleteRoutine,
  matchesExercise,
  removeExercise,
  setExerciseWeightStepOverride,
} from '../routineService'
import { computeDailyStreak, computeStreak } from '../streak'
import { goalForWeekStarting, setWeeklyGoal } from '../weeklyGoals'
import { expandWeightRange, initialWeightRange, roundWeight } from '../weightRange'
import {
  applyAutoClose,
  finishWorkout,
  getActiveWorkout,
  replaceExerciseInWorkout,
  setWeightOfSet,
  startSessionWorkout,
  toggleSetCompletion,
} from '../workoutService'
import { makeWorkoutSummaryFromValues } from '../workoutSummary'
import {
  availableWrappedWeeks,
  computeWeeklyWrapped,
  formatPctDelta,
} from '../weeklyWrapped'

const catalog = catalogJson as CatalogFile

function localDate(y: number, m: number, d: number, h = 12, min = 0): number {
  return new Date(y, m - 1, d, h, min, 0, 0).getTime()
}

describe('L-09 · Catalog sync & exercises.json integrity', () => {
  it('loads all 80 exercises without duplicating on second sync', () => {
    const empty = createEmptyAppData(1000)
    const synced1 = syncCatalog(empty, catalog, 2000)
    expect(synced1.exercises.length).toBe(80)
    expect(synced1.preferences.lastCatalogVersion).toBe(catalog.version)

    const synced2 = syncCatalog(synced1, catalog, 3000)
    expect(synced2.exercises.length).toBe(80)
  })

  it('imports a full 5-day routine referencing all catalog keys including assisted-pull-up and leg-press-high-feet', () => {
    const synced = syncCatalog(createEmptyAppData(1000), catalog, 1000)
    const routineJson = JSON.stringify({
      name: '5 días · Brazos, pecho y espalda',
      sessions: [
        {
          name: 'Lunes · Pecho, hombros y tríceps',
          exercises: [
            { catalogKey: 'bench-press', sets: 4, reps: 8, restSeconds: 120 },
            { catalogKey: 'incline-dumbbell-press', sets: 3, reps: 10, restSeconds: 90 },
            { catalogKey: 'overhead-press', sets: 3, reps: 10, restSeconds: 120 },
            { catalogKey: 'lateral-raise', sets: 3, reps: 12, restSeconds: 60 },
            { catalogKey: 'skull-crusher', sets: 3, reps: 12, restSeconds: 60 },
            { catalogKey: 'overhead-triceps-extension', sets: 3, reps: 12, restSeconds: 60 },
            { catalogKey: 'triceps-pushdown', sets: 3, reps: 12, restSeconds: 60 },
          ],
        },
        {
          name: 'Martes · Espalda y bíceps',
          exercises: [
            { catalogKey: 'lat-pulldown', sets: 4, reps: 10, restSeconds: 90 },
            { catalogKey: 'machine-row', sets: 3, reps: 12, restSeconds: 90 },
            { catalogKey: 'assisted-pull-up', sets: 3, reps: 10, restSeconds: 90 },
            { catalogKey: 'barbell-curl', sets: 3, reps: 10, restSeconds: 60 },
            { catalogKey: 'incline-dumbbell-curl', sets: 3, reps: 12, restSeconds: 60 },
            { catalogKey: 'hammer-curl', sets: 3, reps: 12, restSeconds: 60 },
          ],
        },
        {
          name: 'Miércoles · Pierna',
          exercises: [
            { catalogKey: 'back-squat', sets: 4, reps: 8, restSeconds: 120 },
            { catalogKey: 'hip-thrust', sets: 4, reps: 10, restSeconds: 120 },
            { catalogKey: 'leg-extension', sets: 3, reps: 12, restSeconds: 60 },
            { catalogKey: 'seated-leg-curl', sets: 3, reps: 12, restSeconds: 60 },
            { catalogKey: 'hip-abduction', sets: 3, reps: 15, restSeconds: 60 },
            { catalogKey: 'leg-press-high-feet', sets: 3, reps: 12, restSeconds: 90 },
          ],
        },
        {
          name: 'Jueves · Pecho, hombros y tríceps',
          exercises: [
            { catalogKey: 'incline-dumbbell-press', sets: 4, reps: 10, restSeconds: 90 },
            { catalogKey: 'chest-press-machine', sets: 3, reps: 10, restSeconds: 90 },
            { catalogKey: 'pec-deck', sets: 3, reps: 12, restSeconds: 60 },
            { catalogKey: 'lateral-raise', sets: 4, reps: 12, restSeconds: 60 },
            { catalogKey: 'skull-crusher', sets: 3, reps: 12, restSeconds: 60 },
            { catalogKey: 'triceps-pushdown', sets: 3, reps: 12, restSeconds: 60 },
            { catalogKey: 'overhead-triceps-extension', sets: 3, reps: 12, restSeconds: 60 },
          ],
        },
        {
          name: 'Viernes · Espalda y bíceps',
          exercises: [
            { catalogKey: 'assisted-pull-up', sets: 4, reps: 10, restSeconds: 90 },
            { catalogKey: 'close-grip-lat-pulldown', sets: 3, reps: 12, restSeconds: 90 },
            { catalogKey: 'machine-row', sets: 3, reps: 12, restSeconds: 90 },
            { catalogKey: 'barbell-curl', sets: 3, reps: 10, restSeconds: 60 },
            { catalogKey: 'incline-dumbbell-curl', sets: 3, reps: 12, restSeconds: 60 },
            { catalogKey: 'hammer-curl', sets: 3, reps: 12, restSeconds: 60 },
          ],
        },
      ],
    })
    const res = parseAndApplyImport(routineJson, synced, 2000)
    expect(res.kind).toBe('routineImported')
    if (res.kind === 'routineImported') {
      expect(res.data.routines.length).toBe(1)
      expect(res.data.routines[0].isActive).toBe(true)
      expect(res.data.routines[0].sessions.length).toBe(5)
      const totalPlanned = res.data.routines[0].sessions.reduce(
        (acc, s) => acc + s.exercises.length,
        0,
      )
      expect(totalPlanned).toBe(32)
    }
  })

  it('updates imageName on new catalog version without overwriting weightStepOverride or isArchived', () => {
    let data = syncCatalog(createEmptyAppData(1000), catalog, 1000)
    const bench = data.exercises.find((e) => e.catalogKey === 'bench-press')!
    data = setExerciseWeightStepOverride(data, bench.id, 1.25, 1100)
    data = {
      ...data,
      exercises: data.exercises.map((e) => (e.id === bench.id ? { ...e, isArchived: true } : e)),
    }

    const updatedCatalog: CatalogFile = {
      version: '2026.12.01-next',
      exercises: catalog.exercises
        .filter((e) => e.catalogKey !== 'wrist-curl') // simulate removed exercise
        .map((e) =>
          e.catalogKey === 'bench-press' ? { ...e, imageName: 'bench-press-v2' } : e,
        ),
    }

    const synced = syncCatalog(data, updatedCatalog, 2000)
    const updatedBench = synced.exercises.find((e) => e.catalogKey === 'bench-press')!
    expect(updatedBench.imageName).toBe('bench-press-v2')
    expect(updatedBench.weightStepOverride).toBe(1.25)
    expect(effectiveWeightStep(updatedBench)).toBe(1.25)
    expect(updatedBench.isArchived).toBe(true)
    // Never deletes exercises removed from JSON
    expect(synced.exercises.find((e) => e.catalogKey === 'wrist-curl')).toBeDefined()
  })
})

describe('L-01 · Next suggested session', () => {
  it('rotates A -> B -> C -> A, suggests A for new routine or deleted template', () => {
    let data = createEmptyAppData()
    const created = createRoutine(data, 'PPL')
    data = addSession(created.data, created.routine.id)
    data = addSession(data, created.routine.id)
    const routine = data.routines[0]
    const [a, b, c] = routine.sessions

    // New routine suggests A
    expect(suggestNextSession(routine, [])?.id).toBe(a.id)

    // After A -> suggests B
    const wA = {
      id: 'w1',
      startedAt: localDate(2026, 9, 1),
      endedAt: localDate(2026, 9, 1, 13),
      sessionName: 'A',
      sourceSessionId: a.id,
      exercises: [],
      restEndsAt: null,
      isManualEntry: false,
    }
    expect(suggestNextSession(routine, [wA])?.id).toBe(b.id)

    // After C -> wraps back to A
    const wC = {
      ...wA,
      id: 'w2',
      startedAt: localDate(2026, 9, 3),
      endedAt: localDate(2026, 9, 3, 13),
      sourceSessionId: c.id,
    }
    expect(suggestNextSession(routine, [wA, wC])?.id).toBe(a.id)

    // Deleted template -> suggests A
    const wDeleted = {
      ...wA,
      id: 'w3',
      startedAt: localDate(2026, 9, 5),
      endedAt: localDate(2026, 9, 5, 13),
      sourceSessionId: 'deleted-session',
    }
    expect(suggestNextSession(routine, [wDeleted])?.id).toBe(a.id)
  })
})

describe('L-02 · Preload values', () => {
  it('preloads set-by-set and repeats last set when today has more sets', () => {
    const res = preloadValues(4, 10, 'barbell', [
      { weightKg: 60, reps: 10 },
      { weightKg: 65, reps: 8 },
    ])
    expect(res).toEqual([
      { weightKg: 60, reps: 10 },
      { weightKg: 65, reps: 8 },
      { weightKg: 65, reps: 8 },
      { weightKg: 65, reps: 8 },
    ])
  })

  it('uses loadType defaults when there is no history', () => {
    expect(preloadValues(2, 12, 'barbell', [])).toEqual([
      { weightKg: 20, reps: 12 },
      { weightKg: 20, reps: 12 },
    ])
    expect(preloadValues(1, 10, 'dumbbell', [])).toEqual([{ weightKg: 5, reps: 10 }])
    expect(preloadValues(1, 10, 'machine', [])).toEqual([{ weightKg: 10, reps: 10 }])
    expect(preloadValues(1, 15, 'bodyweight', [])).toEqual([{ weightKg: 0, reps: 15 }])
    expect(preloadValues(1, 8, 'weightedBodyweight', [])).toEqual([{ weightKg: 0, reps: 8 }])
  })
})

describe('L-03 · Weight range and rounding', () => {
  it('rounds to effective step and enforces minimum 10 steps', () => {
    expect(roundWeight(41.3, 2.5)).toBe(42.5)
    expect(roundWeight(41.3, 1.25)).toBe(41.25)
    expect(roundWeight(-5, 2.5)).toBe(0)

    const range = initialWeightRange(10, 2.5) // 7..13 -> rounded 5..15 -> 4 steps -> expand to 10 steps => 5..30
    expect(range.lower).toBe(5)
    expect((range.upper - range.lower) / 2.5).toBeGreaterThanOrEqual(10)
  })

  it('handles w = 0 as 0..20*step and expands 25% at edges', () => {
    const r0 = initialWeightRange(0, 2.5)
    expect(r0).toEqual({ lower: 0, upper: 50 })

    const expanded = expandWeightRange(r0, 'upper', 2.5)
    expect(expanded.upper).toBe(62.5)
  })
})

describe('L-04 · Activity grid', () => {
  it('counts 23:50 workout on that local day and respects Monday vs Sunday week start', () => {
    const sunNight = localDate(2026, 9, 27, 23, 50) // Sunday Sep 27 2026
    const workout = {
      id: 'w1',
      startedAt: sunNight,
      endedAt: sunNight + 1000,
      sessionName: 'A',
      sourceSessionId: null,
      restEndsAt: null,
      isManualEntry: false,
      exercises: [
        {
          id: 'p1',
          order: 0,
          restSeconds: 90,
          exerciseId: 'e1',
          sets: [{ id: 's1', order: 0, weightKg: 60, reps: 10, isCompleted: true, completedAt: sunNight }],
        },
      ],
    }

    const perDay = setsPerDay([workout])
    expect(perDay.get(dayKey(sunNight))).toBe(1)
    expect(activityLevel(undefined)).toBe(0)
    expect(activityLevel(10)).toBe(1)
    expect(activityLevel(15)).toBe(2)
    expect(activityLevel(21)).toBe(3)

    // Week starting Monday for Sunday Sep 27 is Monday Sep 21
    expect(dayKey(startOfWeek(sunNight, true))).toBe('2026-09-21')
    // Week starting Sunday for Sunday Sep 27 is Sunday Sep 27
    expect(dayKey(startOfWeek(sunNight, false))).toBe('2026-09-27')

    const weeksMon = buildWeeks(12, sunNight, true)
    expect(weeksMon.length).toBe(12)
    expect(weeksMon[11][6]).toBe(localDate(2026, 9, 27, 0, 0))
    expect(activeDaysInWeekOf(sunNight, [workout], true)).toBe(1)
  })

  it('fills left-to-right from the first workout week and rolls once past the window', () => {
    const wed = localDate(2026, 12, 2, 12, 0) // Wed Dec 2 (Mon Nov 30 week)
    const makeW = (ts: number, id: string) => ({
      id,
      startedAt: ts,
      endedAt: ts + 1000,
      sessionName: 'A',
      sourceSessionId: null,
      restEndsAt: null,
      isManualEntry: false,
      exercises: [
        {
          id: `p-${id}`,
          order: 0,
          restSeconds: 90,
          exerciseId: 'e1',
          sets: [{ id: `s-${id}`, order: 0, weightKg: 40, reps: 10, isCompleted: true, completedAt: ts }],
        },
      ],
    })

    // First week: column 0 is this week (Mon Nov 30), extending 12 weeks forward
    const wk1 = buildWeeksFromStart(12, wed, true, [makeW(wed, 'w1')])
    expect(wk1.length).toBe(12)
    expect(dayKey(wk1[0][0])).toBe('2026-11-30')
    expect(dayKey(wk1[0][2])).toBe('2026-12-02')

    // 4 weeks in: column 0 stays first workout week (Mon Nov 9), today sits at column 3
    const threeWeeksEarlier = localDate(2026, 11, 10, 12, 0)
    const wk4 = buildWeeksFromStart(12, wed, true, [makeW(threeWeeksEarlier, 'w0'), makeW(wed, 'w1')])
    expect(dayKey(wk4[0][0])).toBe('2026-11-09')
    expect(dayKey(wk4[3][2])).toBe('2026-12-02')

    // 15 weeks in (>12): rolls cleanly so today lands in column 11
    const fifteenWeeksEarlier = localDate(2026, 8, 19, 12, 0)
    const wk15 = buildWeeksFromStart(12, wed, true, [makeW(fifteenWeeksEarlier, 'wold'), makeW(wed, 'w1')])
    expect(dayKey(wk15[11][2])).toBe('2026-12-02')
  })
})

describe('L-05 · Weekly streak and goal history', () => {
  function makeDoneWorkout(ts: number, id: string, isManualEntry = false) {
    return {
      id,
      startedAt: ts,
      endedAt: ts,
      sessionName: 'A',
      sourceSessionId: null,
      restEndsAt: null,
      isManualEntry,
      exercises: [
        {
          id: `p-${id}`,
          order: 0,
          restSeconds: 90,
          exerciseId: 'e1',
          sets: [{ id: `s-${id}`, order: 0, weightKg: 50, reps: 10, isCompleted: true, completedAt: ts }],
        },
      ],
    }
  }

  it('computes streaks, preserves past goals on change, ignores unmet current week, counts manual entries', () => {
    // Today: Wed Sep 23, 2026 (week of Mon Sep 21)
    const today = localDate(2026, 9, 23)
    const weekMinus2 = localDate(2026, 9, 7) // Mon Sep 7
    const weekMinus1 = localDate(2026, 9, 14) // Mon Sep 14

    // Goal started at 2 days/wk in weekMinus2, raised to 5 days/wk in current week
    let goals = setWeeklyGoal([], 2, true, weekMinus2)
    goals = setWeeklyGoal(goals, 5, true, today)

    expect(goalForWeekStarting(startOfWeek(weekMinus2, true), goals, true)).toBe(2)
    expect(goalForWeekStarting(startOfWeek(weekMinus1, true), goals, true)).toBe(2)
    expect(goalForWeekStarting(startOfWeek(today, true), goals, true)).toBe(5)

    // 2 workouts in weekMinus2 (1 manual) + 2 in weekMinus1 + 1 in current week (unmet for 5)
    const workouts = [
      makeDoneWorkout(localDate(2026, 9, 7), 'w1'),
      makeDoneWorkout(localDate(2026, 9, 9), 'w2', true),
      makeDoneWorkout(localDate(2026, 9, 14), 'w3'),
      makeDoneWorkout(localDate(2026, 9, 16), 'w4'),
      makeDoneWorkout(localDate(2026, 9, 21), 'w5'),
    ]

    const streak = computeStreak(workouts, goals, true, today)
    // Current week unmet does not break streak; past 2 weeks both met goal 2 -> current = 2, best = 2
    expect(streak).toEqual({ current: 2, best: 2 })
  })

  it('computes daily streak (current + best), stays alive if trained yesterday, deduplicates same-day sessions', () => {
    const wed = localDate(2026, 12, 2, 18, 0)
    // Historical 4-day run in November
    const novRun = [
      makeDoneWorkout(localDate(2026, 11, 10), 'n1'),
      makeDoneWorkout(localDate(2026, 11, 11), 'n2'),
      makeDoneWorkout(localDate(2026, 11, 12), 'n3'),
      makeDoneWorkout(localDate(2026, 11, 13), 'n4'),
    ]
    // Current 3-day run (Mon, Tue, Wed + duplicate Wed session)
    const curRun = [
      makeDoneWorkout(localDate(2026, 11, 30), 'c1'),
      makeDoneWorkout(localDate(2026, 12, 1), 'c2'),
      makeDoneWorkout(localDate(2026, 12, 2, 9, 0), 'c3a'),
      makeDoneWorkout(localDate(2026, 12, 2, 17, 0), 'c3b'),
    ]
    expect(computeDailyStreak([...novRun, ...curRun], wed)).toEqual({ current: 3, best: 4 })

    // Next morning (Thu before training): yesterday was active -> streak stays alive at 3
    const thuMorning = localDate(2026, 12, 3, 8, 0)
    expect(computeDailyStreak([...novRun, ...curRun], thuMorning)).toEqual({ current: 3, best: 4 })

    // Missed Thu completely -> Fri morning resets current to 0 while keeping best = 4
    const friMorning = localDate(2026, 12, 4, 8, 0)
    expect(computeDailyStreak([...novRun, ...curRun], friMorning)).toEqual({ current: 0, best: 4 })
  })
})

describe('L-06 · Best mark', () => {
  it('breaks ties by reps and supports bodyweight exercises', () => {
    const sets = [
      { weightKg: 60, reps: 8 },
      { weightKg: 60, reps: 10 },
      { weightKg: 55, reps: 15 },
    ]
    expect(bestSetOf(sets, true)).toEqual({ weightKg: 60, reps: 10 })
    expect(bestSetOf(sets, false)).toEqual({ weightKg: 55, reps: 15 })
    expect(isRecordImprovement({ weightKg: 60, reps: 11 }, { weightKg: 60, reps: 10 }, true)).toBe(true)
    expect(isRecordImprovement({ weightKg: 60, reps: 10 }, { weightKg: 60, reps: 10 }, true)).toBe(false)
  })
})

describe('L-07 & L-08 · Summary and auto-close', () => {
  it('computes summary accurately', () => {
    const summary = makeWorkoutSummaryFromValues(0, 45 * 60 * 1000, [
      { weightKg: 60, reps: 10 },
      { weightKg: 60, reps: 8 },
    ])
    expect(summary).toEqual({ durationMs: 45 * 60 * 1000, completedSets: 2, volumeKg: 1080 })
  })

  it('decides auto-close after 3h05m, deletes empty, keeps active at 2h', () => {
    const start = 0
    const setAt = 30 * 60 * 1000
    expect(decideAutoClose(start, [setAt], setAt + 2 * 3600 * 1000)).toEqual({ kind: 'keepOpen' })
    expect(decideAutoClose(start, [setAt], setAt + (3 * 3600 + 300) * 1000)).toEqual({
      kind: 'close',
      endedAt: setAt,
    })
    expect(decideAutoClose(start, [], start + (3 * 3600 + 300) * 1000)).toEqual({ kind: 'delete' })
  })
})

describe('Workout & Routine invariants (D-113, D-114, D-116, RF-08, RF-38)', () => {
  it('enforces single active workout, cascades weights, splits replaced exercise with done sets, and survives backup roundtrip', () => {
    let data = syncCatalog(createEmptyAppData(1000), catalog, 1000)
    const bench = data.exercises.find((e) => e.catalogKey === 'bench-press')!
    const incline = data.exercises.find((e) => e.catalogKey === 'incline-bench-press')!

    const created = createRoutine(data, 'Empuje')
    data = addExercisesToSession(created.data, created.routine.id, created.routine.sessions[0].id, [bench.id])
    const session = data.routines[0].sessions[0]

    // Start workout
    const started = startSessionWorkout(data, session, 10_000)
    expect(started.workout).not.toBeNull()
    data = started.data

    // RF-38: cannot start second active workout
    expect(startSessionWorkout(data, session, 11_000).workout).toBeNull()

    const workout = getActiveWorkout(data)!
    const perf = workout.exercises[0]

    // D-114: change set 1 weight from 20 -> 60 cascades to pending sets 2 and 3
    data = setWeightOfSet(data, workout.id, perf.id, perf.sets[0].id, 60, 12_000)
    expect(getActiveWorkout(data)!.exercises[0].sets.map((s) => s.weightKg)).toEqual([60, 60, 60])

    // Complete set 1 -> sets restEndsAt
    data = toggleSetCompletion(data, workout.id, perf.id, perf.sets[0].id, 15_000)
    expect(getActiveWorkout(data)!.restEndsAt).toBe(15_000 + 90_000)

    // D-116: replace exercise that has 1 done set + 2 pending sets -> keeps done on bench, adds incline below with 2 sets
    const replaced = replaceExerciseInWorkout(data, workout.id, perf.id, incline.id, 16_000)
    data = replaced.data
    const afterReplace = getActiveWorkout(data)!.exercises
    expect(afterReplace.length).toBe(2)
    expect(afterReplace[0].exerciseId).toBe(bench.id)
    expect(afterReplace[0].sets.length).toBe(1)
    expect(afterReplace[1].exerciseId).toBe(incline.id)
    expect(afterReplace[1].sets.length).toBe(2)

    // Finish discarding pending -> keeps bench (1 done), removes incline (0 done) (D-113)
    const finished = finishWorkout(data, workout.id, false, 20_000)
    data = finished.data
    expect(finished.summary?.completedSets).toBe(1)
    expect(data.workouts[0].exercises.length).toBe(1)

    // RF-08: removing an exercise with history archives it instead of deleting
    const removal = removeExercise(data, bench.id)
    expect(removal.result).toBe('archived')
    data = removal.data
    expect(data.exercises.find((e) => e.id === bench.id)?.isArchived).toBe(true)

    // Deleting routine preserves workout history
    data = deleteRoutine(data, data.routines[0].id)
    expect(data.workouts.length).toBe(1)
    expect(data.workouts[0].sessionName).toBe('A')

    // Accent-insensitive search (RF-07)
    expect(matchesExercise(incline, 'inclinado', 'chest')).toBe(true)
    expect(matchesExercise(incline, 'biceps', null)).toBe(false)

    // Manual entry + delete last set removes exercise (D-121, D-113)
    const manual = createManualWorkout(data, localDate(2026, 9, 20), null, localDate(2026, 9, 25))
    expect(manual.workout.isManualEntry).toBe(true)
    data = manual.data
    data = deleteSetFromPastWorkout(data, data.workouts[0].id, data.workouts[0].exercises[0].id, data.workouts[0].exercises[0].sets[0].id)
    expect(data.workouts[0].exercises.length).toBe(0)

    // AutoClose test end-to-end
    const emptyStart = startSessionWorkout(
      createRoutine(data, 'R2').data,
      createRoutine(data, 'R2').routine.sessions[0],
      100_000,
    )
    const closed = applyAutoClose(emptyStart.data, 100_000 + 4 * 3600 * 1000)
    expect(getActiveWorkout(closed)).toBeNull()

    // Full backup export/import roundtrip
    const json = serializeBackup(data)
    const imported = parseAndApplyImport(json, createEmptyAppData())
    expect(imported.kind).toBe('fullBackup')
    if (imported.kind === 'fullBackup') {
      expect(imported.data.workouts.length).toBe(data.workouts.length)
      expect(imported.data.exercises.length).toBe(data.exercises.length)
    }
  })
})

describe('Workout date editing (updateWorkoutDate & isValidLocalDateInput)', () => {
  it('validates YYYY-MM-DD local date strings strictly', () => {
    expect(isValidLocalDateInput('2026-12-01')).toBe(true)
    expect(isValidLocalDateInput('2026-02-28')).toBe(true)
    expect(isValidLocalDateInput('')).toBe(false)
    expect(isValidLocalDateInput('2026-02-30')).toBe(false)
    expect(isValidLocalDateInput('2026-13-01')).toBe(false)
    expect(isValidLocalDateInput('not-a-date')).toBe(false)
  })

  it('moves a manual workout to another past day and updates setsPerDay and set timestamps', () => {
    const now = localDate(2026, 12, 2, 16, 0)
    let data = syncCatalog(createEmptyAppData(now), catalog, now)
    const bench = data.exercises.find((e) => e.catalogKey === 'bench-press')!
    const created = createRoutine(data, 'Torso')
    data = addExercisesToSession(created.data, created.routine.id, created.routine.sessions[0].id, [bench.id])
    const session = data.routines[0].sessions[0]

    const manual = createManualWorkout(data, parseLocalDateInput('2026-11-30'), session, now)
    data = manual.data
    expect(setsPerDay(data.workouts).get('2026-11-30')).toBe(3)
    expect(setsPerDay(data.workouts).get('2026-12-01')).toBeUndefined()

    data = updateWorkoutDate(data, manual.workout.id, parseLocalDateInput('2026-12-01'), now)
    const moved = data.workouts.find((w) => w.id === manual.workout.id)!
    expect(dayKey(moved.startedAt)).toBe('2026-12-01')
    expect(moved.endedAt).toBe(moved.startedAt)
    expect(moved.exercises[0].sets.every((s) => s.completedAt === moved.startedAt)).toBe(true)
    expect(setsPerDay(data.workouts).get('2026-11-30')).toBeUndefined()
    expect(setsPerDay(data.workouts).get('2026-12-01')).toBe(3)
  })

  it('preserves duration and time-of-day on timed workouts and clamps safely when moved to today or future', () => {
    const now = localDate(2026, 12, 2, 10, 0) // 10:00 AM today
    let data = syncCatalog(createEmptyAppData(now), catalog, now)
    const bench = data.exercises.find((e) => e.catalogKey === 'bench-press')!
    const created = createRoutine(data, 'Torso')
    data = addExercisesToSession(created.data, created.routine.id, created.routine.sessions[0].id, [bench.id])
    const session = data.routines[0].sessions[0]

    const origStart = localDate(2026, 11, 29, 18, 15) // 18:15
    const origSetAt = localDate(2026, 11, 29, 18, 25)
    const origEnd = localDate(2026, 11, 29, 19, 5) // 50 min duration
    const started = startSessionWorkout(data, session, origStart)
    data = started.data
    const perf = started.workout!.exercises[0]
    data = toggleSetCompletion(data, started.workout!.id, perf.id, perf.sets[0].id, origSetAt)
    data = finishWorkout(data, started.workout!.id, false, origEnd).data

    // Same-day selection is a no-op
    const sameDay = updateWorkoutDate(data, started.workout!.id, parseLocalDateInput('2026-11-29'), now)
    expect(sameDay).toBe(data)

    // Move to another past day -> preserves 18:15 start and 50 min duration
    const movedPast = updateWorkoutDate(data, started.workout!.id, parseLocalDateInput('2026-11-30'), now)
    const wPast = movedPast.workouts.find((w) => w.id === started.workout!.id)!
    expect(dayKey(wPast.startedAt)).toBe('2026-11-30')
    expect(new Date(wPast.startedAt).getHours()).toBe(18)
    expect(new Date(wPast.startedAt).getMinutes()).toBe(15)
    expect(wPast.endedAt! - wPast.startedAt).toBe(50 * 60 * 1000)
    expect(wPast.exercises[0].sets[0].completedAt).toBe(wPast.startedAt + 10 * 60 * 1000)

    // Move evening workout onto today (10:00 AM) or future -> clamps endedAt <= now while staying on today & keeping 50 min duration
    const movedFuture = updateWorkoutDate(movedPast, started.workout!.id, parseLocalDateInput('2026-12-05'), now)
    const wToday = movedFuture.workouts.find((w) => w.id === started.workout!.id)!
    expect(isSameDay(wToday.startedAt, now)).toBe(true)
    expect(wToday.endedAt).toBe(now)
    expect(wToday.endedAt! - wToday.startedAt).toBe(50 * 60 * 1000)
  })
})

describe('Weekly Wrapped analytics (percentages, PRs & fun stats)', () => {
  it('computes per-exercise weight & reps % progress, hours delta, PRs, muscle shares, and fun comparisons', () => {
    const synced = syncCatalog(createEmptyAppData(1000), catalog, 1000)
    const bench = synced.exercises.find((e) => e.catalogKey === 'bench-press')!
    const squat = synced.exercises.find((e) => e.catalogKey === 'back-squat')!

    const prevMon = localDate(2026, 11, 23, 20, 0) // Last week (Mon Nov 23)
    const curMon = localDate(2026, 11, 30, 20, 15) // Current week (Mon Nov 30)
    const curWed = localDate(2026, 12, 2, 20, 30) // Current week (Wed Dec 2)
    const now = localDate(2026, 12, 3, 18, 0)

    const workouts = [
      {
        id: 'w-prev',
        startedAt: prevMon,
        endedAt: prevMon + 50 * 60_000, // 50 min
        sessionName: 'Empuje',
        sourceSessionId: null,
        restEndsAt: null,
        isManualEntry: false,
        exercises: [
          {
            id: 'p1',
            order: 0,
            restSeconds: 120,
            exerciseId: bench.id,
            sets: [
              { id: 's1', order: 0, weightKg: 80, reps: 8, isCompleted: true, completedAt: prevMon + 600_000 },
              { id: 's2', order: 1, weightKg: 80, reps: 8, isCompleted: true, completedAt: prevMon + 900_000 },
            ],
          },
        ],
      },
      {
        id: 'w-cur1',
        startedAt: curMon,
        endedAt: curMon + 60 * 60_000, // 60 min
        sessionName: 'Empuje',
        sourceSessionId: null,
        restEndsAt: null,
        isManualEntry: false,
        exercises: [
          {
            id: 'p2',
            order: 0,
            restSeconds: 120,
            exerciseId: bench.id,
            sets: [
              { id: 's3', order: 0, weightKg: 90, reps: 10, isCompleted: true, completedAt: curMon + 600_000 },
              { id: 's4', order: 1, weightKg: 90, reps: 10, isCompleted: true, completedAt: curMon + 900_000 },
            ],
          },
        ],
      },
      {
        id: 'w-cur2',
        startedAt: curWed,
        endedAt: curWed + 40 * 60_000, // 40 min -> total 100 min (+100% vs 50 min)
        sessionName: 'Pierna',
        sourceSessionId: null,
        restEndsAt: null,
        isManualEntry: false,
        exercises: [
          {
            id: 'p3',
            order: 0,
            restSeconds: 120,
            exerciseId: squat.id,
            sets: [
              { id: 's5', order: 0, weightKg: 100, reps: 8, isCompleted: true, completedAt: curWed + 600_000 },
              { id: 's6', order: 1, weightKg: 100, reps: 8, isCompleted: true, completedAt: curWed + 900_000 },
              { id: 's7', order: 2, weightKg: 100, reps: 8, isCompleted: true, completedAt: curWed + 1200_000 },
            ],
          },
        ],
      },
    ]

    const curWeekStart = startOfWeek(curMon, true)
    const goals = setWeeklyGoal([], 4, true, prevMon)
    const wrapped = computeWeeklyWrapped(workouts, synced.exercises, goals, true, curWeekStart, now)

    expect(wrapped.activeDays).toBe(2)
    expect(wrapped.totalDurationMs).toBe(100 * 60_000)
    expect(wrapped.durationDeltaPct).toBeCloseTo(100, 1) // 50 -> 100 min = +100%
    expect(wrapped.totalReps).toBe(44) // 20 bench + 24 squat
    expect(wrapped.repsDeltaPct).toBeCloseTo(175, 1) // 16 -> 44 reps = +175%
    expect(wrapped.totalVolumeKg).toBe(4200) // 1800 + 2400

    const benchProg = wrapped.exercises.find((e) => e.exerciseId === bench.id)!
    expect(benchProg.weightDeltaPct).toBeCloseTo(12.5, 1) // 80 -> 90 kg = +12.5%
    expect(benchProg.repsDeltaPct).toBeCloseTo(25, 1) // 16 -> 20 reps = +25%
    expect(benchProg.isPR).toBe(true)
    expect(formatPctDelta(benchProg.weightDeltaPct)).toBe('+12,5%')

    const squatProg = wrapped.exercises.find((e) => e.exerciseId === squat.id)!
    expect(squatProg.baselineKind).toBe('firstTime')
    expect(squatProg.weightDeltaPct).toBeNull()

    expect(wrapped.topGainer?.exerciseId).toBe(bench.id)
    expect(wrapped.favoriteTimeTag).toBe('Guerrero Nocturno')
    expect(wrapped.heaviestDay?.name).toBe('Pierna')
    expect(wrapped.mostTrainedExercise?.name).toBe(squat.name)
    expect(wrapped.kgPerMinute).toBe(42)

    const weeks = availableWrappedWeeks(workouts, true, now)
    expect(weeks.map((w) => w.label)).toEqual(['Esta semana', 'Semana pasada'])
  })
})


