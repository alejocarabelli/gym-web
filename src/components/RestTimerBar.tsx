import React, { useEffect, useRef, useState } from 'react'
import { formatClock, formatSpokenDuration } from '../services/format'
import { NumericText } from './NumericText'

interface RestTimerBarProps {
  endsAt: number
  /** Reference duration in seconds for the live Liquid Glass fill progress. */
  totalSeconds?: number
  onAdjust: (deltaSeconds: number) => void
  onSkip: () => void
  onFinish: () => void
}

/**
 * RF-17 / D-103 / D-117 · Floating Liquid Glass rest countdown calculated strictly
 * against `endsAt - Date.now()`, surviving screen lock, app switch, or page reload.
 * Includes a live Liquid Glass fluid fill that drains smoothly as rest counts down.
 */
export const RestTimerBar: React.FC<RestTimerBarProps> = ({
  endsAt,
  totalSeconds = 90,
  onAdjust,
  onSkip,
  onFinish,
}) => {
  const computeRemainingMs = (target: number) => Math.max(0, target - Date.now())
  const [remainingMs, setRemainingMs] = useState(() => computeRemainingMs(endsAt))
  const [peakTotalMs, setPeakTotalMs] = useState(() =>
    Math.max(1000, totalSeconds * 1000, computeRemainingMs(endsAt)),
  )
  const finishedForRef = useRef<number | null>(null)
  const onFinishRef = useRef(onFinish)

  useEffect(() => {
    onFinishRef.current = onFinish
  })

  useEffect(() => {
    const sync = () => {
      const remMs = computeRemainingMs(endsAt)
      setRemainingMs(remMs)
      setPeakTotalMs((prev) => Math.max(prev, totalSeconds * 1000, remMs))
      if (remMs <= 0 && finishedForRef.current !== endsAt) {
        finishedForRef.current = endsAt
        onFinishRef.current()
      }
    }

    sync()
    const id = window.setInterval(sync, 200)
    const onVis = () => {
      if (document.visibilityState === 'visible') sync()
    }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('focus', sync)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('focus', sync)
    }
  }, [endsAt, totalSeconds])

  const remaining = Math.ceil(remainingMs / 1000)
  if (remaining <= 0) return null

  const fillPct = Math.max(0, Math.min(100, (remainingMs / Math.max(1000, peakTotalMs)) * 100))

  return (
    <div className="rest-timer-wrap" role="region" aria-label="Descanso">
      <div className="rest-timer">
        <div
          className="rest-timer__liquid"
          style={{ width: `${fillPct.toFixed(2)}%` }}
          aria-hidden="true"
        />

        <button
          type="button"
          className="rest-timer__adj tabular"
          aria-label="Restar 15 segundos"
          onClick={() => onAdjust(-15)}
        >
          −15
        </button>

        <NumericText
          text={formatClock(remaining)}
          value={remaining}
          className="rest-timer__clock rounded-num"
          ariaLabel={`Descanso, ${formatSpokenDuration(remaining)}`}
        />

        <button
          type="button"
          className="rest-timer__adj tabular"
          aria-label="Sumar 15 segundos"
          onClick={() => onAdjust(15)}
        >
          +15
        </button>

        <button type="button" className="rest-timer__skip" onClick={onSkip}>
          Saltar
        </button>
      </div>
    </div>
  )
}
