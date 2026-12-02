import React, { useState } from 'react'
import { LIMITS, type PlannedExercise } from '../../models/types'
import { formatClock, formatSpokenDuration } from '../../services/format'
import {
  addExercisesToSession,
  deletePlannedExercise,
  movePlannedExercise,
  orderedPlannedExercises,
  renameSession,
  updatePlannedExercise,
} from '../../services/routineService'
import { useApp } from '../../store/AppContext'
import {
  IconChevronDown,
  IconChevronLeft,
  IconChevronUp,
  IconPencil,
  IconPlus,
  IconTrash,
} from '../../components/Icons'
import { PromptModal } from '../../components/Sheet'
import { ValueStepper } from '../../components/ValueStepper'
import { ExercisePickerView } from './ExercisePickerView'

interface SessionEditorViewProps {
  routineId: string
  sessionId: string
  onBack: () => void
}

/** RF-06 · Session editor with expandable target sets/reps/rest and reorder/delete controls. */
export const SessionEditorView: React.FC<SessionEditorViewProps> = ({
  routineId,
  sessionId,
  onBack,
}) => {
  const { data, commit, exerciseById } = useApp()
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [isEditingOrder, setIsEditingOrder] = useState(false)
  const [renaming, setRenaming] = useState(false)

  const routine = data.routines.find((r) => r.id === routineId)
  const session = routine?.sessions.find((s) => s.id === sessionId)
  if (!routine || !session) return null

  const plannedList = orderedPlannedExercises(session)

  const patchPlanned = (
    planned: PlannedExercise,
    patch: Partial<Pick<PlannedExercise, 'targetSets' | 'targetReps' | 'restSeconds'>>,
  ) => {
    commit((prev) => updatePlannedExercise(prev, routineId, sessionId, planned.id, patch))
  }

  return (
    <div className="anim-push-in" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <header className="nav-bar">
        <div className="nav-bar__left">
          <button type="button" className="back-btn" onClick={onBack}>
            <IconChevronLeft size={20} />
            <span>{routine.name}</span>
          </button>
        </div>
        <div className="nav-bar__center">
          <button
            type="button"
            onClick={() => setRenaming(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%' }}
            aria-label="Renombrar sesión"
          >
            <h1 className="nav-bar__title">{session.name || 'Sin nombre'}</h1>
            <IconPencil size={14} />
          </button>
        </div>
        <div className="nav-bar__right">
          {plannedList.length > 0 && (
            <button
              type="button"
              className="icon-btn"
              onClick={() => setIsEditingOrder((v) => !v)}
            >
              {isEditingOrder ? 'Listo' : 'Editar'}
            </button>
          )}
        </div>
      </header>

      <div className="screen-scroll">
        <div className="list-section">
          <div className="list-group">
            {plannedList.map((planned, idx) => {
              const ex = planned.exerciseId ? exerciseById.get(planned.exerciseId) : undefined
              const isExpanded = expandedId === planned.id && !isEditingOrder
              return (
                <div key={planned.id} className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <button
                      type="button"
                      className="list-row__main"
                      style={{ textAlign: 'left', minHeight: 40, justifyContent: 'center' }}
                      onClick={() => {
                        if (isEditingOrder) return
                        setExpandedId((prev) => (prev === planned.id ? null : planned.id))
                      }}
                    >
                      <span className="list-row__title">{ex?.name ?? 'Ejercicio borrado'}</span>
                      <span className="list-row__subtitle tabular">
                        {planned.targetSets} × {planned.targetReps} · {formatClock(planned.restSeconds)}
                      </span>
                    </button>

                    {isEditingOrder ? (
                      <div className="reorder-controls">
                        <button
                          type="button"
                          className="mini-icon-btn"
                          disabled={idx === 0}
                          aria-label="Subir ejercicio"
                          onClick={() =>
                            commit((prev) =>
                              movePlannedExercise(prev, routineId, sessionId, idx, idx - 1),
                            )
                          }
                        >
                          <IconChevronUp size={16} />
                        </button>
                        <button
                          type="button"
                          className="mini-icon-btn"
                          disabled={idx === plannedList.length - 1}
                          aria-label="Bajar ejercicio"
                          onClick={() =>
                            commit((prev) =>
                              movePlannedExercise(prev, routineId, sessionId, idx, idx + 1),
                            )
                          }
                        >
                          <IconChevronDown size={16} />
                        </button>
                        <button
                          type="button"
                          className="mini-icon-btn mini-icon-btn--danger"
                          aria-label="Quitar ejercicio"
                          onClick={() =>
                            commit((prev) =>
                              deletePlannedExercise(prev, routineId, sessionId, planned.id),
                            )
                          }
                        >
                          <IconTrash size={15} />
                        </button>
                      </div>
                    ) : (
                      <span
                        style={{
                          color: 'var(--text-tertiary)',
                          transform: isExpanded ? 'rotate(180deg)' : 'none',
                          transition: 'transform 180ms',
                          display: 'flex',
                        }}
                      >
                        <IconChevronDown size={16} />
                      </span>
                    )}
                  </div>

                  {isExpanded && (
                    <div
                      className="stack-sm anim-expand-in"
                      style={{
                        marginTop: 10,
                        paddingTop: 10,
                        borderTop: '1px solid var(--separator)',
                      }}
                    >
                      <ValueStepper
                        value={planned.targetSets}
                        min={LIMITS.setsMin}
                        max={LIMITS.setsMax}
                        ariaLabel="Series"
                        ariaValueText={`${planned.targetSets}`}
                        label={
                          <span>
                            {planned.targetSets === 1 ? '1 serie' : `${planned.targetSets} series`}
                          </span>
                        }
                        onChange={(targetSets) => patchPlanned(planned, { targetSets })}
                      />
                      <ValueStepper
                        value={planned.targetReps}
                        min={LIMITS.repsMin}
                        max={LIMITS.repsMax}
                        ariaLabel="Repeticiones"
                        ariaValueText={`${planned.targetReps}`}
                        label={<span>{planned.targetReps} reps</span>}
                        onChange={(targetReps) => patchPlanned(planned, { targetReps })}
                      />
                      <ValueStepper
                        value={planned.restSeconds}
                        min={LIMITS.restMin}
                        max={LIMITS.restMax}
                        step={15}
                        ariaLabel="Descanso"
                        ariaValueText={formatSpokenDuration(planned.restSeconds)}
                        label={<span>Descanso · {formatClock(planned.restSeconds)}</span>}
                        onChange={(restSeconds) => patchPlanned(planned, { restSeconds })}
                      />
                      <button
                        type="button"
                        className="list-row--danger"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          minHeight: 40,
                          fontSize: 14,
                          paddingTop: 4,
                        }}
                        onClick={() =>
                          commit((prev) =>
                            deletePlannedExercise(prev, routineId, sessionId, planned.id),
                          )
                        }
                      >
                        <IconTrash size={15} />
                        <span>Quitar de la sesión</span>
                      </button>
                    </div>
                  )}
                </div>
              )
            })}

            <button
              type="button"
              className="list-row list-row--interactive list-row--accent"
              onClick={() => setPicking(true)}
            >
              <IconPlus size={18} />
              <span>Agregar ejercicio</span>
            </button>
          </div>
        </div>
      </div>

      <ExercisePickerView
        open={picking}
        mode="multiple"
        onClose={() => setPicking(false)}
        onPick={(ids) => {
          commit((prev) => addExercisesToSession(prev, routineId, sessionId, ids))
        }}
      />

      <PromptModal
        open={renaming}
        title="Renombrar sesión"
        initialValue={session.name}
        onCancel={() => setRenaming(false)}
        onConfirm={(val) => {
          setRenaming(false)
          commit((prev) => renameSession(prev, routineId, sessionId, val))
        }}
      />
    </div>
  )
}
