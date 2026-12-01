import React from 'react'
import { LOAD_TYPE_META, type PerformedExercise, type Workout } from '../../models/types'
import { formatWeightWithUnit } from '../../services/format'
import { orderedPerformedExercises, orderedSets } from '../../services/workoutService'
import { useApp } from '../../store/AppContext'
import { IconCheck, IconPlus } from '../../components/Icons'
import { Sheet } from '../../components/Sheet'

interface ExerciseListSheetProps {
  open: boolean
  workout: Workout
  currentId: string | null
  onClose: () => void
  onSelect: (performed: PerformedExercise) => void
  onAdd: () => void
}

/** D-129 · Full list of exercises in the active workout with completion status. */
export const ExerciseListSheet: React.FC<ExerciseListSheetProps> = ({
  open,
  workout,
  currentId,
  onClose,
  onSelect,
  onAdd,
}) => {
  const { exerciseById } = useApp()
  const exercises = orderedPerformedExercises(workout)
  const doneExercises = exercises.filter(
    (p) => p.sets.length > 0 && p.sets.every((s) => s.isCompleted),
  ).length

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={workout.sessionName}
      rightAction={
        <button type="button" className="icon-btn" onClick={onClose}>
          Cerrar
        </button>
      }
    >
      <div className="list-section">
        <div className="list-group">
          {exercises.map((performed, idx) => {
            const ex = performed.exerciseId ? exerciseById.get(performed.exerciseId) : undefined
            const sets = orderedSets(performed)
            const done = sets.filter((s) => s.isCompleted).length
            const isDone = sets.length > 0 && done === sets.length
            const isCurrent = performed.id === currentId
            const usesWeight = ex ? LOAD_TYPE_META[ex.loadType].usesWeight : true
            const refSet = sets.find((s) => !s.isCompleted) ?? sets[sets.length - 1]
            const countText = sets.length === 1 ? '1 serie' : `${sets.length} series`
            const detail =
              usesWeight && refSet
                ? `${countText} · ${formatWeightWithUnit(refSet.weightKg)}`
                : countText

            return (
              <button
                key={performed.id}
                type="button"
                className={`list-row list-row--interactive ${
                  isCurrent ? 'list-row--selected' : ''
                }`}
                onClick={() => {
                  onSelect(performed)
                  onClose()
                }}
              >
                <span
                  className={`set-row__badge tabular ${
                    isDone ? 'set-row__badge--selected' : ''
                  }`}
                  style={isCurrent && !isDone ? { color: 'var(--accent)' } : undefined}
                >
                  {isDone ? <IconCheck size={14} /> : idx + 1}
                </span>

                <div className="list-row__main">
                  <span className="list-row__title">{ex?.name ?? 'Ejercicio'}</span>
                  <span className="list-row__subtitle tabular">{detail}</span>
                </div>

                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 650,
                    color: isDone || isCurrent ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {isDone
                    ? 'Hecho'
                    : done > 0
                      ? `${done} de ${sets.length}`
                      : isCurrent
                        ? 'Ahora'
                        : ''}
                </span>
              </button>
            )
          })}
        </div>
        <div className="list-section__footer">
          {doneExercises} de {exercises.length} ejercicios hechos
        </div>
      </div>

      <div className="list-group">
        <button
          type="button"
          className="list-row list-row--interactive list-row--accent"
          onClick={() => {
            onClose()
            onAdd()
          }}
        >
          <IconPlus size={18} />
          <span>Agregar ejercicio</span>
        </button>
      </div>
    </Sheet>
  )
}
