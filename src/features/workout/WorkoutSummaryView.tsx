import React from 'react'
import { formatDuration, formatVolume } from '../../services/format'
import type { WorkoutSummary } from '../../services/workoutSummary'
import { IconSealCheck } from '../../components/Icons'

interface WorkoutSummaryViewProps {
  name: string
  summary: WorkoutSummary
  onDone: () => void
}

/** RF-22 / L-07 · Post-workout completion summary. */
export const WorkoutSummaryView: React.FC<WorkoutSummaryViewProps> = ({
  name,
  summary,
  onDone,
}) => {
  return (
    <div className="workout-cover">
      <div className="summary-screen">
        <div className="summary-screen__body">
          <div className="summary-screen__icon">
            <IconSealCheck size={76} />
          </div>
          <h1 className="summary-screen__title">{name}</h1>
          <div className="stats-row">
            <div className="stat-box">
              <span className="stat-box__val tabular">{formatDuration(summary.durationMs)}</span>
              <span className="stat-box__label">Duración</span>
            </div>
            <div className="stat-box">
              <span className="stat-box__val tabular">{summary.completedSets}</span>
              <span className="stat-box__label">Series</span>
            </div>
            <div className="stat-box">
              <span className="stat-box__val tabular">{formatVolume(summary.volumeKg)}</span>
              <span className="stat-box__label">Volumen</span>
            </div>
          </div>
        </div>

        <button type="button" className="btn-primary btn-primary--solid" onClick={onDone}>
          Listo
        </button>
      </div>
    </div>
  )
}
