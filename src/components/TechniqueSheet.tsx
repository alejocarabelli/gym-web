import React, { useEffect, useState } from 'react'
import { type Exercise, MUSCLE_LABELS } from '../models/types'
import { IconCheck } from './Icons'
import { Sheet } from './Sheet'

interface TechniqueSheetProps {
  exercise: Exercise | null
  onClose: () => void
}

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false,
  )
  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia(query)
    const listener = (e: MediaQueryListEvent) => setMatches(e.matches)
    setMatches(mq.matches)
    mq.addEventListener('change', listener)
    return () => mq.removeEventListener('change', listener)
  }, [query])
  return matches
}

/**
 * RF-32, RF-33, RF-34, RNF-11 · Half-screen technique sheet with 2-frame anatomical loop
 * (0.4s crossfade, 0.8s pause, light & dark WebP variants, static side-by-side when Reduce Motion is enabled).
 */
export const TechniqueSheet: React.FC<TechniqueSheetProps> = ({ exercise, onClose }) => {
  const isDark = useMediaQuery('(prefers-color-scheme: dark)')
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [showEnd, setShowEnd] = useState(false)
  const [imgError, setImgError] = useState(false)

  useEffect(() => {
    setImgError(false)
    setShowEnd(false)
  }, [exercise?.id, isDark])

  useEffect(() => {
    if (!exercise?.imageName || reduceMotion || imgError) return
    const id = window.setInterval(() => {
      setShowEnd((prev) => !prev)
    }, 1200) // 0.8s hold + 0.4s crossfade
    return () => window.clearInterval(id)
  }, [exercise?.imageName, reduceMotion, imgError])

  if (!exercise) return null

  const suffix = isDark ? '-dark.webp' : '.webp'
  const frame1 = exercise.imageName ? `./technique/${exercise.imageName}-1${suffix}` : null
  const frame2 = exercise.imageName ? `./technique/${exercise.imageName}-2${suffix}` : null
  const cues = exercise.techniqueCues.slice(0, 3)

  return (
    <Sheet open={!!exercise} onClose={onClose} surface>
      <div className="technique-sheet">
        <div>
          <h2 className="technique-sheet__title">{exercise.name}</h2>
          <p className="technique-sheet__muscle">{MUSCLE_LABELS[exercise.primaryMuscle]}</p>
        </div>

        {frame1 && frame2 && !imgError && (
          reduceMotion ? (
            <div className="technique-stage technique-stage--static">
              <img
                src={frame1}
                alt={`Posición inicial de ${exercise.name}`}
                className="technique-stage__img"
                onError={() => setImgError(true)}
              />
              <img
                src={frame2}
                alt={`Posición final de ${exercise.name}`}
                className="technique-stage__img"
                onError={() => setImgError(true)}
              />
            </div>
          ) : (
            <div className="technique-stage" aria-label={`Técnica de ${exercise.name}`}>
              <img
                src={frame1}
                alt={`Técnica de ${exercise.name}`}
                className="technique-stage__img"
                style={{ opacity: 1 }}
                onError={() => setImgError(true)}
              />
              <img
                src={frame2}
                alt=""
                aria-hidden="true"
                className="technique-stage__img"
                style={{ opacity: showEnd ? 1 : 0 }}
                onError={() => setImgError(true)}
              />
            </div>
          )
        )}

        {cues.length > 0 && (
          <div className="technique-cues">
            {cues.map((cue, idx) => (
              <div key={idx} className="technique-cue">
                <IconCheck size={17} className="technique-cue__icon" />
                <span>{cue}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Sheet>
  )
}
