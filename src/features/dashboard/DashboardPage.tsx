import {
  AlertCircle,
  ArrowRight,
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
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  PageHeader,
} from '../../components/ui/index.ts'
import { useAppState } from '../../hooks/useAppState.ts'
import { formatTimeDisplay } from '../../utils/format.ts'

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

  const workflowSteps = [
    {
      step: '1',
      title: 'Upload Excel Workbook',
      description: 'Import .xlsx or .xls attendance logs directly in your browser.',
      to: '/upload',
      completed: state.workbooks.length > 0,
      statusLabel:
        state.workbooks.length > 0 ? `${state.workbooks.length} file(s) loaded` : 'Pending',
    },
    {
      step: '2',
      title: 'Inspect Worksheets & Employee Mapping',
      description: 'Verify Work, TimeSheet, and Schedule sheets and review flagged rows.',
      to: '/imported-data',
      completed: totalImportedCount > 0,
      statusLabel:
        totalImportedCount > 0 ? `${totalImportedCount} row(s) parsed` : 'Waiting for file',
    },
    {
      step: '3',
      title: 'Review Employees & Attendance',
      description: 'Filter by employee and month, inspect incomplete entries, and apply rules.',
      to: '/attendance',
      completed: totalAttendanceCount > 0,
      statusLabel:
        totalAttendanceCount > 0
          ? `${totalAttendanceCount} logged day(s)`
          : 'Not processed',
    },
    {
      step: '4',
      title: 'Generate CSC Form 48 DTR',
      description: 'Preview official form layout, print directly, or export to PDF.',
      to: '/dtr-preview',
      completed: false,
      statusLabel: state.selectedEmployeeId ? 'Next phase' : 'Select employee',
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Convert Excel attendance exports into Civil Service Commission (CSC) Form No. 48 Daily Time Records entirely inside your browser."
        actions={
          <Link to="/upload">
            <Button variant="primary">
              <Upload className="h-4 w-4" aria-hidden={true} />
              Upload Excel File
            </Button>
          </Link>
        }
      />

      {/* Session Metrics */}
      <section aria-label="Session overview">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card>
            <CardContent className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500">Uploaded Workbooks</p>
                <p className="tabular-nums mt-1.5 text-2xl font-semibold text-slate-900">
                  {state.workbooks.length}
                </p>
                <p className="mt-1 text-xs text-slate-500">Supports .xlsx and .xls</p>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-2 text-slate-600">
                <FileSpreadsheet className="h-4 w-4" aria-hidden={true} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500">Parsed Rows</p>
                <p className="tabular-nums mt-1.5 text-2xl font-semibold text-slate-900">
                  {totalImportedCount}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {issueCount > 0 ? `${issueCount} issue(s) flagged` : 'No import errors'}
                </p>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-2 text-slate-600">
                <Table2 className="h-4 w-4" aria-hidden={true} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500">Employees Identified</p>
                <p className="tabular-nums mt-1.5 text-2xl font-semibold text-slate-900">
                  {state.employees.length}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {flaggedEmployees > 0
                    ? `${flaggedEmployees} with flagged logs`
                    : 'Grouped automatically'}
                </p>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-2 text-slate-600">
                <Users className="h-4 w-4" aria-hidden={true} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500">Logged Attendance Days</p>
                <p className="tabular-nums mt-1.5 text-2xl font-semibold text-slate-900">
                  {totalAttendanceCount}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {flaggedAttendanceCount > 0
                    ? `${flaggedAttendanceCount} incomplete/flagged`
                    : 'Ready for review'}
                </p>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 p-2 text-slate-600">
                <Clock className="h-4 w-4" aria-hidden={true} />
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Main Workspace Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Document Processing Workflow</CardTitle>
            <CardDescription>
              Follow the four stages below to prepare verified CSC Form No. 48 records.
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-slate-200 p-0">
            {workflowSteps.map((item) => (
              <div
                key={item.step}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3.5">
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded text-xs font-semibold ${
                      item.completed
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {item.completed ? (
                      <CheckCircle2 className="h-4 w-4" aria-hidden={true} />
                    ) : (
                      item.step
                    )}
                  </span>
                  <div>
                    <p className="text-sm font-medium text-slate-900">{item.title}</p>
                    <p className="mt-0.5 text-xs text-slate-600">{item.description}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pl-9 sm:pl-0">
                  <Badge variant={item.completed ? 'success' : 'neutral'}>
                    {item.statusLabel}
                  </Badge>
                  <Link
                    to={item.to}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900"
                  >
                    Open
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden={true} />
                  </Link>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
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
            <CardContent className="space-y-3 text-sm">
              <dl className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <dt className="text-slate-500">Morning Shift</dt>
                  <dd className="tabular-nums font-medium text-slate-900">
                    {formatTimeDisplay(state.scheduleConfig.amArrival)} –{' '}
                    {formatTimeDisplay(state.scheduleConfig.amDeparture)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <dt className="text-slate-500">Afternoon Shift</dt>
                  <dd className="tabular-nums font-medium text-slate-900">
                    {formatTimeDisplay(state.scheduleConfig.pmArrival)} –{' '}
                    {formatTimeDisplay(state.scheduleConfig.pmDeparture)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <dt className="text-slate-500">Grace Period</dt>
                  <dd className="tabular-nums font-medium text-slate-900">
                    {state.scheduleConfig.gracePeriodMinutes} min
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Signatory Title</dt>
                  <dd className="font-medium text-slate-900">
                    {state.scheduleConfig.defaultInChargeTitle}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden={true} />
                <CardTitle>Client-Side Privacy</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs leading-relaxed text-slate-600">
              <p>
                This utility runs 100% locally in your browser. Attendance files are never uploaded
                to external servers or saved to any database or persistent storage.
              </p>
              <div className="flex items-start gap-2 rounded border border-slate-200 bg-slate-50 p-2.5 text-slate-700">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden={true} />
                <span>
                  Refreshing or closing this tab discards all temporary session data. Use{' '}
                  <strong className="font-semibold">Clear Session</strong> at any time to wipe
                  memory immediately.
                </span>
              </div>
              <div className="pt-1">
                <Link
                  to="/dtr-preview"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 hover:underline"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden={true} />
                  Go to CSC Form 48 Preview
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
