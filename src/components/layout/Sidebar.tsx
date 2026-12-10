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
      case '/custom-dtr':
        return state.customDtrRecords.length > 0 ? state.customDtrRecords.length : null
      default:
        return null
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      {/* Compact Brand Header aligned with 56px AppHeader */}
      <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-slate-200 px-4">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-slate-900 text-white">
          <FileSpreadsheet className="h-4 w-4" aria-hidden={true} />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-tight tracking-tight text-slate-900">
            CSC Form 48
          </p>
          <p className="truncate text-[11px] leading-tight text-slate-500">DTR Generator</p>
        </div>
      </div>

      {/* Independently Scrollable Navigation */}
      <nav aria-label="Primary navigation" className="min-h-0 flex-1 overflow-y-auto px-3 py-3.5">
        <div className="divide-y divide-slate-100">
          {GROUP_ORDER.map((group, idx) => {
            const items = NAV_ITEMS.filter((item) => item.group === group)
            return (
              <div key={group} className={idx === 0 ? 'pb-3' : 'py-3'}>
                <p className="mb-1.5 px-2.5 text-[10.5px] font-semibold tracking-wider text-slate-400 uppercase">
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
                            `relative flex min-h-8 items-center justify-between gap-2 rounded px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                              isActive
                                ? 'bg-slate-900 text-white shadow-2xs'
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
                                  className={`tabular-nums shrink-0 rounded px-1.5 py-0.5 text-[10.5px] font-medium ${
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

      {/* Fixed Bottom Session Info & Clear Action */}
      <div className="shrink-0 space-y-2.5 border-t border-slate-200 bg-slate-50/70 p-3">
        <div className="rounded border border-slate-200 bg-white px-2.5 py-2">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-800">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden={true} />
            <span>In-Memory Session</span>
          </div>
          <p className="mt-0.5 text-[10.5px] leading-snug text-slate-500">
            Data stays in browser memory only and clears on refresh.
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

export { Sidebar as AppSidebar }
