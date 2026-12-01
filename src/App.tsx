import React from 'react'
import { IconDumbbell, IconGrid, IconRoutines } from './components/Icons'
import { ProgressView } from './features/progress/ProgressView'
import { RoutinesView } from './features/routines/RoutinesView'
import { OnboardingView } from './features/today/OnboardingView'
import { TodayView } from './features/today/TodayView'
import { WorkoutView } from './features/workout/WorkoutView'
import { hapticSelection } from './services/haptics'
import { AppProvider, type AppTab, useApp } from './store/AppContext'

const RootShell: React.FC = () => {
  const { data, selectedTab, setSelectedTab, presentedWorkoutId } = useApp()

  if (data.weeklyGoals.length === 0) {
    return (
      <div className="app-shell">
        <OnboardingView />
      </div>
    )
  }

  const tabs: { id: AppTab; label: string; icon: React.ReactNode }[] = [
    { id: 'today', label: 'Hoy', icon: <IconDumbbell size={22} /> },
    { id: 'routines', label: 'Rutinas', icon: <IconRoutines size={22} /> },
    { id: 'progress', label: 'Progreso', icon: <IconGrid size={21} /> },
  ]

  return (
    <div className="app-shell">
      <main style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {selectedTab === 'today' && <TodayView />}
        {selectedTab === 'routines' && <RoutinesView />}
        {selectedTab === 'progress' && <ProgressView />}
      </main>

      <nav className="tab-bar-wrap" aria-label="Navegación principal">
        <div className="tab-bar" role="tablist">
          {tabs.map((tab) => {
            const active = selectedTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`tab-item ${active ? 'tab-item--active' : ''}`}
                onClick={() => {
                  if (!active) hapticSelection()
                  setSelectedTab(tab.id)
                }}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>
      </nav>

      {presentedWorkoutId && <WorkoutView workoutId={presentedWorkoutId} />}
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <RootShell />
    </AppProvider>
  )
}
