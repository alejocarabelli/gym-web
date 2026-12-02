import React, { useEffect, useLayoutEffect, useRef } from 'react'
import { unlockAudio } from '../services/audioFeedback'
import { isIOSDevice } from '../services/haptics'

/**
 * WebKit's `CheckboxSwitch::handleTouchEvent` (Source/WebCore/html/CheckboxSwitch.cpp)
 * enters native `SwitchTrigger::PointerTracking` 200ms after `touchstart` on iOS,
 * firing real `UIImpactFeedbackGenerator` Taptic Engine pulses on every visual state flip
 * during `touchmove` — bypassing iOS 26.5+'s programmatic `.click()` restriction without
 * breaking smooth scrolling.
 *
 * This overlay captures horizontal drag on iOS slider tracks (WeightRuler & RepsPicker),
 * drives 120fps scroll + momentum deceleration + tick snapping, and flips the switch's
 * geometry across its midpoint (`±600px` from the finger) in lockstep with every discrete
 * step boundary crossed so each tick produces a crisp native Taptic Engine click.
 */
export interface SliderHapticOverlayProps {
  /** Scroll container driven by horizontal touch dragging on iOS. */
  scrollRef: React.RefObject<HTMLDivElement | null>
  /** Pixel width of a single discrete tick/item. */
  stepPx: number
  /** Current discrete step index (0..maxIndex). */
  getCurrentIndex: () => number
  /** Maximum valid discrete step index. */
  maxIndex: number
  /** Called every drag/momentum frame with the updated scrollLeft. */
  onScrollPosition: (scrollLeft: number) => void
  /** Optional handler for stationary taps (returns true if tap changed the value). */
  onTap?: (clientX: number, clientY: number) => boolean
  /** Force mounting on non-iOS browsers (for automated tests). */
  force?: boolean
}

const SWITCH_HOLD_READY_MS = 205
const SWITCH_OFFSET_PX = 600
const SWITCH_W = 52
const SWITCH_H = 32
const MOVE_THRESHOLD_PX = 4

