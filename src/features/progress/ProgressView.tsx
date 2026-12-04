import React, { useMemo, useState } from 'react'
import { buildWeeksFromStart, countedWorkouts, setsPerDay } from '../../services/activity'
import { formatDay } from '../../services/format'
import { hapticImpact, hapticSelection } from '../../services/haptics'
import { computeDailyStreak, computeStreak } from '../../services/streak'
import { availableWrappedWeeks, computeWeeklyWrapped } from '../../services/weeklyWrapped'
import { completedSetsOfWorkout } from '../../services/workoutService'
import { useApp } from '../../store/AppContext'
import { ActivityGrid } from '../../components/ActivityGrid'
import {
  IconChevronRight,
  IconFlame,
  IconGear,
  IconPencil,
  IconPlus,
  IconSparkles,
} from '../../components/Icons'
import { SettingsView } from '../settings/SettingsView'
import { WeeklyWrappedModal } from '../wrapped/WeeklyWrappedModal'
import { ExerciseDetailView } from './ExerciseDetailView'
import { ManualWorkoutView } from './ManualWorkoutView'
import { WorkoutDetailView } from './WorkoutDetailView'

type ProgressRoute =
  | { screen: 'home' }
  | { screen: 'workout'; workoutId: string; editOnOpen?: boolean }
  | { screen: 'exercise'; exerciseId: string; fromWorkoutId: string }

