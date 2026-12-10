import { AlertCircle, AlertTriangle, Info, X } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { Button } from './Button.tsx'

export type AlertDialogVariant = 'error' | 'warning' | 'info'

export interface AlertDialogProps {
  open: boolean
  variant?: AlertDialogVariant
  title: string
  description: string
  details?: string[]
  closeLabel?: string
  actionLabel?: string
  onAction?: () => void
  onClose: () => void
}

const VARIANT_CONFIG: Record<
  AlertDialogVariant,
  { iconBg: string; iconText: string; Icon: typeof Info }
> = {
  error: {
    iconBg: 'bg-red-50',
    iconText: 'text-red-700',
    Icon: AlertCircle,
  },
  warning: {
    iconBg: 'bg-amber-50',
    iconText: 'text-amber-700',
    Icon: AlertTriangle,
  },
  info: {
    iconBg: 'bg-slate-100',
    iconText: 'text-slate-700',
    Icon: Info,
  },
}

export function AlertDialog({
  open,
  variant = 'error',
  title,
  description,
  details,
  closeLabel = 'Close',
  actionLabel,
  onAction,
  onClose,
}: AlertDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descId = useId()
  const { iconBg, iconText, Icon } = VARIANT_CONFIG[variant]

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open && !dialog.open) {
      dialog.returnValue = ''
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close('')
    }
  }, [open])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    const handleClose = () => {
      const result = dialog.returnValue
      dialog.returnValue = ''
      if (result === 'action' && onAction) {
        onAction()
      } else {
        onClose()
      }
    }

    dialog.addEventListener('close', handleClose)
    return () => dialog.removeEventListener('close', handleClose)
  }, [onAction, onClose])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-md border border-slate-200 bg-white p-0 text-slate-900 shadow-lg"
    >
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${iconBg} ${iconText}`}
          >
            <Icon className="h-4 w-4" aria-hidden={true} />
          </div>
          <h1 id={titleId} className="text-base font-semibold text-slate-900">
            {title}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close('close')}
          aria-label="Close dialog"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden={true} />
        </button>
      </div>

      <div className="space-y-3 px-5 py-4">
        <p id={descId} className="text-sm leading-relaxed text-slate-700">
          {description}
        </p>
        {details && details.length > 0 ? (
          <ul className="max-h-52 list-disc space-y-1.5 overflow-y-auto rounded border border-slate-200 bg-slate-50 py-2.5 pr-3 pl-7 text-xs text-slate-700">
            {details.map((item, idx) => (
              <li key={`${idx}-${item}`}>{item}</li>
            ))}
          </ul>
        ) : null}
      </div>

      <form
        method="dialog"
        className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3"
      >
        <Button type="submit" value="close" variant={actionLabel ? 'outline' : 'primary'} autoFocus>
          {closeLabel}
        </Button>
        {actionLabel && onAction ? (
          <Button type="submit" value="action" variant="primary">
            {actionLabel}
          </Button>
        ) : null}
      </form>
    </dialog>
  )
}
