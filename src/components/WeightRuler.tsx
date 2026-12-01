import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { hapticSelection } from '../services/haptics'
import { formatWeight, formatWeightSpoken } from '../services/format'
import { cleanWeight, roundWeight, rulerExtent } from '../services/weightRange'
import { IconMinus, IconPlus } from './Icons'
import { PromptModal } from './Sheet'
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
 * D-129 / RF-14 · Horizontal inertia weight ruler with centered value, − / + buttons,
 * wheel-perspective tick scaling, auto-expanding upper extent, and tap-to-type input.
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
  const isProgrammaticRef = useRef(false)
  const progTimerRef = useRef<number | null>(null)
  const lastEmittedWeightRef = useRef<number | null>(null)
  const lastWeightRef = useRef(weight)

  useEffect(() => {
    lastWeightRef.current = weight
  }, [weight])

  const upper = Math.max(rulerExtent(weight, safeStep), extraUpper)
  const tickCount = Math.round(upper / safeStep)
  const labelEvery = Math.max(1, Math.round((safeStep >= 5 ? 10 : 5) / safeStep))
  const indexOf = useCallback((w: number) => Math.max(0, Math.round(w / safeStep)), [safeStep])
  const activeTickIndex = indexOf(weight)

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

  const scrollToTick = useCallback((idx: number, smooth: boolean) => {
    const el = scrollRef.current
    if (!el) return
    const targetLeft = idx * TICK_WIDTH
    if (Math.abs(el.scrollLeft - targetLeft) < 1) return

    isProgrammaticRef.current = true
    if (progTimerRef.current !== null) window.clearTimeout(progTimerRef.current)
    el.scrollTo({ left: targetLeft, behavior: smooth ? 'smooth' : 'auto' })
    progTimerRef.current = window.setTimeout(
      () => {
        isProgrammaticRef.current = false
      },
      smooth ? 320 : 60,
    )
  }, [])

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

  useEffect(() => {
    return () => {
      if (progTimerRef.current !== null) window.clearTimeout(progTimerRef.current)
    }
  }, [])

  const handleScroll = useCallback(() => {
    if (isProgrammaticRef.current) return
    const el = scrollRef.current
    if (!el) return
    const idx = Math.max(0, Math.min(tickCount, Math.round(el.scrollLeft / TICK_WIDTH)))
    if (idx !== indexOf(lastWeightRef.current)) {
      const nextWeight = cleanWeight(idx * safeStep)
      lastEmittedWeightRef.current = nextWeight
      lastWeightRef.current = nextWeight
      onChange(nextWeight)
    }
    if (idx > tickCount - 20) {
      setExtraUpper((prev) => cleanWeight(Math.max(prev, upper) + Math.max(50, upper / 2)))
    }
  }, [indexOf, onChange, safeStep, tickCount, upper])

  const stepDown = useCallback(() => {
    hapticSelection()
    lastEmittedWeightRef.current = null
    onChange(roundWeight(lastWeightRef.current - safeStep, safeStep))
  }, [onChange, safeStep])

  const stepUp = useCallback(() => {
    hapticSelection()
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

  const halfVisibleTicks = Math.max(6, viewportWidth / (2 * TICK_WIDTH))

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
          <span className="weight-ruler__number rounded-num">{formatWeight(weight)}</span>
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
            className="weight-ruler__track"
            style={{ paddingLeft: `${sidePad}px`, paddingRight: `${sidePad}px` }}
          >
            {ticks.map((i) => {
              const isMajor = i % labelEvery === 0
              const distNorm = Math.min(1, Math.abs(i - activeTickIndex) / halfVisibleTicks)
              const barScaleY = 1 - distNorm * 0.38
              const tickOpacity = 1 - distNorm * 0.55
              return (
                <div
                  key={i}
                  className="weight-ruler__tick"
                  style={{ opacity: tickOpacity }}
                >
                  <div
                    className={`weight-ruler__bar ${isMajor ? 'weight-ruler__bar--major' : ''}`}
                    style={{ transform: `scaleY(${barScaleY.toFixed(3)})` }}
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
