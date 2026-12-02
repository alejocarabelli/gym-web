import React, { useState } from 'react'
import {
  LIMITS,
  LOAD_TYPE_META,
  effectiveWeightStep,
} from '../../models/types'
import {
  addDays,
  isValidLocalDateInput,
  parseLocalDateInput,
  toLocalDateInput,
} from '../../services/calendar'
import {
  formatDay,
  formatDayWithWeekday,
  formatDuration,
  formatSetSummary,
  formatVolume,
  formatWeightSpoken,
  formatWeightWithUnit,
} from '../../services/format'
import {
  addExerciseToPastWorkout,
  addSetToPastExercise,
  deleteExerciseFromPastWorkout,
  deleteSetFromPastWorkout,
  deleteWorkout,
  updatePastSet,
  updateWorkoutDate,
} from '../../services/historyService'
import { orderedPerformedExercises, orderedSets } from '../../services/workoutService'
import { makeWorkoutSummary } from '../../services/workoutSummary'
import { useApp } from '../../store/AppContext'
import {
  IconCalendar,
  IconChevronLeft,
  IconChevronRight,
  IconPlus,
  IconTrash,
} from '../../components/Icons'
import { ActionSheet, Sheet } from '../../components/Sheet'
import { ValueStepper } from '../../components/ValueStepper'
import { ExercisePickerView } from '../routines/ExercisePickerView'

interface WorkoutDetailViewProps {
  workoutId: string
  initialEditing?: boolean
  onBack: () => void
  onOpenExercise: (exerciseId: string) => void
}

