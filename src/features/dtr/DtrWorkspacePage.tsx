import { CalendarPlus, FileText } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader, PageLayout } from '../../components/ui/index.ts'
import { useAppState } from '../../hooks/useAppState.ts'
import { CustomDtrPage } from '../custom-dtr/CustomDtrPage.tsx'
import { DtrPreviewPage } from './DtrPreviewPage.tsx'

export type DtrWorkspaceMode = 'imported' | 'custom'

export interface DtrWorkspacePageProps {
  defaultMode?: DtrWorkspaceMode
}

export function DtrWorkspacePage({ defaultMode }: DtrWorkspacePageProps = {}) {
  const { state } = useAppState()
  const [searchParams, setSearchParams] = useSearchParams()

  const modeParam = searchParams.get('mode')
  const activeMode: DtrWorkspaceMode =
    modeParam === 'custom' || modeParam === 'imported'
      ? modeParam
      : (defaultMode ??
          (state.employees.length === 0 && state.customDtrRecords.length > 0
            ? 'custom'
            : 'imported'))

  const selectMode = (nextMode: DtrWorkspaceMode) => {
    setSearchParams({ mode: nextMode }, { replace: true })
  }

  return (
    <PageLayout>
      <div className="no-print space-y-5">
        <PageHeader
          title="DTR Workspace"
          description="Generate, preview, print, and export official CSC Form No. 48 Daily Time Records from imported Excel logs or custom date-range schedules."
        />

        {/* Source Mode Switcher */}
        <div
          role="tablist"
          aria-label="DTR source mode"
          className="inline-flex flex-wrap gap-2 rounded-md border border-slate-200 bg-white p-1.5 shadow-2xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'imported'}
            onClick={() => selectMode('imported')}
            className={`inline-flex items-center gap-2 rounded px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
              activeMode === 'imported'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <FileText className="h-3.5 w-3.5" aria-hidden={true} />
            <span>From Imported Attendance</span>
            {state.employees.length > 0 ? (
              <span
                className={`tabular-nums rounded px-1.5 py-0.5 text-[10px] ${
                  activeMode === 'imported'
                    ? 'bg-slate-700 text-slate-100'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {state.employees.length}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'custom'}
            onClick={() => selectMode('custom')}
            className={`inline-flex items-center gap-2 rounded px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
              activeMode === 'custom'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <CalendarPlus className="h-3.5 w-3.5" aria-hidden={true} />
            <span>Create Custom DTR (Manual / Automatic)</span>
            {state.customDtrRecords.length > 0 ? (
              <span
                className={`tabular-nums rounded px-1.5 py-0.5 text-[10px] ${
                  activeMode === 'custom'
                    ? 'bg-slate-700 text-slate-100'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {state.customDtrRecords.length}
              </span>
            ) : null}
          </button>
        </div>
      </div>

      {activeMode === 'imported' ? (
        <DtrPreviewPage embedded onSwitchToCustom={() => selectMode('custom')} />
      ) : (
        <CustomDtrPage embedded />
      )}
    </PageLayout>
  )
}
