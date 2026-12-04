import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { playDetentTick, unlockAudio } from '../../services/audioFeedback'
import { formatDuration, formatVolume, formatWeight } from '../../services/format'
import { hapticImpact, hapticSelection, hapticSuccess } from '../../services/haptics'
import {
  formatPctDelta,
  type ExerciseWeeklyProgress,
  type WeeklyWrappedData,
} from '../../services/weeklyWrapped'
import { shareWrappedPoster } from '../../services/wrappedShare'
import {
  IconFlame,
  IconPause,
  IconPlay,
  IconRefresh,
  IconShare,
  IconSparkles,
  IconTrophy,
  IconX,
} from '../../components/Icons'
import { PixelWaveOverlay } from '../../components/PixelWaveOverlay'

interface WeeklyWrappedModalProps {
  open: boolean
  data: WeeklyWrappedData | null
  onClose: () => void
}

const SLIDE_DURATIONS_MS = [5600, 6200, 6200, 6400, 12500, 7200, 0] // Slide 6 (finale) stays open!
const SLIDE_COUNT = SLIDE_DURATIONS_MS.length

const intFormatter = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 })

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  )
}

/** Smooth ease-out counter animation for Wrapped hero numbers (respects Reduce Motion). */
function useCountUp(target: number, active: boolean, durationMs = 760): number {
  const [val, setVal] = useState(0)
  const reduced = prefersReducedMotion()

  useEffect(() => {
    if (!active || reduced) return
    const start = performance.now()
    let rafId = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs)
      const eased = 1 - Math.pow(1 - t, 3)
      setVal(target * eased)
      if (t < 1) rafId = window.requestAnimationFrame(tick)
    }
    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [target, active, reduced, durationMs])

  if (reduced) return target
  return active ? val : 0
}

function deltaTone(pct: number | null): 'up' | 'down' | 'flat' | 'new' {
  if (pct === null || !Number.isFinite(pct)) return 'new'
  if (pct > 0.4) return 'up'
  if (pct < -0.4) return 'down'
  return 'flat'
}

/**
 * Full-screen Spotify-Wrapped-style interactive weekly story experience.
 * Tap left/right or swipe to navigate, hold to pause, inspect per-exercise weight & reps %,
 * enjoy personalized playful stats, and share a 1080×1920 Obsidian Glass PNG poster.
 */
export const WeeklyWrappedModal: React.FC<WeeklyWrappedModalProps> = ({
  open,
  data,
  onClose,
}) => {
  if (!open || !data) return null
  return createPortal(
    <WeeklyWrappedStory key={data.weekKey} data={data} onClose={onClose} />,
    document.body,
  )
}

