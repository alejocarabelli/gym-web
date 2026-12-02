import React, { useCallback, useEffect, useRef } from 'react'
import { hapticSelection } from '../services/haptics'
import { IconMinus, IconPlus } from './Icons'

/**
 * Press-and-hold repeating button hook (used in ValueStepper and WeightRuler).
 */
export function useRepeatPress(callback: () => void, disabled: boolean) {
  const cbRef = useRef(callback)
  cbRef.current = callback

  const timeoutRef = useRef<number | null>(null)
  const intervalRef = useRef<number | null>(null)
  const suppressNextClickRef = useRef(false)
  const resetSuppressTimerRef = useRef<number | null>(null)

  const stop = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  const scheduleSuppressReset = useCallback(() => {
    if (resetSuppressTimerRef.current !== null) {
      window.clearTimeout(resetSuppressTimerRef.current)
    }
    resetSuppressTimerRef.current = window.setTimeout(() => {
      suppressNextClickRef.current = false
      resetSuppressTimerRef.current = null
    }, 60)
  }, [])

  useEffect(() => {
    return () => {
      stop()
      if (resetSuppressTimerRef.current !== null) {
        window.clearTimeout(resetSuppressTimerRef.current)
      }
    }
  }, [stop])

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (disabled || e.button !== 0) return
      // Avoid e.preventDefault() so iOS Safari still delivers the trusted click to the
      // haptic <label> switch overlay on pointerup; CSS user-select/touch-action prevents selection.
      suppressNextClickRef.current = true
      if (resetSuppressTimerRef.current !== null) {
        window.clearTimeout(resetSuppressTimerRef.current)
        resetSuppressTimerRef.current = null
      }
      cbRef.current()
      stop()
      timeoutRef.current = window.setTimeout(() => {
        intervalRef.current = window.setInterval(() => {
          cbRef.current()
        }, 90)
      }, 360)
    },
    [disabled, stop],
  )

  const handleRelease = useCallback(() => {
    stop()
    if (suppressNextClickRef.current) {
      scheduleSuppressReset()
    }
  }, [scheduleSuppressReset, stop])

  const onClick = useCallback(() => {
    if (disabled) return
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false
      if (resetSuppressTimerRef.current !== null) {
        window.clearTimeout(resetSuppressTimerRef.current)
        resetSuppressTimerRef.current = null
      }
      return
    }
    cbRef.current()
  }, [disabled])

  return {
    onPointerDown,
    onPointerUp: handleRelease,
    onPointerLeave: handleRelease,
    onPointerCancel: handleRelease,
    onClick,
  }
}

interface ValueStepperProps {
  value: number
  min: number
  max: number
  step?: number
  label: React.ReactNode
  ariaLabel: string
  ariaValueText: string
  onChange: (next: number) => void
}

/** D-125 & RNF-07: Custom 44x44 px stepper buttons with hold-to-repeat. */
export const ValueStepper: React.FC<ValueStepperProps> = ({
  value,
  min,
  max,
  step = 1,
  label,
  ariaLabel,
  ariaValueText,
  onChange,
}) => {
  const canDec = value > min
  const canInc = value < max

  const dec = useCallback(() => {
    const next = Math.max(min, Math.round((value - step) * 1000) / 1000)
    if (next !== value) {
      hapticSelection()
      onChange(next)
    }
  }, [min, onChange, step, value])

  const inc = useCallback(() => {
    const next = Math.min(max, Math.round((value + step) * 1000) / 1000)
    if (next !== value) {
      hapticSelection()
      onChange(next)
    }
  }, [max, onChange, step, value])

  const decPress = useRepeatPress(dec, !canDec)
  const incPress = useRepeatPress(inc, !canInc)

  return (
    <div className="value-stepper" aria-label={`${ariaLabel}, ${ariaValueText}`}>
      <div className="value-stepper__label tabular">{label}</div>
      <div className="value-stepper__controls">
        <button
          type="button"
          className="circle-step-btn"
          disabled={!canDec}
          aria-label={`Restar ${ariaLabel.toLowerCase()}`}
          {...decPress}
        >
          <IconMinus size={18} />
        </button>
        <button
          type="button"
          className="circle-step-btn"
          disabled={!canInc}
          aria-label={`Sumar ${ariaLabel.toLowerCase()}`}
          {...incPress}
        >
          <IconPlus size={18} />
        </button>
      </div>
    </div>
  )
}
