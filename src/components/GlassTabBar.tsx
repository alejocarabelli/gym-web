import React, { useEffect, useRef, useState } from 'react'
import { hapticSelection } from '../services/haptics'
import type { AppTab } from '../store/AppContext'

export interface TabDefinition {
  id: AppTab
  label: string
  icon: React.ReactNode
}

interface GlassTabBarProps {
  tabs: TabDefinition[]
  selectedTab: AppTab
  onSelect: (tab: AppTab) => void
}

/**
 * iOS 26-inspired Liquid Glass Tab Bar:
 * - GPU-composited sliding specular glass lens with elastic spring overshoot & liquid morph stretch
 * - Interactive horizontal drag: slide your thumb across tabs to magnify & glide the glass bubble
 * - Spring icon bounce when activating a tab + native iOS Taptic click
 */
export const GlassTabBar: React.FC<GlassTabBarProps> = ({
  tabs,
  selectedTab,
  onSelect,
}) => {
  const barRef = useRef<HTMLDivElement | null>(null)
  const activeIndex = Math.max(
    0,
    tabs.findIndex((t) => t.id === selectedTab),
  )

  const [morphing, setMorphing] = useState(false)
  const [dragRatio, setDragRatio] = useState<number | null>(null)
  const draggingRef = useRef(false)
  const startXRef = useRef(0)
  const movedRef = useRef(false)
  const lastDragIndexRef = useRef(activeIndex)
  const morphTimerRef = useRef<number | null>(null)

  const triggerMorph = () => {
    setMorphing(true)
    if (morphTimerRef.current !== null) window.clearTimeout(morphTimerRef.current)
    morphTimerRef.current = window.setTimeout(() => setMorphing(false), 260)
  }

  useEffect(() => {
    return () => {
      if (morphTimerRef.current !== null) window.clearTimeout(morphTimerRef.current)
    }
  }, [])

  const selectIndex = (idx: number) => {
    const target = tabs[idx]
    if (!target || target.id === selectedTab) return
    hapticSelection()
    triggerMorph()
    onSelect(target.id)
  }

  const ratioFromClientX = (clientX: number): number => {
    const el = barRef.current
    if (!el) return activeIndex
    const rect = el.getBoundingClientRect()
    const innerPad = 5
    const usable = Math.max(1, rect.width - innerPad * 2)
    const segWidth = usable / tabs.length
    const rel = clientX - rect.left - innerPad - segWidth / 2
    const maxOffset = usable - segWidth
    const clamped = Math.min(Math.max(rel, 0), maxOffset)
    return (clamped / segWidth)
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    draggingRef.current = true
    movedRef.current = false
    startXRef.current = e.clientX
    lastDragIndexRef.current = activeIndex
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    if (!movedRef.current) {
      if (Math.abs(e.clientX - startXRef.current) < 8) return
      movedRef.current = true
      e.currentTarget.setPointerCapture?.(e.pointerId)
    }

    const ratio = ratioFromClientX(e.clientX)
    setDragRatio(ratio)

    const hoveredIdx = Math.min(tabs.length - 1, Math.max(0, Math.round(ratio)))
    if (hoveredIdx !== lastDragIndexRef.current) {
      lastDragIndexRef.current = hoveredIdx
      hapticSelection()
      onSelect(tabs[hoveredIdx].id)
    }
  }

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    draggingRef.current = false
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }

    if (movedRef.current) {
      const ratio = ratioFromClientX(e.clientX)
      const finalIdx = Math.min(tabs.length - 1, Math.max(0, Math.round(ratio)))
      setDragRatio(null)
      if (tabs[finalIdx] && tabs[finalIdx].id !== selectedTab) {
        onSelect(tabs[finalIdx].id)
      }
      triggerMorph()
      window.setTimeout(() => {
        movedRef.current = false
      }, 0)
    } else {
      setDragRatio(null)
    }
  }

  const isDragging = dragRatio !== null
  const currentSlot = isDragging ? dragRatio : activeIndex
  const lensTransform = `translate3d(${currentSlot * 100}%, 0, 0)${
    isDragging ? ' scale(1.06, 1.05)' : morphing ? ' scaleX(1.09) scaleY(0.93)' : ''
  }`

  return (
    <nav className="tab-bar-wrap" aria-label="Navegación principal">
      <div
        ref={barRef}
        className={`tab-bar ${isDragging ? 'tab-bar--dragging' : ''}`}
        role="tablist"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
      >
        {/* Sliding Liquid Glass Lens Indicator */}
        <div
          className={`tab-bar__lens ${isDragging ? 'tab-bar__lens--dragging' : ''} ${
            morphing ? 'tab-bar__lens--morphing' : ''
          }`}
          style={{
            width: `calc((100% - 10px) / ${tabs.length})`,
            transform: lensTransform,
          }}
          aria-hidden="true"
        />

        {tabs.map((tab, idx) => {
          const active = tab.id === selectedTab
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`tab-item ${active ? 'tab-item--active' : ''}`}
              onClick={(e) => {
                if (movedRef.current) {
                  e.preventDefault()
                  return
                }
                selectIndex(idx)
              }}
            >
              <span className="tab-item__icon">{tab.icon}</span>
              <span className="tab-item__label">{tab.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
