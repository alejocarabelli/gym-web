import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  LOAD_TYPE_META,
  type PerformedExercise,
  type SetEntry,
  effectiveWeightStep,
} from '../../models/types'
import { bestForExercise, isRecordImprovement } from '../../services/bestSet'
import {
  formatClock,
  formatSetShort,
  formatSetSummary,
} from '../../services/format'
import { previousSetsForExercise } from '../../services/preload'
import { orderedSets } from '../../services/workoutService'
import { hapticSelection } from '../../services/haptics'
import { useApp } from '../../store/AppContext'
import {
  IconCheckCircleFill,
  IconCircle,
  IconPlus,
  IconTrophy,
} from '../../components/Icons'
import {
  PixelCheckBadge,
  PixelWaveOverlay,
  type PixelWaveOrigin,
} from '../../components/PixelWaveOverlay'
import { RepsPicker } from '../../components/RepsPicker'
import { WeightRuler } from '../../components/WeightRuler'

interface CurrentExerciseViewProps {
  workoutId: string
  performed: PerformedExercise
  nextExercise: PerformedExercise | null
  onTechnique: () => void
  onChangeWeight: (setId: string, weightKg: number) => void
  onChangeReps: (setId: string, reps: number) => void
  onToggleSet: (setId: string) => void
  onAddSet: () => void
  onNextExercise: (next: PerformedExercise) => void
  onFinish: () => void
}

/**
 * D-129 · Single active exercise view: header, set list with previous values & PR badge,
 * and editor card (WeightRuler + RepsPicker + 56px "Completar serie N" CTA with Pixel Wave transition).
 */
