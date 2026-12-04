import {
  LOAD_TYPE_META,
  MUSCLE_LABELS,
  type Exercise,
  type Muscle,
  type WeeklyGoal,
  type Workout,
} from '../models/types'
import { countedWorkouts } from './activity'
import { bestSetOf, isRecordImprovement } from './bestSet'
import { addDays, addWeeks, dayKey, startOfDay, startOfWeek } from './calendar'
import { computeDailyStreak } from './streak'
import { goalForWeekStarting } from './weeklyGoals'

export interface ExerciseWeeklyProgress {
  exerciseId: string
  name: string
  usesWeight: boolean
  isPerHand: boolean
  sessionsCount: number
  setsCount: number
  /** Heaviest completed set weight in the target week. */
  bestWeightKg: number
  /** Heaviest completed set weight in the baseline (previous week or last prior session). */
  prevBestWeightKg: number | null
  /** Percentage change in max weight vs baseline (null when bodyweight or first time). */
  weightDeltaPct: number | null
  /** Total completed reps across all sets of this exercise during the target week. */
  totalReps: number
  /** Total completed reps in baseline period (per-session average normalized when comparing against a prior single session). */
  prevTotalReps: number | null
  /** Percentage change in total reps vs baseline. */
  repsDeltaPct: number | null
  /** Best single-set reps in the target week. */
  bestReps: number
  prevBestReps: number | null
  bestRepsDeltaPct: number | null
  volumeKg: number
  prevVolumeKg: number | null
  volumeDeltaPct: number | null
  /** True when the exercise achieved a new all-time PR during this week. */
  isPR: boolean
  baselineKind: 'prevWeek' | 'prevSession' | 'firstTime'
}

export interface MuscleShare {
  muscle: Muscle
  label: string
  pct: number
}

export interface DayPillState {
  label: string
  dateKey: string
  trained: boolean
  isToday: boolean
}

export interface WeeklyWrappedData {
  weekStart: number
  weekKey: string
  rangeLabel: string
  isCurrentWeek: boolean
  sessionsCount: number
  activeDays: number
  goalDays: number
  goalMet: boolean
  goalPct: number
  dayPills: DayPillState[]
  totalDurationMs: number
  prevDurationMs: number
  durationDeltaPct: number | null
  avgSessionMs: number
  totalSets: number
  prevSets: number
  setsDeltaPct: number | null
  totalReps: number
  prevReps: number
  repsDeltaPct: number | null
  totalVolumeKg: number
  prevVolumeKg: number
  volumeDeltaPct: number | null
  volumeComparison: string
  timeFunComparison: string
  kgPerMinute: number
  minutesPerSet: number | null
  avgStartTimeLabel: string | null
  dailyStreakCurrent: number
  favoriteTimeTag: string
  favoriteTimeDesc: string
  muscleArchetype: string
  muscleArchetypeDesc: string
  heaviestDay: { name: string; dayLabel: string; volumeKg: number; sets: number } | null
  mostTrainedExercise: { name: string; sets: number; reps: number } | null
  vibeTitle: string
  vibeSubtitle: string
  prCount: number
  improvedWeightCount: number
  improvedRepsCount: number
  exercises: ExerciseWeeklyProgress[]
  topGainer: ExerciseWeeklyProgress | null
  topMuscles: MuscleShare[]
}

export interface WrappedWeekOption {
  weekStart: number
  weekKey: string
  label: string
  rangeLabel: string
  sessionsCount: number
  isCurrentWeek: boolean
}

export interface FeaturedWrappedEvent {
  seenId: string
  weekStart: number
  badge: string
  title: string
  subtitle: string
}

const SEEN_STORAGE_KEY = 'gym_wrapped_seen_v1'

const pctFormatter = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
})

export function formatPctDelta(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return 'Nuevo'
  const rounded = Math.round(pct * 10) / 10
  if (Math.abs(rounded) < 0.05) return '0%'
  const sign = rounded > 0 ? '+' : '−'
  return `${sign}${pctFormatter.format(Math.abs(rounded))}%`
}

