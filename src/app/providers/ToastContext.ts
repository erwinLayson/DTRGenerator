import { createContext } from 'react'
import type { ToastItem, ToastVariant } from '../../types/index.ts'

export interface ShowToastInput {
  title: string
  description?: string
  variant?: ToastVariant
  durationMs?: number
}

export interface ToastContextValue {
  toasts: ToastItem[]
  showToast: (toast: ShowToastInput) => string
  dismissToast: (id: string) => void
  clearToasts: () => void
}

export const ToastContext = createContext<ToastContextValue | null>(null)
