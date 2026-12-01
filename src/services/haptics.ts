/**
 * Cross-platform tactile feedback engine:
 * - iOS 17.4+ / 18 / 26 Safari & Home Screen PWA: triggers the real iPhone Taptic Engine
 *   via WebKit's native `<input type="checkbox" switch>` label activation inside user gestures.
 * - Android / Chrome: triggers `navigator.vibrate(...)` with tailored patterns.
 */

let switchLabel: HTMLLabelElement | null = null
let switchInput: HTMLInputElement | null = null

function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
}

function ensureIOSSwitch(): HTMLLabelElement | null {
  if (typeof document === 'undefined' || !document.body) return null
  if (switchLabel && switchInput && document.body.contains(switchLabel)) {
    return switchLabel
  }

  const id = '__gym_haptic_switch__'
  const label = document.createElement('label')
  label.htmlFor = id
  label.setAttribute('aria-hidden', 'true')
  Object.assign(label.style, {
    position: 'fixed',
    top: '-200px',
    left: '-200px',
    width: '1px',
    height: '1px',
    opacity: '0.01',
    pointerEvents: 'none',
    overflow: 'hidden',
  })

  const input = document.createElement('input')
  input.type = 'checkbox'
  input.id = id
  input.tabIndex = -1
  input.setAttribute('switch', '')
  input.setAttribute('aria-hidden', 'true')

  label.appendChild(input)
  document.body.appendChild(label)

  switchLabel = label
  switchInput = input
  return label
}

function triggerIOSTaptic(): void {
  if (!isIOSDevice()) return
  const label = ensureIOSSwitch()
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
  triggerIOSTaptic()
  triggerVibrate(8)
}

/** Medium impact: completing/unchecking a set, starting workout, skipping rest. */
export function hapticImpact(): void {
  triggerIOSTaptic()
  triggerVibrate(20)
}

/** Success confirmation: finishing a workout or beating a personal record. */
export function hapticSuccess(): void {
  triggerIOSTaptic()
  triggerVibrate([25, 55, 35])
}