export function formatWeekRange(weekStart: number): string {
  const weekEnd = addDays(weekStart, 6)
  const d1 = new Date(weekStart)
  const d2 = new Date(weekEnd)
  const fmt = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short' })
  if (d1.getMonth() === d2.getMonth()) {
    const m = new Intl.DateTimeFormat('es-AR', { month: 'short' })
      .format(d2)
      .replace(/\./g, '')
    return `${d1.getDate()} – ${d2.getDate()} ${m}`
  }
  return `${fmt.format(d1).replace(/\./g, '')} – ${fmt.format(d2).replace(/\./g, '')}`
}

function pctChange(current: number, previous: number): number | null {
  if (previous <= 0) return null
  return ((current - previous) / previous) * 100
}

function buildVolumeComparison(kg: number): string {
  if (kg <= 0) return 'Puro peso corporal y técnica'
  if (kg < 900) {
    const people = Math.max(1, Math.round(kg / 75))
    return people === 1
      ? 'Como levantar a 1 persona entera'
      : `Como levantar a ${people} personas`
  }
  if (kg < 4800) {
    const cars = (kg / 1200).toFixed(1).replace('.', ',')
    return `Equivalente a ${cars} autos compactos`
  }
  if (kg < 18000) {
    const elephants = (kg / 5500).toFixed(1).replace('.', ',')
    return `Equivalente a ${elephants} elefantes`
  }
  if (kg < 55000) {
    const buses = (kg / 14000).toFixed(1).replace('.', ',')
    return `Equivalente a ${buses} colectivos urbanos`
  }
  const planes = (kg / 41000).toFixed(1).replace('.', ',')
  return `Equivalente a ${planes} aviones Boeing 737`
}

function buildTimeFunComparison(durationMs: number, sessionsCount: number): string {
  const mins = Math.round(durationMs / 60000)
  if (mins <= 0) {
    return sessionsCount === 1
      ? '1 sesión registrada esta semana'
      : `${sessionsCount} sesiones registradas esta semana`
  }
  if (mins < 45) return 'Cortito y al pie: cero vueltas, puro entrenamiento'
  if (mins < 100) return 'Como un partido de fútbol, pero saliendo más fuerte'
  if (mins < 210) {
    const movies = (mins / 110).toFixed(1).replace('.', ',')
    return `Como ver ${movies} películas, invertido en vos`
  }
  const matches = (mins / 90).toFixed(1).replace('.', ',')
  return `Equivalente a ${matches} partidos de fútbol completos`
}

