/**
 * Cross-platform tactile feedback engine:
 * - iOS 17.4+ / 18 / 26.5+ / 27 Safari & Home Screen PWA:
 *   WebKit patched programmatic `label.click()` in iOS 26.5 (WebKit bug 309082 / PR #65327),
 *   so the iPhone Taptic Engine only fires when a real trusted user tap hits a native
 *   `<input type="checkbox" switch>` or its associated `<label>`.
 *   `initIOSHaptics()` attaches a transparent `<label>` wrapping a hidden native switch
 *   inside every button so real finger taps trigger `UIImpactFeedbackGenerator` while
 *   keeping the original trusted `click` event intact for React handlers, file inputs,
 *   Web Share, Clipboard, and Web Audio unlock.
 * - Android / Chromium: triggers `navigator.vibrate(...)` with tailored patterns.
 */

const OVERLAY_ATTR = 'data-haptic-overlay'
const HAPTIC_SELECTOR = 'button:not([data-haptic="off"]), [data-haptic]:not([data-haptic="off"])'

let legacySwitchLabel: HTMLLabelElement | null = null
let legacySwitchInput: HTMLInputElement | null = null
let lastOverlayTapAt = 0

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
}

function isHostDisabled(host: HTMLElement): boolean {
  if (host.getAttribute('aria-disabled') === 'true') return true
  try {
    return host.matches(':disabled')
  } catch {
    return false
  }
}

function attachOverlayToHost(host: HTMLElement): {
  label: HTMLLabelElement
  detach: () => void
} {
  const computedPos = getComputedStyle(host).position
  const prevInlinePos = host.style.position
  let repositioned = false
  if (!computedPos || computedPos === 'static') {
    host.style.position = 'relative'
    repositioned = true
  }

  const label = document.createElement('label')
  label.setAttribute(OVERLAY_ATTR, '')
  label.setAttribute('aria-hidden', 'true')
  // `all: unset` isolates the overlay from any global rules; `border-radius: inherit`
  // clips its hit area to pills/circles; `z-index: 2` covers button internals without
  // escaping sticky headers/sheets (z-index >= 20).
  label.style.cssText =
    'all:unset;position:absolute;inset:0;z-index:2;display:block;' +
    'border-radius:inherit;overflow:hidden;cursor:inherit;background:transparent;' +
    'touch-action:manipulation;-webkit-tap-highlight-color:transparent;'

  const input = document.createElement('input')
  input.type = 'checkbox'
  input.setAttribute('switch', '')
  // Empty `form` attribute detaches the hidden switch from any enclosing <form>.
  input.setAttribute('form', '')
  input.setAttribute('aria-hidden', 'true')
  input.tabIndex = -1
  // Keep native switch appearance & layout renderer intact (no display:none / appearance:none),
  // while keeping it invisible and pointer-events:none so WebKit's CheckboxSwitch touchstart
  // handler never intercepts page scrolling or horizontal swipe gestures.
  input.style.cssText =
    'position:absolute;top:0;left:0;width:1px;height:1px;margin:0;padding:0;border:0;' +
    'opacity:0;pointer-events:none;clip-path:inset(50%);overflow:hidden;'

  const stop = (e: Event) => e.stopPropagation()
  input.addEventListener('click', stop)
  input.addEventListener('input', stop)
  input.addEventListener('change', stop)

  const onLabelClick = (e: MouseEvent) => {
    if (isHostDisabled(host)) {
      e.preventDefault()
      e.stopPropagation()
      return
    }
    if (e.target === label) {
      lastOverlayTapAt = typeof performance !== 'undefined' ? performance.now() : Date.now()
    }
  }

  // WebKit follows a label click with DOMActivate that could activate <button> twice.
  const onDomActivate = (e: Event) => {
    e.preventDefault()
    e.stopPropagation()
  }

  label.addEventListener('click', onLabelClick)
  label.addEventListener('DOMActivate', onDomActivate)

  label.appendChild(input)
  host.appendChild(label)

  const detach = () => {
    input.removeEventListener('click', stop)
    input.removeEventListener('input', stop)
    input.removeEventListener('change', stop)
    label.removeEventListener('click', onLabelClick)
    label.removeEventListener('DOMActivate', onDomActivate)
    label.remove()
    if (repositioned) {
      host.style.position = prevInlinePos
    }
  }

  return { label, detach }
}

export interface InitIOSHapticsOptions {
  /** Force mounting overlays even on non-iOS browsers (useful for unit/E2E tests). */
  force?: boolean
  /** Root container to observe (defaults to `document.body`). */
  root?: HTMLElement | null
}

/**
 * Mounts a single MutationObserver on iOS devices that equips every interactive button
 * with a direct-tap native switch overlay so iOS 26.5+ / 27 fires the real Taptic Engine.
 * Returns a teardown function.
 */
