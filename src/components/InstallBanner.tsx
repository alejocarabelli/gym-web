import React, { useState } from 'react'
import { useApp } from '../store/AppContext'
import { IconShare, IconX } from './Icons'

const DISMISSED_KEY = 'gym_install_banner_dismissed'

/**
 * Shown ONLY when opened in regular iOS Safari (not yet installed to Home Screen).
 * Because iOS isolates Safari storage from Home Screen Web App storage, guiding users
 * to install FIRST guarantees all their routines and workouts stay permanently saved.
 */
export const InstallBanner: React.FC = () => {
  const { isIOSSafari } = useApp()
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.sessionStorage.getItem(DISMISSED_KEY) === '1'
    } catch {
      return false
    }
  })

  if (!isIOSSafari || dismissed) return null

  const dismiss = () => {
    setDismissed(true)
    try {
      window.sessionStorage.setItem(DISMISSED_KEY, '1')
    } catch {
      // ignore
    }
  }

  return (
    <div className="install-banner" role="note">
      <div className="install-banner__icon">
        <IconShare size={18} />
      </div>
      <div className="install-banner__body">
        <p className="install-banner__title">Agregala a tu pantalla de inicio primero</p>
        <p className="install-banner__text">
          Tocá <strong>Compartir</strong> abajo y elegí <strong>Agregar a inicio</strong>. Así tus
          datos se guardan en forma permanente y nunca vence.
        </p>
      </div>
      <button
        type="button"
        className="install-banner__close"
        aria-label="Cerrar aviso"
        onClick={dismiss}
      >
        <IconX size={16} />
      </button>
    </div>
  )
}
