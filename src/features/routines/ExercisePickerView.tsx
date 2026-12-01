import React, { useMemo, useState } from 'react'
import {
  type Exercise,
  MUSCLES,
  MUSCLE_LABELS,
  type Muscle,
} from '../../models/types'
import { exerciseHasHistory, matchesExercise, removeExercise } from '../../services/routineService'
import { useApp } from '../../store/AppContext'
import {
  IconArchive,
  IconCheckCircleFill,
  IconCircle,
  IconPlus,
  IconPlusCircle,
  IconSearch,
  IconTrash,
  IconX,
} from '../../components/Icons'
import { ActionSheet, Sheet } from '../../components/Sheet'
import { TechniqueSheet } from '../../components/TechniqueSheet'
import { ExerciseFormView } from './ExerciseFormView'

interface ExercisePickerViewProps {
  open: boolean
  mode: 'single' | 'multiple'
  onClose: () => void
  onPick: (exerciseIds: string[]) => void
}

/** RF-07, RF-08, RF-32 · Searchable, muscle-filtered exercise selector with technique sheet. */
export const ExercisePickerView: React.FC<ExercisePickerViewProps> = ({
  open,
  mode,
  onClose,
  onPick,
}) => {
  const { data, commit } = useApp()
  const [query, setQuery] = useState('')
  const [muscle, setMuscle] = useState<Muscle | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [technique, setTechnique] = useState<Exercise | null>(null)
  const [creating, setCreating] = useState(false)
  const [managing, setManaging] = useState<Exercise | null>(null)
  const [archivedBanner, setArchivedBanner] = useState(false)

  const filtered = useMemo(() => {
    return data.exercises
      .filter((ex) => !ex.isArchived && matchesExercise(ex, query, muscle))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  }, [data.exercises, query, muscle])

  const resetAndClose = () => {
    setQuery('')
    setMuscle(null)
    setSelectedIds([])
    setArchivedBanner(false)
    onClose()
  }

  const pick = (ex: Exercise) => {
    if (mode === 'single') {
      onPick([ex.id])
      resetAndClose()
      return
    }
    setSelectedIds((prev) =>
      prev.includes(ex.id) ? prev.filter((id) => id !== ex.id) : [...prev, ex.id],
    )
  }

  const confirmMultiple = () => {
    if (selectedIds.length === 0) return
    onPick(selectedIds)
    resetAndClose()
  }

  const handleRemove = (ex: Exercise) => {
    let outcome: string = 'deleted'
    commit((prev) => {
      const res = removeExercise(prev, ex.id)
      outcome = res.result
      return res.data
    })
    setSelectedIds((prev) => prev.filter((id) => id !== ex.id))
    if (outcome === 'archived') {
      setArchivedBanner(true)
      window.setTimeout(() => setArchivedBanner(false), 3200)
    }
  }

  return (
    <>
      <Sheet
        open={open}
        onClose={resetAndClose}
        title="Ejercicios"
        tall
        leftAction={
          <button type="button" className="icon-btn" onClick={resetAndClose}>
            Cancelar
          </button>
        }
        rightAction={
          mode === 'multiple' ? (
            <button
              type="button"
              className="icon-btn"
              disabled={selectedIds.length === 0}
              onClick={confirmMultiple}
            >
              {selectedIds.length === 0 ? 'Agregar' : `Agregar (${selectedIds.length})`}
            </button>
          ) : null
        }
      >
        <div className="stack-md">
          <div className="search-box">
            <IconSearch size={17} />
            <input
              type="search"
              placeholder="Buscar"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Buscar ejercicios"
            />
            {query && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => setQuery('')}
                style={{ display: 'flex', color: 'var(--text-secondary)' }}
              >
                <IconX size={16} />
              </button>
            )}
          </div>

          <div className="chips-scroll" role="tablist" aria-label="Filtrar por músculo">
            <button
              type="button"
              className={`chip ${muscle === null ? 'chip--active' : ''}`}
              onClick={() => setMuscle(null)}
            >
              Todos
            </button>
            {MUSCLES.map((m) => (
              <button
                key={m}
                type="button"
                className={`chip ${muscle === m ? 'chip--active' : ''}`}
                onClick={() => setMuscle((prev) => (prev === m ? null : m))}
              >
                {MUSCLE_LABELS[m]}
              </button>
            ))}
          </div>

          {archivedBanner && (
            <div className="toast" role="status">
              Ejercicio archivado (tiene historial). Podés restaurarlo desde Ajustes.
            </div>
          )}

          <div className="list-group">
            <button
              type="button"
              className="list-row list-row--interactive list-row--accent"
              onClick={() => setCreating(true)}
            >
              <IconPlus size={18} />
              <span>Crear ejercicio</span>
            </button>
          </div>

          <div className="list-group">
            {filtered.length === 0 ? (
              <div className="list-row">
                <span className="list-row__subtitle">Sin resultados para «{query}»</span>
              </div>
            ) : (
              filtered.map((ex) => {
                const isSelected = selectedIds.includes(ex.id)
                return (
                  <div key={ex.id} className="list-row" style={{ paddingRight: 8 }}>
                    <button
                      type="button"
                      className="list-row__main"
                      style={{ textAlign: 'left', padding: '2px 0' }}
                      aria-label={`${ex.name}, ver técnica`}
                      onClick={() => setTechnique(ex)}
                    >
                      <span className="list-row__title">{ex.name}</span>
                      <span className="list-row__subtitle">
                        {MUSCLE_LABELS[ex.primaryMuscle]}
                      </span>
                    </button>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                      {ex.isCustom && (
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ color: 'var(--text-tertiary)', minWidth: 36, padding: 0 }}
                          aria-label={`Opciones de ${ex.name}`}
                          onClick={() => setManaging(ex)}
                        >
                          {exerciseHasHistory(data, ex.id) ? (
                            <IconArchive size={17} />
                          ) : (
                            <IconTrash size={17} />
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        className="icon-btn"
                        style={{
                          color: isSelected ? 'var(--accent)' : 'var(--text-secondary)',
                          padding: 0,
                        }}
                        aria-label={isSelected ? `Quitar ${ex.name}` : `Elegir ${ex.name}`}
                        onClick={() => pick(ex)}
                      >
                        {mode === 'single' ? (
                          <IconPlusCircle size={25} />
                        ) : isSelected ? (
                          <IconCheckCircleFill size={25} />
                        ) : (
                          <IconCircle size={25} />
                        )}
                      </button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </Sheet>

      <TechniqueSheet exercise={technique} onClose={() => setTechnique(null)} />

      <ExerciseFormView
        open={creating}
        onClose={() => setCreating(false)}
        onCreate={(ex) => pick(ex)}
      />

      <ActionSheet
        open={!!managing}
        onClose={() => setManaging(null)}
        title={managing?.name}
        message={
          managing && exerciseHasHistory(data, managing.id)
            ? 'Tiene historial: se archiva y podés restaurarlo en Ajustes.'
            : 'Se borra de tus ejercicios y plantillas.'
        }
        actions={
          managing
            ? [
                {
                  label: exerciseHasHistory(data, managing.id)
                    ? 'Archivar ejercicio'
                    : 'Borrar ejercicio',
                  destructive: true,
                  onPress: () => handleRemove(managing),
                },
              ]
            : []
        }
      />
    </>
  )
}
