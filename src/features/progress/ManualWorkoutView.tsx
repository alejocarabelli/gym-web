import React, { useMemo, useState } from 'react'
import { addDays, parseLocalDateInput, toLocalDateInput } from '../../services/calendar'
import { createManualWorkout } from '../../services/historyService'
import { orderedSessions } from '../../services/routineService'
import { useApp } from '../../store/AppContext'
import { Sheet } from '../../components/Sheet'

interface ManualWorkoutViewProps {
  open: boolean
  onClose: () => void
  onCreate: (workoutId: string) => void
}

/** RF-36 / D-121 · Log a workout on a past date, preloaded and ready to edit. */
export const ManualWorkoutView: React.FC<ManualWorkoutViewProps> = ({
  open,
  onClose,
  onCreate,
}) => {
  const { data, commit } = useApp()
  const todayStr = toLocalDateInput(Date.now())
  const [dateStr, setDateStr] = useState(() => toLocalDateInput(addDays(Date.now(), -1)))
  const [sessionId, setSessionId] = useState<string>('')

  const activeRoutine = useMemo(
    () => data.routines.find((r) => r.isActive && !r.isArchived),
    [data.routines],
  )
  const sessions = useMemo(
    () => (activeRoutine ? orderedSessions(activeRoutine) : []),
    [activeRoutine],
  )

  const handleCreate = () => {
    const selectedSession = sessions.find((s) => s.id === sessionId) ?? null
    const dateMs = parseLocalDateInput(dateStr || todayStr)
    let createdId = ''
    commit((prev) => {
      const res = createManualWorkout(prev, dateMs, selectedSession)
      createdId = res.workout.id
      return res.data
    })
    onClose()
    if (createdId) onCreate(createdId)
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Otro día"
      leftAction={
        <button type="button" className="icon-btn" onClick={onClose}>
          Cancelar
        </button>
      }
      rightAction={
        <button type="button" className="icon-btn" onClick={handleCreate}>
          Crear
        </button>
      }
    >
      <div className="list-group">
        <label className="list-row">
          <span className="list-row__title">Fecha</span>
          <input
            type="date"
            max={todayStr}
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            style={{
              border: 'none',
              background: 'var(--bg-fill-tertiary)',
              borderRadius: 10,
              padding: '8px 12px',
              fontSize: 16,
              color: 'var(--text-primary)',
            }}
          />
        </label>

        <label className="list-row">
          <span className="list-row__title">Sesión</span>
          <select
            className="field-select"
            value={sessionId}
            onChange={(e) => setSessionId(e.target.value)}
          >
            <option value="">Vacío</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>
    </Sheet>
  )
}