export const SliderHapticOverlay: React.FC<SliderHapticOverlayProps> = ({
  scrollRef,
  stepPx,
  getCurrentIndex,
  maxIndex,
  onScrollPosition,
  onTap,
  force = false,
}) => {
  const enabled = force || isIOSDevice()
  const layerRef = useRef<HTMLDivElement | null>(null)
  const clipRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const latestRef = useRef({
    stepPx,
    getCurrentIndex,
    maxIndex,
    onScrollPosition,
    onTap,
  })
  useLayoutEffect(() => {
    latestRef.current = {
      stepPx,
      getCurrentIndex,
      maxIndex,
      onScrollPosition,
      onTap,
    }
  })

  // Ensure the native HTML `switch` attribute is present on the checkbox element.
  useLayoutEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.setAttribute('switch', '')
    input.setAttribute('form', '')
  }, [enabled])

  useEffect(() => {
    if (!enabled) return
    const layer = layerRef.current
    const clip = clipRef.current
    const input = inputRef.current
    if (!layer || !clip || !input) return

    let activeTouchId: number | null = null
    let layerRect: DOMRect | null = null
    let startClientX = 0
    let startClientY = 0
    let startScrollLeft = 0
    let startTime = 0
    let moved = false
    let didChangeTick = false
    let pendingTick = false
    let visuallyOn = false
    let lastTickIndex = 0
    let rafId: number | null = null
    let resetTimerId: number | null = null
    const velSamples: Array<{ x: number; t: number }> = []

    const cancelMomentum = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
        rafId = null
      }
    }

    const restoreFullOverlay = () => {
      clip.style.width = ''
      clip.style.height = ''
      clip.style.transform = ''
    }

    const positionSwitch = (localX: number, localY: number, isOn: boolean, flush: boolean) => {
      const left = isOn ? localX - SWITCH_OFFSET_PX : localX + SWITCH_OFFSET_PX
      const top = localY - SWITCH_H / 2
      clip.style.width = `${SWITCH_W}px`
      clip.style.height = `${SWITCH_H}px`
      clip.style.transform = `translate3d(${left}px, ${top}px, 0)`
      if (flush) {
        // Flush RenderBox transform synchronously before WebKit's defaultEventHandler
        // computes `absoluteToLocal` in CheckboxSwitch::handleTouchEvent.
        void clip.getBoundingClientRect()
      }
    }

    const stopBubble = (e: Event) => e.stopPropagation()

    const findTouch = (list: TouchList, id: number): Touch | null => {
      for (let i = 0; i < list.length; i++) {
        const t = list.item(i)
        if (t && t.identifier === id) return t
      }
      return null
    }

    const startMomentumAndSnap = (initialVelocityPxPerMs: number) => {
      const scrollEl = scrollRef.current
      if (!scrollEl) return

      let pos = scrollEl.scrollLeft
      let vel = Math.abs(initialVelocityPxPerMs) >= 0.25 ? initialVelocityPxPerMs : 0
      let prevTs = performance.now()
      let snapping = vel === 0
      let snapStartPos = pos
      let snapTargetPos = pos
      let snapStartTs = prevTs

      const beginSnap = (now: number) => {
        const { stepPx: step, maxIndex: maxIdx } = latestRef.current
        const clampedIdx = Math.max(0, Math.min(maxIdx, Math.round(pos / step)))
        snapStartPos = pos
        snapTargetPos = clampedIdx * step
        snapStartTs = now
        snapping = true
      }

      if (snapping) {
        beginSnap(prevTs)
      }

      const tick = (now: number) => {
        const el = scrollRef.current
        if (!el) {
          rafId = null
          return
        }
        const dt = Math.min(32, Math.max(1, now - prevTs))
        prevTs = now
        const { stepPx: step, maxIndex: maxIdx, onScrollPosition: report } = latestRef.current
        const maxScroll = maxIdx * step

        if (!snapping) {
          pos += vel * dt
          if (pos <= 0) {
            pos = 0
            vel = 0
          } else if (pos >= maxScroll) {
            pos = maxScroll
            vel = 0
          } else {
            vel *= Math.pow(0.9, dt / 16.67)
          }

          el.scrollLeft = pos
          report(pos)

          if (Math.abs(vel) < 0.08) {
            beginSnap(now)
          }
          rafId = window.requestAnimationFrame(tick)
          return
        }

        const progress = Math.min(1, (now - snapStartTs) / 140)
        // Smooth cubic ease-out onto the exact tick center.
        const eased = 1 - Math.pow(1 - progress, 3)
        pos = snapStartPos + (snapTargetPos - snapStartPos) * eased
        el.scrollLeft = pos
        report(pos)

        if (progress < 1) {
          rafId = window.requestAnimationFrame(tick)
        } else {
          el.scrollLeft = snapTargetPos
          report(snapTargetPos)
          el.style.scrollSnapType = ''
          rafId = null
        }
      }

      rafId = window.requestAnimationFrame(tick)
    }

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return
      const touch = e.touches.item(0)
      const scrollEl = scrollRef.current
      if (!touch || !scrollEl) return

      unlockAudio()
      cancelMomentum()
      if (resetTimerId !== null) {
        window.clearTimeout(resetTimerId)
        resetTimerId = null
      }

      // Reset checked state safely before WebKit starts its 200ms held timer.
      input.disabled = false
      if (input.checked) input.checked = false

      activeTouchId = touch.identifier
      layerRect = layer.getBoundingClientRect()
      startClientX = touch.clientX
      startClientY = touch.clientY
      startScrollLeft = scrollEl.scrollLeft
      startTime = performance.now()
      moved = false
      didChangeTick = false
      pendingTick = false
      visuallyOn = false
      lastTickIndex = latestRef.current.getCurrentIndex()
      velSamples.length = 0
      velSamples.push({ x: touch.clientX, t: startTime })

      // Prevent native scroll-snap from fighting direct 120fps drag writes.
      scrollEl.style.scrollSnapType = 'none'

      // Move the switch to the RIGHT of touchStart so WebKit's 200ms startSwitchPointerTracking
      // computes localStartX = -600 < 0 and keeps changePosition = width / 2 cleanly.
      const localX = touch.clientX - layerRect.left
      const localY = touch.clientY - layerRect.top
      positionSwitch(localX, localY, false, true)
    }

    const onTouchMove = (e: TouchEvent) => {
      if (activeTouchId === null) return
      const touch = findTouch(e.touches, activeTouchId)
      const scrollEl = scrollRef.current
      if (!touch || !scrollEl || !layerRect) return

      const now = performance.now()
      const dx = touch.clientX - startClientX
      const dy = touch.clientY - startClientY
      if (!moved && (Math.abs(dx) > MOVE_THRESHOLD_PX || Math.abs(dy) > MOVE_THRESHOLD_PX)) {
        moved = true
      }

      velSamples.push({ x: touch.clientX, t: now })
      while (velSamples.length > 2 && now - velSamples[0].t > 80) {
        velSamples.shift()
      }

      const {
        stepPx: step,
        maxIndex: maxIdx,
        getCurrentIndex: getIdx,
        onScrollPosition: report,
      } = latestRef.current

      if (moved) {
        const maxScroll = maxIdx * step
        const nextScrollLeft = Math.max(0, Math.min(maxScroll, startScrollLeft - dx))
        scrollEl.scrollLeft = nextScrollLeft
        report(nextScrollLeft)
      }

      const currIdx = getIdx()
      const tickCrossed = currIdx !== lastTickIndex
      if (tickCrossed) {
        lastTickIndex = currIdx
        didChangeTick = true
      }

      const elapsed = now - startTime
      let flipped = false
      if (elapsed >= SWITCH_HOLD_READY_MS) {
        if (tickCrossed || pendingTick) {
          pendingTick = false
          visuallyOn = !visuallyOn
          flipped = true
        }
      } else if (tickCrossed) {
        pendingTick = true
      }

      const localX = touch.clientX - layerRect.left
      const localY = touch.clientY - layerRect.top
      // Flush layout synchronously whenever WebKit pointer tracking is active (>= 205ms)
      // so CheckboxSwitch::handleTouchEvent sees the updated side immediately.
      positionSwitch(localX, localY, visuallyOn, elapsed >= SWITCH_HOLD_READY_MS || flipped)
    }

    const finishGesture = (e: TouchEvent, cancelled: boolean) => {
      if (activeTouchId === null) return
      const touch = findTouch(e.changedTouches, activeTouchId)
      if (!touch) return

      activeTouchId = null
      const scrollEl = scrollRef.current
      let suppressReleaseHaptic = cancelled

      if (!cancelled) {
        if (!moved) {
          const tappedChanged = latestRef.current.onTap
            ? latestRef.current.onTap(startClientX, startClientY)
            : false
          if (!tappedChanged) {
            suppressReleaseHaptic = true
          }
          if (scrollEl) scrollEl.style.scrollSnapType = ''
        } else {
          if (!didChangeTick) {
            suppressReleaseHaptic = true
          }
          let releaseVel = 0
          if (velSamples.length >= 2) {
            const first = velSamples[0]
            const last = velSamples[velSamples.length - 1]
            const dt = last.t - first.t
            if (dt > 4 && performance.now() - last.t < 75) {
              // Invert finger dx/dt because dragging finger left scrolls right (+scrollLeft).
              releaseVel = -(last.x - first.x) / dt
            }
          }
          startMomentumAndSnap(releaseVel)
        }
      } else if (scrollEl) {
        scrollEl.style.scrollSnapType = ''
      }

      if (suppressReleaseHaptic) {
        // Prevent WebKit's CheckboxSwitch::handleTouchEvent from dispatching a simulated click haptic.
        input.disabled = true
      }

      resetTimerId = window.setTimeout(() => {
        resetTimerId = null
        input.disabled = false
        input.checked = false
        restoreFullOverlay()
      }, 24)
    }

    const onTouchEnd = (e: TouchEvent) => finishGesture(e, false)
    const onTouchCancel = (e: TouchEvent) => finishGesture(e, true)

    input.addEventListener('click', stopBubble)
    input.addEventListener('input', stopBubble)
    input.addEventListener('change', stopBubble)
    input.addEventListener('touchstart', onTouchStart, { capture: true, passive: true })
    input.addEventListener('touchmove', onTouchMove, { capture: true, passive: true })
    input.addEventListener('touchend', onTouchEnd, { capture: true, passive: true })
    input.addEventListener('touchcancel', onTouchCancel, { capture: true, passive: true })

    return () => {
      cancelMomentum()
      if (resetTimerId !== null) window.clearTimeout(resetTimerId)
      input.removeEventListener('click', stopBubble)
      input.removeEventListener('input', stopBubble)
      input.removeEventListener('change', stopBubble)
      input.removeEventListener('touchstart', onTouchStart, true)
      input.removeEventListener('touchmove', onTouchMove, true)
      input.removeEventListener('touchend', onTouchEnd, true)
      input.removeEventListener('touchcancel', onTouchCancel, true)
      restoreFullOverlay()
    }
  }, [enabled, scrollRef])

  if (!enabled) return null

  return (
    <div ref={layerRef} className="slider-haptic-layer" aria-hidden="true">
      <div ref={clipRef} className="slider-haptic-clip">
        <input
          ref={inputRef}
          type="checkbox"
          tabIndex={-1}
          aria-hidden="true"
          className="slider-haptic-input"
          data-slider-haptic-input=""
        />
      </div>
    </div>
  )
}
