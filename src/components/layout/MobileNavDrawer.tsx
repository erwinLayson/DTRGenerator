import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Sidebar } from './Sidebar.tsx'

export interface MobileNavDrawerProps {
  open: boolean
  onClose: () => void
  onRequestClearSession: () => void
}

export function MobileNavDrawer({
  open,
  onClose,
  onRequestClearSession,
}: MobileNavDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    const handleClose = () => {
      onClose()
    }

    dialog.addEventListener('close', handleClose)
    return () => dialog.removeEventListener('close', handleClose)
  }, [onClose])

  return (
    <dialog
      ref={dialogRef}
      aria-label="Mobile navigation"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          onClose()
        }
      }}
      className="no-print m-0 h-dvh max-h-dvh w-72 max-w-[85vw] border-r border-slate-200 bg-white p-0 shadow-xl"
    >
      <div className="relative flex h-full flex-col">
        <button
          type="button"
          onClick={onClose}
          autoFocus
          aria-label="Close navigation menu"
          className="absolute top-3.5 right-3 z-10 inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden={true} />
        </button>
        <Sidebar
          onNavigate={onClose}
          onRequestClearSession={() => {
            onClose()
            onRequestClearSession()
          }}
        />
      </div>
    </dialog>
  )
}
