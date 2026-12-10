import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  FileText,
  Settings,
  ShieldCheck,
  Table2,
  Upload,
  Users,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  Badge,
  Button,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ContentCard,
  PageHeader,
  PageLayout,
  SectionHeader,
  StatCard,
} from '../../components/ui/index.ts'
import { useAppState } from '../../hooks/useAppState.ts'
import { formatFileSize, formatTimeDisplay, formatTimestamp } from '../../utils/format.ts'
import { hasConfiguredLunch } from '../attendance/attendanceProcessing.ts'
import { DTR_FORMAT_LABELS } from '../dtr/cscForm48.ts'
import { DTR_PAPER_SIZE_PRESETS, DTR_PDF_LAYOUT_PRESETS } from '../export/index.ts'

export function DashboardPage() {
  const { state } = useAppState()

  const sksuLoggedRows = state.sourceAttendanceRecords.filter((r) => r.status !== 'empty')
  const totalImportedCount = state.sourceAttendanceRecords.length + state.rawRows.length
  const issueCount = state.importIssues.length
  const flaggedEmployees = state.employees.filter((emp) => emp.flaggedCount > 0).length
  const flaggedAttendanceCount =
    state.sourceAttendanceRecords.filter(
      (rec) => rec.status === 'incomplete' || rec.status === 'invalid',
    ).length + state.attendanceRecords.filter((rec) => rec.flags.length > 0).length

  const totalAttendanceCount = sksuLoggedRows.length + state.attendanceRecords.length
  const recentWorkbooks = [...state.workbooks].sort((a, b) => b.uploadedAt - a.uploadedAt).slice(0, 3)
  const lunchConfigured = hasConfiguredLunch(state.transformationConfig)

  const workflowSteps = [
    {
      step: '1',
      title: 'Import & Inspect Workbook Data',
      description:
        'Upload .xlsx or .xls files locally, verify worksheet mappings, and review flagged rows.',
      to: '/import',
      completed: state.workbooks.length > 0 && totalImportedCount > 0,
      statusLabel:
        state.workbooks.length > 0
          ? `${state.workbooks.length} file(s) · ${totalImportedCount} row(s)`
          : 'Pending',
    },
    {
      step: '2',
      title: 'Manage Employees & Attendance',
      description:
        'Filter by employee and month, fix incomplete punches, and apply display format rules.',
      to: '/attendance',
      completed: totalAttendanceCount > 0,
      statusLabel:
        totalAttendanceCount > 0 ? `${totalAttendanceCount} logged day(s)` : 'Not processed',
    },
    {
      step: '3',
      title: 'Generate CSC Form 48 DTR (Imported or Custom)',
      description:
        'Preview, print, or export Single (1 × 1) or Side-by-Side (1 × 2) PDFs—or create a custom DTR without Excel.',
      to: '/dtr',
      completed:
        (state.employees.length > 0 && totalAttendanceCount > 0) ||
        state.customDtrRecords.length > 0,
      statusLabel:
        state.customDtrRecords.length > 0
          ? `${state.customDtrRecords.length} custom DTR(s)`
          : state.selectedEmployeeId
            ? 'Ready to generate'
            : 'Ready for Excel or Custom',
    },
  ]

  return (
    <PageLayout>
      <PageHeader
        title="Dashboard"
        description="Convert Excel attendance exports or custom schedules into Civil Service Commission (CSC) Form No. 48 Daily Time Records locally in your browser."
        actions={
          <>
            {state.selectedEmployeeId || state.customDtrRecords.length > 0 ? (
              <Link to="/dtr">
                <Button variant="outline">
                  <FileText className="h-4 w-4" aria-hidden={true} />
                  Open DTR Workspace
                </Button>
              </Link>
            ) : (
              <Link to="/dtr?mode=custom">
                <Button variant="outline">
                  <CalendarPlus className="h-4 w-4" aria-hidden={true} />
                  Create Custom DTR
                </Button>
              </Link>
            )}
            <Link to="/import">
              <Button variant="primary">
                <Upload className="h-4 w-4" aria-hidden={true} />
                Import Excel File
              </Button>
            </Link>
          </>
        }
      />

      {/* 1. Overview Statistics */}
      <section aria-label="Overview statistics" className="space-y-3">
        <SectionHeader title="Overview Statistics" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Uploaded Workbooks"
            value={state.workbooks.length}
            meta="Supports .xlsx and .xls"
            icon={FileSpreadsheet}
          />
          <StatCard
            label="Parsed Rows"
            value={totalImportedCount}
            meta={issueCount > 0 ? `${issueCount} issue(s) flagged` : 'No import errors'}
            tone={issueCount > 0 ? 'warning' : 'default'}
            icon={Table2}
          />
          <StatCard
            label="Employees Identified"
            value={state.employees.length}
            meta={
              flaggedEmployees > 0
                ? `${flaggedEmployees} with flagged logs`
                : 'Grouped automatically'
            }
            icon={Users}
          />
          <StatCard
            label="Logged Attendance Days"
            value={totalAttendanceCount}
            meta={
              flaggedAttendanceCount > 0
                ? `${flaggedAttendanceCount} incomplete / invalid`
                : 'Ready for DTR export'
            }
            tone={flaggedAttendanceCount > 0 ? 'warning' : 'success'}
            icon={Clock}
          />
        </div>
      </section>

      {/* Main Administrative Grid: Workflow (Primary) + Schedule / Import / Validation */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* 2. Document Processing Workflow */}
          <ContentCard>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Document Processing Workflow</CardTitle>
                  <CardDescription>
                    Follow these four stages to prepare verified CSC Form No. 48 Daily Time Records.
                  </CardDescription>
                </div>
                <Badge variant={totalAttendanceCount > 0 ? 'success' : 'neutral'}>
                  {workflowSteps.filter((s) => s.completed).length} of {workflowSteps.length}{' '}
                  ready
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="divide-y divide-slate-200 p-0">
              {workflowSteps.map((item) => (
                <div
                  key={item.step}
                  className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3.5">
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded border text-xs font-semibold ${
                        item.completed
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-slate-100 text-slate-700'
                      }`}
                    >
                      {item.completed ? (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden={true} />
                      ) : (
                        item.step
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">{item.title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-3 pl-9 sm:pl-0">
                    <Badge variant={item.completed ? 'success' : 'neutral'}>
                      {item.statusLabel}
                    </Badge>
                    <Link
                      to={item.to}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                    >
                      Open
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden={true} />
                    </Link>
                  </div>
                </div>
              ))}
            </CardContent>
          </ContentCard>

          {/* 4. Recent Import Information */}
          <ContentCard>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Recent Import Information</CardTitle>
                  <CardDescription>
                    Workbooks currently loaded in this browser session.
                  </CardDescription>
                </div>
                <Link
                  to="/import"
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900"
                >
                  {state.workbooks.length > 0 ? 'Inspect Data' : 'Import File'}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden={true} />
                </Link>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {recentWorkbooks.length === 0 ? (
                <div className="px-5 py-6 text-center text-xs text-slate-500">
                  No Excel workbooks uploaded yet. Start by uploading an attendance spreadsheet.
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {recentWorkbooks.map((wb) => (
                    <div
                      key={wb.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <FileSpreadsheet
                          className="h-4 w-4 shrink-0 text-slate-500"
                          aria-hidden={true}
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900">{wb.fileName}</p>
                          <p className="text-[11px] text-slate-500">
                            {wb.sheetNames.length} sheet(s) • {formatFileSize(wb.fileSize)} •{' '}
                            {formatTimestamp(wb.uploadedAt)}
                          </p>
                        </div>
                      </div>
                      <Badge variant={wb.kind === 'sksu_timesheet' ? 'info' : 'neutral'}>
                        {wb.kind === 'sksu_timesheet' ? 'SKSU TimeSheet' : 'Generic Workbook'}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </ContentCard>
        </div>

        {/* Right Rail: Schedule Config & Validation Status */}
        <div className="space-y-6">
          {/* 3. Active Schedule Configuration */}
          <ContentCard>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Active Schedule Rules</CardTitle>
                <Link
                  to="/settings"
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <Settings className="h-3.5 w-3.5" aria-hidden={true} />
                  Configure
                </Link>
              </div>
            </CardHeader>
            <CardContent className="px-5 py-3.5">
              <dl className="divide-y divide-slate-100 text-xs">
                <div className="flex items-center justify-between gap-2 py-2">
                  <dt className="text-slate-500">Morning Shift</dt>
                  <dd className="tabular-nums font-medium text-slate-900">
                    {formatTimeDisplay(state.scheduleConfig.amArrival)} –{' '}
                    {formatTimeDisplay(state.scheduleConfig.amDeparture)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2">
                  <dt className="text-slate-500">Afternoon Shift</dt>
                  <dd className="tabular-nums font-medium text-slate-900">
                    {formatTimeDisplay(state.scheduleConfig.pmArrival)} –{' '}
                    {formatTimeDisplay(state.scheduleConfig.pmDeparture)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2">
                  <dt className="text-slate-500">Display Format</dt>
                  <dd className="font-medium text-slate-900">
                    {DTR_FORMAT_LABELS[state.transformationConfig.mode]}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2">
                  <dt className="text-slate-500">Lunch Break</dt>
                  <dd className="tabular-nums font-medium text-slate-900">
                    {lunchConfigured
                      ? `${state.transformationConfig.lunchStart} – ${state.transformationConfig.lunchEnd}`
                      : 'Removed (optional)'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2">
                  <dt className="text-slate-500">PDF Layout &amp; Paper</dt>
                  <dd className="font-medium text-slate-900">
                    {DTR_PDF_LAYOUT_PRESETS[state.pdfLayout].shortLabel} •{' '}
                    {DTR_PAPER_SIZE_PRESETS[state.paperSize].shortLabel}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2">
                  <dt className="text-slate-500">Grace Period</dt>
                  <dd className="tabular-nums font-medium text-slate-900">
                    {state.scheduleConfig.gracePeriodMinutes} min
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2">
                  <dt className="text-slate-500">Signatory Title</dt>
                  <dd className="font-medium text-slate-900">
                    {state.scheduleConfig.defaultInChargeTitle}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </ContentCard>

          {/* 5. Validation and Processing Status */}
          <ContentCard>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Validation &amp; Session Status</CardTitle>
                <Badge
                  variant={
                    issueCount > 0 || flaggedAttendanceCount > 0
                      ? 'warning'
                      : totalAttendanceCount > 0
                        ? 'success'
                        : 'neutral'
                  }
                >
                  {issueCount > 0 || flaggedAttendanceCount > 0
                    ? 'Needs review'
                    : totalAttendanceCount > 0
                      ? 'Healthy'
                      : 'Idle'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs leading-relaxed text-slate-600">
              {issueCount > 0 || flaggedAttendanceCount > 0 ? (
                <div className="flex items-start gap-2 rounded border border-amber-200 bg-amber-50 p-2.5 text-amber-900">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden={true} />
                  <span>
                    {issueCount} import issue(s) and {flaggedAttendanceCount} incomplete/invalid
                    attendance record(s) flagged for review.
                  </span>
                </div>
              ) : (
                <div className="flex items-start gap-2 rounded border border-slate-200 bg-slate-50 p-2.5 text-slate-700">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden={true} />
                  <span>
                    100% client-side processing. Files stay in temporary browser memory and are never
                    uploaded externally.
                  </span>
                </div>
              )}

              <div className="flex items-start gap-2 rounded border border-slate-200 bg-slate-50 p-2.5 text-slate-700">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden={true} />
                <span>
                  Refreshing or closing this tab discards all temporary session data. Use{' '}
                  <strong className="font-semibold">Clear Session</strong> at any time to wipe
                  memory immediately.
                </span>
              </div>
            </CardContent>
          </ContentCard>
        </div>
      </div>
    </PageLayout>
  )
}
