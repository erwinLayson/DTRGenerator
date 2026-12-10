import { Eraser, Menu } from 'lucide-react'
import { Badge, Button } from '../ui/index.ts'
import { formatTimestamp } from '../../utils/format.ts'

export interface AppHeaderProps {
  sectionLabel: string
  pageTitle: string
  hasSessionData: boolean
  lastUpdatedAt: number
  mobileMenuOpen: boolean
  onOpenMobileMenu: () => void
  onRequestClearSession: () => void
}

export function AppHeader({
  sectionLabel,
  pageTitle,
  hasSessionData,
  lastUpdatedAt,
  mobileMenuOpen,
  onOpenMobileMenu,
  onRequestClearSession,
}: AppHeaderProps) {
  return (
    <header
      data-print-hidden="true"
      className="no-print sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6"
    >
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          aria-expanded={mobileMenuOpen}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 lg:hidden cursor-pointer"
        >
          <Menu className="h-4 w-4" aria-hidden={true} />
        </button>

        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-xs sm:text-sm">
          <span className="hidden font-medium text-slate-500 sm:inline">CSC Form No. 48</span>
          <span className="hidden text-slate-300 sm:inline" aria-hidden={true}>
            /
          </span>
          <span className="hidden font-medium text-slate-500 md:inline">{sectionLabel}</span>
          <span className="hidden text-slate-300 md:inline" aria-hidden={true}>
            /
          </span>
          <span className="truncate font-semibold text-slate-900">{pageTitle}</span>
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Badge
          variant={hasSessionData ? 'info' : 'neutral'}
          className="hidden sm:inline-flex"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              hasSessionData ? 'bg-sky-600' : 'bg-slate-400'
            }`}
            aria-hidden={true}
          />
          {hasSessionData
            ? `Active session • ${formatTimestamp(lastUpdatedAt)}`
            : 'No active import'}
        </Badge>

        {hasSessionData ? (
          <Button
            variant="outline"
            size="sm"
            onClick={onRequestClearSession}
            className="lg:hidden"
          >
            <Eraser className="h-3.5 w-3.5" aria-hidden={true} />
            <span className="hidden sm:inline">Clear Session</span>
          </Button>
        ) : null}
      </div>
    </header>
  )
}
