import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useToast } from '../../hooks/useToast.ts'
import type { ToastItem, ToastVariant } from '../../types/index.ts'

const VARIANT_STYLES: Record<
  ToastVariant,
  { border: string; accent: string; iconColor: string; Icon: typeof Info }
> = {
  info: {
    border: 'border-slate-200',
    accent: 'border-l-slate-700',
    iconColor: 'text-slate-700',
    Icon: Info,
  },
  success: {
    border: 'border-emerald-200',
    accent: 'border-l-emerald-600',
    iconColor: 'text-emerald-700',
    Icon: CheckCircle2,
  },
  warning: {
    border: 'border-amber-200',
    accent: 'border-l-amber-600',
    iconColor: 'text-amber-700',
    Icon: TriangleAlert,
  },
  error: {
    border: 'border-red-200',
    accent: 'border-l-red-600',
    iconColor: 'text-red-700',
    Icon: AlertCircle,
  },
}

interface ToastCardProps {
  toast: ToastItem
  onDismiss: (id: string) => void
}

function ToastCard({ toast, onDismiss }: ToastCardProps) {
  const [paused, setPaused] = useState(false)
  const [exiting, setExiting] = useState(false)
  const { border, accent, iconColor, Icon } = VARIANT_STYLES[toast.variant]

  const triggerDismiss = useCallback(() => {
    setExiting(true)
    window.setTimeout(() => {
      onDismiss(toast.id)
    }, 140)
  }, [onDismiss, toast.id])

  useEffect(() => {
    if (paused || exiting || !toast.durationMs || toast.durationMs <= 0) return
    const timer = window.setTimeout(() => {
      triggerDismiss()
    }, toast.durationMs)
    return () => window.clearTimeout(timer)
  }, [paused, exiting, toast.durationMs, triggerDismiss])

  return (
    <div
      className={`toast-enter pointer-events-auto flex w-88 max-w-[calc(100vw-2rem)] items-start gap-3 rounded-md border border-l-4 bg-white p-3.5 shadow-lg transition-all duration-150 ${border} ${accent} ${
        exiting ? 'opacity-0 translate-x-2' : 'opacity-100 translate-x-0'
      }`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} aria-hidden={true} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-slate-900">{toast.title}</p>
        {toast.description ? (
          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{toast.description}</p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={triggerDismiss}
        aria-label={`Dismiss notification: ${toast.title}`}
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
      >
        <X className="h-3.5 w-3.5" aria-hidden={true} />
      </button>
    </div>
  )
}

export function ToastViewport() {
  const { toasts, dismissToast } = useToast()
  const regionRef = useRef<HTMLDivElement>(null)
  const supportsPopover =
    typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover')

  useEffect(() => {
    const el = regionRef.current
    if (!el || !supportsPopover) return

    const popoverEl = el as HTMLElement & {
      showPopover?: () => void
      hidePopover?: () => void
    }

    try {
      if (toasts.length > 0 && !el.matches(':popover-open')) {
        popoverEl.showPopover?.()
      } else if (toasts.length === 0 && el.matches(':popover-open')) {
        popoverEl.hidePopover?.()
      }
    } catch {
      // Ignore top-layer toggle edge cases when element is detached
    }
  }, [toasts.length, supportsPopover])

  const latestAnnouncement =
    toasts.length > 0
      ? `${toasts[toasts.length - 1].title}${
          toasts[toasts.length - 1].description ? `. ${toasts[toasts.length - 1].description}` : ''
        }`
      : ''

  return (
    <>
      <p className="visually-hidden">Screen reader notifications</p>
      <div aria-live="polite" aria-atomic="true" className="visually-hidden">
        {latestAnnouncement}
      </div>

      <div
        ref={regionRef}
        role="region"
        aria-label="Notifications"
        {...(supportsPopover ? { popover: 'manual' } : {})}
        className="no-print pointer-events-none fixed inset-auto top-4 right-4 z-50 m-0 flex flex-col gap-2 border-0 bg-transparent p-0"
      >
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onDismiss={dismissToast} />
        ))}
      </div>
    </>
  )
}
