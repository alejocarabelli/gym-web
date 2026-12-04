import React, { useEffect, useMemo, useRef, useState } from 'react'
import { activeDaysInWeekOf, buildWeeksFromStart, setsPerDay } from '../../services/activity'
import { isSameDay, startOfWeek } from '../../services/calendar'
import { formatDuration, formatElapsed, formatVolume } from '../../services/format'
import { suggestNextSession } from '../../services/nextSession'
import { orderedPlannedExercises, orderedSessions } from '../../services/routineService'
import { goalForWeekStarting } from '../../services/weeklyGoals'
import {
  cancelWorkout,
  completedSetsOfWorkout,
  finishWorkout,
  getActiveWorkout,
  pendingSetsOfWorkout,
  startEmptyWorkout,
  startSessionWorkout,
} from '../../services/workoutService'
import { makeWorkoutSummary } from '../../services/workoutSummary'
import { computeDailyStreak } from '../../services/streak'
import {
  computeWeeklyWrapped,
  getFeaturedWeeklyEvent,
  markWrappedEventSeen,
} from '../../services/weeklyWrapped'
import { hapticImpact, hapticSelection } from '../../services/haptics'
import { useApp } from '../../store/AppContext'
import { ActivityGrid } from '../../components/ActivityGrid'
import {
  IconCheck,
  IconCheckCircleFill,
  IconChevronRight,
  IconEllipsis,
  IconFlame,
  IconPlus,
  IconRoutines,
  IconSparkles,
  IconStopwatch,
  IconX,
} from '../../components/Icons'
import { InstallBanner } from '../../components/InstallBanner'
import { PixelWaveOverlay, type PixelWaveOrigin } from '../../components/PixelWaveOverlay'
import { SessionDock } from '../../components/SessionDock'
import { ActionSheet } from '../../components/Sheet'
import { WeeklyWrappedModal } from '../wrapped/WeeklyWrappedModal'

/**
 * Pestaña Hoy (RF-09, RF-10, RF-11, RF-21, RF-24, RF-38, D-119, D-120).
 */
