import React, { useEffect, useMemo, useState } from 'react'
import { createRoutine, orderedSessions } from '../../services/routineService'
import { useApp } from '../../store/AppContext'
import { IconCheckCircleFill, IconChevronRight, IconPlus, IconRoutines } from '../../components/Icons'
import { PromptModal } from '../../components/Sheet'
import { RoutineDetailView } from './RoutineDetailView'
import { SessionEditorView } from './SessionEditorView'

type RoutinesRoute =
  | { screen: 'list' }
  | { screen: 'routine'; routineId: string }
  | { screen: 'session'; routineId: string; sessionId: string }

/** RF-03, RF-04 · Routines tab showing active routine first, other routines, and archived routines. */
export const RoutinesView: React.FC = () => {
  const { data, commit, pendingNewRoutine, clearNewRoutineRequest } = useApp()
  const [route, setRoute] = useState<RoutinesRoute>({ screen: 'list' })
  const [creating, setCreating] = useState(false)
  const [showArchived, setShowArchived] = useState(false)

  useEffect(() => {
    if (pendingNewRoutine) {
      clearNewRoutineRequest()
      setRoute({ screen: 'list' })
      setCreating(true)
    }
  }, [pendingNewRoutine, clearNewRoutineRequest])

  const { visible, archived } = useMemo(() => {
    const active = data.routines
      .filter((r) => !r.isArchived)
      .sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1
        return b.createdAt - a.createdAt
      })
    const arch = data.routines
      .filter((r) => r.isArchived)
      .sort((a, b) => b.createdAt - a.createdAt)
    return { visible: active, archived: arch }
  }, [data.routines])

  if (route.screen === 'session') {
    return (
      <SessionEditorView
        routineId={route.routineId}
        sessionId={route.sessionId}
        onBack={() => setRoute({ screen: 'routine', routineId: route.routineId })}
      />
    )
  }

  if (route.screen === 'routine') {
    return (
      <RoutineDetailView
        routineId={route.routineId}
        onBack={() => setRoute({ screen: 'list' })}
        onOpenSession={(sessionId) =>
          setRoute({ screen: 'session', routineId: route.routineId, sessionId })
        }
      />
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <header className="nav-bar nav-bar--large">
        <div className="nav-bar__left" />
        <div className="nav-bar__right">
          <button
            type="button"
            className="icon-btn"
            aria-label="Nueva rutina"
            onClick={() => setCreating(true)}
          >
            <IconPlus size={22} />
          </button>
        </div>
      </header>

      <div className="screen-scroll">
        <h1 className="large-title">Rutinas</h1>

        {visible.length === 0 ? (
          <div className="empty-state">
            <IconRoutines size={44} className="empty-state__icon" />
            <h2 className="empty-state__title">Sin rutinas</h2>
            <button
              type="button"
              className="btn-primary"
              style={{ maxWidth: 240 }}
              onClick={() => setCreating(true)}
            >
              Crear rutina
            </button>
          </div>
        ) : (
          <div className="list-section">
            <div className="list-group">
              {visible.map((routine) => {
                const count = orderedSessions(routine).length
                return (
                  <button
                    key={routine.id}
                    type="button"
                    className="list-row list-row--interactive"
                    onClick={() => setRoute({ screen: 'routine', routineId: routine.id })}
                  >
                    <div className="list-row__main">
                      <span className="list-row__title">{routine.name}</span>
                      <span className="list-row__subtitle">
                        {count === 1 ? '1 sesión' : `${count} sesiones`}
                      </span>
                    </div>
                    <div className="list-row__trailing">
                      {routine.isActive && (
                        <span className="badge-pill">
                          <IconCheckCircleFill size={13} />
                          Activa
                        </span>
                      )}
                      <IconChevronRight size={16} />
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {archived.length > 0 && (
          <div className="list-section">
            <div className="list-section__header">
              <button
                type="button"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  color: 'var(--text-secondary)',
                  fontSize: 13,
                  fontWeight: 600,
                  textTransform: 'uppercase',
                }}
                onClick={() => setShowArchived((v) => !v)}
              >
                <span>Archivadas ({archived.length})</span>
              </button>
            </div>
            {showArchived && (
              <div className="list-group">
                {archived.map((routine) => (
                  <button
                    key={routine.id}
                    type="button"
                    className="list-row list-row--interactive"
                    onClick={() => setRoute({ screen: 'routine', routineId: routine.id })}
                  >
                    <div className="list-row__main">
                      <span className="list-row__title">{routine.name}</span>
                      <span className="list-row__subtitle">
                        {routine.sessions.length === 1
                          ? '1 sesión'
                          : `${routine.sessions.length} sesiones`}
                      </span>
                    </div>
                    <div className="list-row__trailing">
                      <IconChevronRight size={16} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <PromptModal
        open={creating}
        title="Nueva rutina"
        placeholder="Ej.: Empuje / Tirón / Pierna"
        initialValue=""
        confirmLabel="Crear"
        onCancel={() => setCreating(false)}
        onConfirm={(name) => {
          setCreating(false)
          if (!name.trim()) return
          let createdId = ''
          commit((prev) => {
            const res = createRoutine(prev, name)
            createdId = res.routine.id
            return res.data
          })
          if (createdId) setRoute({ screen: 'routine', routineId: createdId })
        }}
      />
    </div>
  )
}
