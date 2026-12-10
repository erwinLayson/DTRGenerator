import { AlertTriangle, X } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { Button } from './Button.tsx'

export interface ConfirmDialogProps {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  secondaryLabel?: string
  destructive?: boolean
  onConfirm: () => void
  onSecondary?: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  secondaryLabel,
  destructive = false,
  onConfirm,
  onSecondary,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descId = useId()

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
      if (result === 'confirm') {
        onConfirm()
      } else if (result === 'secondary' && onSecondary) {
        onSecondary()
      } else {
        onCancel()
      }
    }

    dialog.addEventListener('close', handleClose)
    return () => dialog.removeEventListener('close', handleClose)
  }, [onConfirm, onSecondary, onCancel])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      {...({ closedby: destructive ? 'closerequest' : 'any' } as Record<string, string>)}
      className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-md border border-slate-200 bg-white p-0 text-slate-900 shadow-lg"
    >
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
        <div className="flex items-center gap-2.5">
          {destructive ? (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-red-50 text-red-700">
              <AlertTriangle className="h-4 w-4" aria-hidden={true} />
            </div>
          ) : null}
          <h1 id={titleId} className="text-base font-semibold text-slate-900">
            {title}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close('cancel')}
          aria-label="Close dialog"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden={true} />
        </button>
      </div>

      <div className="px-5 py-4">
        <p id={descId} className="text-sm leading-relaxed text-slate-600">
          {description}
        </p>
      </div>

      <form
        method="dialog"
        className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3"
      >
        <Button
          type="submit"
          value="cancel"
          variant="outline"
          autoFocus={destructive}
        >
          {cancelLabel}
        </Button>
        {secondaryLabel && onSecondary ? (
          <Button type="submit" value="secondary" variant="outline">
            {secondaryLabel}
          </Button>
        ) : null}
        <Button
          type="submit"
          value="confirm"
          variant={destructive ? 'danger' : 'primary'}
          autoFocus={!destructive}
        >
          {confirmLabel}
        </Button>
      </form>
    </dialog>
  )
}
