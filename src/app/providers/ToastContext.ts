import { createContext } from 'react'
import type { ToastItem, ToastVariant } from '../../types/index.ts'

export interface ShowToastInput {
  title: string
  description?: string
  variant?: ToastVariant
  durationMs?: number
}

export interface ToastHelpers {
  success: (title: string, description?: string, durationMs?: number) => string
  error: (title: string, description?: string, durationMs?: number) => string
  warning: (title: string, description?: string, durationMs?: number) => string
  info: (title: string, description?: string, durationMs?: number) => string
}

export interface ToastContextValue {
  toasts: ToastItem[]
  showToast: (toast: ShowToastInput) => string
  toast: ToastHelpers
  dismissToast: (id: string) => void
  clearToasts: () => void
}

export const ToastContext = createContext<ToastContextValue | null>(null)
