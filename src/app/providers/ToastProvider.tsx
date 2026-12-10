import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import type { ToastItem } from '../../types/index.ts'
import { ToastContext, type ShowToastInput, type ToastHelpers } from './ToastContext.ts'

interface ToastProviderProps {
  children: ReactNode
}

export function ToastProvider({ children }: ToastProviderProps) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const activeSignaturesRef = useRef<Map<string, string>>(new Map())

  const dismissToast = useCallback((id: string) => {
    for (const [sig, activeId] of activeSignaturesRef.current.entries()) {
      if (activeId === id) {
        activeSignaturesRef.current.delete(sig)
      }
    }
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const clearToasts = useCallback(() => {
    activeSignaturesRef.current.clear()
    setToasts([])
  }, [])

  const showToast = useCallback((input: ShowToastInput) => {
    const variant = input.variant ?? 'info'
    const signature = `${variant}::${input.title.trim()}::${(input.description ?? '').trim()}`
    const existingId = activeSignaturesRef.current.get(signature)
    if (existingId) {
      return existingId
    }

    const id = crypto.randomUUID()
    activeSignaturesRef.current.set(signature, id)

    const newToast: ToastItem = {
      id,
      title: input.title,
      description: input.description,
      variant,
      durationMs: input.durationMs ?? (variant === 'error' ? 6500 : 4500),
    }

    setToasts((prev) => {
      const next = [...prev.slice(-3), newToast]
      const keptIds = new Set(next.map((t) => t.id))
      for (const [sig, activeId] of activeSignaturesRef.current.entries()) {
        if (!keptIds.has(activeId)) {
          activeSignaturesRef.current.delete(sig)
        }
      }
      return next
    })

    if (typeof document !== 'undefined' && 'ariaNotify' in document) {
      const notify = (document as Document & { ariaNotify?: (msg: string) => void }).ariaNotify
      if (typeof notify === 'function') {
        notify(input.description ? `${input.title}. ${input.description}` : input.title)
      }
    }

    return id
  }, [])

  const toast = useMemo<ToastHelpers>(
    () => ({
      success: (title, description, durationMs) =>
        showToast({ title, description, variant: 'success', durationMs }),
      error: (title, description, durationMs) =>
        showToast({ title, description, variant: 'error', durationMs }),
      warning: (title, description, durationMs) =>
        showToast({ title, description, variant: 'warning', durationMs }),
      info: (title, description, durationMs) =>
        showToast({ title, description, variant: 'info', durationMs }),
    }),
    [showToast],
  )

  const value = useMemo(
    () => ({
      toasts,
      showToast,
      toast,
      dismissToast,
      clearToasts,
    }),
    [toasts, showToast, toast, dismissToast, clearToasts],
  )

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>
}
