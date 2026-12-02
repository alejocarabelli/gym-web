import React, { useEffect, useMemo, useRef, useState } from 'react'
import { activeDaysInWeekOf, buildWeeks, setsPerDay } from '../../services/activity'
import { startOfWeek } from '../../services/calendar'
import { formatElapsed } from '../../services/format'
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
import { hapticImpact, hapticSelection } from '../../services/haptics'
import { useApp } from '../../store/AppContext'
import { ActivityGrid } from '../../components/ActivityGrid'
import {
  IconArrowRightCircleFill,
  IconCheckCircleFill,
  IconEllipsis,
  IconPlus,
  IconRoutines,
  IconStopwatch,
} from '../../components/Icons'
import { InstallBanner } from '../../components/InstallBanner'
import { PixelWaveOverlay, type PixelWaveOrigin } from '../../components/PixelWaveOverlay'
import { ActionSheet } from '../../components/Sheet'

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
    () => buildWeeks(12, now, weekStartsOnMonday),
    [now, weekStartsOnMonday],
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

  const hasFloatingCta = Boolean(activeWorkout || selectedSession)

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
          {/* Week header: ratio + 12-week compact grid (D-120) */}
          <section className="card card--compact week-header" aria-label="Resumen semanal">
            <div className="week-progress">
              <div className="week-progress__ratio rounded-num">
                {weekDone} <span>de {weekGoal}</span>
              </div>
              <span className="week-progress__label">esta semana</span>
            </div>
            <ActivityGrid weeks={weeks} setsMap={setsMap} cellSize={12} spacing={3} now={now} />
          </section>

          {/* Main content: InProgress, Suggested session, or Empty state */}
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
                    {suggested?.id === selectedSession.id && (
                      <span
                        style={{ color: 'var(--accent)', display: 'inline-flex' }}
                        aria-label="Toca hoy"
                      >
                        <IconArrowRightCircleFill size={24} />
                      </span>
                    )}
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
                <div className="chips-scroll" role="group" aria-label="Otras sesiones">
                  {sessions
                    .filter((s) => s.id !== selectedSession.id)
                    .map((session) => (
                      <button
                        key={session.id}
                        type="button"
                        className="chip"
                        onClick={(e) => {
                          hapticSelection()
                          const cardRect = sessionCardRef.current?.getBoundingClientRect()
                          const ox =
                            cardRect && cardRect.width > 0 && e.clientX > 0
                              ? (e.clientX - cardRect.left) / cardRect.width
                              : 0.35
                          setSessionWave((prev) => ({
                            key: prev.key + 1,
                            origin: { x: ox, y: 0.96 },
                          }))
                          setSelectedSessionId(session.id)
                        }}
                      >
                        {session.name || 'Sin nombre'}
                      </button>
                    ))}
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
    </div>
  )
}
