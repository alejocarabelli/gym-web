import React, { useEffect, useRef, useState } from 'react'
import { activityLevel } from '../services/activity'
import { dayKey, startOfDay } from '../services/calendar'
import { hapticSelection } from '../services/haptics'

interface ActivityGridProps {
  weeks: number[][]
  setsMap: Map<string, number>
  cellSize?: number
  spacing?: number
  scrollToEnd?: boolean
  now?: number
}

/** RF-24, L-04, D-120, D-123: 12-week compact or 26-week scrollable activity grid with diagonal Pixel Wave ripple. */
export const ActivityGrid: React.FC<ActivityGridProps> = ({
  weeks,
  setsMap,
  cellSize = 14,
  spacing = 3,
  scrollToEnd = false,
  now = Date.now(),
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [waveKey, setWaveKey] = useState(1)
  const todayStart = startOfDay(now)
  const todayKey = dayKey(todayStart)
  const todayColIdx = weeks.findIndex((week) => week.some((d) => dayKey(d) === todayKey))

  useEffect(() => {
    const scroller = scrollRef.current
    if (!scrollToEnd || !scroller) return
    if (todayColIdx >= 0 && todayColIdx < 12) {
      scroller.scrollLeft = 0
    } else if (todayColIdx >= 12) {
      const colSpan = cellSize + spacing
      const target = (todayColIdx + 2) * colSpan - scroller.clientWidth
      scroller.scrollLeft = Math.max(0, target)
    } else {
      scroller.scrollLeft = scroller.scrollWidth
    }
  }, [scrollToEnd, weeks.length, todayColIdx, cellSize, spacing])

  let activeDaysCount = 0
  for (const w of weeks) {
    for (const day of w) {
      if (setsMap.has(dayKey(day))) activeDaysCount += 1
    }
  }
  const weeksLabel =
    weeks.length === 1 ? 'la última semana' : `las últimas ${weeks.length} semanas`
  const ariaValue =
    activeDaysCount === 1
      ? `1 día entrenado en ${weeksLabel}`
      : `${activeDaysCount} días entrenados en ${weeksLabel}`

  const totalCols = weeks.length
  const waveStartCol = totalCols > 14 && todayColIdx >= 12 ? Math.max(0, todayColIdx - 12) : 0

  const content = (
    <div
      key={waveKey}
      className="activity-grid activity-grid--wave"
      style={{ gap: `${spacing}px` }}
      role="img"
      aria-label={`Actividad: ${ariaValue}`}
      onClick={() => {
        hapticSelection()
        setWaveKey((k) => k + 1)
      }}
    >
      {weeks.map((week, colIdx) => (
        <div key={week[0]} className="activity-grid__col" style={{ gap: `${spacing}px` }}>
          {week.map((day, rowIdx) => {
            const key = dayKey(day)
            const isToday = key === todayKey
            const isFuture = day > todayStart
            const level = activityLevel(setsMap.get(key))
            // Diagonal pixel wave propagates cleanly across the visible columns
            const visibleCol = Math.max(0, colIdx - waveStartCol)
            const delayMs = (visibleCol + rowIdx * 0.7) * 18
            return (
              <div
                key={key}
                className={`activity-grid__cell activity-grid__cell--${level} ${
                  isToday ? 'activity-grid__cell--today' : ''
                } ${isFuture ? 'activity-grid__cell--future' : ''}`}
                style={
                  {
                    width: `${cellSize}px`,
                    height: `${cellSize}px`,
                    borderRadius: `${Math.max(2, Math.round(cellSize * 0.28))}px`,
                    '--wave-delay': `${Math.round(delayMs)}ms`,
                  } as React.CSSProperties
                }
              />
            )
          })}
        </div>
      ))}
    </div>
  )

  if (!scrollToEnd) return content

  return (
    <div ref={scrollRef} className="activity-grid-scroll">
      {content}
    </div>
  )
}
