import React, { useState } from 'react'

interface NumericTextProps {
  /** Formatted numeric text to display (e.g. "62,5", "1:29", "4"). */
  text: string
  /** Numeric value used to determine roll direction (increasing = up, decreasing = down). */
  value: number
  className?: string
  ariaLabel?: string
}

interface Token {
  key: string
  char: string
}

interface SlotState {
  key: string
  char: string
  prevChar: string | null
  anim: 'up' | 'down' | 'enter-up' | 'enter-down' | null
  gen: number
}

/**
 * Splits a formatted number or mm:ss clock into place-value-keyed character tokens
 * so unchanged digits stay rock-steady while only modified digits roll (matching
 * SwiftUI `.contentTransition(.numericText(...))`).
 */
function tokenizeNumeric(text: string): Token[] {
  // Clock format: mm:ss
  const colonIdx = text.indexOf(':')
  if (colonIdx !== -1) {
    const mins = text.slice(0, colonIdx)
    const secs = text.slice(colonIdx + 1)
    const tokens: Token[] = []
    for (let i = 0; i < mins.length; i++) {
      tokens.push({ key: `m-${mins.length - 1 - i}`, char: mins[i] })
    }
    tokens.push({ key: 'colon', char: ':' })
    for (let i = 0; i < secs.length; i++) {
      tokens.push({ key: `s-${secs.length - 1 - i}`, char: secs[i] })
    }
    return tokens
  }

  // Decimal or integer number: e.g. "62,5", "100", "3"
  const sepIdx = text.search(/[,.]/)
  const intPart = sepIdx === -1 ? text : text.slice(0, sepIdx)
  const sepChar = sepIdx === -1 ? null : text[sepIdx]
  const fracPart = sepIdx === -1 ? '' : text.slice(sepIdx + 1)

  const tokens: Token[] = []
  for (let i = 0; i < intPart.length; i++) {
    tokens.push({ key: `i-${intPart.length - 1 - i}`, char: intPart[i] })
  }
  if (sepChar !== null) {
    tokens.push({ key: 'sep', char: sepChar })
    for (let i = 0; i < fracPart.length; i++) {
      tokens.push({ key: `f-${i}`, char: fracPart[i] })
    }
  }
  return tokens
}

function initialSlots(text: string): SlotState[] {
  return tokenizeNumeric(text).map((t) => ({
    key: t.key,
    char: t.char,
    prevChar: null,
    anim: null,
    gen: 0,
  }))
}

/**
 * SwiftUI-inspired `.contentTransition(.numericText)` rolling digit counter.
 * Renders outgoing characters via CSS `::before` (`attr(data-prev)`) so the DOM
 * always contains only the single live text value (clean for screen readers & tests)
 * while animating at 120fps on the GPU.
 */
export const NumericText: React.FC<NumericTextProps> = ({
  text,
  value,
  className = '',
  ariaLabel,
}) => {
  const [state, setState] = useState<{
    text: string
    value: number
    slots: SlotState[]
  }>(() => ({
    text,
    value,
    slots: initialSlots(text),
  }))

  if (state.text !== text) {
    const dir: 'up' | 'down' = value >= state.value ? 'up' : 'down'
    const prevByKey = new Map(state.slots.map((s) => [s.key, s]))
    const nextSlots: SlotState[] = tokenizeNumeric(text).map((t) => {
      const prev = prevByKey.get(t.key)
      if (!prev) {
        return {
          key: t.key,
          char: t.char,
          prevChar: null,
          anim: dir === 'up' ? 'enter-up' : 'enter-down',
          gen: 1,
        }
      }
      if (prev.char === t.char) {
        return prev
      }
      return {
        key: t.key,
        char: t.char,
        prevChar: prev.char,
        anim: dir,
        gen: prev.gen + 1,
      }
    })
    setState({ text, value, slots: nextSlots })
  }

  return (
    <span className={`numeric-text ${className}`.trim()} aria-label={ariaLabel}>
      {state.slots.map((slot) => (
        <span
          key={`${slot.key}-${slot.gen}`}
          className={`numeric-slot${slot.anim ? ` numeric-slot--${slot.anim}` : ''}`}
          data-prev={slot.prevChar ?? undefined}
        >
          <span className="numeric-slot__curr">{slot.char}</span>
        </span>
      ))}
    </span>
  )
}
