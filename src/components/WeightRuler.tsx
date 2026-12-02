import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { playDetentTick, unlockAudio } from '../services/audioFeedback'
import { hapticSelection } from '../services/haptics'
import { formatWeight, formatWeightSpoken } from '../services/format'
import { cleanWeight, roundWeight, rulerExtent } from '../services/weightRange'
import { IconMinus, IconPlus } from './Icons'
import { NumericText } from './NumericText'
import { PromptModal } from './Sheet'
import { SliderHapticOverlay } from './SliderHapticOverlay'
import { useRepeatPress } from './ValueStepper'

interface WeightRulerProps {
  weight: number
  step: number
  isPerHand?: boolean
  label?: string
  onChange: (weightKg: number) => void
}

const TICK_WIDTH = 16

/**
 * D-129 / RF-14 · Horizontal inertia weight ruler with centered rolling NumericText value,
 * − / + hold-to-repeat buttons, pixel-by-pixel continuous 120fps wheel perspective
 * (matching SwiftUI `.scrollTransition(.interactive)`), auto-expanding upper extent,
 * and tap-to-type input.
 */
export const WeightRuler: React.FC<WeightRulerProps> = ({
  weight,
  step,
  isPerHand = false,
  label = 'Peso',
  onChange,
}) => {
  const safeStep = step > 0 ? step : 1
  const [extraUpper, setExtraUpper] = useState(0)
  const [typingOpen, setTypingOpen] = useState(false)
  const [viewportWidth, setViewportWidth] = useState(320)

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const trackRef = useRef<HTMLDivElement | null>(null)
  const isProgrammaticRef = useRef(false)
  const progTimerRef = useRef<number | null>(null)
  const lastEmittedWeightRef = useRef<number | null>(null)
  const lastWeightRef = useRef(weight)
  const lastVisualWindowRef = useRef<{ start: number; end: number }>({ start: 0, end: -1 })

  useEffect(() => {
    lastWeightRef.current = weight
  }, [weight])

  const upper = Math.max(rulerExtent(weight, safeStep), extraUpper)
  const tickCount = Math.round(upper / safeStep)
  const labelEvery = Math.max(1, Math.round((safeStep >= 5 ? 10 : 5) / safeStep))
  const indexOf = useCallback((w: number) => Math.max(0, Math.round(w / safeStep)), [safeStep])

  // Measure viewport width so padding centers tick 0 and tick N accurately under the needle.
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

  const sidePad = Math.max(0, viewportWidth / 2 - TICK_WIDTH / 2)
  const halfVisibleTicks = Math.max(6, viewportWidth / (2 * TICK_WIDTH))

  /**
   * Drives continuous pixel-by-pixel wheel perspective directly on the ~28 visible ticks
   * (zero React re-renders per scroll frame, matching SwiftUI's `scaleEffect(1 - phase * 0.4)`
   * anchored at top and `opacity(1 - phase * 0.6)`).
   */
  const applyWheelVisuals = useCallback(
    (scrollLeft: number) => {
      const track = trackRef.current
      if (!track) return
      const children = track.children
      const total = children.length
      if (total === 0) return

      const floatIdx = scrollLeft / TICK_WIDTH
      const radius = halfVisibleTicks + 3
      const nextStart = Math.max(0, Math.floor(floatIdx - radius))
      const nextEnd = Math.min(total - 1, Math.ceil(floatIdx + radius))

      // Also clamp any ticks that just scrolled outside the previous visible window
      const prev = lastVisualWindowRef.current
      const loopStart = prev.end >= prev.start ? Math.min(prev.start, nextStart) : nextStart
      const loopEnd = prev.end >= prev.start ? Math.max(prev.end, nextEnd) : nextEnd
      const safeEnd = Math.min(total - 1, loopEnd)

      for (let i = loopStart; i <= safeEnd; i++) {
        const tickEl = children[i] as HTMLElement | undefined
        if (!tickEl) continue
        const distNorm = Math.min(1, Math.abs(i - floatIdx) / halfVisibleTicks)
        const opacity = 1 - distNorm * 0.6
        const scaleY = 1 - distNorm * 0.4
        tickEl.style.opacity = opacity.toFixed(3)
        const barEl = tickEl.firstElementChild as HTMLElement | null
        if (barEl) {
          barEl.style.transform = `scaleY(${scaleY.toFixed(3)})`
        }
      }

      lastVisualWindowRef.current = { start: nextStart, end: nextEnd }
    },
    [halfVisibleTicks],
  )

  const scrollToTick = useCallback(
    (idx: number, smooth: boolean) => {
      const el = scrollRef.current
      if (!el) return
      const targetLeft = idx * TICK_WIDTH
      if (Math.abs(el.scrollLeft - targetLeft) < 1) {
        applyWheelVisuals(el.scrollLeft)
        return
      }

      isProgrammaticRef.current = true
      if (progTimerRef.current !== null) window.clearTimeout(progTimerRef.current)
      el.scrollTo({ left: targetLeft, behavior: smooth ? 'smooth' : 'auto' })
      if (!smooth) {
        applyWheelVisuals(targetLeft)
      }
      progTimerRef.current = window.setTimeout(
        () => {
          isProgrammaticRef.current = false
          if (scrollRef.current) applyWheelVisuals(scrollRef.current.scrollLeft)
        },
        smooth ? 320 : 60,
      )
    },
    [applyWheelVisuals],
  )

  // Position immediately on mount or layout resize without fighting user scroll.
  const prevViewportRef = useRef(viewportWidth)
  const mountedRef = useRef(false)
  useEffect(() => {
    const resized = prevViewportRef.current !== viewportWidth
    prevViewportRef.current = viewportWidth

    if (!resized && lastEmittedWeightRef.current === weight) {
      lastEmittedWeightRef.current = null
      return
    }
    lastEmittedWeightRef.current = null
    const target = indexOf(weight)
    const shouldSmooth = mountedRef.current && !resized
    scrollToTick(target, shouldSmooth)
    mountedRef.current = true
  }, [weight, indexOf, scrollToTick, viewportWidth])

  // Ensure initial & newly expanded ticks always have exact perspective before paint.
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    lastVisualWindowRef.current = { start: 0, end: -1 }
    applyWheelVisuals(el.scrollLeft)
  }, [applyWheelVisuals, tickCount, viewportWidth])

  useEffect(() => {
    return () => {
      if (progTimerRef.current !== null) window.clearTimeout(progTimerRef.current)
    }
  }, [])

  const processScrollPosition = useCallback(
    (scrollLeft: number, fromNativeScroll: boolean) => {
      // Always update pixel-by-pixel wheel curve (including during smooth +/- scroll!)
      applyWheelVisuals(scrollLeft)

      if (fromNativeScroll && isProgrammaticRef.current) return
      if (!fromNativeScroll) {
        isProgrammaticRef.current = false
        if (progTimerRef.current !== null) {
          window.clearTimeout(progTimerRef.current)
          progTimerRef.current = null
        }
      }

      const idx = Math.max(0, Math.min(tickCount, Math.round(scrollLeft / TICK_WIDTH)))
      if (idx !== indexOf(lastWeightRef.current)) {
        const nextWeight = cleanWeight(idx * safeStep)
        lastEmittedWeightRef.current = nextWeight
        lastWeightRef.current = nextWeight
        if (fromNativeScroll) hapticSelection()
        playDetentTick(1)
        onChange(nextWeight)
      }
      if (idx > tickCount - 20) {
        setExtraUpper((prev) => cleanWeight(Math.max(prev, upper) + Math.max(50, upper / 2)))
      }
    },
    [applyWheelVisuals, indexOf, onChange, safeStep, tickCount, upper],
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
    () => Math.max(0, Math.min(tickCount, indexOf(lastWeightRef.current))),
    [indexOf, tickCount],
  )

  const stepDown = useCallback(() => {
    unlockAudio()
    hapticSelection()
    playDetentTick(0.92)
    lastEmittedWeightRef.current = null
    onChange(roundWeight(lastWeightRef.current - safeStep, safeStep))
  }, [onChange, safeStep])

  const stepUp = useCallback(() => {
    unlockAudio()
    hapticSelection()
    playDetentTick(1.06)
    lastEmittedWeightRef.current = null
    onChange(roundWeight(lastWeightRef.current + safeStep, safeStep))
  }, [onChange, safeStep])

  const decPress = useRepeatPress(stepDown, weight <= 0)
  const incPress = useRepeatPress(stepUp, false)

  const ticks = useMemo(() => {
    const items: number[] = []
    for (let i = 0; i <= tickCount; i++) items.push(i)
    return items
  }, [tickCount])

  const handleCommitTyped = (raw: string) => {
    setTypingOpen(false)
    const normalized = raw.replace(',', '.').trim()
    const parsed = Number.parseFloat(normalized)
    if (!Number.isFinite(parsed) || parsed < 0) return
    hapticSelection()
    lastEmittedWeightRef.current = null
    onChange(roundWeight(parsed, safeStep))
  }

  return (
    <div
      className="weight-ruler"
      aria-label={`${label}, ${formatWeightSpoken(weight)}${isPerHand ? ' cada una' : ''}`}
    >
      <div className="editor-section-label">
        {label} · de a {formatWeight(safeStep)} kg
      </div>

      <div className="weight-ruler__header">
        <button
          type="button"
          className="circle-step-btn"
          disabled={weight <= 0}
          aria-label={`Restar ${formatWeight(safeStep)} kilos`}
          {...decPress}
        >
          <IconMinus size={20} />
        </button>

        <button
          type="button"
          className="weight-ruler__value-btn"
          aria-label={`Escribir ${label.toLowerCase()} exacto`}
          onClick={() => {
            hapticSelection()
            setTypingOpen(true)
          }}
        >
          <NumericText
            text={formatWeight(weight)}
            value={weight}
            className="weight-ruler__number rounded-num"
          />
          <span className="weight-ruler__unit">{isPerHand ? 'kg c/u' : 'kg'}</span>
        </button>

        <button
          type="button"
          className="circle-step-btn"
          aria-label={`Sumar ${formatWeight(safeStep)} kilos`}
          {...incPress}
        >
          <IconPlus size={20} />
        </button>
      </div>

      <div className="weight-ruler__viewport">
        <div className="weight-ruler__needle" aria-hidden="true" />
        <div ref={scrollRef} className="weight-ruler__scroll" onScroll={handleScroll}>
          <div
            ref={trackRef}
            className="weight-ruler__track"
            style={{ paddingLeft: `${sidePad}px`, paddingRight: `${sidePad}px` }}
          >
            {ticks.map((i) => {
              const isMajor = i % labelEvery === 0
              return (
                <div key={i} className="weight-ruler__tick">
                  <div
                    className={`weight-ruler__bar ${isMajor ? 'weight-ruler__bar--major' : ''}`}
                  />
                  {isMajor && (
                    <span className="weight-ruler__tick-label tabular">
                      {formatWeight(cleanWeight(i * safeStep))}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
        <SliderHapticOverlay
          scrollRef={scrollRef}
          stepPx={TICK_WIDTH}
          getCurrentIndex={getCurrentIndex}
          maxIndex={tickCount}
          onScrollPosition={handleDragScroll}
        />
      </div>

      <PromptModal
        open={typingOpen}
        title={label}
        placeholder="kg"
        initialValue={formatWeight(weight)}
        inputMode="decimal"
        confirmLabel="OK"
        onCancel={() => setTypingOpen(false)}
        onConfirm={handleCommitTyped}
      />
    </div>
  )
}
