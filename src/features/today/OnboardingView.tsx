import React, { useState } from 'react'
import { LIMITS } from '../../models/types'
import { hapticImpact, hapticSelection } from '../../services/haptics'
import { setWeeklyGoal } from '../../services/weeklyGoals'
import { useApp } from '../../store/AppContext'
import { IconMinus, IconPlus } from '../../components/Icons'
import { InstallBanner } from '../../components/InstallBanner'
import { NumericText } from '../../components/NumericText'

/** RF-02 · Single-screen onboarding: weekly goal (1-7) and "Empezar". */
export const OnboardingView: React.FC = () => {
  const { commit } = useApp()
  const [days, setDays] = useState(3)

  const handleStart = () => {
    hapticImpact()
    commit((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      weeklyGoals: setWeeklyGoal(prev.weeklyGoals, days, prev.preferences.weekStartsOnMonday),
    }))
  }

  return (
    <main className="onboarding">
      <div style={{ paddingTop: 4 }}>
        <InstallBanner />
      </div>

      <div className="onboarding__center">
        <h1 className="onboarding__question">¿Cuántos días por semana querés entrenar?</h1>

        <div className="onboarding__picker">
          <button
            type="button"
            className="onboarding__circle-btn"
            disabled={days <= LIMITS.goalDaysMin}
            aria-label="Restar un día"
            onClick={() => {
              hapticSelection()
              setDays((d) => Math.max(LIMITS.goalDaysMin, d - 1))
            }}
          >
            <IconMinus size={26} />
          </button>

          <div className="onboarding__value">
            <NumericText
              text={String(days)}
              value={days}
              className="onboarding__number rounded-num"
            />
            <span className="onboarding__unit">{days === 1 ? 'día' : 'días'}</span>
          </div>

          <button
            type="button"
            className="onboarding__circle-btn"
            disabled={days >= LIMITS.goalDaysMax}
            aria-label="Sumar un día"
            onClick={() => {
              hapticSelection()
              setDays((d) => Math.min(LIMITS.goalDaysMax, d + 1))
            }}
          >
            <IconPlus size={26} />
          </button>
        </div>
      </div>

      <button
        type="button"
        className="btn-primary btn-primary--solid"
        onClick={handleStart}
        aria-label={`Empezar con ${days} ${days === 1 ? 'día' : 'días'} por semana`}
      >
        Empezar
      </button>
    </main>
  )
}
