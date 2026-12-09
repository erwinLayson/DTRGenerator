import { Eraser, Menu } from 'lucide-react'
import { useCallback, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { useAppState } from '../../hooks/useAppState.ts'
import { useToast } from '../../hooks/useToast.ts'
import { formatTimestamp } from '../../utils/format.ts'
import { Badge, Button, ConfirmDialog, ToastViewport } from '../ui/index.ts'
import { MobileNavDrawer } from './MobileNavDrawer.tsx'
import { NAV_ITEMS } from './navigation.ts'
import { Sidebar } from './Sidebar.tsx'

export interface AppShellProps {
  children: ReactNode
}

export function AppShell({ children }: AppShellProps) {
  const { state, hasSessionData, clearSession } = useAppState()
  const { showToast } = useToast()
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [clearDialogOpen, setClearDialogOpen] = useState(false)

  const currentNav = NAV_ITEMS.find((item) => item.to === location.pathname)

  const handleConfirmClear = useCallback(() => {
    clearSession()
    setClearDialogOpen(false)
    showToast({
      title: 'Session cleared',
      description: 'All uploaded files, employees, and attendance records were removed from memory.',
      variant: 'success',
    })
  }, [clearSession, showToast])

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 lg:grid lg:grid-cols-[16rem_1fr]">
      <a href="#main-content" className="skip-link no-print">
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <aside
        data-print-hidden="true"
        className="no-print hidden border-r border-slate-200 bg-white lg:sticky lg:top-0 lg:block lg:h-dvh"
      >
        <Sidebar onRequestClearSession={() => setClearDialogOpen(true)} />
      </aside>

      {/* Mobile Navigation Drawer */}
      <MobileNavDrawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        onRequestClearSession={() => setClearDialogOpen(true)}
      />

      {/* Right Content Area */}
      <div className="flex min-w-0 flex-col">
        <header
          data-print-hidden="true"
          className="no-print sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6"
        >
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 lg:hidden cursor-pointer"
            >
              <Menu className="h-4 w-4" aria-hidden={true} />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="font-medium text-slate-500 hidden sm:inline">
                CSC Form No. 48
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden={true}>
                /
              </span>
              <span className="truncate font-semibold text-slate-900">
                {currentNav?.label ?? 'DTR Generator'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Badge variant={hasSessionData ? 'info' : 'neutral'} className="hidden sm:inline-flex">
              {hasSessionData
                ? `Active session • ${formatTimestamp(state.sessionMeta.lastUpdatedAt)}`
                : 'No active import'}
            </Badge>

            {hasSessionData ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setClearDialogOpen(true)}
              >
                <Eraser className="h-3.5 w-3.5" aria-hidden={true} />
                <span className="hidden sm:inline">Clear Session</span>
              </Button>
            ) : null}
          </div>
        </header>

        <main id="main-content" className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>

      <ConfirmDialog
        open={clearDialogOpen}
        title="Clear current processing session?"
        description="This will remove all uploaded Excel files, imported rows, employee groupings, attendance corrections, and generated object URLs from browser memory. Schedule preferences will be retained."
        confirmLabel="Clear Session"
        cancelLabel="Keep Data"
        destructive
        onConfirm={handleConfirmClear}
        onCancel={() => setClearDialogOpen(false)}
      />

      <ToastViewport />
    </div>
  )
}
