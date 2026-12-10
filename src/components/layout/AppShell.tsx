import { useCallback, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { useAppState } from '../../hooks/useAppState.ts'
import { useToast } from '../../hooks/useToast.ts'
import { ConfirmDialog, ToastViewport } from '../ui/index.ts'
import { AppHeader } from './AppHeader.tsx'
import { MobileNavDrawer } from './MobileNavDrawer.tsx'
import { NAV_GROUP_LABELS, NAV_ITEMS } from './navigation.ts'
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
  const sectionLabel = currentNav ? NAV_GROUP_LABELS[currentNav.group] : 'Workspace'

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
    <div className="min-h-dvh bg-slate-50 text-slate-900 lg:grid lg:grid-cols-[16.25rem_1fr]">
      <a href="#main-content" className="skip-link no-print">
        Skip to main content
      </a>

      {/* Fixed Desktop Sidebar (260px) */}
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
        <AppHeader
          sectionLabel={sectionLabel}
          pageTitle={currentNav?.label ?? 'DTR Generator'}
          hasSessionData={hasSessionData}
          lastUpdatedAt={state.sessionMeta.lastUpdatedAt}
          mobileMenuOpen={mobileMenuOpen}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onRequestClearSession={() => setClearDialogOpen(true)}
        />

        <main id="main-content" className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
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
