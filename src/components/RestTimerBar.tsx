import React, { useEffect, useRef, useState } from 'react'
import { formatClock, formatSpokenDuration } from '../services/format'
import { NumericText } from './NumericText'

interface RestTimerBarProps {
  endsAt: number
  onAdjust: (deltaSeconds: number) => void
  onSkip: () => void
  onFinish: () => void
}

/**
 * RF-17 / D-103 / D-117 · Floating Liquid Glass rest countdown calculated strictly
 * against `endsAt - Date.now()`, surviving screen lock, app switch, or page reload.
 */
export const RestTimerBar: React.FC<RestTimerBarProps> = ({
  endsAt,
  onAdjust,
  onSkip,
  onFinish,
}) => {
  const computeRemaining = (target: number) => Math.max(0, Math.ceil((target - Date.now()) / 1000))
  const [remaining, setRemaining] = useState(() => computeRemaining(endsAt))
  const finishedForRef = useRef<number | null>(null)
  const onFinishRef = useRef(onFinish)
  onFinishRef.current = onFinish

  useEffect(() => {
    const sync = () => {
      const rem = computeRemaining(endsAt)
      setRemaining(rem)
      if (rem === 0 && finishedForRef.current !== endsAt) {
        finishedForRef.current = endsAt
        onFinishRef.current()
      }
    }

    sync()
    const id = window.setInterval(sync, 250)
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
  }, [endsAt])

  if (remaining <= 0) return null

  return (
    <div className="rest-timer-wrap" role="region" aria-label="Descanso">
      <div className="rest-timer">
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
