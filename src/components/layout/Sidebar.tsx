import { Eraser, FileSpreadsheet, ShieldCheck } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useAppState } from '../../hooks/useAppState.ts'
import { Button } from '../ui/index.ts'
import { NAV_GROUP_LABELS, NAV_ITEMS, type NavItem } from './navigation.ts'

export interface SidebarProps {
  onRequestClearSession: () => void
  onNavigate?: () => void
}

const GROUP_ORDER: NavItem['group'][] = ['overview', 'data', 'output', 'system']

export function Sidebar({ onRequestClearSession, onNavigate }: SidebarProps) {
  const { state, hasSessionData } = useAppState()

  const getCountForRoute = (path: string): number | null => {
    switch (path) {
      case '/upload':
        return state.workbooks.length > 0 ? state.workbooks.length : null
      case '/imported-data': {
        const total = state.sourceAttendanceRecords.length + state.rawRows.length
        return total > 0 ? total : null
      }
      case '/employees':
        return state.employees.length > 0 ? state.employees.length : null
      case '/attendance': {
        const logged = state.sourceAttendanceRecords.filter((r) => r.status !== 'empty').length
        const total = logged + state.attendanceRecords.length
        return total > 0 ? total : null
      }
      default:
        return null
    }
  }

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-slate-900 text-white">
          <FileSpreadsheet className="h-5 w-5" aria-hidden={true} />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight text-slate-900">
            CSC Form 48
          </p>
          <p className="truncate text-xs text-slate-500">DTR Generator</p>
        </div>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 py-4">
        <div className="space-y-5">
          {GROUP_ORDER.map((group) => {
            const items = NAV_ITEMS.filter((item) => item.group === group)
            return (
              <div key={group}>
                <p className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  {NAV_GROUP_LABELS[group]}
                </p>
                <ul className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon
                    const count = getCountForRoute(item.to)
                    return (
                      <li key={item.to}>
                        <NavLink
                          to={item.to}
                          end={item.to === '/'}
                          onClick={onNavigate}
                          className={({ isActive }) =>
                            `flex min-h-9 items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors ${
                              isActive
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                            }`
                          }
                        >
                          {({ isActive }) => (
                            <>
                              <span className="flex min-w-0 items-center gap-2.5">
                                <Icon
                                  className={`h-4 w-4 shrink-0 ${
                                    isActive ? 'text-slate-200' : 'text-slate-500'
                                  }`}
                                  aria-hidden={true}
                                />
                                <span className="truncate">{item.label}</span>
                              </span>
                              {count !== null ? (
                                <span
                                  className={`tabular-nums rounded px-1.5 py-0.5 text-[11px] font-medium ${
                                    isActive
                                      ? 'bg-slate-800 text-slate-100'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {count}
                                </span>
                              ) : null}
                            </>
                          )}
                        </NavLink>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
        </div>
      </nav>

      <div className="border-t border-slate-200 p-3 space-y-3">
        <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-800">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden={true} />
            <span>In-Memory Session</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
            All files and records stay in browser memory only and clear on refresh.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          className="w-full justify-center"
          disabled={!hasSessionData}
          onClick={onRequestClearSession}
        >
          <Eraser className="h-3.5 w-3.5" aria-hidden={true} />
          Clear Session
        </Button>
      </div>
    </div>
  )
}
