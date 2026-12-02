import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { playDetentTick, unlockAudio } from '../services/audioFeedback'
import { hapticSelection, isIOSDevice } from '../services/haptics'
import { SliderHapticOverlay } from './SliderHapticOverlay'

interface RepsPickerProps {
  reps: number
  min?: number
  max?: number
  onChange: (reps: number) => void
}

const VISIBLE_ITEMS = 7

/**
 * RF-15 / D-129 · Horizontal scrollable number strip with centered petrol pill.
 * Tapping any visible number selects it immediately (±1 is a single tap),
 * and dragging emits tactile tick feedback on every rep step.
 */
export const RepsPicker: React.FC<RepsPickerProps> = ({
  reps,
  min = 1,
  max = 100,
  onChange,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [viewportWidth, setViewportWidth] = useState(320)
  const isProgrammaticRef = useRef(false)
  const progTimerRef = useRef<number | null>(null)
  const lastEmittedRepsRef = useRef<number | null>(null)
  const lastRepsRef = useRef(reps)
  const iosMode = isIOSDevice()

  useEffect(() => {
    lastRepsRef.current = reps
  }, [reps])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const update = () => setViewportWidth(el.clientWidth || 320)
    update()
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update)
      ro.observe(el)
      return () => ro.disconnect()
    }
  }, [])

  const cellWidth = Math.max(40, viewportWidth / VISIBLE_ITEMS)
  const sidePad = Math.max(0, (viewportWidth - cellWidth) / 2)
  const maxIndex = Math.max(0, max - min)

  const scrollToReps = useCallback(
    (value: number, smooth: boolean) => {
      const el = scrollRef.current
      if (!el) return
      const targetLeft = (value - min) * cellWidth
      if (Math.abs(el.scrollLeft - targetLeft) < 1) return

      isProgrammaticRef.current = true
      if (progTimerRef.current !== null) window.clearTimeout(progTimerRef.current)
      el.scrollTo({ left: targetLeft, behavior: smooth ? 'smooth' : 'auto' })
      progTimerRef.current = window.setTimeout(
        () => {
          if (scrollRef.current && Math.abs(scrollRef.current.scrollLeft - targetLeft) > 2) {
            scrollRef.current.scrollLeft = targetLeft
          }
          isProgrammaticRef.current = false
        },
        smooth ? 280 : 60,
      )
    },
    [cellWidth, min],
  )

  const prevViewportRef = useRef(viewportWidth)
  const mountedRef = useRef(false)
  useEffect(() => {
    const resized = prevViewportRef.current !== viewportWidth
    prevViewportRef.current = viewportWidth

    if (!resized && lastEmittedRepsRef.current === reps) {
      lastEmittedRepsRef.current = null
      return
    }
    lastEmittedRepsRef.current = null
    scrollToReps(reps, mountedRef.current && !resized)
    mountedRef.current = true
  }, [reps, scrollToReps, viewportWidth])

  useEffect(() => {
    return () => {
      if (progTimerRef.current !== null) window.clearTimeout(progTimerRef.current)
    }
  }, [])

  const processScrollPosition = useCallback(
    (scrollLeft: number, fromNativeScroll: boolean) => {
      if (fromNativeScroll && isProgrammaticRef.current) return
      if (!fromNativeScroll) {
        isProgrammaticRef.current = false
        if (progTimerRef.current !== null) {
          window.clearTimeout(progTimerRef.current)
          progTimerRef.current = null
        }
      }
      const idx = Math.round(scrollLeft / cellWidth)
      const next = Math.min(max, Math.max(min, min + idx))
      if (next !== lastRepsRef.current) {
        lastEmittedRepsRef.current = next
        lastRepsRef.current = next
        if (fromNativeScroll) hapticSelection()
        playDetentTick(1.18)
        onChange(next)
      }
    },
    [cellWidth, max, min, onChange],
  )

  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    processScrollPosition(el.scrollLeft, true)
  }, [processScrollPosition])

  const handleDragScroll = useCallback(
    (scrollLeft: number) => {
      processScrollPosition(scrollLeft, false)
    },
    [processScrollPosition],
  )

  const getCurrentIndex = useCallback(
    () => Math.max(0, Math.min(maxIndex, lastRepsRef.current - min)),
    [maxIndex, min],
  )

  const handleOverlayTap = useCallback(
    (clientX: number) => {
      const el = scrollRef.current
      if (!el) return false
      const rect = el.getBoundingClientRect()
      const trackX = el.scrollLeft + (clientX - rect.left) - sidePad
      const idx = Math.max(0, Math.min(maxIndex, Math.floor(trackX / cellWidth)))
      const next = min + idx
      if (next === lastRepsRef.current) return false
      playDetentTick(1.18)
      lastEmittedRepsRef.current = null
      onChange(next)
      return true
    },
    [cellWidth, maxIndex, min, onChange, sidePad],
  )

  const numbers = useMemo(() => {
    const arr: number[] = []
    for (let n = min; n <= max; n++) arr.push(n)
    return arr
  }, [min, max])

  return (
    <div className="reps-picker" aria-label={`Repeticiones, ${reps}`}>
      <div
        className="reps-picker__pill"
        style={{ width: `${Math.min(48, cellWidth)}px` }}
        aria-hidden="true"
      />
      <div ref={scrollRef} className="reps-picker__scroll" onScroll={handleScroll}>
        <div
          className="reps-picker__track"
          style={{ paddingLeft: `${sidePad}px`, paddingRight: `${sidePad}px` }}
        >
          {numbers.map((value) => {
            const dist = Math.abs(value - reps)
            return (
              <button
                key={value}
                type="button"
                data-haptic={iosMode ? 'off' : undefined}
                className={`reps-picker__item tabular ${
                  dist === 0
                    ? 'reps-picker__item--active'
                    : dist === 1
                      ? 'reps-picker__item--near'
                      : ''
                }`}
                style={{ width: `${cellWidth}px` }}
                aria-label={`${value} repeticiones`}
                aria-pressed={dist === 0}
                onClick={() => {
                  unlockAudio()
                  hapticSelection()
                  playDetentTick(1.18)
                  lastEmittedRepsRef.current = null
                  onChange(value)
                }}
              >
                {value}
              </button>
            )
          })}
        </div>
      </div>
      <SliderHapticOverlay
        scrollRef={scrollRef}
        stepPx={cellWidth}
        getCurrentIndex={getCurrentIndex}
        maxIndex={maxIndex}
        onScrollPosition={handleDragScroll}
        onTap={handleOverlayTap}
      />
    </div>
  )
}
