import React, { useMemo, useRef, useState } from 'react'
import { LIMITS } from '../../models/types'
import { parseAndApplyImport, serializeBackup } from '../../services/backupService'
import { startOfWeek } from '../../services/calendar'
import { formatClock, formatSpokenDuration } from '../../services/format'
import { restoreExercise } from '../../services/routineService'
import { goalForWeekStarting, setWeeklyGoal } from '../../services/weeklyGoals'
import { useApp } from '../../store/AppContext'
import {
  IconChevronLeft,
  IconChevronRight,
  IconDownload,
  IconShare,
  IconShieldCheck,
} from '../../components/Icons'
import { Sheet } from '../../components/Sheet'
import { ValueStepper } from '../../components/ValueStepper'

interface SettingsViewProps {
  open: boolean
  onClose: () => void
}

/**
 * RF-30 · Settings: weekly goal (effective from current week), default rest, week start,
 * archived exercises, plus local storage status and JSON backup/restore (also supports D-128 routine JSON).
 */
export const SettingsView: React.FC<SettingsViewProps> = ({ open, onClose }) => {
  const { data, commit, replaceData, storagePersisted, isStandalone } = useApp()
  const [subpage, setSubpage] = useState<'main' | 'archived'>('main')
  const [notice, setNotice] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const weekStartsOnMonday = data.preferences.weekStartsOnMonday
  const currentGoal = useMemo(
    () =>
      goalForWeekStarting(
        startOfWeek(Date.now(), weekStartsOnMonday),
        data.weeklyGoals,
        weekStartsOnMonday,
      ),
    [data.weeklyGoals, weekStartsOnMonday],
  )

  const archivedExercises = useMemo(
    () =>
      data.exercises
        .filter((e) => e.isArchived)
        .sort((a, b) => a.name.localeCompare(b.name, 'es')),
    [data.exercises],
  )

  const showToast = (msg: string) => {
    setNotice(msg)
    window.setTimeout(() => setNotice(null), 3500)
  }

  const handleExport = async () => {
    const json = serializeBackup(data)
    const dateStamp = new Date().toISOString().slice(0, 10)
    const filename = `gym-respaldo-${dateStamp}.json`
    const blob = new Blob([json], { type: 'application/json' })
    const file = new File([blob], filename, { type: 'application/json' })

    // Prefer native iOS Share Sheet when available so user can save directly to Files/iCloud Drive.
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      try {
        await navigator.share({
          files: [file],
          title: 'Respaldo de Gym',
        })
        showToast('Respaldo compartido')
        return
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return
      }
    }

    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    showToast('Respaldo descargado')
  }

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const res = parseAndApplyImport(text, data)
      if (res.kind === 'error') {
        showToast(res.message)
      } else if (res.kind === 'fullBackup') {
        replaceData(res.data)
        showToast('Datos restaurados correctamente')
      } else {
        commit(() => res.data)
        showToast(`Rutina «${res.routineName}» importada y activada`)
      }
    } catch {
      showToast('No se pudo leer el archivo')
    }
  }

  const handleClose = () => {
    setSubpage('main')
    onClose()
  }

  return (
    <Sheet
      open={open}
      onClose={handleClose}
      title={subpage === 'archived' ? 'Archivados' : 'Ajustes'}
      leftAction={
        subpage === 'archived' ? (
          <button type="button" className="back-btn" onClick={() => setSubpage('main')}>
            <IconChevronLeft size={19} />
            <span>Ajustes</span>
          </button>
        ) : null
      }
      rightAction={
        <button type="button" className="icon-btn" onClick={handleClose}>
          Listo
        </button>
      }
    >
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}

      {subpage === 'archived' ? (
        <div className="list-group">
          {archivedExercises.length === 0 ? (
            <div className="list-row">
              <span className="list-row__subtitle">Ninguno</span>
            </div>
          ) : (
            archivedExercises.map((ex) => (
              <div key={ex.id} className="list-row">
                <span className="list-row__title">{ex.name}</span>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ minHeight: 36, fontSize: 14 }}
                  onClick={() => commit((prev) => restoreExercise(prev, ex.id))}
                >
                  Restaurar
                </button>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="stack-md">
          <div className="list-section" style={{ marginBottom: 0 }}>
            <div className="list-group">
              <div className="list-row">
                <ValueStepper
                  value={currentGoal}
                  min={LIMITS.goalDaysMin}
                  max={LIMITS.goalDaysMax}
                  ariaLabel="Días por semana"
                  ariaValueText={`${currentGoal}`}
                  label={
                    <>
                      <span>Días por semana</span>
                      <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                        {currentGoal}
                      </span>
                    </>
                  }
                  onChange={(days) =>
                    commit((prev) => ({
                      ...prev,
                      updatedAt: Date.now(),
                      weeklyGoals: setWeeklyGoal(
                        prev.weeklyGoals,
                        days,
                        prev.preferences.weekStartsOnMonday,
                      ),
                    }))
                  }
                />
              </div>

              <div className="list-row">
                <ValueStepper
                  value={data.preferences.defaultRestSeconds}
                  min={LIMITS.restMin}
                  max={LIMITS.restMax}
                  step={15}
                  ariaLabel="Descanso por defecto"
                  ariaValueText={formatSpokenDuration(data.preferences.defaultRestSeconds)}
                  label={
                    <>
                      <span>Descanso</span>
                      <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                        {formatClock(data.preferences.defaultRestSeconds)}
                      </span>
                    </>
                  }
                  onChange={(defaultRestSeconds) =>
                    commit((prev) => ({
                      ...prev,
                      updatedAt: Date.now(),
                      preferences: { ...prev.preferences, defaultRestSeconds },
                    }))
                  }
                />
              </div>

              <div className="list-row">
                <span className="list-row__title">La semana empieza el lunes</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={weekStartsOnMonday}
                  aria-label="La semana empieza el lunes"
                  className={`ios-switch ${weekStartsOnMonday ? 'ios-switch--on' : ''}`}
                  onClick={() =>
                    commit((prev) => ({
                      ...prev,
                      updatedAt: Date.now(),
                      preferences: {
                        ...prev.preferences,
                        weekStartsOnMonday: !prev.preferences.weekStartsOnMonday,
                      },
                    }))
                  }
                >
                  <span className="ios-switch__thumb" />
                </button>
              </div>
            </div>
          </div>

          <div className="list-section" style={{ marginBottom: 0 }}>
            <div className="list-group">
              <button
                type="button"
                className="list-row list-row--interactive"
                onClick={() => setSubpage('archived')}
              >
                <span className="list-row__title">Ejercicios archivados</span>
                <div className="list-row__trailing">
                  {archivedExercises.length > 0 && <span>{archivedExercises.length}</span>}
                  <IconChevronRight size={16} />
                </div>
              </button>
            </div>
          </div>

          <div className="list-section" style={{ marginBottom: 0 }}>
            <div className="list-section__header">Tus datos y respaldo</div>
            <div className="list-group">
              <div className="list-row">
                <div className="list-row__main">
                  <span className="list-row__title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <IconShieldCheck size={17} />
                    Guardado automático local
                  </span>
                  <span className="list-row__subtitle">
                    {isStandalone
                      ? storagePersisted
                        ? 'App instalada · Almacenamiento persistente activo'
                        : 'App instalada · Guardado en dispositivo (doble copia)'
                      : 'Agregala a tu pantalla de inicio para almacenamiento permanente'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                className="list-row list-row--interactive list-row--accent"
                onClick={handleExport}
              >
                <IconShare size={18} />
                <span>Exportar copia de seguridad (.json)</span>
              </button>

              <button
                type="button"
                className="list-row list-row--interactive list-row--accent"
                onClick={() => fileInputRef.current?.click()}
              >
                <IconDownload size={18} />
                <span>Importar copia o rutina (.json)</span>
              </button>
            </div>
            <div className="list-section__footer">
              Cada cambio se guarda al instante en tu teléfono, sin cuentas ni conexión. Podés
              exportar una copia para pasar tus datos a otro celular.
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />
        </div>
      )}
    </Sheet>
  )
}
