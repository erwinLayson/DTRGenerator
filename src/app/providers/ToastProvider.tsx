import { useCallback, useMemo, useState, type ReactNode } from 'react'
import type { ToastItem } from '../../types/index.ts'
import { ToastContext, type ShowToastInput } from './ToastContext.ts'

interface ToastProviderProps {
  children: ReactNode
}

export function ToastProvider({ children }: ToastProviderProps) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const clearToasts = useCallback(() => {
    setToasts([])
  }, [])

  const showToast = useCallback((input: ShowToastInput) => {
    const id = crypto.randomUUID()
    const newToast: ToastItem = {
      id,
      title: input.title,
      description: input.description,
      variant: input.variant ?? 'info',
      durationMs: input.durationMs ?? 5000,
    }
    setToasts((prev) => [...prev.slice(-3), newToast])
    return id
  }, [])

  const value = useMemo(
    () => ({
      toasts,
      showToast,
      dismissToast,
      clearToasts,
    }),
    [toasts, showToast, dismissToast, clearToasts],
  )

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>
}