/** RF-26, RF-27, RF-37 · Past workout detail with inline editing of date, weight, reps, sets, and exercises. */
export const WorkoutDetailView: React.FC<WorkoutDetailViewProps> = ({
  workoutId,
  initialEditing = false,
  onBack,
  onOpenExercise,
}) => {
  const { data, commit, exerciseById } = useApp()
  const [isEditing, setIsEditing] = useState(initialEditing)
  const [addingExercise, setAddingExercise] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [dateSheetOpen, setDateSheetOpen] = useState(false)
  const [draftDateStr, setDraftDateStr] = useState('')
  const [todayStr, setTodayStr] = useState(() => toLocalDateInput(Date.now()))

  const workout = data.workouts.find((w) => w.id === workoutId)
  if (!workout) return null

  const summary = makeWorkoutSummary(workout)
  const exercises = orderedPerformedExercises(workout)
  const workoutDateStr = toLocalDateInput(workout.startedAt)

  const openDateSheet = () => {
    setTodayStr(toLocalDateInput(Date.now()))
    setDraftDateStr(workoutDateStr)
    setDateSheetOpen(true)
  }

  const applyDateString = (nextStr: string) => {
    if (!isValidLocalDateInput(nextStr)) return
    const clampedStr = nextStr > todayStr ? todayStr : nextStr
    const nextMs = parseLocalDateInput(clampedStr)
    commit((prev) => updateWorkoutDate(prev, workout.id, nextMs))
  }

  const nudgeDraftDate = (deltaDays: number) => {
    const baseMs = isValidLocalDateInput(draftDateStr)
      ? parseLocalDateInput(draftDateStr)
      : workout.startedAt
    const nextStr = toLocalDateInput(addDays(baseMs, deltaDays))
    setDraftDateStr(nextStr > todayStr ? todayStr : nextStr)
  }

  const draftValid = isValidLocalDateInput(draftDateStr)
  const draftMs = draftValid ? parseLocalDateInput(draftDateStr) : workout.startedAt
  const isDraftAtToday = draftValid && draftDateStr >= todayStr

  return (
    <div className="anim-push-in" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <header className="nav-bar">
        <div className="nav-bar__left">
          <button type="button" className="back-btn" onClick={onBack}>
            <IconChevronLeft size={20} />
            <span>Progreso</span>
          </button>
        </div>
        <div className="nav-bar__center">
          <h1 className="nav-bar__title">{workout.sessionName}</h1>
          <p className="nav-bar__subtitle">{formatDay(workout.startedAt)}</p>
        </div>
        <div className="nav-bar__right">
          <button type="button" className="icon-btn" onClick={() => setIsEditing((v) => !v)}>
            {isEditing ? 'Listo' : 'Editar'}
          </button>
        </div>
      </header>

      <div className="screen-scroll">
        <div className="list-section">
          <div className="card card--compact">
            <div className="stats-row">
              {!workout.isManualEntry && (
                <div className="stat-box">
                  <span className="stat-box__val tabular">
                    {formatDuration(summary.durationMs)}
                  </span>
                  <span className="stat-box__label">Duración</span>
                </div>
              )}
              <div className="stat-box">
                <span className="stat-box__val tabular">{summary.completedSets}</span>
                <span className="stat-box__label">Series</span>
              </div>
              <div className="stat-box">
                <span className="stat-box__val tabular">{formatVolume(summary.volumeKg)}</span>
                <span className="stat-box__label">Volumen</span>
              </div>
            </div>
          </div>
        </div>

        <div className="list-section">
          <div className="list-group">
            {isEditing ? (
              <label className="list-row">
                <div className="list-row__main">
                  <span className="list-row__title">Fecha</span>
                  <span className="list-row__subtitle">
                    {formatDayWithWeekday(workout.startedAt)}
                  </span>
                </div>
                <input
                  type="date"
                  className="field-date"
                  aria-label="Fecha del entrenamiento"
                  max={todayStr}
                  value={workoutDateStr}
                  onChange={(e) => applyDateString(e.target.value)}
                />
              </label>
            ) : (
              <button
                type="button"
                className="list-row list-row--interactive"
                onClick={openDateSheet}
              >
                <span
                  className="list-row__title"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}
                >
                  <IconCalendar size={17} />
                  <span>Fecha</span>
                </span>
                <span className="list-row__trailing">
                  <span>{formatDayWithWeekday(workout.startedAt)}</span>
                  <IconChevronRight size={16} />
                </span>
              </button>
            )}
          </div>
        </div>

        {exercises.map((performed) => {
          const ex = performed.exerciseId ? exerciseById.get(performed.exerciseId) : undefined
          const loadMeta = ex ? LOAD_TYPE_META[ex.loadType] : LOAD_TYPE_META.machine
          const step = ex ? effectiveWeightStep(ex) : 2.5
          const sets = orderedSets(performed)

          return (
            <div key={performed.id} className="list-section">
              <div className="list-section__header list-section__header--title">
                {ex ? (
                  <button
                    type="button"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 16,
                      fontWeight: 700,
                      color: 'var(--text-primary)',
                    }}
                    onClick={() => onOpenExercise(ex.id)}
                  >
                    <span>{ex.name}</span>
                    <IconChevronRight size={15} />
                  </button>
                ) : (
                  <span>Ejercicio borrado</span>
                )}

                {isEditing && (
                  <button
                    type="button"
                    className="mini-icon-btn mini-icon-btn--danger"
                    aria-label="Quitar ejercicio"
                    onClick={() =>
                      commit((prev) =>
                        deleteExerciseFromPastWorkout(prev, workout.id, performed.id),
                      )
                    }
                  >
                    <IconTrash size={15} />
                  </button>
                )}
              </div>

              <div className="list-group">
                {sets.map((set, idx) =>
                  isEditing ? (
                    <div
                      key={set.id}
                      className="list-row"
                      style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          Serie {idx + 1}
                        </span>
                        <button
                          type="button"
                          className="mini-icon-btn mini-icon-btn--danger"
                          aria-label={`Borrar serie ${idx + 1}`}
                          onClick={() =>
                            commit((prev) =>
                              deleteSetFromPastWorkout(prev, workout.id, performed.id, set.id),
                            )
                          }
                        >
                          <IconTrash size={14} />
                        </button>
                      </div>

                      {loadMeta.usesWeight && (
                        <ValueStepper
                          value={set.weightKg}
                          min={0}
                          max={1000}
                          step={step}
                          ariaLabel="Peso"
                          ariaValueText={formatWeightSpoken(set.weightKg)}
                          label={<span>{formatWeightWithUnit(set.weightKg)}</span>}
                          onChange={(weightKg) =>
                            commit((prev) =>
                              updatePastSet(prev, workout.id, performed.id, set.id, { weightKg }),
                            )
                          }
                        />
                      )}

                      <ValueStepper
                        value={set.reps}
                        min={LIMITS.workoutRepsMin}
                        max={LIMITS.workoutRepsMax}
                        ariaLabel="Repeticiones"
                        ariaValueText={`${set.reps}`}
                        label={<span>{set.reps} reps</span>}
                        onChange={(reps) =>
                          commit((prev) =>
                            updatePastSet(prev, workout.id, performed.id, set.id, { reps }),
                          )
                        }
                      />
                    </div>
                  ) : (
                    <div key={set.id} className="list-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <span
                          className="tabular"
                          style={{ width: 22, color: 'var(--text-secondary)', fontWeight: 600 }}
                        >
                          {idx + 1}
                        </span>
                        <span className="tabular" style={{ fontSize: 16, fontWeight: 550 }}>
                          {formatSetSummary(
                            { weightKg: set.weightKg, reps: set.reps },
                            loadMeta.usesWeight,
                            loadMeta.isPerHand,
                          )}
                        </span>
                      </div>
                    </div>
                  ),
                )}

                {isEditing && (
                  <button
                    type="button"
                    className="list-row list-row--interactive list-row--accent"
                    onClick={() =>
                      commit((prev) => addSetToPastExercise(prev, workout.id, performed.id))
                    }
                  >
                    <IconPlus size={17} />
                    <span>Agregar serie</span>
                  </button>
                )}
              </div>
            </div>
          )
        })}

        {isEditing && (
          <>
            <div className="list-section">
              <div className="list-group">
                <button
                  type="button"
                  className="list-row list-row--interactive list-row--accent"
                  onClick={() => setAddingExercise(true)}
                >
                  <IconPlus size={18} />
                  <span>Agregar ejercicio</span>
                </button>
              </div>
            </div>

            <div className="list-section">
              <div className="list-group">
                <button
                  type="button"
                  className="list-row list-row--interactive list-row--danger"
                  onClick={() => setConfirmDelete(true)}
                >
                  <IconTrash size={17} />
                  <span>Borrar entrenamiento</span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <ExercisePickerView
        open={addingExercise}
        mode="single"
        onClose={() => setAddingExercise(false)}
        onPick={(ids) => {
          const exId = ids[0]
          if (exId) {
            commit((prev) => addExerciseToPastWorkout(prev, workout.id, exId))
          }
        }}
      />

      <Sheet
        open={dateSheetOpen}
        onClose={() => setDateSheetOpen(false)}
        title="Cambiar fecha"
        leftAction={
          <button type="button" className="icon-btn" onClick={() => setDateSheetOpen(false)}>
            Cancelar
          </button>
        }
        rightAction={
          <button
            type="button"
            className="icon-btn"
            disabled={!draftValid}
            onClick={() => {
              if (draftValid) {
                applyDateString(draftDateStr)
                setDateSheetOpen(false)
              }
            }}
          >
            Guardar
          </button>
        }
      >
        <div className="list-group">
          <label className="list-row">
            <div className="list-row__main">
              <span className="list-row__title">Fecha</span>
              <span className="list-row__subtitle">{formatDayWithWeekday(draftMs)}</span>
            </div>
            <input
              type="date"
              className="field-date"
              aria-label="Nueva fecha del entrenamiento"
              max={todayStr}
              value={draftDateStr}
              onChange={(e) => {
                if (isValidLocalDateInput(e.target.value)) {
                  setDraftDateStr(e.target.value > todayStr ? todayStr : e.target.value)
                }
              }}
            />
          </label>
        </div>

        <div className="date-nudge-row">
          <button
            type="button"
            className="date-quick-btn"
            onClick={() => nudgeDraftDate(-1)}
          >
            −1 día
          </button>
          <button
            type="button"
            className="date-quick-btn"
            disabled={isDraftAtToday}
            onClick={() => setDraftDateStr(todayStr)}
          >
            Hoy
          </button>
          <button
            type="button"
            className="date-quick-btn"
            disabled={isDraftAtToday}
            onClick={() => nudgeDraftDate(1)}
          >
            +1 día
          </button>
        </div>
      </Sheet>

      <ActionSheet
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="¿Borrar este entrenamiento?"
        actions={[
          {
            label: 'Borrar entrenamiento',
            destructive: true,
            onPress: () => {
              commit((prev) => deleteWorkout(prev, workout.id))
              onBack()
            },
          },
        ]}
      />
    </div>
  )
}