export const TodayView: React.FC = () => {
  const {
    data,
    commit,
    exerciseById,
    setSelectedTab,
    setPresentedWorkoutId,
    requestNewRoutine,
  } = useApp()

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)
  const [extraSessionCount, setExtraSessionCount] = useState<number | null>(null)
  const [wrappedWeekStart, setWrappedWeekStart] = useState<number | null>(null)
  const [dismissedEventId, setDismissedEventId] = useState<string | null>(null)
  const [sessionWave, setSessionWave] = useState<{ key: number; origin: PixelWaveOrigin }>({
    key: 0,
    origin: { x: 0.35, y: 0.96 },
  })
  const sessionCardRef = useRef<HTMLElement | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [freeMenuOpen, setFreeMenuOpen] = useState(false)
  const [activeMenuOpen, setActiveMenuOpen] = useState(false)
  const [confirmFinishOpen, setConfirmFinishOpen] = useState(false)
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false)

  const weekStartsOnMonday = data.preferences.weekStartsOnMonday
  const activeWorkout = useMemo(() => getActiveWorkout(data), [data])
  const activeRoutine = useMemo(
    () => data.routines.find((r) => r.isActive && !r.isArchived),
    [data.routines],
  )

  const suggested = useMemo(
    () => suggestNextSession(activeRoutine, data.workouts),
    [activeRoutine, data.workouts],
  )

  // Completed workouts logged on today's local calendar day (newest first).
  const todayCompletedWorkouts = useMemo(
    () =>
      data.workouts
        .filter((w) => w.endedAt !== null && isSameDay(w.startedAt, now))
        .sort((a, b) => b.startedAt - a.startedAt),
    [data.workouts, now],
  )

  const wantsExtraSession = extraSessionCount === todayCompletedWorkouts.length

  const todaySummary = useMemo(() => {
    if (todayCompletedWorkouts.length === 0) return null
    let durationMs = 0
    let completedSets = 0
    let volumeKg = 0
    for (const w of todayCompletedWorkouts) {
      const s = makeWorkoutSummary(w)
      durationMs += s.durationMs
      completedSets += s.completedSets
      volumeKg += s.volumeKg
    }
    return {
      durationMs,
      completedSets,
      volumeKg,
      latestName: todayCompletedWorkouts[0].sessionName || 'Entrenamiento',
      count: todayCompletedWorkouts.length,
    }
  }, [todayCompletedWorkouts])

  // Refresh clock when returning to foreground so midnight rollover automatically shows the new day.
  useEffect(() => {
    const syncClock = () => setNow(Date.now())
    const onVis = () => {
      if (document.visibilityState === 'visible') syncClock()
    }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('focus', syncClock)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('focus', syncClock)
    }
  }, [])

  // Reset manual chip selection whenever suggested session changes.
  useEffect(() => {
    setSelectedSessionId(null)
  }, [suggested?.id])

  // Live timer tick when an in-progress workout is displayed.
  useEffect(() => {
    if (!activeWorkout) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [activeWorkout?.id])

  const sessions = useMemo(
    () => (activeRoutine ? orderedSessions(activeRoutine) : []),
    [activeRoutine],
  )

  const selectedSession = useMemo(() => {
    if (!activeRoutine) return null
    if (selectedSessionId) {
      const found = sessions.find((s) => s.id === selectedSessionId)
      if (found) return found
    }
    return suggested
  }, [activeRoutine, sessions, selectedSessionId, suggested])

  const weeks = useMemo(
    () => buildWeeksFromStart(12, now, weekStartsOnMonday, data.workouts),
    [now, weekStartsOnMonday, data.workouts],
  )
  const setsMap = useMemo(() => setsPerDay(data.workouts), [data.workouts])
  const weekDone = useMemo(
    () => activeDaysInWeekOf(now, data.workouts, weekStartsOnMonday),
    [now, data.workouts, weekStartsOnMonday],
  )
  const weekGoal = useMemo(
    () =>
      goalForWeekStarting(
        startOfWeek(now, weekStartsOnMonday),
        data.weeklyGoals,
        weekStartsOnMonday,
      ),
    [now, data.weeklyGoals, weekStartsOnMonday],
  )
  const dailyStreak = useMemo(
    () => computeDailyStreak(data.workouts, now),
    [data.workouts, now],
  )
  const featuredEvent = useMemo(() => {
    const ev = getFeaturedWeeklyEvent(data.workouts, data.weeklyGoals, weekStartsOnMonday, now)
    if (!ev || ev.seenId === dismissedEventId) return null
    return ev
  }, [data.workouts, data.weeklyGoals, weekStartsOnMonday, now, dismissedEventId])

  const wrappedData = useMemo(() => {
    if (wrappedWeekStart === null) return null
    return computeWeeklyWrapped(
      data.workouts,
      data.exercises,
      data.weeklyGoals,
      weekStartsOnMonday,
      wrappedWeekStart,
      now,
    )
  }, [wrappedWeekStart, data.workouts, data.exercises, data.weeklyGoals, weekStartsOnMonday, now])

  const handleStartSession = () => {
    if (!selectedSession) return
    hapticImpact()
    let startedId: string | null = null
    commit((prev) => {
      const res = startSessionWorkout(prev, selectedSession)
      startedId = res.workout?.id ?? null
      return res.data
    })
    if (startedId) setPresentedWorkoutId(startedId)
  }

  const handleStartEmpty = () => {
    hapticImpact()
    let startedId: string | null = null
    commit((prev) => {
      const res = startEmptyWorkout(prev)
      startedId = res.workout?.id ?? null
      return res.data
    })
    if (startedId) setPresentedWorkoutId(startedId)
  }

  const pendingCount = activeWorkout ? pendingSetsOfWorkout(activeWorkout).length : 0

  const requestFinishFromToday = () => {
    if (!activeWorkout) return
    if (pendingCount === 0) {
      commit((prev) => finishWorkout(prev, activeWorkout.id, false).data)
    } else {
      setConfirmFinishOpen(true)
    }
  }

  const showDoneForToday = !activeWorkout && todaySummary !== null && !wantsExtraSession
  const hasFloatingCta = Boolean(activeWorkout || (!showDoneForToday && selectedSession))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <header className="nav-bar nav-bar--large">
        <div className="nav-bar__left" />
        <div className="nav-bar__right">
          {!activeWorkout && (
            <button
              type="button"
              className="icon-btn"
              aria-label="Entrenamiento libre"
              onClick={() => setFreeMenuOpen(true)}
            >
              <IconPlus size={22} />
            </button>
          )}
        </div>
      </header>

      <div className={`screen-scroll ${hasFloatingCta ? 'screen-scroll--with-cta' : ''}`}>
        <h1 className="large-title">Hoy</h1>

        <InstallBanner />

        <div className="stack-lg">
          {/* Week header: ratio + daily streak badge + 12-week compact grid (D-120) */}
          <section className="card card--compact week-header" aria-label="Resumen semanal">
            <div className="week-progress">
              <div className="week-progress__ratio rounded-num">
                {weekDone} <span>de {weekGoal}</span>
              </div>
              <span className="week-progress__label">esta semana</span>
              {dailyStreak.current > 0 && (
                <span
                  className="week-streak-pill tabular"
                  aria-label={`Racha de ${dailyStreak.current} ${dailyStreak.current === 1 ? 'día' : 'días'}`}
                >
                  <IconFlame size={12} />
                  {dailyStreak.current} {dailyStreak.current === 1 ? 'día' : 'días'}
                </span>
              )}
            </div>
            <ActivityGrid weeks={weeks} setsMap={setsMap} cellSize={12} spacing={3} now={now} />
          </section>

          {/* Automatic Weekly Wrapped Event Banner (appears on goal completion or new-week drop) */}
          {featuredEvent && !activeWorkout && (
            <div className="wrapped-event-banner">
              <div className="wrapped-entry-card__glow" aria-hidden="true" />
              <button
                type="button"
                className="wrapped-event-banner__open"
                onClick={() => {
                  hapticImpact()
                  markWrappedEventSeen(featuredEvent.seenId)
                  setDismissedEventId(featuredEvent.seenId)
                  setWrappedWeekStart(featuredEvent.weekStart)
                }}
              >
                <span className="wrapped-entry-card__icon">
                  <IconSparkles size={18} />
                </span>
                <span className="wrapped-entry-card__copy">
                  <span className="wrapped-entry-card__kicker">{featuredEvent.badge}</span>
                  <span className="wrapped-entry-card__title">{featuredEvent.title}</span>
                  <span className="wrapped-entry-card__sub">{featuredEvent.subtitle}</span>
                </span>
                <IconChevronRight size={17} />
              </button>
              <button
                type="button"
                className="wrapped-event-banner__close"
                aria-label="Ocultar aviso de resumen semanal"
                onClick={() => {
                  hapticSelection()
                  markWrappedEventSeen(featuredEvent.seenId)
                  setDismissedEventId(featuredEvent.seenId)
                }}
              >
                <IconX size={15} />
              </button>
            </div>
          )}

          {/* Main content: InProgress, DoneForToday resting state, Suggested session, or Empty state */}
          {activeWorkout ? (
            (() => {
              const total = activeWorkout.exercises.reduce((a, p) => a + p.sets.length, 0)
              const done = completedSetsOfWorkout(activeWorkout).length
              const pct = total > 0 ? Math.min(100, (done / total) * 100) : 0
              return (
                <section className="card" aria-label="Entrenamiento en curso">
                  <div className="session-card__header">
                    <h2 className="session-card__title">{activeWorkout.sessionName}</h2>
                    <span className="badge-pill">En curso</span>
                  </div>
                  <div className="inprogress-meta">
                    <span className="inprogress-meta__item tabular">
                      <IconStopwatch size={18} />
                      {formatElapsed(now - activeWorkout.startedAt)}
                    </span>
                    <span className="inprogress-meta__item tabular">
                      <IconCheckCircleFill size={18} />
                      {done}/{total}
                    </span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-track__fill" style={{ width: `${pct}%` }} />
                  </div>
                </section>
              )
            })()
          ) : showDoneForToday && todaySummary ? (
            <>
              <section
                className="card today-done-card"
                aria-label="Entrenamiento completado por hoy"
              >
                {/* Continuous serene ambient animation */}
                <div className="today-done-card__ambient" aria-hidden="true">
                  <div className="today-done-card__aura" />
                  <div className="today-done-card__motes">
                    <span className="today-done-card__mote today-done-card__mote--1" />
                    <span className="today-done-card__mote today-done-card__mote--2" />
                    <span className="today-done-card__mote today-done-card__mote--3" />
                    <span className="today-done-card__mote today-done-card__mote--4" />
                    <span className="today-done-card__mote today-done-card__mote--5" />
                    <span className="today-done-card__mote today-done-card__mote--6" />
                  </div>
                </div>

                <div className="today-done-card__orb-stage" aria-hidden="true">
                  <span className="today-done-card__ring today-done-card__ring--1" />
                  <span className="today-done-card__ring today-done-card__ring--2" />
                  <div className="today-done-card__medallion">
                    <IconCheck size={30} />
                  </div>
                </div>

                <div className="today-done-card__copy">
                  <h2 className="today-done-card__title">Listo por hoy</h2>
                  <p className="today-done-card__subtitle">
                    {todaySummary.count > 1
                      ? `${todaySummary.count} sesiones completadas hoy`
                      : `Cumpliste con ${todaySummary.latestName}`}
                  </p>
                </div>

                <div className="today-done-card__stats">
                  {todaySummary.durationMs >= 60_000 && (
                    <div className="today-done-card__stat">
                      <span className="today-done-card__stat-val tabular">
                        {formatDuration(todaySummary.durationMs)}
                      </span>
                      <span className="today-done-card__stat-label">Duración</span>
                    </div>
                  )}
                  <div className="today-done-card__stat">
                    <span className="today-done-card__stat-val tabular">
                      {todaySummary.completedSets}
                    </span>
                    <span className="today-done-card__stat-label">
                      {todaySummary.completedSets === 1 ? 'Serie' : 'Series'}
                    </span>
                  </div>
                  {todaySummary.volumeKg > 0 && (
                    <div className="today-done-card__stat">
                      <span className="today-done-card__stat-val tabular">
                        {formatVolume(todaySummary.volumeKg)}
                      </span>
                      <span className="today-done-card__stat-label">Volumen</span>
                    </div>
                  )}
                </div>
              </section>

              {activeRoutine && sessions.length > 0 && (
                <div className="today-done-footer">
                  <button
                    type="button"
                    className="today-done-footer__btn"
                    onClick={() => {
                      hapticSelection()
                      setExtraSessionCount(todayCompletedWorkouts.length)
                    }}
                  >
                    Entrenar de nuevo
                  </button>
                </div>
              )}
            </>
          ) : activeRoutine && selectedSession ? (
            <>
              <section
                ref={sessionCardRef}
                className="card"
                aria-label={`Sesión ${selectedSession.name}`}
              >
                <PixelWaveOverlay
                  triggerKey={sessionWave.key}
                  durationMs={820}
                  pixelSize={4.5}
                  direction="from-origin"
                  origin={sessionWave.origin}
                  variant="card"
                />
                <div key={selectedSession.id} className="anim-card-swap">
                  <div className="session-card__header">
                    <h2 className="session-card__title">
                      {selectedSession.name || 'Sin nombre'}
                    </h2>
                  </div>

                  {orderedPlannedExercises(selectedSession).length === 0 ? (
                    <p className="list-row__subtitle" style={{ margin: 0 }}>
                      Sin ejercicios
                    </p>
                  ) : (
                    <div className="session-card__exercises">
                      {orderedPlannedExercises(selectedSession).map((planned) => {
                        const ex = planned.exerciseId
                          ? exerciseById.get(planned.exerciseId)
                          : undefined
                        return (
                          <div key={planned.id} className="session-card__row">
                            <span>{ex?.name ?? 'Ejercicio borrado'}</span>
                            <span className="session-card__target tabular">
                              {planned.targetSets} × {planned.targetReps}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </section>

              {sessions.length > 1 && (
                <SessionDock
                  sessions={sessions}
                  selectedId={selectedSession.id}
                  suggestedId={suggested?.id}
                  onSelect={(session, clientX) => {
                    const cardRect = sessionCardRef.current?.getBoundingClientRect()
                    const ox =
                      cardRect && cardRect.width > 0 && clientX > 0
                        ? (clientX - cardRect.left) / cardRect.width
                        : 0.5
                    setSessionWave((prev) => ({
                      key: prev.key + 1,
                      origin: { x: ox, y: 0.96 },
                    }))
                    setSelectedSessionId(session.id)
                  }}
                />
              )}

              {todaySummary !== null && (
                <div className="today-done-footer">
                  <button
                    type="button"
                    className="today-done-footer__btn"
                    onClick={() => {
                      hapticSelection()
                      setExtraSessionCount(null)
                    }}
                  >
                    Volver
                  </button>
                </div>
              )}
            </>
          ) : activeRoutine ? (
            <div className="empty-state">
              <IconRoutines size={44} className="empty-state__icon" />
              <h2 className="empty-state__title">Rutina sin sesiones</h2>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setSelectedTab('routines')}
              >
                Editar rutina
              </button>
            </div>
          ) : (
            <div className="empty-state">
              <IconRoutines size={44} className="empty-state__icon" />
              <h2 className="empty-state__title">Sin rutina activa</h2>
              <button
                type="button"
                className="btn-primary"
                style={{ maxWidth: 240 }}
                onClick={requestNewRoutine}
              >
                Crear rutina
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Floating Liquid Glass CTA above Tab Bar (D-119, RNF-06) */}
      {hasFloatingCta && (
        <div className="floating-cta-bar">
          <div className="floating-cta-inner">
            {activeWorkout ? (
              <>
                <button
                  type="button"
                  className="btn-glass-circle"
                  aria-label="Terminar o cancelar"
                  onClick={() => setActiveMenuOpen(true)}
                >
                  <IconEllipsis size={22} />
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setPresentedWorkoutId(activeWorkout.id)}
                >
                  Continuar
                </button>
              </>
            ) : (
              <button type="button" className="btn-primary" onClick={handleStartSession}>
                Empezar
              </button>
            )}
          </div>
        </div>
      )}

      <ActionSheet
        open={freeMenuOpen}
        onClose={() => setFreeMenuOpen(false)}
        actions={[
          {
            label: 'Entrenamiento libre',
            onPress: handleStartEmpty,
          },
        ]}
      />

      <ActionSheet
        open={activeMenuOpen}
        onClose={() => setActiveMenuOpen(false)}
        title={activeWorkout?.sessionName}
        actions={[
          {
            label: 'Terminar entrenamiento',
            onPress: requestFinishFromToday,
          },
          {
            label: 'Cancelar entrenamiento',
            destructive: true,
            onPress: () => setConfirmCancelOpen(true),
          },
        ]}
      />

      <ActionSheet
        open={confirmFinishOpen}
        onClose={() => setConfirmFinishOpen(false)}
        title={
          pendingCount === 1
            ? '¿Marcar la pendiente como hecha?'
            : `¿Marcar las ${pendingCount} pendientes como hechas?`
        }
        actions={[
          {
            label: 'Marcar como hechas',
            onPress: () => {
              if (activeWorkout) {
                commit((prev) => finishWorkout(prev, activeWorkout.id, true).data)
              }
            },
          },
          {
            label: 'Descartar',
            destructive: true,
            onPress: () => {
              if (activeWorkout) {
                commit((prev) => finishWorkout(prev, activeWorkout.id, false).data)
              }
            },
          },
        ]}
      />

      <ActionSheet
        open={confirmCancelOpen}
        onClose={() => setConfirmCancelOpen(false)}
        title="¿Cancelar el entrenamiento?"
        message="No se guarda nada."
        cancelLabel="Seguir"
        actions={[
          {
            label: 'Cancelar entrenamiento',
            destructive: true,
            onPress: () => {
              if (activeWorkout) {
                commit((prev) => cancelWorkout(prev, activeWorkout.id))
              }
            },
          },
        ]}
      />

      <WeeklyWrappedModal
        open={wrappedWeekStart !== null}
        data={wrappedData}
        onClose={() => setWrappedWeekStart(null)}
      />
    </div>
  )
}
