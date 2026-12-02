import React, { useMemo, useState } from 'react'
import {
  addDays,
  isValidLocalDateInput,
  parseLocalDateInput,
  toLocalDateInput,
} from '../../services/calendar'
import { formatDayWithWeekday } from '../../services/format'
import { createManualWorkout } from '../../services/historyService'
import { orderedSessions } from '../../services/routineService'
import { useApp } from '../../store/AppContext'
import { Sheet } from '../../components/Sheet'

interface ManualWorkoutViewProps {
  open: boolean
  onClose: () => void
  onCreate: (workoutId: string) => void
}

const ManualWorkoutSheet: React.FC<Omit<ManualWorkoutViewProps, 'open'>> = ({
  onClose,
  onCreate,
}) => {
  const { data, commit } = useApp()
  const [todayStr] = useState(() => toLocalDateInput(Date.now()))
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

  const selectedDateMs = isValidLocalDateInput(dateStr)
    ? parseLocalDateInput(dateStr)
    : parseLocalDateInput(todayStr)

  const handleCreate = () => {
    const selectedSession = sessions.find((s) => s.id === sessionId) ?? null
    const safeStr = isValidLocalDateInput(dateStr) ? dateStr : todayStr
    const dateMs = parseLocalDateInput(safeStr > todayStr ? todayStr : safeStr)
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
      open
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
          <div className="list-row__main">
            <span className="list-row__title">Fecha</span>
            <span className="list-row__subtitle">{formatDayWithWeekday(selectedDateMs)}</span>
          </div>
          <input
            type="date"
            className="field-date"
            max={todayStr}
            value={dateStr}
            onChange={(e) => {
              if (isValidLocalDateInput(e.target.value)) {
                setDateStr(e.target.value > todayStr ? todayStr : e.target.value)
              }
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

/** RF-36 / D-121 · Log a workout on a past date, preloaded and ready to edit. */
export const ManualWorkoutView: React.FC<ManualWorkoutViewProps> = ({
  open,
  onClose,
  onCreate,
}) => {
  if (!open) return null
  return <ManualWorkoutSheet onClose={onClose} onCreate={onCreate} />
}
