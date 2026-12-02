/**
 * Interactive Liquid Glass + Backlit Button pointer tracker.
 * Updates `--press-x` / `--press-y` CSS variables on primary/glass buttons at the exact
 * touch or pointer coordinate so the localized specular liquid light and backlit halo
 * bloom directly beneath the user's thumb (compatible with iOS direct-tap haptic overlays).
 */

const FX_SELECTOR =
  '.btn-primary, .icon-btn--prominent, .rest-timer__skip, .btn-glass-circle, .circle-step-btn'

export function initButtonFX(): () => void {
  if (typeof document === 'undefined') return () => {}

  const activeTimers = new WeakMap<HTMLElement, number>()

  const updateCoords = (btn: HTMLElement, clientX: number, clientY: number) => {
    const rect = btn.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const xPct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100))
    const yPct = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100))
    btn.style.setProperty('--press-x', `${xPct.toFixed(1)}%`)
    btn.style.setProperty('--press-y', `${yPct.toFixed(1)}%`)
  }

  const clearPressed = (btn: HTMLElement, delayMs: number) => {
    const prev = activeTimers.get(btn)
    if (prev !== undefined) window.clearTimeout(prev)
    const id = window.setTimeout(() => {
      btn.removeAttribute('data-fx-pressed')
      activeTimers.delete(btn)
    }, delayMs)
    activeTimers.set(btn, id)
  }

  const onPointerDown = (e: PointerEvent) => {
    const target = e.target as HTMLElement | null
    const btn = target?.closest<HTMLElement>(FX_SELECTOR)
    if (!btn || btn.matches(':disabled')) return
    const prev = activeTimers.get(btn)
    if (prev !== undefined) window.clearTimeout(prev)
    updateCoords(btn, e.clientX, e.clientY)
    btn.setAttribute('data-fx-pressed', 'true')
  }

  const onPointerMove = (e: PointerEvent) => {
    if (!e.buttons && e.pointerType === 'mouse') return
    const target = e.target as HTMLElement | null
    const btn = target?.closest<HTMLElement>(FX_SELECTOR)
    if (!btn || !btn.hasAttribute('data-fx-pressed')) return
    updateCoords(btn, e.clientX, e.clientY)
  }

  const onPointerEnd = (e: PointerEvent) => {
    const target = e.target as HTMLElement | null
    const btn = target?.closest<HTMLElement>(FX_SELECTOR)
    if (btn && btn.hasAttribute('data-fx-pressed')) {
      clearPressed(btn, 260)
      return
    }
    // Fallback if finger drifted outside the button before lifting
    for (const el of document.querySelectorAll<HTMLElement>('[data-fx-pressed="true"]')) {
      clearPressed(el, 220)
    }
  }

  document.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true })
  document.addEventListener('pointermove', onPointerMove, { capture: true, passive: true })
  document.addEventListener('pointerup', onPointerEnd, { capture: true, passive: true })
  document.addEventListener('pointercancel', onPointerEnd, { capture: true, passive: true })

  return () => {
    document.removeEventListener('pointerdown', onPointerDown, true)
    document.removeEventListener('pointermove', onPointerMove, true)
    document.removeEventListener('pointerup', onPointerEnd, true)
    document.removeEventListener('pointercancel', onPointerEnd, true)
  }
}
