import React, { useState } from 'react'
import type { SessionTemplate } from '../../models/types'
import {
  activateRoutine,
  addSession,
  archiveRoutine,
  deleteRoutine,
  deleteSession,
  moveSession,
  orderedPlannedExercises,
  orderedSessions,
  renameRoutine,
  renameSession,
  unarchiveRoutine,
} from '../../services/routineService'
import { useApp } from '../../store/AppContext'
import {
  IconCheckCircleFill,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconChevronUp,
  IconEllipsis,
  IconPencil,
  IconPlus,
  IconTrash,
} from '../../components/Icons'
import { ActionSheet, PromptModal } from '../../components/Sheet'

interface RoutineDetailViewProps {
  routineId: string
  onBack: () => void
  onOpenSession: (sessionId: string) => void
}

/** RF-03, RF-04, RF-05 · Routine detail with reorderable sessions, activate, rename, archive/delete. */
export const RoutineDetailView: React.FC<RoutineDetailViewProps> = ({
  routineId,
  onBack,
  onOpenSession,
}) => {
  const { data, commit, exerciseById } = useApp()
  const [menuOpen, setMenuOpen] = useState(false)
  const [editingOrder, setEditingOrder] = useState(false)
  const [renamingRoutine, setRenamingRoutine] = useState(false)
  const [renamingSession, setRenamingSession] = useState<SessionTemplate | null>(null)
  const [deletingSession, setDeletingSession] = useState<SessionTemplate | null>(null)
  const [confirmingDeleteRoutine, setConfirmingDeleteRoutine] = useState(false)

  const routine = data.routines.find((r) => r.id === routineId)
  if (!routine) return null

  const sessions = orderedSessions(routine)

  return (
    <div className="anim-push-in" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <header className="nav-bar">
        <div className="nav-bar__left">
          <button type="button" className="back-btn" onClick={onBack}>
            <IconChevronLeft size={20} />
            <span>Rutinas</span>
          </button>
        </div>
        <div className="nav-bar__center">
          <h1 className="nav-bar__title">{routine.name}</h1>
        </div>
        <div className="nav-bar__right">
          {editingOrder ? (
            <button type="button" className="icon-btn" onClick={() => setEditingOrder(false)}>
              Listo
            </button>
          ) : (
            <>
              {!routine.isActive && (
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => commit((prev) => activateRoutine(prev, routine.id))}
                >
                  Activar
                </button>
              )}
              <button
                type="button"
                className="icon-btn"
                aria-label="Más opciones de rutina"
                onClick={() => setMenuOpen(true)}
              >
                <IconEllipsis size={20} />
              </button>
            </>
          )}
        </div>
      </header>

      <div className="screen-scroll">
        {routine.isActive && (
          <div style={{ marginBottom: 14 }}>
            <span className="badge-pill">
              <IconCheckCircleFill size={14} />
              Rutina activa
            </span>
          </div>
        )}

        <div className="list-section">
          <div className="list-section__header">
            <span>Sesiones</span>
            {sessions.length > 1 && !editingOrder && (
              <button
                type="button"
                style={{ color: 'var(--accent)', fontSize: 13, fontWeight: 600 }}
                onClick={() => setEditingOrder(true)}
              >
                Ordenar
              </button>
            )}
          </div>

          <div className="list-group">
            {sessions.map((session, idx) => {
              const names = orderedPlannedExercises(session)
                .map((p) => (p.exerciseId ? exerciseById.get(p.exerciseId)?.name : null))
                .filter((n): n is string => !!n)

              return (
                <div key={session.id} className="list-row">
                  <button
                    type="button"
                    className="list-row__main"
                    style={{ textAlign: 'left' }}
                    onClick={() => {
                      if (!editingOrder) onOpenSession(session.id)
                    }}
                  >
                    <span className="list-row__title">{session.name || 'Sin nombre'}</span>
                    {names.length > 0 ? (
                      <span
                        className="list-row__subtitle"
                        style={{
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {names.join(', ')}
                      </span>
                    ) : (
                      <span className="list-row__subtitle">Sin ejercicios</span>
                    )}
                  </button>

                  {editingOrder ? (
                    <div className="reorder-controls">
                      <button
                        type="button"
                        className="mini-icon-btn"
                        aria-label={`Renombrar ${session.name}`}
                        onClick={() => setRenamingSession(session)}
                      >
                        <IconPencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="mini-icon-btn"
                        disabled={idx === 0}
                        aria-label="Subir sesión"
                        onClick={() =>
                          commit((prev) => moveSession(prev, routine.id, idx, idx - 1))
                        }
                      >
                        <IconChevronUp size={16} />
                      </button>
                      <button
                        type="button"
                        className="mini-icon-btn"
                        disabled={idx === sessions.length - 1}
                        aria-label="Bajar sesión"
                        onClick={() =>
                          commit((prev) => moveSession(prev, routine.id, idx, idx + 1))
                        }
                      >
                        <IconChevronDown size={16} />
                      </button>
                      <button
                        type="button"
                        className="mini-icon-btn mini-icon-btn--danger"
                        aria-label={`Borrar ${session.name}`}
                        onClick={() => setDeletingSession(session)}
                      >
                        <IconTrash size={15} />
                      </button>
                    </div>
                  ) : (
                    <div className="list-row__trailing">
                      <IconChevronRight size={16} />
                    </div>
                  )}
                </div>
              )
            })}

            <button
              type="button"
              className="list-row list-row--interactive list-row--accent"
              onClick={() => commit((prev) => addSession(prev, routine.id))}
            >
              <IconPlus size={18} />
              <span>Agregar sesión</span>
            </button>
          </div>
        </div>
      </div>

      <ActionSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={routine.name}
        actions={[
          {
            label: 'Editar sesiones',
            onPress: () => setEditingOrder(true),
          },
          {
            label: 'Renombrar rutina',
            onPress: () => setRenamingRoutine(true),
          },
          routine.isArchived
            ? {
                label: 'Restaurar rutina',
                onPress: () => commit((prev) => unarchiveRoutine(prev, routine.id)),
              }
            : {
                label: 'Archivar rutina',
                onPress: () => commit((prev) => archiveRoutine(prev, routine.id)),
              },
          {
            label: 'Borrar rutina',
            destructive: true,
            onPress: () => setConfirmingDeleteRoutine(true),
          },
        ]}
      />

      <PromptModal
        open={renamingRoutine}
        title="Renombrar rutina"
        initialValue={routine.name}
        onCancel={() => setRenamingRoutine(false)}
        onConfirm={(val) => {
          setRenamingRoutine(false)
          commit((prev) => renameRoutine(prev, routine.id, val))
        }}
      />

      <PromptModal
        open={!!renamingSession}
        title="Renombrar sesión"
        initialValue={renamingSession?.name ?? ''}
        onCancel={() => setRenamingSession(null)}
        onConfirm={(val) => {
          if (renamingSession) {
            commit((prev) => renameSession(prev, routine.id, renamingSession.id, val))
          }
          setRenamingSession(null)
        }}
      />

      <ActionSheet
        open={!!deletingSession}
        onClose={() => setDeletingSession(null)}
        title={`¿Borrar ${deletingSession?.name ?? 'la sesión'}?`}
        message="Los entrenamientos pasados se conservan."
        actions={
          deletingSession
            ? [
                {
                  label: 'Borrar sesión',
                  destructive: true,
                  onPress: () =>
                    commit((prev) => deleteSession(prev, routine.id, deletingSession.id)),
                },
              ]
            : []
        }
      />

      <ActionSheet
        open={confirmingDeleteRoutine}
        onClose={() => setConfirmingDeleteRoutine(false)}
        title={`¿Borrar ${routine.name}?`}
        message="Los entrenamientos pasados se conservan."
        actions={[
          {
            label: 'Borrar rutina',
            destructive: true,
            onPress: () => {
              commit((prev) => deleteRoutine(prev, routine.id))
              onBack()
            },
          },
        ]}
      />
    </div>
  )
}
