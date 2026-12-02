import React, { useEffect, useMemo, useRef, useState } from 'react'
import type { Exercise, PerformedExercise } from '../../models/types'
import { playRestFinishedFeedback, unlockAudio } from '../../services/audioFeedback'
import { hapticImpact, hapticSelection, hapticSuccess } from '../../services/haptics'
import { formatElapsed } from '../../services/format'
import {
  addExerciseToWorkout,
  addSetToPerformed,
  adjustWorkoutRest,
  cancelWorkout,
  finishWorkout,
  nextPendingExercise,
  orderedPerformedExercises,
  pendingSetsOfWorkout,
  removeExerciseFromWorkout,
  removeLastSetFromPerformed,
  replaceExerciseInWorkout,
  setRepsOfSet,
  setWeightOfSet,
  skipWorkoutRest,
  toggleSetCompletion,
} from '../../services/workoutService'
import type { WorkoutSummary } from '../../services/workoutSummary'
import { useApp } from '../../store/AppContext'
import { IconEllipsis, IconList, IconPlus } from '../../components/Icons'
import { RestTimerBar } from '../../components/RestTimerBar'
import { ActionSheet } from '../../components/Sheet'
import { TechniqueSheet } from '../../components/TechniqueSheet'
import { ExercisePickerView } from '../routines/ExercisePickerView'
import { CurrentExerciseView } from './CurrentExerciseView'
import { ExerciseListSheet } from './ExerciseListSheet'
import { WorkoutSummaryView } from './WorkoutSummaryView'

interface WorkoutViewProps {
  workoutId: string
}

type PickerPurpose = { kind: 'add' } | { kind: 'replace'; performed: PerformedExercise }

/**
 * Full-screen active workout screen (RF-12 to RF-23, RF-32, D-129).
 */
