import React, { useMemo, useState } from 'react'
import {
  LOAD_TYPE_META,
  MUSCLE_LABELS,
  WEIGHT_STEP_OPTIONS,
} from '../../models/types'
import { bestForExercise, exerciseSessions } from '../../services/bestSet'
import {
  formatDay,
  formatSetSummary,
  formatWeightWithUnit,
} from '../../services/format'
import { setExerciseWeightStepOverride } from '../../services/routineService'
import { useApp } from '../../store/AppContext'
import { IconChevronLeft, IconDumbbell } from '../../components/Icons'
import { TechniqueSheet } from '../../components/TechniqueSheet'

interface ExerciseDetailViewProps {
  exerciseId: string
  onBack: () => void
}

/** RF-28, RF-31, RF-32 · Exercise detail: best mark, editable weight step override, last 10 sessions. */
export const ExerciseDetailView: React.FC<ExerciseDetailViewProps> = ({
  exerciseId,
  onBack,
}) => {
  const { data, commit, exerciseById } = useApp()
  const [techniqueOpen, setTechniqueOpen] = useState(false)

  const exercise = exerciseById.get(exerciseId)
  const sessions = useMemo(
    () => (exercise ? exerciseSessions(exercise.id, data.workouts, undefined, 10) : []),
    [exercise, data.workouts],
  )
  const best = useMemo(
    () => (exercise ? bestForExercise(exercise, data.workouts) : null),
    [exercise, data.workouts],
  )

  if (!exercise) return null

  const loadMeta = LOAD_TYPE_META[exercise.loadType]
  const usesWeight = loadMeta.usesWeight

  return (
    <div className="anim-push-in" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <header className="nav-bar">
        <div className="nav-bar__left">
          <button type="button" className="back-btn" onClick={onBack}>
            <IconChevronLeft size={20} />
            <span>Atrás</span>
          </button>
        </div>
        <div className="nav-bar__center">
          <h1 className="nav-bar__title">{exercise.name}</h1>
          <p className="nav-bar__subtitle">{MUSCLE_LABELS[exercise.primaryMuscle]}</p>
        </div>
        <div className="nav-bar__right">
          <button
            type="button"
            className="icon-btn"
            aria-label="Ver técnica"
            onClick={() => setTechniqueOpen(true)}
          >
            <IconDumbbell size={20} />
          </button>
        </div>
      </header>

      <div className="screen-scroll">
        <div className="list-section">
          <div className="list-group">
            <div className="list-row">
              <span className="list-row__title">Mejor marca</span>
              <span className="list-row__trailing tabular" style={{ fontWeight: 650, color: 'var(--text-primary)' }}>
                {best ? formatSetSummary(best, usesWeight, loadMeta.isPerHand) : 'Sin marcas'}
              </span>
            </div>

            {usesWeight && (
              <label className="list-row">
                <span className="list-row__title">Paso de peso</span>
                <select
                  className="field-select"
                  value={exercise.weightStepOverride === null ? 'default' : String(exercise.weightStepOverride)}
                  onChange={(e) => {
                    const val = e.target.value === 'default' ? null : Number(e.target.value)
                    commit((prev) => setExerciseWeightStepOverride(prev, exercise.id, val))
                  }}
                >
                  <option value="default">
                    Catálogo ({formatWeightWithUnit(exercise.weightStep)})
                  </option>
                  {WEIGHT_STEP_OPTIONS.map((step) => (
                    <option key={step} value={String(step)}>
                      {formatWeightWithUnit(step)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>

        <div className="list-section">
          <div className="list-section__header">Últimas sesiones</div>
          <div className="list-group">
            {sessions.length === 0 ? (
              <div className="list-row">
                <span className="list-row__subtitle">Todavía no se hizo</span>
              </div>
            ) : (
              sessions.map((item) => (
                <div key={`${item.workoutId}-${item.performed.id}`} className="list-row">
                  <div className="list-row__main">
                    <span className="list-row__title" style={{ fontSize: 15 }}>
                      {formatDay(item.startedAt)}
                    </span>
                    <span className="list-row__subtitle tabular">
                      {item.completedSets
                        .map((s) => formatSetSummary(s, usesWeight, loadMeta.isPerHand))
                        .join(' · ')}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <TechniqueSheet
        exercise={techniqueOpen ? exercise : null}
        onClose={() => setTechniqueOpen(false)}
      />
    </div>
  )
}
