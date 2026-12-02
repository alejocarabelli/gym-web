import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { SessionTemplate } from '../models/types'
import { hapticSelection } from '../services/haptics'

interface SessionDockProps {
  sessions: SessionTemplate[]
  selectedId: string
  suggestedId?: string | null
  onSelect: (session: SessionTemplate, clientX: number) => void
}

interface LensRect {
  left: number
  width: number
  ready: boolean
}

/**
 * Compact, ordered Liquid Glass session selector dock for Hoy.
 * Keeps all routine days in fixed sequence with a spring-gliding refracting lens
 * and a subtle breathing indicator dot on the suggested next session.
 */
export const SessionDock: React.FC<SessionDockProps> = ({
  sessions,
  selectedId,
  suggestedId,
  onSelect,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const btnRefs = useRef<Map<string, HTMLButtonElement>>(new Map())
  const didInitRef = useRef(false)
  const glideTimerRef = useRef<number | null>(null)

  const [lens, setLens] = useState<LensRect>({ left: 0, width: 0, ready: false })
  const [animateLens, setAnimateLens] = useState(false)
  const [gliding, setGliding] = useState(false)
  const [fadeEdges, setFadeEdges] = useState({ left: false, right: false })

  const syncFade = useCallback(() => {
    const scroller = scrollRef.current
    if (!scroller) return
    const left = scroller.scrollLeft > 4
    const right = scroller.scrollLeft < scroller.scrollWidth - scroller.clientWidth - 4
    setFadeEdges((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right },
    )
  }, [])

  const measureSelected = useCallback(
    (shouldCenter: boolean) => {
      const btn = btnRefs.current.get(selectedId)
      if (!btn) return
      const nextLeft = btn.offsetLeft
      const nextWidth = btn.offsetWidth

      setLens((prev) =>
        prev.ready && prev.left === nextLeft && prev.width === nextWidth
          ? prev
          : { left: nextLeft, width: nextWidth, ready: true },
      )

      if (shouldCenter && scrollRef.current) {
        const scroller = scrollRef.current
        const target = nextLeft + nextWidth / 2 - scroller.clientWidth / 2
        const clamped = Math.max(0, Math.min(scroller.scrollWidth - scroller.clientWidth, target))
        scroller.scrollTo({
          left: clamped,
          behavior: didInitRef.current ? 'smooth' : 'auto',
        })
      }
      syncFade()
    },
    [selectedId, syncFade],
  )

  useLayoutEffect(() => {
    measureSelected(true)
    if (!didInitRef.current) {
      didInitRef.current = true
      const id = window.requestAnimationFrame(() => setAnimateLens(true))
      return () => window.cancelAnimationFrame(id)
    }
    setGliding(true)
    if (glideTimerRef.current !== null) window.clearTimeout(glideTimerRef.current)
    glideTimerRef.current = window.setTimeout(() => {
      setGliding(false)
      glideTimerRef.current = null
    }, 340)
  }, [measureSelected, sessions.length])

  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return
    const onScroll = () => syncFade()
    scroller.addEventListener('scroll', onScroll, { passive: true })
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => measureSelected(false))
        : null
    ro?.observe(scroller)
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      ro?.disconnect()
      if (glideTimerRef.current !== null) window.clearTimeout(glideTimerRef.current)
    }
  }, [measureSelected, syncFade])

  const scrollClass = `session-dock__scroll${
    fadeEdges.left && fadeEdges.right
      ? ' session-dock__scroll--fade-both'
      : fadeEdges.left
        ? ' session-dock__scroll--fade-left'
        : fadeEdges.right
          ? ' session-dock__scroll--fade-right'
          : ''
  }`

  return (
    <div className="session-dock-wrap">
      <div className="session-dock">
        <div
          ref={scrollRef}
          className={scrollClass}
          role="tablist"
          aria-label="Sesiones de la rutina"
        >
          <div className="session-dock__track">
            {lens.ready && (
              <div
                aria-hidden="true"
                className={`session-dock__lens ${animateLens ? 'session-dock__lens--anim' : ''} ${
                  gliding ? 'session-dock__lens--gliding' : ''
                }`}
                style={{
                  width: `${lens.width}px`,
                  transform: `translate3d(${lens.left}px, 0, 0)`,
                }}
              />
            )}

            {sessions.map((session) => {
              const isSelected = session.id === selectedId
              const isSuggested = session.id === suggestedId
              return (
                <button
                  key={session.id}
                  ref={(el) => {
                    if (el) btnRefs.current.set(session.id, el)
                    else btnRefs.current.delete(session.id)
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`session-dock__item ${isSelected ? 'session-dock__item--active' : ''}`}
                  onClick={(e) => {
                    if (isSelected) return
                    hapticSelection()
                    onSelect(session, e.clientX)
                  }}
                >
                  {isSuggested && (
                    <span
                      className={`session-dock__dot ${isSelected ? 'session-dock__dot--active' : ''}`}
                      aria-hidden="true"
                    />
                  )}
                  <span className="session-dock__label">{session.name || 'Sin nombre'}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
