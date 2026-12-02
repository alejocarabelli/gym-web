import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

interface SheetProps {
  open: boolean
  onClose: () => void
  title?: string
  leftAction?: React.ReactNode
  rightAction?: React.ReactNode
  tall?: boolean
  surface?: boolean
  children: React.ReactNode
}

const escapeStack: (() => void)[] = []

function useTopmostEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return
    const handler = () => onClose()
    escapeStack.push(handler)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && escapeStack[escapeStack.length - 1] === handler) {
        e.stopImmediatePropagation()
        handler()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      const idx = escapeStack.lastIndexOf(handler)
      if (idx !== -1) escapeStack.splice(idx, 1)
    }
  }, [open, onClose])
}

export const Sheet: React.FC<SheetProps> = ({
  open,
  onClose,
  title,
  leftAction,
  rightAction,
  tall = false,
  surface = false,
  children,
}) => {
  useTopmostEscape(open, onClose)

  if (!open) return null

  return createPortal(
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className={`sheet-panel ${tall ? 'sheet-panel--tall' : ''} ${
          surface ? 'sheet-panel--surface' : ''
        }`}
      >
        <div className="sheet-handle" />
        {(title || leftAction || rightAction) && (
          <div className="sheet-header">
            <div className="nav-bar__left">{leftAction}</div>
            <h2 className="sheet-header__title">{title}</h2>
            <div className="nav-bar__right">{rightAction}</div>
          </div>
        )}
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

export interface ActionSheetItem {
  label: string
  destructive?: boolean
  disabled?: boolean
  onPress: () => void
}

interface ActionSheetProps {
  open: boolean
  onClose: () => void
  title?: string
  message?: string
  actions: ActionSheetItem[]
  cancelLabel?: string
}

export const ActionSheet: React.FC<ActionSheetProps> = ({
  open,
  onClose,
  title,
  message,
  actions,
  cancelLabel = 'Cancelar',
}) => {
  useTopmostEscape(open, onClose)

  if (!open) return null

  return createPortal(
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="action-sheet">
        <div className="action-sheet__group">
          {(title || message) && (
            <div className="action-sheet__header">
              {title && <p className="action-sheet__title">{title}</p>}
              {message && <p className="action-sheet__message">{message}</p>}
            </div>
          )}
          {actions.map((action, idx) => (
            <button
              key={idx}
              type="button"
              disabled={action.disabled}
              className={`action-sheet__btn ${
                action.destructive ? 'action-sheet__btn--danger' : ''
              }`}
              onClick={() => {
                onClose()
                action.onPress()
              }}
            >
              {action.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="action-sheet__btn action-sheet__btn--cancel"
          onClick={onClose}
        >
          {cancelLabel}
        </button>
      </div>
    </div>,
    document.body,
  )
}

interface PromptModalProps {
  open: boolean
  title: string
  placeholder?: string
  initialValue: string
  inputMode?: 'text' | 'decimal'
  confirmLabel?: string
  onCancel: () => void
  onConfirm: (value: string) => void
}

export const PromptModal: React.FC<PromptModalProps> = ({
  open,
  title,
  placeholder,
  initialValue,
  inputMode = 'text',
  confirmLabel = 'Guardar',
  onCancel,
  onConfirm,
}) => {
  const [value, setValue] = useState(initialValue)

  useEffect(() => {
    if (open) setValue(initialValue)
  }, [open, initialValue])

  useTopmostEscape(open, onCancel)

  if (!open) return null

  return createPortal(
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <form
        className="modal-dialog"
        onSubmit={(e) => {
          e.preventDefault()
          onConfirm(value)
        }}
      >
        <div className="modal-dialog__body">
          <h3 className="modal-dialog__title">{title}</h3>
          <input
            className="modal-dialog__input"
            type="text"
            inputMode={inputMode}
            placeholder={placeholder}
            value={value}
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>
        <div className="modal-dialog__actions">
          <button type="button" className="modal-dialog__btn" onClick={onCancel}>
            Cancelar
          </button>
          <button type="button" className="modal-dialog__btn" onClick={() => onConfirm(value)}>
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
