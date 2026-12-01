import React, { useState } from 'react'
import {
  type Exercise,
  LOAD_TYPES,
  LOAD_TYPE_META,
  type LoadType,
  MUSCLES,
  MUSCLE_LABELS,
  type Muscle,
  WEIGHT_STEP_OPTIONS,
} from '../../models/types'
import { formatWeightWithUnit } from '../../services/format'
import { createCustomExercise } from '../../services/routineService'
import { useApp } from '../../store/AppContext'
import { Sheet } from '../../components/Sheet'

interface ExerciseFormViewProps {
  open: boolean
  onClose: () => void
  onCreate: (exercise: Exercise) => void
}

/** RF-08 · Create a custom exercise. */
export const ExerciseFormView: React.FC<ExerciseFormViewProps> = ({
  open,
  onClose,
  onCreate,
}) => {
  const { commit } = useApp()
  const [name, setName] = useState('')
  const [muscle, setMuscle] = useState<Muscle>('chest')
  const [loadType, setLoadType] = useState<LoadType>('machine')
  const [weightStep, setWeightStep] = useState<number>(LOAD_TYPE_META.machine.suggestedWeightStep)

  const trimmed = name.trim()

  const handleLoadTypeChange = (next: LoadType) => {
    setLoadType(next)
    setWeightStep(LOAD_TYPE_META[next].suggestedWeightStep)
  }

  const handleSave = () => {
    if (!trimmed) return
    let created: Exercise | null = null
    commit((prev) => {
      const res = createCustomExercise(prev, {
        name: trimmed,
        primaryMuscle: muscle,
        loadType,
        weightStep,
      })
      created = res.exercise
      return res.data
    })
    setName('')
    setMuscle('chest')
    setLoadType('machine')
    setWeightStep(LOAD_TYPE_META.machine.suggestedWeightStep)
    if (created) onCreate(created)
    onClose()
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Nuevo ejercicio"
      leftAction={
        <button type="button" className="icon-btn" onClick={onClose}>
          Cancelar
        </button>
      }
      rightAction={
        <button
          type="button"
          className="icon-btn"
          disabled={!trimmed}
          onClick={handleSave}
        >
          Guardar
        </button>
      }
    >
      <div className="list-group">
        <div className="list-row">
          <input
            type="text"
            className="field-input"
            placeholder="Nombre"
            value={name}
            autoFocus
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <label className="list-row">
          <span className="list-row__title">Músculo principal</span>
          <select
            className="field-select"
            value={muscle}
            onChange={(e) => setMuscle(e.target.value as Muscle)}
          >
            {MUSCLES.map((m) => (
              <option key={m} value={m}>
                {MUSCLE_LABELS[m]}
              </option>
            ))}
          </select>
        </label>

        <label className="list-row">
          <span className="list-row__title">Tipo de carga</span>
          <select
            className="field-select"
            value={loadType}
            onChange={(e) => handleLoadTypeChange(e.target.value as LoadType)}
          >
            {LOAD_TYPES.map((lt) => (
              <option key={lt} value={lt}>
                {LOAD_TYPE_META[lt].displayName}
              </option>
            ))}
          </select>
        </label>

        {LOAD_TYPE_META[loadType].usesWeight && (
          <label className="list-row">
            <span className="list-row__title">Paso de peso</span>
            <select
              className="field-select"
              value={weightStep}
              onChange={(e) => setWeightStep(Number(e.target.value))}
            >
              {WEIGHT_STEP_OPTIONS.map((step) => (
                <option key={step} value={step}>
                  {formatWeightWithUnit(step)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </Sheet>
  )
}