const WeeklyWrappedStory: React.FC<{ data: WeeklyWrappedData; onClose: () => void }> = ({
  data,
  onClose,
}) => {
  const [slide, setSlide] = useState(0)
  const [paused, setPaused] = useState(false)
  const [holdPaused, setHoldPaused] = useState(false)
  const [progress, setProgress] = useState(0)
  const [exFilter, setExFilter] = useState<'all' | 'up'>('all')
  const [shareToast, setShareToast] = useState<string | null>(null)
  const [sharing, setSharing] = useState(false)
  const [waveKey, setWaveKey] = useState(0)

  const swipeStartRef = useRef<{ x: number; y: number; t: number } | null>(null)
  const holdTimerRef = useRef<number | null>(null)
  const elapsedRef = useRef(0)

  const isPaused = paused || holdPaused
  const slideDuration = SLIDE_DURATIONS_MS[slide]
  const effectiveProgress = slideDuration <= 0 ? 1 : progress

  const goToSlide = useCallback((next: number) => {
    const clamped = Math.max(0, Math.min(SLIDE_COUNT - 1, next))
    elapsedRef.current = 0
    setProgress(0)
    setSlide(clamped)
    if (clamped === 3 || clamped === 6) {
      setWaveKey((k) => k + 1)
      hapticImpact()
    } else {
      hapticSelection()
      unlockAudio()
      playDetentTick(1.08 + clamped * 0.04)
    }
  }, [])

  const handleNext = useCallback(() => {
    if (slide < SLIDE_COUNT - 1) goToSlide(slide + 1)
  }, [slide, goToSlide])

  const handlePrev = useCallback(() => {
    if (slide > 0) goToSlide(slide - 1)
    else {
      elapsedRef.current = 0
      setProgress(0)
    }
  }, [slide, goToSlide])

  // Auto-advance timer using rAF for butter-smooth progress bar fill
  useEffect(() => {
    if (slideDuration <= 0 || isPaused) return

    let last = performance.now()
    let rafId = 0
    const step = (now: number) => {
      const dt = Math.min(80, now - last)
      last = now
      elapsedRef.current += dt
      const pct = Math.min(1, elapsedRef.current / slideDuration)
      setProgress(pct)
      if (pct >= 1) {
        if (slide < SLIDE_COUNT - 1) {
          goToSlide(slide + 1)
        }
        return
      }
      rafId = window.requestAnimationFrame(step)
    }
    rafId = window.requestAnimationFrame(step)
    return () => window.cancelAnimationFrame(rafId)
  }, [slide, slideDuration, isPaused, goToSlide])

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight') handleNext()
      else if (e.key === 'ArrowLeft') handlePrev()
      else if (e.key === ' ') {
        e.preventDefault()
        setPaused((p) => !p)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, handleNext, handlePrev])

  // Animated counters for active slide
  const animDurationMins = Math.round(
    useCountUp(Math.round(data.totalDurationMs / 60000), slide === 1, 820),
  )
  const animReps = Math.round(useCountUp(data.totalReps, slide === 2, 860))
  const animVol = Math.round(useCountUp(data.totalVolumeKg, slide === 2, 920))
  const animGoalPct = Math.round(useCountUp(data.goalPct, slide === 1, 820))

  const topGainer = data.topGainer
  const topGainerHeroPct = useMemo(() => {
    if (!topGainer) return null
    if (topGainer.usesWeight && topGainer.weightDeltaPct !== null) return topGainer.weightDeltaPct
    return topGainer.repsDeltaPct
  }, [topGainer])

  const improvedExercises = useMemo(
    () =>
      data.exercises.filter(
        (ex) =>
          ex.isPR ||
          (ex.weightDeltaPct !== null && ex.weightDeltaPct > 0.4) ||
          (ex.repsDeltaPct !== null && ex.repsDeltaPct > 0.4),
      ),
    [data.exercises],
  )

  const visibleExercises: ExerciseWeeklyProgress[] =
    exFilter === 'up' && improvedExercises.length > 0 ? improvedExercises : data.exercises

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null
    if (target?.closest('button, [data-wrapped-interactive="true"]')) return
    swipeStartRef.current = { x: e.clientX, y: e.clientY, t: performance.now() }
    if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current)
    holdTimerRef.current = window.setTimeout(() => {
      setHoldPaused(true)
    }, 210)
  }

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }
    const wasHold = holdPaused
    setHoldPaused(false)

    const start = swipeStartRef.current
    swipeStartRef.current = null
    if (!start) return

    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    const dt = performance.now() - start.t

    // Horizontal swipe navigation
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      if (dx < 0) handleNext()
      else handlePrev()
      return
    }

    // Ignore vertical scrolls or long press-and-hold pauses
    if (wasHold || dt > 260 || Math.abs(dy) > 14) return

    // Tap left 32% -> prev, right 68% -> next (classic Stories ergonomics)
    const rect = e.currentTarget.getBoundingClientRect()
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width)
    if (relX < 0.32) handlePrev()
    else handleNext()
  }

  const handleShare = async () => {
    if (sharing) return
    setSharing(true)
    hapticSuccess()
    try {
      const outcome = await shareWrappedPoster(data)
      if (outcome === 'shared') {
        setShareToast('¡Resumen compartido!')
      } else if (outcome === 'downloaded') {
        setShareToast('Imagen guardada en tus descargas')
      }
    } finally {
      setSharing(false)
      window.setTimeout(() => setShareToast(null), 2400)
    }
  }

  const formatMinutesHero = (mins: number): string => {
    const h = Math.floor(mins / 60)
    const m = mins % 60
    if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`
    return `${m} min`
  }

  // Ring geometry for Slide 1 (Hours & Consistency)
  const ringR = 54
  const ringC = 2 * Math.PI * ringR
  const ringDashOffset = ringC * (1 - animGoalPct / 100)

  return (
    <div
      className={`wrapped-modal wrapped-modal--s${slide}`}
      role="dialog"
      aria-modal="true"
      aria-label={`Resumen semanal ${data.rangeLabel}`}
      onPointerDown={handleStagePointerDown}
      onPointerUp={handleStagePointerUp}
      onPointerCancel={() => {
        if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current)
        setHoldPaused(false)
        swipeStartRef.current = null
      }}
    >
      {/* Dynamic Per-Slide Living Ambient Backdrop */}
      <div className="wrapped-backdrop" aria-hidden="true">
        <div className="wrapped-orb wrapped-orb--a" />
        <div className="wrapped-orb wrapped-orb--b" />
        <div className="wrapped-motes">
          <span className="wrapped-mote wrapped-mote--1" />
          <span className="wrapped-mote wrapped-mote--2" />
          <span className="wrapped-mote wrapped-mote--3" />
          <span className="wrapped-mote wrapped-mote--4" />
          <span className="wrapped-mote wrapped-mote--5" />
        </div>
      </div>

      {/* Celebratory Pixel Wave on PR Spotlight (Slide 3) & Finale (Slide 6) */}
      <PixelWaveOverlay
        triggerKey={waveKey}
        durationMs={780}
        pixelSize={11}
        direction="from-origin"
        origin={{ x: 0.5, y: 0.84 }}
        variant="celebrate"
      />

      {/* Top Segmented Story Progress Bars + Controls */}
      <div className="wrapped-top">
        <div className="wrapped-bars" aria-hidden="true">
          {SLIDE_DURATIONS_MS.map((_, idx) => {
            const fill = idx < slide ? 1 : idx === slide ? effectiveProgress : 0
            return (
              <div key={idx} className="wrapped-bar">
                <div
                  className="wrapped-bar__fill"
                  style={{ transform: `scaleX(${fill})` }}
                />
              </div>
            )
          })}
        </div>

        <div className="wrapped-header">
          <div className="wrapped-header__meta">
            <span className="wrapped-header__kicker">
              <IconSparkles size={13} />
              Tu semana en Gym
            </span>
            <span className="wrapped-header__range">{data.rangeLabel}</span>
          </div>

          <div className="wrapped-header__actions">
            {slideDuration > 0 && (
              <button
                type="button"
                className="wrapped-icon-btn"
                aria-label={paused ? 'Reanudar resumen' : 'Pausar resumen'}
                onClick={(e) => {
                  e.stopPropagation()
                  hapticSelection()
                  setPaused((p) => !p)
                }}
              >
                {paused ? <IconPlay size={15} /> : <IconPause size={15} />}
              </button>
            )}
            <button
              type="button"
              className="wrapped-icon-btn"
              aria-label="Cerrar resumen semanal"
              onClick={(e) => {
                e.stopPropagation()
                hapticSelection()
                onClose()
              }}
            >
              <IconX size={18} />
            </button>
          </div>
        </div>
      </div>

      {/* Active Story Slide Body */}
      <div key={slide} className="wrapped-stage">
        {/* SLIDE 0 · INTRO */}
        {slide === 0 && (
          <div className="wrapped-slide wrapped-slide--center">
            <div className="wrapped-intro-badge">
              <IconFlame size={15} />
              <span>{data.favoriteTimeTag}</span>
            </div>

            <h1 className="wrapped-hero-title">{data.vibeTitle}</h1>
            <p className="wrapped-hero-sub">{data.vibeSubtitle}</p>

            <div className="wrapped-days-strip" aria-label="Días entrenados esta semana">
              {data.dayPills.map((d, i) => (
                <div
                  key={d.dateKey}
                  className={`wrapped-day-pill ${d.trained ? 'wrapped-day-pill--on' : ''} ${
                    d.isToday ? 'wrapped-day-pill--today' : ''
                  }`}
                  style={{ '--stagger': `${i * 55}ms` } as React.CSSProperties}
                >
                  <span>{d.label}</span>
                </div>
              ))}
            </div>

            <div className="wrapped-caption-pill tabular">
              {data.activeDays} {data.activeDays === 1 ? 'día entrenado' : 'días entrenados'} ·{' '}
              {data.sessionsCount} {data.sessionsCount === 1 ? 'sesión' : 'sesiones'}
            </div>
          </div>
        )}

        {/* SLIDE 1 · HORAS DE GYM & CONSTANCIA */}
        {slide === 1 && (
          <div className="wrapped-slide wrapped-slide--center">
            <span className="wrapped-eyebrow">HORAS DE GYM Y CONSTANCIA</span>

            <div className="wrapped-ring-wrap">
              <svg className="wrapped-ring-svg" viewBox="0 0 132 132" aria-hidden="true">
                <circle className="wrapped-ring-bg" cx="66" cy="66" r={ringR} />
                <circle
                  className="wrapped-ring-fg"
                  cx="66"
                  cy="66"
                  r={ringR}
                  strokeDasharray={ringC}
                  strokeDashoffset={ringDashOffset}
                />
              </svg>
              <div className="wrapped-ring-center">
                <span className="wrapped-ring-pct rounded-num">{animGoalPct}%</span>
                <span className="wrapped-ring-label">
                  {data.activeDays} de {data.goalDays} días
                </span>
              </div>
            </div>

            <div className="wrapped-big-num rounded-num">
              {data.totalDurationMs > 0
                ? formatMinutesHero(animDurationMins)
                : `${data.sessionsCount} ${data.sessionsCount === 1 ? 'sesión' : 'sesiones'}`}
            </div>

            <div className="wrapped-delta-row">
              {data.durationDeltaPct !== null ? (
                <span className={`wrapped-delta wrapped-delta--${deltaTone(data.durationDeltaPct)}`}>
                  {formatPctDelta(data.durationDeltaPct)} en tiempo vs sem. pasada
                </span>
              ) : (
                <span className="wrapped-delta wrapped-delta--new">
                  {data.avgSessionMs > 0
                    ? `Promedio ${formatDuration(data.avgSessionMs)} por sesión`
                    : 'Primera semana de referencia'}
                </span>
              )}
            </div>

            <div className="wrapped-fun-callout">
              <span>{data.timeFunComparison}</span>
            </div>
          </div>
        )}

        {/* SLIDE 2 · REPETICIONES & VOLUMEN */}
        {slide === 2 && (
          <div className="wrapped-slide wrapped-slide--center">
            <span className="wrapped-eyebrow">REPETICIONES Y VOLUMEN</span>

            <div className="wrapped-big-num wrapped-big-num--xl rounded-num">
              {intFormatter.format(animReps)}
            </div>
            <div className="wrapped-big-unit">repeticiones completadas</div>

            <div className="wrapped-delta-row">
              {data.repsDeltaPct !== null ? (
                <span className={`wrapped-delta wrapped-delta--${deltaTone(data.repsDeltaPct)}`}>
                  {formatPctDelta(data.repsDeltaPct)} reps vs semana pasada
                </span>
              ) : (
                <span className="wrapped-delta wrapped-delta--new">
                  {data.totalSets} {data.totalSets === 1 ? 'serie total' : 'series totales'}
                </span>
              )}
            </div>

            {data.totalVolumeKg > 0 && (
              <div className="wrapped-volume-card">
                <div className="wrapped-volume-card__top">
                  <span className="wrapped-volume-card__label">VOLUMEN LEVANTADO</span>
                  {data.volumeDeltaPct !== null && (
                    <span
                      className={`wrapped-delta wrapped-delta--sm wrapped-delta--${deltaTone(data.volumeDeltaPct)}`}
                    >
                      {formatPctDelta(data.volumeDeltaPct)}
                    </span>
                  )}
                </div>
                <div className="wrapped-volume-card__val rounded-num">
                  {formatVolume(animVol)}
                </div>
                <div className="wrapped-volume-card__fun">{data.volumeComparison}</div>
              </div>
            )}
          </div>
        )}

        {/* SLIDE 3 · ESTRELLA DE LA SEMANA & RÉCORDS */}
        {slide === 3 && (
          <div className="wrapped-slide wrapped-slide--center">
            <span className="wrapped-eyebrow">
              {topGainerHeroPct !== null && topGainerHeroPct > 0.4
                ? 'TU MAYOR SUBIDA'
                : 'EJERCICIO ESTRELLA'}
            </span>

            {topGainer ? (
              <>
                <div className="wrapped-star-icon">
                  <IconTrophy size={36} />
                </div>

                <h2 className="wrapped-star-name">{topGainer.name}</h2>

                {topGainerHeroPct !== null && topGainerHeroPct > 0.4 ? (
                  <>
                    <div className="wrapped-big-num wrapped-big-num--accent rounded-num">
                      {formatPctDelta(topGainerHeroPct)}
                    </div>
                    <div className="wrapped-big-unit">
                      {topGainer.usesWeight && topGainer.weightDeltaPct !== null
                        ? `en peso (${formatWeight(topGainer.prevBestWeightKg ?? 0)} → ${formatWeight(topGainer.bestWeightKg)} kg${topGainer.isPerHand ? ' c/u' : ''})`
                        : `en repeticiones (${topGainer.totalReps} reps)`}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="wrapped-big-num wrapped-big-num--accent rounded-num">
                      {topGainer.usesWeight
                        ? `${formatWeight(topGainer.bestWeightKg)} kg`
                        : `${topGainer.bestReps} reps`}
                    </div>
                    <div className="wrapped-big-unit">
                      {topGainer.setsCount} {topGainer.setsCount === 1 ? 'serie' : 'series'} ·{' '}
                      {topGainer.totalReps} reps totales
                    </div>
                  </>
                )}

                <div className="wrapped-star-pills">
                  {data.prCount > 0 && (
                    <span className="wrapped-delta wrapped-delta--up">
                      {data.prCount === 1
                        ? '1 récord personal nuevo'
                        : `${data.prCount} récords personales nuevos`}
                    </span>
                  )}
                  {data.improvedWeightCount > 0 && (
                    <span className="wrapped-delta wrapped-delta--new">
                      Subiste peso en {data.improvedWeightCount}{' '}
                      {data.improvedWeightCount === 1 ? 'ejercicio' : 'ejercicios'}
                    </span>
                  )}
                  {data.prCount === 0 && data.improvedWeightCount === 0 && (
                    <span className="wrapped-delta wrapped-delta--new">
                      Marca base lista para romper la semana que viene
                    </span>
                  )}
                </div>
              </>
            ) : (
              <p className="wrapped-hero-sub">Registrá ejercicios para ver tu progreso acá.</p>
            )}
          </div>
        )}

        {/* SLIDE 4 · PROGRESO POR EJERCICIO (% PESO Y % REPS) */}
        {slide === 4 && (
          <div className="wrapped-slide wrapped-slide--list">
            <div className="wrapped-list-head">
              <div>
                <span className="wrapped-eyebrow">PROGRESO EN PORCENTAJE</span>
                <h2 className="wrapped-list-title">Cada ejercicio de tu semana</h2>
              </div>

              {improvedExercises.length > 0 && improvedExercises.length < data.exercises.length && (
                <div className="wrapped-filter-row" data-wrapped-interactive="true">
                  <button
                    type="button"
                    className={`wrapped-filter-chip ${exFilter === 'all' ? 'wrapped-filter-chip--on' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      hapticSelection()
                      setExFilter('all')
                    }}
                  >
                    Todos ({data.exercises.length})
                  </button>
                  <button
                    type="button"
                    className={`wrapped-filter-chip ${exFilter === 'up' ? 'wrapped-filter-chip--on' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      hapticSelection()
                      setExFilter('up')
                    }}
                  >
                    Subieron ({improvedExercises.length})
                  </button>
                </div>
              )}
            </div>

            <div
              className="wrapped-ex-list"
              onScroll={() => setPaused(true)}
            >
              {visibleExercises.map((ex, idx) => {
                const wTone = deltaTone(ex.weightDeltaPct)
                const rTone = deltaTone(ex.repsDeltaPct)
                // Visual meter fill representing weight/reps progress
                const barPct =
                  ex.usesWeight && ex.weightDeltaPct !== null
                    ? Math.max(18, Math.min(100, 56 + ex.weightDeltaPct * 2.2))
                    : ex.repsDeltaPct !== null
                      ? Math.max(18, Math.min(100, 56 + ex.repsDeltaPct * 1.6))
                      : 62
                return (
                  <div
                    key={ex.exerciseId}
                    className="wrapped-ex-row"
                    style={{ '--stagger': `${Math.min(idx, 8) * 45}ms` } as React.CSSProperties}
                  >
                    <div className="wrapped-ex-row__top">
                      <span className="wrapped-ex-row__name">
                        {ex.name}
                        {ex.isPR && (
                          <span className="wrapped-ex-row__pr" aria-label="Récord personal">
                            <IconTrophy size={13} />
                          </span>
                        )}
                      </span>
                      <span className="wrapped-ex-row__sets tabular">
                        {ex.setsCount} {ex.setsCount === 1 ? 'serie' : 'series'}
                      </span>
                    </div>

                    <div className="wrapped-ex-row__metrics">
                      {ex.usesWeight && (
                        <div className="wrapped-ex-metric">
                          <span className="wrapped-ex-metric__val tabular">
                            {formatWeight(ex.bestWeightKg)} kg{ex.isPerHand ? ' c/u' : ''}
                          </span>
                          <span className={`wrapped-delta wrapped-delta--xs wrapped-delta--${wTone}`}>
                            {ex.weightDeltaPct !== null
                              ? `${formatPctDelta(ex.weightDeltaPct)} peso`
                              : 'Base'}
                          </span>
                        </div>
                      )}

                      <div className="wrapped-ex-metric">
                        <span className="wrapped-ex-metric__val tabular">
                          {ex.totalReps} reps
                        </span>
                        <span className={`wrapped-delta wrapped-delta--xs wrapped-delta--${rTone}`}>
                          {ex.repsDeltaPct !== null
                            ? `${formatPctDelta(ex.repsDeltaPct)} reps`
                            : 'Base'}
                        </span>
                      </div>
                    </div>

                    <div className="wrapped-ex-bar" aria-hidden="true">
                      <div
                        className={`wrapped-ex-bar__fill wrapped-ex-bar__fill--${
                          ex.usesWeight ? wTone : rTone
                        }`}
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* SLIDE 5 · TU LADO B (DATOS DIVERTIDOS & FOCO MUSCULAR) */}
        {slide === 5 && (
          <div className="wrapped-slide wrapped-slide--bento">
            <span className="wrapped-eyebrow">TU LADO B DE LA SEMANA</span>
            <h2 className="wrapped-bento-title">{data.muscleArchetype}</h2>
            <p className="wrapped-bento-sub">{data.muscleArchetypeDesc}</p>

            {data.topMuscles.length > 0 && (
              <div className="wrapped-muscles-card">
                {data.topMuscles.slice(0, 3).map((m, i) => {
                  const maxPct = Math.max(1, data.topMuscles[0]?.pct ?? 1)
                  const barW = Math.max(24, Math.min(96, Math.round((m.pct / maxPct) * 92)))
                  return (
                    <div key={m.muscle} className="wrapped-muscle-row">
                      <div className="wrapped-muscle-row__head">
                        <span>{m.label}</span>
                        <span className="tabular">{m.pct}%</span>
                      </div>
                      <div className="wrapped-muscle-track">
                        <div
                          className="wrapped-muscle-fill"
                          style={
                            {
                              width: `${barW}%`,
                              '--stagger': `${i * 90}ms`,
                            } as React.CSSProperties
                          }
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            <div className="wrapped-bento-grid">
              <div className="wrapped-bento-tile">
                <span className="wrapped-bento-tile__kicker">HORARIO OFICIAL</span>
                <span className="wrapped-bento-tile__val">{data.favoriteTimeTag}</span>
                <span className="wrapped-bento-tile__sub">
                  {data.avgStartTimeLabel ? `Promedio ~${data.avgStartTimeLabel}` : data.favoriteTimeDesc}
                </span>
              </div>

              {data.heaviestDay && (
                <div className="wrapped-bento-tile">
                  <span className="wrapped-bento-tile__kicker">DÍA MÁS PICANTE</span>
                  <span className="wrapped-bento-tile__val">{data.heaviestDay.dayLabel}</span>
                  <span className="wrapped-bento-tile__sub tabular">
                    {data.heaviestDay.volumeKg > 0
                      ? formatVolume(data.heaviestDay.volumeKg)
                      : `${data.heaviestDay.sets} series`}
                  </span>
                </div>
              )}

              {data.mostTrainedExercise && (
                <div className="wrapped-bento-tile">
                  <span className="wrapped-bento-tile__kicker">TU OBSESIÓN</span>
                  <span className="wrapped-bento-tile__val">{data.mostTrainedExercise.name}</span>
                  <span className="wrapped-bento-tile__sub tabular">
                    {data.mostTrainedExercise.sets} series · {data.mostTrainedExercise.reps} reps
                  </span>
                </div>
              )}

              <div className="wrapped-bento-tile">
                <span className="wrapped-bento-tile__kicker">RITMO DE CARGA</span>
                <span className="wrapped-bento-tile__val tabular">
                  {data.kgPerMinute > 0
                    ? `${intFormatter.format(data.kgPerMinute)} kg/min`
                    : `${data.dailyStreakCurrent} ${data.dailyStreakCurrent === 1 ? 'día' : 'días'}`}
                </span>
                <span className="wrapped-bento-tile__sub">
                  {data.minutesPerSet
                    ? `1 serie cada ${String(data.minutesPerSet).replace('.', ',')} min`
                    : 'Racha diaria activa'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* SLIDE 6 · TARJETA FINAL COMPARTIBLE */}
        {slide === 6 && (
          <div className="wrapped-slide wrapped-slide--finale">
            <div className="wrapped-poster-card">
              <div className="wrapped-poster-card__top">
                <span className="wrapped-poster-badge">GYM · {data.rangeLabel.toUpperCase()}</span>
                <h2 className="wrapped-poster-title">{data.vibeTitle}</h2>
                <span className="wrapped-poster-sub">
                  {data.muscleArchetype} · {data.favoriteTimeTag}
                </span>
              </div>

              <div className="wrapped-poster-stats">
                <div className="wrapped-poster-stat">
                  <span className="wrapped-poster-stat__val rounded-num">
                    {data.totalDurationMs > 0
                      ? formatDuration(data.totalDurationMs)
                      : `${data.activeDays} días`}
                  </span>
                  <span className="wrapped-poster-stat__label">Tiempo</span>
                </div>
                <div className="wrapped-poster-stat">
                  <span className="wrapped-poster-stat__val rounded-num">
                    {intFormatter.format(data.totalReps)}
                  </span>
                  <span className="wrapped-poster-stat__label">Reps</span>
                </div>
                <div className="wrapped-poster-stat">
                  <span className="wrapped-poster-stat__val rounded-num">
                    {formatVolume(data.totalVolumeKg)}
                  </span>
                  <span className="wrapped-poster-stat__label">Volumen</span>
                </div>
                <div className="wrapped-poster-stat">
                  <span className="wrapped-poster-stat__val rounded-num">
                    {data.dailyStreakCurrent} {data.dailyStreakCurrent === 1 ? 'día' : 'días'}
                  </span>
                  <span className="wrapped-poster-stat__label">Racha</span>
                </div>
              </div>

              {topGainer && (
                <div className="wrapped-poster-highlight">
                  <span className="wrapped-poster-highlight__kicker">DESTACADO</span>
                  <div className="wrapped-poster-highlight__row">
                    <span>{topGainer.name}</span>
                    <span className="wrapped-delta wrapped-delta--xs wrapped-delta--up">
                      {topGainerHeroPct !== null && topGainerHeroPct > 0.4
                        ? formatPctDelta(topGainerHeroPct)
                        : topGainer.usesWeight
                          ? `${formatWeight(topGainer.bestWeightKg)} kg`
                          : `${topGainer.totalReps} reps`}
                    </span>
                  </div>
                </div>
              )}

              <div className="wrapped-poster-fun">{data.volumeComparison}</div>
            </div>

            {shareToast && (
              <div className="wrapped-toast" role="status">
                {shareToast}
              </div>
            )}

            <div className="wrapped-finale-actions" data-wrapped-interactive="true">
              <button
                type="button"
                className="btn-primary btn-primary--solid"
                disabled={sharing}
                onClick={(e) => {
                  e.stopPropagation()
                  void handleShare()
                }}
              >
                <IconShare size={18} />
                <span>{sharing ? 'Preparando imagen…' : 'Compartir resumen'}</span>
              </button>

              <div className="wrapped-finale-secondary">
                <button
                  type="button"
                  className="wrapped-secondary-btn"
                  onClick={(e) => {
                    e.stopPropagation()
                    goToSlide(0)
                  }}
                >
                  <IconRefresh size={15} />
                  <span>Repetir</span>
                </button>
                <button
                  type="button"
                  className="wrapped-secondary-btn"
                  onClick={(e) => {
                    e.stopPropagation()
                    hapticSelection()
                    onClose()
                  }}
                >
                  <span>Listo</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Subtle Bottom Hint on non-final slides */}
      {slide < SLIDE_COUNT - 1 && (
        <div className="wrapped-bottom-hint" aria-hidden="true">
          {isPaused
            ? 'Pausado · Tocá para seguir'
            : slide === 4
              ? 'Deslizá la lista · Tocá para seguir'
              : 'Tocá o deslizá para avanzar'}
        </div>
      )}
    </div>
  )
}