function computeFavoriteTimeProfile(workouts: Workout[]): {
  tag: string
  desc: string
  avgStartTimeLabel: string | null
} {
  const timed = workouts.filter((w) => !w.isManualEntry)
  if (timed.length === 0) {
    return {
      tag: 'Ritmo Propio',
      desc: 'Entrenás cuando pinta, sin excusas.',
      avgStartTimeLabel: null,
    }
  }
  const avgMinutes = Math.round(
    timed.reduce((sum, w) => {
      const d = new Date(w.startedAt)
      return sum + d.getHours() * 60 + d.getMinutes()
    }, 0) / timed.length,
  )
  const hh = Math.floor(avgMinutes / 60) % 24
  const mm = avgMinutes % 60
  const avgStartTimeLabel = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} hs`
  const avgHour = avgMinutes / 60

  if (avgHour < 8.5) {
    return {
      tag: 'Club de las 7 AM',
      desc: 'Entrenás cuando media ciudad todavía duerme.',
      avgStartTimeLabel,
    }
  }
  if (avgHour < 12) {
    return {
      tag: 'Turno Mañana',
      desc: 'Arrancás el día tirando fierros antes del mediodía.',
      avgStartTimeLabel,
    }
  }
  if (avgHour < 15) {
    return {
      tag: 'Pausa de Fierros',
      desc: 'Tu mediodía se mide en discos, no en siestas.',
      avgStartTimeLabel,
    }
  }
  if (avgHour < 19) {
    return {
      tag: 'Hora Pico',
      desc: 'Entrenás en el horario más picante y cumplís igual.',
      avgStartTimeLabel,
    }
  }
  return {
    tag: 'Guerrero Nocturno',
    desc: 'Cuando todos apagan el día, vos recién calentás.',
    avgStartTimeLabel,
  }
}

function computeMuscleArchetype(topMuscles: MuscleShare[]): {
  title: string
  desc: string
} {
  const lead = topMuscles[0]?.muscle
  if (!lead) {
    return {
      title: 'Atleta Versátil',
      desc: 'Sumando base en cada sesión.',
    }
  }
  if (lead === 'glutes' || lead === 'quads' || lead === 'hamstrings' || lead === 'calves' || lead === 'adductors') {
    return {
      title: 'Arquitecto de Piernas',
      desc: 'Nunca salteás día de pierna, respeto total.',
    }
  }
  if (lead === 'chest' || lead === 'frontDelts' || lead === 'sideDelts') {
    return {
      title: 'Especialista en Empuje',
      desc: 'Pecho, hombros y tríceps en modo locomotora.',
    }
  }
  if (lead === 'lats' || lead === 'upperBack' || lead === 'lowerBack' || lead === 'rearDelts') {
    return {
      title: 'Espalda de Acero',
      desc: 'Tracción pura: remos, dorsales y postura firme.',
    }
  }
  if (lead === 'biceps' || lead === 'triceps' || lead === 'forearms') {
    return {
      title: 'Modo Brazos',
      desc: 'Las mangas ya empiezan a pedir pista.',
    }
  }
  return {
    title: 'Core Blindado',
    desc: 'Estabilidad y control desde el centro.',
  }
}

function computeVibe(params: {
  goalMet: boolean
  prCount: number
  dailyStreak: number
  improvedWeightCount: number
  volumeDeltaPct: number | null
  activeDays: number
}): { title: string; subtitle: string } {
  if (params.goalMet && params.prCount >= 2) {
    return {
      title: 'Modo Bestia',
      subtitle: 'Meta cumplida y varios récords personales nuevos.',
    }
  }
  if (params.goalMet && params.dailyStreak >= 4) {
    return {
      title: 'Imparable',
      subtitle: 'Cumpliste el objetivo con una racha encendida.',
    }
  }
  if (params.improvedWeightCount >= 2) {
    return {
      title: 'Fuerza en Alza',
      subtitle: 'Subiste cargas en varios ejercicios esta semana.',
    }
  }
  if (params.volumeDeltaPct !== null && params.volumeDeltaPct >= 10) {
    return {
      title: 'Máquina de Volumen',
      subtitle: 'Metiste mucho más trabajo que la semana anterior.',
    }
  }
  if (params.goalMet) {
    return {
      title: 'Objetivo Cumplido',
      subtitle: 'Cerraste la semana cumpliendo tu meta al 100%.',
    }
  }
  if (params.activeDays >= 3) {
    return {
      title: 'Constancia de Acero',
      subtitle: 'Sólida semana sumando días y volumen.',
    }
  }
  return {
    title: 'Arranque Firme',
    subtitle: 'Cada sesión suma base para la próxima semana.',
  }
}

interface RawExerciseAgg {
  setsCount: number
  sessionsCount: number
  bestWeightKg: number
  totalReps: number
  bestReps: number
  volumeKg: number
}

function aggregateExerciseWindow(
  workouts: Workout[],
): Map<string, RawExerciseAgg> {
  const map = new Map<string, RawExerciseAgg>()
  for (const w of workouts) {
    const seenInWorkout = new Set<string>()
    for (const pex of w.exercises) {
      if (!pex.exerciseId) continue
      const doneSets = pex.sets.filter((s) => s.isCompleted)
      if (doneSets.length === 0) continue

      let agg = map.get(pex.exerciseId)
      if (!agg) {
        agg = {
          setsCount: 0,
          sessionsCount: 0,
          bestWeightKg: 0,
          totalReps: 0,
          bestReps: 0,
          volumeKg: 0,
        }
        map.set(pex.exerciseId, agg)
      }
      if (!seenInWorkout.has(pex.exerciseId)) {
        agg.sessionsCount += 1
        seenInWorkout.add(pex.exerciseId)
      }
      for (const s of doneSets) {
        agg.setsCount += 1
        agg.totalReps += s.reps
        agg.volumeKg += s.weightKg * s.reps
        if (s.weightKg > agg.bestWeightKg) agg.bestWeightKg = s.weightKg
        if (s.reps > agg.bestReps) agg.bestReps = s.reps
      }
    }
  }
  return map
}

function summarizeWindowTotals(workouts: Workout[]) {
  let durationMs = 0
  let timedCount = 0
  let sets = 0
  let reps = 0
  let volumeKg = 0

  for (const w of workouts) {
    const dur = w.endedAt !== null ? Math.max(0, w.endedAt - w.startedAt) : 0
    if (dur > 0) {
      durationMs += dur
      timedCount += 1
    }
    for (const pex of w.exercises) {
      for (const s of pex.sets) {
        if (!s.isCompleted) continue
        sets += 1
        reps += s.reps
        volumeKg += s.weightKg * s.reps
      }
    }
  }
  return { durationMs, timedCount, sets, reps, volumeKg }
}

/**
 * Computes the complete Spotify-Wrapped-style weekly recap for the week starting at `weekStart`.
 */
export function computeWeeklyWrapped(
  workouts: Workout[],
  exercises: Exercise[],
  weeklyGoals: WeeklyGoal[],
  weekStartsOnMonday: boolean,
  weekStart: number,
  now: number = Date.now(),
): WeeklyWrappedData {
  const counted = countedWorkouts(workouts)
  const weekEnd = addDays(weekStart, 7)
  const prevWeekStart = addWeeks(weekStart, -1)
  const currentWeekStart = startOfWeek(now, weekStartsOnMonday)
  const isCurrentWeek = dayKey(weekStart) === dayKey(currentWeekStart)

  const exerciseById = new Map<string, Exercise>(exercises.map((e) => [e.id, e]))

  const weekWorkouts = counted.filter((w) => {
    const d = startOfDay(w.startedAt)
    return d >= weekStart && d < weekEnd
  })
  const prevWeekWorkouts = counted.filter((w) => {
    const d = startOfDay(w.startedAt)
    return d >= prevWeekStart && d < weekStart
  })
  const priorWorkouts = counted
    .filter((w) => startOfDay(w.startedAt) < weekStart)
    .sort((a, b) => b.startedAt - a.startedAt)

  const curTotals = summarizeWindowTotals(weekWorkouts)
  const prevTotals = summarizeWindowTotals(prevWeekWorkouts)

  // Active day pills (L M X J V S D or D L M X J V S)
  const trainedKeys = new Set<string>(weekWorkouts.map((w) => dayKey(w.startedAt)))
  const todayKey = dayKey(startOfDay(now))
  const dayLetters = weekStartsOnMonday
    ? ['L', 'M', 'X', 'J', 'V', 'S', 'D']
    : ['D', 'L', 'M', 'X', 'J', 'V', 'S']
  const dayPills: DayPillState[] = dayLetters.map((label, idx) => {
    const dk = dayKey(addDays(weekStart, idx))
    return {
      label,
      dateKey: dk,
      trained: trainedKeys.has(dk),
      isToday: dk === todayKey,
    }
  })

  const activeDays = trainedKeys.size
  const goalDays = goalForWeekStarting(weekStart, weeklyGoals, weekStartsOnMonday)
  const goalMet = activeDays >= goalDays
  const goalPct = goalDays > 0 ? Math.min(100, Math.round((activeDays / goalDays) * 100)) : 100

  // Per-exercise weight & reps percentage progress
  const curExMap = aggregateExerciseWindow(weekWorkouts)
  const prevWeekExMap = aggregateExerciseWindow(prevWeekWorkouts)

  const exerciseProgressList: ExerciseWeeklyProgress[] = []

  for (const [exId, cur] of curExMap.entries()) {
    const model = exerciseById.get(exId)
    const loadMeta = model ? LOAD_TYPE_META[model.loadType] : LOAD_TYPE_META.machine
    const usesWeight = loadMeta.usesWeight
    const isPerHand = loadMeta.isPerHand

    // Baseline: prefer previous week; fallback to most recent prior session of this exercise.
    let baseline: RawExerciseAgg | null = prevWeekExMap.get(exId) ?? null
    let baselineKind: 'prevWeek' | 'prevSession' | 'firstTime' = baseline
      ? 'prevWeek'
      : 'firstTime'

    if (!baseline) {
      for (const pw of priorWorkouts) {
        const match = pw.exercises.filter((pe) => pe.exerciseId === exId)
        const doneSets = match.flatMap((pe) => pe.sets.filter((s) => s.isCompleted))
        if (doneSets.length > 0) {
          baseline = {
            setsCount: doneSets.length,
            sessionsCount: 1,
            bestWeightKg: Math.max(...doneSets.map((s) => s.weightKg)),
            totalReps: doneSets.reduce((a, s) => a + s.reps, 0),
            bestReps: Math.max(...doneSets.map((s) => s.reps)),
            volumeKg: doneSets.reduce((a, s) => a + s.weightKg * s.reps, 0),
          }
          baselineKind = 'prevSession'
          break
        }
      }
    }

    // All-time PR check against all workouts strictly before weekStart.
    const priorAllSets = priorWorkouts.flatMap((pw) =>
      pw.exercises
        .filter((pe) => pe.exerciseId === exId)
        .flatMap((pe) =>
          pe.sets
            .filter((s) => s.isCompleted)
            .map((s) => ({ weightKg: s.weightKg, reps: s.reps })),
        ),
    )
    const priorAllTimeBest = bestSetOf(priorAllSets, usesWeight)
    const weekSets = weekWorkouts.flatMap((w) =>
      w.exercises
        .filter((pe) => pe.exerciseId === exId)
        .flatMap((pe) =>
          pe.sets
            .filter((s) => s.isCompleted)
            .map((s) => ({ weightKg: s.weightKg, reps: s.reps })),
        ),
    )
    const isPR =
      priorAllTimeBest !== null &&
      weekSets.some((s) => isRecordImprovement(s, priorAllTimeBest, usesWeight))

    const prevBestWeightKg = baseline && usesWeight ? baseline.bestWeightKg : null
    const weightDeltaPct =
      prevBestWeightKg !== null && prevBestWeightKg > 0
        ? pctChange(cur.bestWeightKg, prevBestWeightKg)
        : null

    // When comparing reps against a single prior session while trained multiple times this week,
    // compare per-session average reps so the % reflects real per-session rep growth.
    const effectivePrevReps =
      baseline === null
        ? null
        : baselineKind === 'prevSession' && cur.sessionsCount > 1
          ? baseline.totalReps * cur.sessionsCount
          : baseline.totalReps

    const repsDeltaPct =
      effectivePrevReps !== null ? pctChange(cur.totalReps, effectivePrevReps) : null

    const prevBestReps = baseline ? baseline.bestReps : null
    const bestRepsDeltaPct =
      prevBestReps !== null ? pctChange(cur.bestReps, prevBestReps) : null

    const prevVolumeKg = baseline && usesWeight ? baseline.volumeKg : null
    const volumeDeltaPct =
      prevVolumeKg !== null && prevVolumeKg > 0
        ? pctChange(cur.volumeKg, prevVolumeKg)
        : null

    exerciseProgressList.push({
      exerciseId: exId,
      name: model?.name ?? 'Ejercicio',
      usesWeight,
      isPerHand,
      sessionsCount: cur.sessionsCount,
      setsCount: cur.setsCount,
      bestWeightKg: cur.bestWeightKg,
      prevBestWeightKg,
      weightDeltaPct,
      totalReps: cur.totalReps,
      prevTotalReps: baseline?.totalReps ?? null,
      repsDeltaPct,
      bestReps: cur.bestReps,
      prevBestReps,
      bestRepsDeltaPct,
      volumeKg: cur.volumeKg,
      prevVolumeKg,
      volumeDeltaPct,
      isPR,
      baselineKind,
    })
  }

  // Sort: PRs & biggest positive weight/reps % progress first, then volume/reps.
  const primaryScore = (e: ExerciseWeeklyProgress): number => {
    const wScore = e.weightDeltaPct ?? -999
    const rScore = e.repsDeltaPct ?? -999
    return e.usesWeight && e.weightDeltaPct !== null ? wScore : rScore
  }

  exerciseProgressList.sort((a, b) => {
    if (a.isPR !== b.isPR) return a.isPR ? -1 : 1
    const sa = primaryScore(a)
    const sb = primaryScore(b)
    if (sb !== sa) return sb - sa
    return b.volumeKg - a.volumeKg || b.totalReps - a.totalReps
  })

  // Top gainer spotlight: biggest positive weight/reps % improvement, or highest-volume star if Week 1.
  const positiveGainers = exerciseProgressList.filter(
    (e) =>
      (e.weightDeltaPct !== null && e.weightDeltaPct > 0.4) ||
      (e.repsDeltaPct !== null && e.repsDeltaPct > 0.4),
  )
  const topGainer = positiveGainers[0] ?? exerciseProgressList[0] ?? null

  // Muscle focus shares across the week's completed sets
  const muscleWeights = new Map<Muscle, number>()
  let muscleTotal = 0
  for (const w of weekWorkouts) {
    for (const pex of w.exercises) {
      if (!pex.exerciseId) continue
      const ex = exerciseById.get(pex.exerciseId)
      if (!ex) continue
      const doneCount = pex.sets.filter((s) => s.isCompleted).length
      if (doneCount === 0) continue
      if (ex.primaryMuscle) {
        muscleWeights.set(ex.primaryMuscle, (muscleWeights.get(ex.primaryMuscle) ?? 0) + doneCount)
        muscleTotal += doneCount
      }
      for (const rawSecondary of ex.secondaryMuscles ?? []) {
        if (rawSecondary in MUSCLE_LABELS) {
          const m = rawSecondary as Muscle
          const share = doneCount * 0.35
          muscleWeights.set(m, (muscleWeights.get(m) ?? 0) + share)
          muscleTotal += share
        }
      }
    }
  }

  const topMuscles: MuscleShare[] = Array.from(muscleWeights.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([muscle, score]) => ({
      muscle,
      label: MUSCLE_LABELS[muscle] ?? muscle,
      pct: muscleTotal > 0 ? Math.max(1, Math.round((score / muscleTotal) * 100)) : 0,
    }))

  const prCount = exerciseProgressList.filter((e) => e.isPR).length
  const improvedWeightCount = exerciseProgressList.filter(
    (e) => e.weightDeltaPct !== null && e.weightDeltaPct > 0.4,
  ).length
  const improvedRepsCount = exerciseProgressList.filter(
    (e) => e.repsDeltaPct !== null && e.repsDeltaPct > 0.4,
  ).length

  const durationDeltaPct = pctChange(curTotals.durationMs, prevTotals.durationMs)
  const setsDeltaPct = pctChange(curTotals.sets, prevTotals.sets)
  const repsDeltaPct = pctChange(curTotals.reps, prevTotals.reps)
  const volumeDeltaPct = pctChange(curTotals.volumeKg, prevTotals.volumeKg)

  const dailyStreakCurrent = computeDailyStreak(workouts, isCurrentWeek ? now : addDays(weekEnd, -1)).current
  const vibe = computeVibe({
    goalMet,
    prCount,
    dailyStreak: dailyStreakCurrent,
    improvedWeightCount,
    volumeDeltaPct,
    activeDays,
  })
  const timeProfile = computeFavoriteTimeProfile(weekWorkouts)
  const archetype = computeMuscleArchetype(topMuscles)

  // Heaviest / most intense workout day of the week
  const weekdayFmt = new Intl.DateTimeFormat('es-AR', { weekday: 'long' })
  let heaviestDay: { name: string; dayLabel: string; volumeKg: number; sets: number } | null = null
  for (const w of weekWorkouts) {
    let wVol = 0
    let wSets = 0
    for (const pex of w.exercises) {
      for (const s of pex.sets) {
        if (!s.isCompleted) continue
        wSets += 1
        wVol += s.weightKg * s.reps
      }
    }
    if (
      !heaviestDay ||
      wVol > heaviestDay.volumeKg ||
      (wVol === heaviestDay.volumeKg && wSets > heaviestDay.sets)
    ) {
      const rawDay = weekdayFmt.format(new Date(w.startedAt))
      heaviestDay = {
        name: w.sessionName || 'Entrenamiento',
        dayLabel: rawDay.charAt(0).toUpperCase() + rawDay.slice(1),
        volumeKg: Math.round(wVol),
        sets: wSets,
      }
    }
  }

  // Exercise performed for the most reps / sets this week ("Tu obsesión")
  const mostTrainedCandidate = [...exerciseProgressList].sort(
    (a, b) => b.setsCount - a.setsCount || b.totalReps - a.totalReps,
  )[0]
  const mostTrainedExercise = mostTrainedCandidate
    ? {
        name: mostTrainedCandidate.name,
        sets: mostTrainedCandidate.setsCount,
        reps: mostTrainedCandidate.totalReps,
      }
    : null

  const totalMinutes = curTotals.durationMs / 60000
  const kgPerMinute =
    totalMinutes >= 1 && curTotals.volumeKg > 0 ? Math.round(curTotals.volumeKg / totalMinutes) : 0
  const minutesPerSet =
    totalMinutes >= 1 && curTotals.sets > 0
      ? Math.round((totalMinutes / curTotals.sets) * 10) / 10
      : null

  return {
    weekStart,
    weekKey: dayKey(weekStart),
    rangeLabel: formatWeekRange(weekStart),
    isCurrentWeek,
    sessionsCount: weekWorkouts.length,
    activeDays,
    goalDays,
    goalMet,
    goalPct,
    dayPills,
    totalDurationMs: curTotals.durationMs,
    prevDurationMs: prevTotals.durationMs,
    durationDeltaPct,
    avgSessionMs: curTotals.timedCount > 0 ? Math.round(curTotals.durationMs / curTotals.timedCount) : 0,
    totalSets: curTotals.sets,
    prevSets: prevTotals.sets,
    setsDeltaPct,
    totalReps: curTotals.reps,
    prevReps: prevTotals.reps,
    repsDeltaPct,
    totalVolumeKg: curTotals.volumeKg,
    prevVolumeKg: prevTotals.volumeKg,
    volumeDeltaPct,
    volumeComparison: buildVolumeComparison(curTotals.volumeKg),
    timeFunComparison: buildTimeFunComparison(curTotals.durationMs, weekWorkouts.length),
    kgPerMinute,
    minutesPerSet,
    avgStartTimeLabel: timeProfile.avgStartTimeLabel,
    dailyStreakCurrent,
    favoriteTimeTag: timeProfile.tag,
    favoriteTimeDesc: timeProfile.desc,
    muscleArchetype: archetype.title,
    muscleArchetypeDesc: archetype.desc,
    heaviestDay,
    mostTrainedExercise,
    vibeTitle: vibe.title,
    vibeSubtitle: vibe.subtitle,
    prCount,
    improvedWeightCount,
    improvedRepsCount,
    exercises: exerciseProgressList,
    topGainer,
    topMuscles,
  }
}

/** Lists up to 6 recent weeks that have at least one counted workout (newest first). */
export function availableWrappedWeeks(
  workouts: Workout[],
  weekStartsOnMonday: boolean,
  now: number = Date.now(),
): WrappedWeekOption[] {
  const counted = countedWorkouts(workouts)
  const thisWeek = startOfWeek(now, weekStartsOnMonday)
  const lastWeek = addWeeks(thisWeek, -1)
  const thisWeekKey = dayKey(thisWeek)
  const lastWeekKey = dayKey(lastWeek)

  const byWeek = new Map<string, { weekStart: number; count: number }>()
  for (const w of counted) {
    const ws = startOfWeek(w.startedAt, weekStartsOnMonday)
    const wk = dayKey(ws)
    const cur = byWeek.get(wk)
    if (cur) cur.count += 1
    else byWeek.set(wk, { weekStart: ws, count: 1 })
  }

  return Array.from(byWeek.entries())
    .sort((a, b) => b[1].weekStart - a[1].weekStart)
    .slice(0, 6)
    .map(([wk, entry]) => ({
      weekStart: entry.weekStart,
      weekKey: wk,
      label:
        wk === thisWeekKey
          ? 'Esta semana'
          : wk === lastWeekKey
            ? 'Semana pasada'
            : formatWeekRange(entry.weekStart),
      rangeLabel: formatWeekRange(entry.weekStart),
      sessionsCount: entry.count,
      isCurrentWeek: wk === thisWeekKey,
    }))
}

function readSeenSet(): Set<string> {
  if (typeof window === 'undefined' || !window.localStorage) return new Set()
  try {
    const raw = window.localStorage.getItem(SEEN_STORAGE_KEY)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set()
  } catch {
    return new Set()
  }
}

export function hasSeenWrappedEvent(seenId: string): boolean {
  return readSeenSet().has(seenId)
}

export function markWrappedEventSeen(seenId: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  try {
    const set = readSeenSet()
    set.add(seenId)
    // Keep only the last 16 entries so storage stays tiny.
    const arr = Array.from(set).slice(-16)
    window.localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(arr))
  } catch {
    // Ignore storage errors
  }
}

/**
 * Determines whether Hoy should spotlight the Weekly Wrapped Event banner:
 * 1. New-week drop: last week had >= 1 workout and hasn't been viewed yet.
 * 2. Goal-unlocked drop: user completed their weekly goal days this week and hasn't viewed it yet.
 * 3. End-of-week preview (last day of the week) if user trained >= 1 day this week and hasn't viewed it yet.
 */
export function getFeaturedWeeklyEvent(
  workouts: Workout[],
  weeklyGoals: WeeklyGoal[],
  weekStartsOnMonday: boolean,
  now: number = Date.now(),
): FeaturedWrappedEvent | null {
  const counted = countedWorkouts(workouts)
  if (counted.length === 0) return null

  const thisWeek = startOfWeek(now, weekStartsOnMonday)
  const lastWeek = addWeeks(thisWeek, -1)
  const thisWeekKey = dayKey(thisWeek)
  const lastWeekKey = dayKey(lastWeek)

  // Priority 1: Weekly goal met this week!
  const thisWeekDays = new Set(
    counted
      .filter((w) => {
        const d = startOfDay(w.startedAt)
        return d >= thisWeek && d < addDays(thisWeek, 7)
      })
      .map((w) => dayKey(w.startedAt)),
  ).size
  const goalDays = goalForWeekStarting(thisWeek, weeklyGoals, weekStartsOnMonday)

  if (thisWeekDays > 0 && thisWeekDays >= goalDays) {
    const seenId = `${thisWeekKey}:goal`
    if (!hasSeenWrappedEvent(seenId)) {
      return {
        seenId,
        weekStart: thisWeek,
        badge: 'Evento semanal',
        title: '¡Meta semanal cumplida!',
        subtitle: `Mirá tu resumen de ${formatWeekRange(thisWeek)}`,
      }
    }
    // User already saw/dismissed this week's Wrapped celebration — don't nag with last week's banner.
    return null
  }

  // Priority 2: Last week finished and has workouts — fresh weekly Wrapped drop (early in the new week)!
  const daysSinceWeekStart = Math.round((startOfDay(now) - thisWeek) / 86_400_000)
  const lastWeekCount = counted.filter((w) => {
    const d = startOfDay(w.startedAt)
    return d >= lastWeek && d < thisWeek
  }).length
  if (lastWeekCount > 0 && daysSinceWeekStart <= 3) {
    const seenId = `${lastWeekKey}:drop`
    if (!hasSeenWrappedEvent(seenId)) {
      return {
        seenId,
        weekStart: lastWeek,
        badge: 'Resumen semanal',
        title: 'Tu semana pasada está lista',
        subtitle: `${formatWeekRange(lastWeek)} · Progreso, pesos y récords`,
      }
    }
  }

  // Priority 3: Last day of the week (Sunday if Monday-start, Saturday if Sunday-start) with workouts.
  const isLastDayOfWeek = dayKey(startOfDay(now)) === dayKey(addDays(thisWeek, 6))
  if (isLastDayOfWeek && thisWeekDays > 0) {
    const seenId = `${thisWeekKey}:closing`
    if (!hasSeenWrappedEvent(seenId)) {
      return {
        seenId,
        weekStart: thisWeek,
        badge: 'Cierre de semana',
        title: 'Tu semana en Gym está lista',
        subtitle: `${formatWeekRange(thisWeek)} · Descubrí cuánto progresaste`,
      }
    }
  }

  return null
}
