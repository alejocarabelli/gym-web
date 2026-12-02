import React, { useEffect, useRef } from 'react'
import { GlassTabBar, type TabDefinition } from './components/GlassTabBar'
import { IconDumbbell, IconGrid, IconRoutines } from './components/Icons'
import { ProgressView } from './features/progress/ProgressView'
import { RoutinesView } from './features/routines/RoutinesView'
import { OnboardingView } from './features/today/OnboardingView'
import { TodayView } from './features/today/TodayView'
import { WorkoutView } from './features/workout/WorkoutView'
import { initButtonFX } from './services/buttonFX'
import { initIOSHaptics } from './services/haptics'
import { AppProvider, type AppTab, useApp } from './store/AppContext'

const TAB_ORDER: Record<AppTab, number> = {
  today: 0,
  routines: 1,
  progress: 2,
}

const RootShell: React.FC = () => {
  const { data, selectedTab, setSelectedTab, presentedWorkoutId } = useApp()
  const prevTabRef = useRef<AppTab>(selectedTab)
  const dirRef = useRef<'left' | 'right' | 'none'>('none')

  if (prevTabRef.current !== selectedTab) {
    dirRef.current =
      TAB_ORDER[selectedTab] > TAB_ORDER[prevTabRef.current] ? 'right' : 'left'
    prevTabRef.current = selectedTab
  }

  if (data.weeklyGoals.length === 0) {
    return (
      <div className="app-shell">
        <OnboardingView />
      </div>
    )
  }

  const tabs: TabDefinition[] = [
    { id: 'today', label: 'Hoy', icon: <IconDumbbell size={22} /> },
    { id: 'routines', label: 'Rutinas', icon: <IconRoutines size={22} /> },
    { id: 'progress', label: 'Progreso', icon: <IconGrid size={21} /> },
  ]

  const animClass =
    dirRef.current === 'right'
      ? 'tab-stage anim-tab-from-right'
      : dirRef.current === 'left'
        ? 'tab-stage anim-tab-from-left'
        : 'tab-stage'

  return (
    <div className="app-shell">
      <main className="app-main">
        <div key={selectedTab} className={animClass}>
          {selectedTab === 'today' && <TodayView />}
          {selectedTab === 'routines' && <RoutinesView />}
          {selectedTab === 'progress' && <ProgressView />}
        </div>
      </main>

      <GlassTabBar
        tabs={tabs}
        selectedTab={selectedTab}
        onSelect={setSelectedTab}
      />

      {presentedWorkoutId && <WorkoutView workoutId={presentedWorkoutId} />}
    </div>
  )
}

export default function App() {
  useEffect(() => {
    const stopHaptics = initIOSHaptics()
    const stopButtonFX = initButtonFX()
    return () => {
      stopHaptics()
      stopButtonFX()
    }
  }, [])
  return (
    <AppProvider>
      <RootShell />
    </AppProvider>
  )
}