export const CurrentExerciseView: React.FC<CurrentExerciseViewProps> = ({
  workoutId,
  performed,
  nextExercise,
  onTechnique,
  onChangeWeight,
  onChangeReps,
  onToggleSet,
  onAddSet,
  onNextExercise,
  onFinish,
}) => {
  const { data, exerciseById } = useApp()
  const [focusedSetId, setFocusedSetId] = useState<string | null>(null)
  const [waveBySet, setWaveBySet] = useState<Record<string, number>>({})
  const [editorWave, setEditorWave] = useState<{ key: number; origin: PixelWaveOrigin }>({
    key: 0,
    origin: { x: 0.5, y: 0.9 },
  })
  const [doneWave, setDoneWave] = useState<{ key: number; origin: PixelWaveOrigin }>({
    key: 0,
    origin: { x: 0.5, y: 0.85 },
  })
  const editorCardRef = useRef<HTMLDivElement | null>(null)

  const exercise = performed.exerciseId ? exerciseById.get(performed.exerciseId) : undefined
  const nextExModel = nextExercise?.exerciseId
    ? exerciseById.get(nextExercise.exerciseId)
    : undefined

  // Reset focused set when switching to a different exercise.
  useEffect(() => {
    setFocusedSetId(null)
  }, [performed.id])

  const sets = useMemo(() => orderedSets(performed), [performed])
  const loadMeta = exercise ? LOAD_TYPE_META[exercise.loadType] : LOAD_TYPE_META.machine
  const usesWeight = loadMeta.usesWeight
  const isPerHand = loadMeta.isPerHand

  const history = useMemo(() => {
    if (!exercise) return { previous: [], best: null }
    return {
      previous: previousSetsForExercise(exercise.id, data.workouts, workoutId),
      best: bestForExercise(exercise, data.workouts, workoutId),
    }
  }, [exercise, data.workouts, workoutId])

  const selectedSet: SetEntry | undefined = useMemo(() => {
    if (focusedSetId) {
      const found = sets.find((s) => s.id === focusedSetId)
      if (found) return found
    }
    return sets.find((s) => !s.isCompleted)
  }, [focusedSetId, sets])

  const selectedNumber = selectedSet ? sets.findIndex((s) => s.id === selectedSet.id) + 1 : 0

  const handleToggle = (setId: string, pressEvent?: React.MouseEvent<HTMLButtonElement>) => {
    const target = sets.find((s) => s.id === setId)
    if (target && !target.isCompleted) {
      setWaveBySet((prev) => ({ ...prev, [setId]: (prev[setId] ?? 0) + 1 }))
      let pressOrigin: PixelWaveOrigin = { x: 0.5, y: 0.88 }
      const cardRect = editorCardRef.current?.getBoundingClientRect()
      if (pressEvent && cardRect && cardRect.width > 0 && cardRect.height > 0 && pressEvent.clientX > 0) {
        pressOrigin = {
          x: (pressEvent.clientX - cardRect.left) / cardRect.width,
          y: (pressEvent.clientY - cardRect.top) / cardRect.height,
        }
      }
      const remainingAfter = sets.filter((s) => !s.isCompleted && s.id !== setId).length
      if (remainingAfter === 0) {
        setDoneWave((prev) => ({ key: prev.key + 1, origin: { x: pressOrigin.x, y: 0.85 } }))
      } else {
        setEditorWave((prev) => ({ key: prev.key + 1, origin: pressOrigin }))
      }
    }
    onToggleSet(setId)
    setFocusedSetId(null)
  }

  return (
    <div className="stack-md anim-card-swap">
      {/* Header */}
      <div className="exercise-header">
        <button
          type="button"
          className="exercise-header__name"
          aria-label={`${exercise?.name ?? 'Ejercicio'}, abrir ficha de técnica`}
          onClick={() => {
            hapticSelection()
            onTechnique()
          }}
        >
          {exercise?.name ?? 'Ejercicio'}
        </button>

        <div className="exercise-header__meta tabular">
          <span>
            {sets.length === 1 ? '1 serie' : `${sets.length} series`} · Descanso{' '}
            {formatClock(performed.restSeconds)}
          </span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            className="exercise-header__tech-btn"
            onClick={() => {
              hapticSelection()
              onTechnique()
            }}
          >
            Técnica
          </button>
        </div>
      </div>

      {/* Set List */}
      <div className="set-list-card">
        {sets.map((set, idx) => {
          const prev = idx < history.previous.length ? history.previous[idx] : null
          const isSelected = selectedSet?.id === set.id
          const isRecord =
            set.isCompleted &&
            isRecordImprovement(
              { weightKg: set.weightKg, reps: set.reps },
              history.best,
              usesWeight,
            )

          return (
            <div
              key={set.id}
              className={`set-row ${isSelected ? 'set-row--selected' : ''}`}
            >
              <PixelWaveOverlay
                triggerKey={waveBySet[set.id] ?? 0}
                durationMs={740}
                pixelSize={4}
                direction="left-to-right"
                variant="subtle"
              />
              <button
                type="button"
                className="set-row__select"
                onClick={() => {
                  hapticSelection()
                  setFocusedSetId(set.id)
                }}
                aria-label={`Serie ${idx + 1}, ${formatSetSummary(
                  { weightKg: set.weightKg, reps: set.reps },
                  usesWeight,
                  isPerHand,
                )}${set.isCompleted ? ', hecha' : ''}`}
              >
                <span
                  className={`set-row__badge tabular ${
                    isSelected
                      ? 'set-row__badge--selected'
                      : set.isCompleted
                        ? 'set-row__badge--done'
                        : ''
                  }`}
                >
                  {idx + 1}
                </span>
                <div className="set-row__info">
                  <span className="set-row__value tabular">
                    {formatSetSummary(
                      { weightKg: set.weightKg, reps: set.reps },
                      usesWeight,
                      isPerHand,
                    )}
                    {isRecord && (
                      <span className="set-row__trophy" aria-label="Récord personal">
                        <IconTrophy size={15} />
                      </span>
                    )}
                  </span>
                  <span className="set-row__prev tabular">
                    {prev ? `antes ${formatSetShort(prev, usesWeight)}` : 'nueva'}
                  </span>
                </div>
              </button>

              <button
                type="button"
                className={`set-row__check ${set.isCompleted ? 'set-row__check--done' : ''}`}
                aria-label={
                  set.isCompleted
                    ? `Desmarcar serie ${idx + 1}`
                    : `Marcar serie ${idx + 1} como hecha`
                }
                aria-pressed={set.isCompleted}
                onClick={() => handleToggle(set.id)}
              >
                {set.isCompleted ? <IconCheckCircleFill size={28} /> : <IconCircle size={28} />}
              </button>
            </div>
          )
        })}

        <button type="button" className="set-list__add" onClick={onAddSet}>
          <IconPlus size={17} />
          <span>Agregar serie</span>
        </button>
      </div>

      {/* Editor / Completed Card */}
      {selectedSet ? (
        <div ref={editorCardRef} className="editor-card">
          <PixelWaveOverlay
            triggerKey={editorWave.key}
            durationMs={880}
            pixelSize={4.5}
            direction="from-origin"
            origin={editorWave.origin}
            variant="card"
          />
          {usesWeight && exercise && (
            <WeightRuler
              key={`w-${selectedSet.id}`}
              weight={selectedSet.weightKg}
              step={effectiveWeightStep(exercise)}
              isPerHand={isPerHand}
              label={exercise.loadType === 'weightedBodyweight' ? 'Lastre' : 'Peso'}
              onChange={(w) => onChangeWeight(selectedSet.id, w)}
            />
          )}

          <div className="stack-sm">
            <div className="editor-section-label">Repeticiones</div>
            <RepsPicker
              key={`r-${selectedSet.id}`}
              reps={selectedSet.reps}
              onChange={(r) => onChangeReps(selectedSet.id, r)}
            />
          </div>

          {selectedSet.isCompleted ? (
            <button
              type="button"
              className="btn-primary btn-primary--solid"
              onClick={() => setFocusedSetId(null)}
            >
              Listo
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary btn-primary--solid"
              onClick={(e) => handleToggle(selectedSet.id, e)}
            >
              Completar serie {selectedNumber}
            </button>
          )}
        </div>
      ) : sets.length === 0 ? (
        <div className="editor-card">
          <button
            type="button"
            className="btn-primary btn-primary--solid"
            onClick={onAddSet}
          >
            Agregar serie
          </button>
        </div>
      ) : (
        <div className="exercise-done-card">
          <PixelWaveOverlay
            triggerKey={Math.max(1, doneWave.key)}
            durationMs={960}
            pixelSize={5}
            direction="from-origin"
            origin={doneWave.origin}
            variant="celebrate"
          />
          <div className="exercise-done-card__badge">
            <PixelCheckBadge size={24} />
            <span>Ejercicio completo</span>
          </div>
          {nextExercise ? (
            <button
              type="button"
              className="btn-primary btn-primary--solid"
              onClick={() => onNextExercise(nextExercise)}
            >
              Siguiente: {nextExModel?.name ?? 'ejercicio'}
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary btn-primary--solid"
              onClick={onFinish}
            >
              Terminar entrenamiento
            </button>
          )}
        </div>
      )}
    </div>
  )
}
