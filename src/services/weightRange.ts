/**
 * L-03 · Weight range and rounding calculations, matching WeightRange.swift.
 */

export interface WeightRangeValue {
  lower: number
  upper: number
}

const EPSILON = 1e-9
export const MINIMUM_STEPS = 10

export function cleanWeight(value: number): number {
  return Math.round(value * 1000) / 1000
}

/** Round any weight to the nearest non-negative multiple of step. */
export function roundWeight(value: number, step: number): number {
  if (step <= 0) return Math.max(0, value)
  return cleanWeight(Math.max(0, Math.round(value / step)) * step)
}

/** Initial range for preloaded weight `weight` and effective `step` (L-03). */
export function initialWeightRange(weight: number, step: number): WeightRangeValue {
  if (step <= 0) return { lower: 0, upper: Math.max(weight, 1) }
  if (weight <= 0) return { lower: 0, upper: cleanWeight(20 * step) }

  const lower = Math.max(0, Math.floor((0.7 * weight) / step + EPSILON) * step)
  let upper = Math.ceil((1.3 * weight) / step - EPSILON) * step
  if ((upper - lower) / step < MINIMUM_STEPS - EPSILON) {
    upper = lower + MINIMUM_STEPS * step
  }
  return { lower: cleanWeight(lower), upper: cleanWeight(upper) }
}

/** Expand range by 25% toward an edge (at least one step). */
export function expandWeightRange(
  range: WeightRangeValue,
  edge: 'lower' | 'upper',
  step: number,
): WeightRangeValue {
  const span = range.upper - range.lower
  const delta = Math.max(step, Math.ceil((0.25 * span) / step - EPSILON) * step)
  if (edge === 'lower') {
    return { lower: cleanWeight(Math.max(0, range.lower - delta)), upper: range.upper }
  }
  return { lower: range.lower, upper: cleanWeight(range.upper + delta) }
}

/** Expand as needed so `value` falls inside the range. */
export function includeWeightInRange(
  range: WeightRangeValue,
  value: number,
  step: number,
): WeightRangeValue {
  let next = range
  while (value > next.upper + EPSILON) next = expandWeightRange(next, 'upper', step)
  while (value < next.lower - EPSILON && next.lower > 0) next = expandWeightRange(next, 'lower', step)
  return next
}

/** Ruler extent mirroring WeightRuler.extent(for:step:) in D-129. */
export function rulerExtent(weight: number, step: number): number {
  return Math.max(100, initialWeightRange(weight, step).upper * 2)
}