export function initIOSHaptics(options: InitIOSHapticsOptions = {}): () => void {
  if (typeof document === 'undefined') return () => {}
  if (!options.force && !isIOSDevice()) return () => {}

  const root = options.root ?? document.body
  if (!root) return () => {}

  const entries = new Map<HTMLElement, { label: HTMLLabelElement; detach: () => void }>()

  const attachOne = (el: HTMLElement) => {
    if (entries.has(el)) return
    if (el.hasAttribute(OVERLAY_ATTR)) return
    if (el.closest(`[${OVERLAY_ATTR}]`)) return
    // Guard against pre-existing overlay from another mount
    if (el.querySelector(`:scope > [${OVERLAY_ATTR}]`)) return
    const entry = attachOverlayToHost(el)
    entries.set(el, entry)
  }

  const detachOne = (el: HTMLElement) => {
    const entry = entries.get(el)
    if (!entry) return
    entry.detach()
    entries.delete(el)
  }

  const scanSubtree = (node: HTMLElement) => {
    if (node.matches(HAPTIC_SELECTOR)) attachOne(node)
    for (const el of node.querySelectorAll<HTMLElement>(HAPTIC_SELECTOR)) {
      attachOne(el)
    }
  }

  const cleanupSubtree = (node: HTMLElement) => {
    if (entries.has(node)) detachOne(node)
    for (const el of node.querySelectorAll<HTMLElement>(HAPTIC_SELECTOR)) {
      if (entries.has(el)) detachOne(el)
    }
  }

  scanSubtree(root)

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      // React updates text-only buttons via `textContent = ...`, which wipes child nodes.
      // Re-attach the overlay immediately if its host button is still mounted.
      if (m.target instanceof HTMLElement) {
        const hostEntry = entries.get(m.target)
        if (hostEntry && m.target.isConnected && hostEntry.label.parentNode !== m.target) {
          m.target.appendChild(hostEntry.label)
        }
      }

      for (const node of m.removedNodes) {
        if (!(node instanceof HTMLElement)) continue
        if (!node.isConnected) cleanupSubtree(node)
      }

      for (const node of m.addedNodes) {
        if (!(node instanceof HTMLElement)) continue
        if (node.isConnected) scanSubtree(node)
      }
    }
  })

  observer.observe(root, { childList: true, subtree: true })

  return () => {
    observer.disconnect()
    for (const entry of entries.values()) {
      entry.detach()
    }
    entries.clear()
  }
}

/** Legacy off-screen switch fallback for iOS 17.4–26.4 non-click gestures (e.g. tab drag). */
function ensureLegacyIOSSwitch(): HTMLLabelElement | null {
  if (typeof document === 'undefined' || !document.body) return null
  if (legacySwitchLabel && legacySwitchInput && document.body.contains(legacySwitchLabel)) {
    return legacySwitchLabel
  }

  const label = document.createElement('label')
  label.setAttribute('aria-hidden', 'true')
  Object.assign(label.style, {
    position: 'fixed',
    top: '-200px',
    left: '-200px',
    width: '1px',
    height: '1px',
    opacity: '0',
    pointerEvents: 'none',
    overflow: 'hidden',
  })

  const input = document.createElement('input')
  input.type = 'checkbox'
  input.tabIndex = -1
  input.setAttribute('switch', '')
  input.setAttribute('aria-hidden', 'true')

  label.appendChild(input)
  document.body.appendChild(label)

  legacySwitchLabel = label
  legacySwitchInput = input
  return label
}

function triggerLegacyIOSTaptic(): void {
  if (!isIOSDevice()) return
  // Skip if a direct-tap overlay just fired in this same user tap (avoids double-tick on iOS 17.4–26.4).
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
  if (now - lastOverlayTapAt < 60) return
  const label = ensureLegacyIOSSwitch()
  if (!label) return
  try {
    label.click()
  } catch {
    // Ignore if blocked outside a user gesture
  }
}

function triggerVibrate(pattern: number | number[]): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern)
    } catch {
      // Ignore on unsupported browsers
    }
  }
}

/** Light tactile click: weight +/- step, reps tap, stepper, chip, tab switch. */
export function hapticSelection(): void {
  triggerLegacyIOSTaptic()
  triggerVibrate(8)
}

/** Medium impact: completing/unchecking a set, starting workout, skipping rest. */
export function hapticImpact(): void {
  triggerLegacyIOSTaptic()
  triggerVibrate(20)
}

/** Success confirmation: finishing a workout or beating a personal record. */
export function hapticSuccess(): void {
  triggerLegacyIOSTaptic()
  triggerVibrate([25, 55, 35])
}