/** RF-24, RF-25, RF-26, RF-36, D-123 · Progress tab with 26-week grid, daily & weekly streaks, Weekly Wrapped, and history. */
export const ProgressView: React.FC = () => {
  const { data } = useApp()
  const [route, setRoute] = useState<ProgressRoute>({ screen: 'home' })
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [manualOpen, setManualOpen] = useState(false)
  const [wrappedWeekStart, setWrappedWeekStart] = useState<number | null>(null)

  const weekStartsOnMonday = data.preferences.weekStartsOnMonday
  const [now] = useState(() => Date.now())

  const historyList = useMemo(
    () =>
      countedWorkouts(data.workouts).sort((a, b) => b.startedAt - a.startedAt),
    [data.workouts],
  )

  const weeks = useMemo(
    () => buildWeeksFromStart(26, now, weekStartsOnMonday, data.workouts),
    [now, weekStartsOnMonday, data.workouts],
  )
  const setsMap = useMemo(() => setsPerDay(data.workouts), [data.workouts])
  const dailyStreak = useMemo(
    () => computeDailyStreak(data.workouts, now),
    [data.workouts, now],
  )
  const streak = useMemo(
    () => computeStreak(data.workouts, data.weeklyGoals, weekStartsOnMonday, now),
    [data.workouts, data.weeklyGoals, weekStartsOnMonday, now],
  )

  const wrappedWeeks = useMemo(
    () => availableWrappedWeeks(data.workouts, weekStartsOnMonday, now),
    [data.workouts, weekStartsOnMonday, now],
  )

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

  if (route.screen === 'exercise') {
    return (
      <ExerciseDetailView
        exerciseId={route.exerciseId}
        onBack={() =>
          setRoute({ screen: 'workout', workoutId: route.fromWorkoutId })
        }
      />
    )
  }

  if (route.screen === 'workout') {
    return (
      <WorkoutDetailView
        workoutId={route.workoutId}
        initialEditing={route.editOnOpen}
        onBack={() => setRoute({ screen: 'home' })}
        onOpenExercise={(exerciseId) =>
          setRoute({
            screen: 'exercise',
            exerciseId,
            fromWorkoutId: route.workoutId,
          })
        }
      />
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <header className="nav-bar nav-bar--large">
        <div className="nav-bar__left">
          <button
            type="button"
            className="icon-btn"
            aria-label="Ajustes"
            onClick={() => setSettingsOpen(true)}
          >
            <IconGear size={22} />
          </button>
        </div>
        <div className="nav-bar__right">
          <button
            type="button"
            className="icon-btn"
            aria-label="Registrar otro día"
            onClick={() => setManualOpen(true)}
          >
            <IconPlus size={22} />
          </button>
        </div>
      </header>

      <div className="screen-scroll">
        <h1 className="large-title">Progreso</h1>

        <div className="list-section">
          <div className="card card--compact stack-md">
            <ActivityGrid
              weeks={weeks}
              setsMap={setsMap}
              cellSize={11}
              spacing={3}
              scrollToEnd
              now={now}
            />

            <div className="streak-grid">
              <div className="streak-grid__row">
                <div className="stat-box" style={{ flex: 1 }}>
                  <span className="stat-box__val stat-box__val--lg rounded-num streak-val">
                    {dailyStreak.current > 0 && (
                      <IconFlame size={20} className="streak-val__icon" />
                    )}
                    {dailyStreak.current}
                  </span>
                  <span className="stat-box__sub">
                    {dailyStreak.current === 1 ? 'día' : 'días'}
                  </span>
                  <span className="stat-box__label">Racha de días</span>
                </div>
                <div className="stat-divider" />
                <div className="stat-box" style={{ flex: 1 }}>
                  <span className="stat-box__val stat-box__val--lg rounded-num">
                    {dailyStreak.best}
                  </span>
                  <span className="stat-box__sub">
                    {dailyStreak.best === 1 ? 'día' : 'días'}
                  </span>
                  <span className="stat-box__label">Mejor de días</span>
                </div>
              </div>

              <div className="streak-grid__row streak-grid__row--secondary">
                <div className="stat-box" style={{ flex: 1 }}>
                  <span className="stat-box__val rounded-num">{streak.current}</span>
                  <span className="stat-box__sub">
                    {streak.current === 1 ? 'semana' : 'semanas'}
                  </span>
                  <span className="stat-box__label">Racha semanal</span>
                </div>
                <div className="stat-divider" />
                <div className="stat-box" style={{ flex: 1 }}>
                  <span className="stat-box__val rounded-num">{streak.best}</span>
                  <span className="stat-box__sub">
                    {streak.best === 1 ? 'semana' : 'semanas'}
                  </span>
                  <span className="stat-box__label">Mejor semanal</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Weekly Wrapped Event Entry Card */}
        {wrappedWeeks.length > 0 && (
          <div className="list-section">
            <div className="wrapped-entry-card">
              <div className="wrapped-entry-card__glow" aria-hidden="true" />
              <button
                type="button"
                className="wrapped-entry-card__main"
                onClick={() => {
                  hapticImpact()
                  setWrappedWeekStart(wrappedWeeks[0].weekStart)
                }}
              >
                <div className="wrapped-entry-card__icon">
                  <IconSparkles size={20} />
                </div>
                <div className="wrapped-entry-card__copy">
                  <span className="wrapped-entry-card__kicker">EVENTO SEMANAL</span>
                  <span className="wrapped-entry-card__title">Tu semana en Gym</span>
                  <span className="wrapped-entry-card__sub">
                    {wrappedWeeks[0].label} · {wrappedWeeks[0].rangeLabel}
                  </span>
                </div>
                <span className="wrapped-entry-card__cta">
                  <span>Ver</span>
                  <IconChevronRight size={15} />
                </span>
              </button>

              {wrappedWeeks.length > 1 && (
                <div className="wrapped-entry-card__weeks">
                  {wrappedWeeks.slice(0, 4).map((wk) => (
                    <button
                      key={wk.weekKey}
                      type="button"
                      className="wrapped-week-chip"
                      onClick={() => {
                        hapticSelection()
                        setWrappedWeekStart(wk.weekStart)
                      }}
                    >
                      {wk.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="list-section">
          <div className="list-section__header">Historial</div>
          <div className="list-group">
            {historyList.length === 0 ? (
              <div className="list-row">
                <span className="list-row__subtitle">Sin entrenamientos</span>
              </div>
            ) : (
              historyList.map((workout) => {
                const doneCount = completedSetsOfWorkout(workout).length
                return (
                  <button
                    key={workout.id}
                    type="button"
                    className="list-row list-row--interactive"
                    onClick={() =>
                      setRoute({ screen: 'workout', workoutId: workout.id })
                    }
                  >
                    <div className="list-row__main">
                      <span className="list-row__title">{workout.sessionName}</span>
                      <span className="list-row__subtitle">
                        {formatDay(workout.startedAt)}
                      </span>
                    </div>
                    <div className="list-row__trailing tabular">
                      {workout.isManualEntry && (
                        <span aria-label="Registrado a mano" style={{ display: 'flex' }}>
                          <IconPencil size={14} />
                        </span>
                      )}
                      <span>
                        {doneCount === 1 ? '1 serie' : `${doneCount} series`}
                      </span>
                      <IconChevronRight size={16} />
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>
      </div>

      <SettingsView open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <ManualWorkoutView
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        onCreate={(workoutId) =>
          setRoute({ screen: 'workout', workoutId, editOnOpen: true })
        }
      />

      <WeeklyWrappedModal
        open={wrappedWeekStart !== null}
        data={wrappedData}
        onClose={() => setWrappedWeekStart(null)}
      />
    </div>
  )
}