export const WorkoutView: React.FC<WorkoutViewProps> = ({ workoutId }) => {
  const { data, commit, exerciseById, setPresentedWorkoutId } = useApp()

  const workout = data.workouts.find((w) => w.id === workoutId)
  const workoutScrollRef = useRef<HTMLDivElement | null>(null)

  const [manualFocusId, setManualFocusId] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [listOpen, setListOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [picker, setPicker] = useState<PickerPurpose | null>(null)
  const [technique, setTechnique] = useState<Exercise | null>(null)
  const [confirmFinishOpen, setConfirmFinishOpen] = useState(false)
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false)
  const [removingExercise, setRemovingExercise] = useState<PerformedExercise | null>(null)
  const [finishedSummary, setFinishedSummary] = useState<{
    name: string
    summary: WorkoutSummary
  } | null>(null)

  // Live total workout stopwatch.
  useEffect(() => {
    if (finishedSummary) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [finishedSummary])

  const exercises = useMemo(
    () => (workout ? orderedPerformedExercises(workout) : []),
    [workout],
  )

  const currentExercise = useMemo(() => {
    if (exercises.length === 0) return null
    if (manualFocusId) {
      const found = exercises.find((e) => e.id === manualFocusId)
      if (found) return found
    }
    return exercises.find((e) => e.sets.some((s) => !s.isCompleted)) ?? exercises[0]
  }, [exercises, manualFocusId])

  const hasRest = Boolean(workout && workout.restEndsAt !== null && workout.restEndsAt > now)

  // Match WorkoutView.swift: when rest timer shrinks the viewport, keep the primary CTA visible.
  useEffect(() => {
    if (!hasRest) return
    const timer = window.setTimeout(() => {
      const el = workoutScrollRef.current
      if (!el) return
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    }, 120)
    return () => window.clearTimeout(timer)
  }, [hasRest, currentExercise?.id])

  if (finishedSummary) {
    return (
      <WorkoutSummaryView
        name={finishedSummary.name}
        summary={finishedSummary.summary}
        onDone={() => setPresentedWorkoutId(null)}
      />
    )
  }

  if (!workout) return null

  const currentIndex = currentExercise
    ? exercises.findIndex((e) => e.id === currentExercise.id)
    : -1
  const positionText =
    exercises.length === 0 ? '0' : `${currentIndex + 1} de ${exercises.length}`
  const nextEx = currentExercise ? nextPendingExercise(workout, currentExercise.id) : null
  const pendingCount = pendingSetsOfWorkout(workout).length

  const handleToggleSet = (performedId: string, setId: string) => {
    unlockAudio()
    hapticImpact()
    // Stay on current exercise when finishing its last set so "Siguiente: …" appears (D-129).
    if (manualFocusId === null && currentExercise) {
      setManualFocusId(currentExercise.id)
    }
    commit((prev) => toggleSetCompletion(prev, workout.id, performedId, setId))
  }

  const handleRequestFinish = () => {
    if (pendingCount === 0) {
      handleFinish(false)
    } else {
      setConfirmFinishOpen(true)
    }
  }

  const handleFinish = (markPending: boolean) => {
    const workoutName = workout.sessionName
    let result: WorkoutSummary | null = null
    commit((prev) => {
      const res = finishWorkout(prev, workout.id, markPending)
      result = res.summary
      return res.data
    })
    if (result) {
      hapticSuccess()
      setFinishedSummary({ name: workoutName, summary: result })
    } else {
      setPresentedWorkoutId(null)
    }
  }

  const handleRemoveExercise = (performed: PerformedExercise) => {
    setManualFocusId(null)
    commit((prev) => removeExerciseFromWorkout(prev, workout.id, performed.id))
  }

  const currentModel = currentExercise?.exerciseId
    ? exerciseById.get(currentExercise.exerciseId)
    : undefined

  return (
    <div className="workout-cover" role="dialog" aria-modal="true" aria-label={workout.sessionName}>
      {/* Top Bar */}
      <header className="nav-bar">
        <div className="nav-bar__left">
          <button
            type="button"
            className="icon-btn icon-btn--filled tabular"
            style={{ height: 38, minHeight: 38, fontSize: 14, padding: '0 12px' }}
            aria-label={`Ejercicios, ${positionText}`}
            onClick={() => setListOpen(true)}
          >
            <IconList size={16} />
            <span>{positionText}</span>
          </button>
        </div>

        <div className="nav-bar__right">
          <button
            type="button"
            className="icon-btn icon-btn--filled"
            style={{ width: 38, height: 38, minWidth: 38, minHeight: 38, padding: 0 }}
            aria-label="Más opciones"
            onClick={() => setMenuOpen(true)}
          >
            <IconEllipsis size={20} />
          </button>

          <button
            type="button"
            className="icon-btn icon-btn--prominent"
            onClick={handleRequestFinish}
          >
            Terminar
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div
        ref={workoutScrollRef}
        className={`workout-scroll ${hasRest ? 'workout-scroll--with-rest' : ''}`}
      >
        <div className="workout-session-header">
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {workout.sessionName}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular" style={{ flexShrink: 0 }}>
            {formatElapsed(now - workout.startedAt)}
          </span>
        </div>

        {currentExercise ? (
          <CurrentExerciseView
            key={currentExercise.id}
            workoutId={workout.id}
            performed={currentExercise}
            nextExercise={nextEx}
            onTechnique={() => {
              if (currentModel) setTechnique(currentModel)
            }}
            onChangeWeight={(setId, weightKg) =>
              commit((prev) =>
                setWeightOfSet(prev, workout.id, currentExercise.id, setId, weightKg),
              )
            }
            onChangeReps={(setId, reps) =>
              commit((prev) =>
                setRepsOfSet(prev, workout.id, currentExercise.id, setId, reps),
              )
            }
            onToggleSet={(setId) => handleToggleSet(currentExercise.id, setId)}
            onAddSet={() => {
              hapticSelection()
              commit((prev) => addSetToPerformed(prev, workout.id, currentExercise.id))
            }}
            onNextExercise={(next) => {
              hapticSelection()
              setManualFocusId(next.id)
            }}
            onFinish={handleRequestFinish}
          />
        ) : (
          <div className="empty-state">
            <h2 className="empty-state__title">Sin ejercicios</h2>
            <button
              type="button"
              className="btn-primary btn-primary--solid"
              style={{ maxWidth: 260 }}
              onClick={() => setPicker({ kind: 'add' })}
            >
              <IconPlus size={20} />
              <span>Agregar ejercicio</span>
            </button>
          </div>
        )}
      </div>

      {/* Floating Rest Timer Capsule (RF-17, D-103) */}
      {workout.restEndsAt !== null && (
        <RestTimerBar
          endsAt={workout.restEndsAt}
          totalSeconds={currentExercise?.restSeconds ?? data.preferences.defaultRestSeconds}
          onAdjust={(delta) => {
            hapticSelection()
            commit((prev) => adjustWorkoutRest(prev, workout.id, delta))
          }}
          onSkip={() => {
            hapticImpact()
            commit((prev) => skipWorkoutRest(prev, workout.id))
          }}
          onFinish={() => {
            playRestFinishedFeedback()
            commit((prev) => skipWorkoutRest(prev, workout.id))
          }}
        />
      )}

      {/* Exercise List Sheet */}
      <ExerciseListSheet
        open={listOpen}
        workout={workout}
        currentId={currentExercise?.id ?? null}
        onClose={() => setListOpen(false)}
        onSelect={(p) => setManualFocusId(p.id)}
        onAdd={() => setPicker({ kind: 'add' })}
      />

      {/* Technique Sheet (RF-32) */}
      <TechniqueSheet exercise={technique} onClose={() => setTechnique(null)} />

      {/* Add / Replace Exercise Picker */}
      <ExercisePickerView
        open={!!picker}
        mode="single"
        onClose={() => setPicker(null)}
        onPick={(ids) => {
          const pickedId = ids[0]
          if (!pickedId || !picker) return
          if (picker.kind === 'add') {
            let addedId: string | null = null
            commit((prev) => {
              const res = addExerciseToWorkout(prev, workout.id, pickedId)
              addedId = res.performed?.id ?? null
              return res.data
            })
            if (addedId) setManualFocusId(addedId)
          } else {
            let focusId = picker.performed.id
            commit((prev) => {
              const res = replaceExerciseInWorkout(
                prev,
                workout.id,
                picker.performed.id,
                pickedId,
              )
              focusId = res.focusPerformedId
              return res.data
            })
            setManualFocusId(focusId)
          }
        }}
      />

      {/* More Menu */}
      <ActionSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={currentModel?.name ?? workout.sessionName}
        actions={[
          ...(currentExercise
            ? [
                {
                  label: 'Quitar última serie',
                  disabled: currentExercise.sets.length === 0,
                  onPress: () =>
                    commit((prev) =>
                      removeLastSetFromPerformed(prev, workout.id, currentExercise.id),
                    ),
                },
                {
                  label: 'Reemplazar ejercicio',
                  onPress: () => setPicker({ kind: 'replace', performed: currentExercise }),
                },
                {
                  label: 'Quitar del entrenamiento',
                  destructive: true,
                  onPress: () => {
                    const doneCount = currentExercise.sets.filter((s) => s.isCompleted).length
                    if (doneCount === 0) {
                      handleRemoveExercise(currentExercise)
                    } else {
                      setRemovingExercise(currentExercise)
                    }
                  },
                },
              ]
            : []),
          {
            label: 'Agregar ejercicio',
            onPress: () => setPicker({ kind: 'add' }),
          },
          {
            label: 'Minimizar (seguir después)',
            onPress: () => setPresentedWorkoutId(null),
          },
          {
            label: 'Cancelar entrenamiento',
            destructive: true,
            onPress: () => setConfirmCancelOpen(true),
          },
        ]}
      />

      {/* Confirm Remove Exercise with done sets */}
      <ActionSheet
        open={!!removingExercise}
        onClose={() => setRemovingExercise(null)}
        title={`¿Quitar ${
          removingExercise?.exerciseId
            ? exerciseById.get(removingExercise.exerciseId)?.name ?? 'el ejercicio'
            : 'el ejercicio'
        }?`}
        message={(() => {
          const count = removingExercise?.sets.filter((s) => s.isCompleted).length ?? 0
          return count === 1 ? 'Se borra la serie hecha.' : `Se borran las ${count} series hechas.`
        })()}
        actions={
          removingExercise
            ? [
                {
                  label: 'Quitar del entrenamiento',
                  destructive: true,
                  onPress: () => handleRemoveExercise(removingExercise),
                },
              ]
            : []
        }
      />

      {/* Confirm Finish with pending sets */}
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
            onPress: () => handleFinish(true),
          },
          {
            label: 'Descartar',
            destructive: true,
            onPress: () => handleFinish(false),
          },
        ]}
      />

      {/* Confirm Cancel Workout */}
      <ActionSheet
        open={confirmCancelOpen}
        onClose={() => setConfirmCancelOpen(false)}
        title="¿Cancelar el entrenamiento?"
        message="No se guarda nada."
        cancelLabel="Seguir entrenando"
        actions={[
          {
            label: 'Cancelar entrenamiento',
            destructive: true,
            onPress: () => {
              setPresentedWorkoutId(null)
              commit((prev) => cancelWorkout(prev, workout.id))
            },
          },
        ]}
      />
    </div>
  )
}
