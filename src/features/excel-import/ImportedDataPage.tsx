import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Info,
  RefreshCw,
  Table2,
  Upload,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertDialog,
  Badge,
  Button,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ContentCard,
  DataTable,
  EmptyState,
  FilterPanel,
  FormFieldError,
  InfoTooltip,
  PageHeader,
  PageLayout,
  SectionHeader,
  StatCard,
  StatusBadge,
} from '../../components/ui/index.ts'
import { useAppState } from '../../hooks/useAppState.ts'
import { useToast } from '../../hooks/useToast.ts'
import type {
  ColumnMapping,
  ImportStrategy,
  RawAttendanceRow,
  UploadedWorkbook,
} from '../../types/index.ts'
import { formatFileSize, formatTimestamp } from '../../utils/format.ts'
import { detectColumnMapping, validateColumnMapping } from './columnDetection.ts'

type GenericTab = 'normalized' | 'flagged' | 'raw'
type SksuTab = 'timesheet' | 'work' | 'schedule' | 'summary'

const PAGE_SIZE = 50

interface MappingFieldDescriptor {
  key: keyof ColumnMapping
  label: string
  hint: string
}

const MAPPING_FIELDS: MappingFieldDescriptor[] = [
  { key: 'employeeId', label: 'Employee ID / Pin', hint: 'Badge, biometric, or staff ID' },
  { key: 'employeeName', label: 'Employee Name', hint: 'Full name column' },
  { key: 'department', label: 'Department / Office', hint: 'Optional grouping metadata' },
  { key: 'date', label: 'Date', hint: 'Work or log date column' },
  { key: 'timestamp', label: 'Combined Date/Time', hint: 'Single timestamp column' },
  { key: 'timeIn', label: 'Time In', hint: 'General arrival punch' },
  { key: 'timeOut', label: 'Time Out', hint: 'General departure punch' },
  { key: 'amIn', label: 'AM Arrival', hint: 'Morning arrival column' },
  { key: 'amOut', label: 'AM Departure', hint: 'Morning / lunch out' },
  { key: 'pmIn', label: 'PM Arrival', hint: 'Afternoon / lunch in' },
  { key: 'pmOut', label: 'PM Departure', hint: 'Afternoon departure' },
  { key: 'logType', label: 'Log Type / State', hint: 'In/Out indicator for punch logs' },
  { key: 'remarks', label: 'Remarks / Notes', hint: 'Optional notes column' },
]

function formatSlotSummary(row: RawAttendanceRow): string {
  if (row.normalizedTime) {
    const dir = row.logDirection && row.logDirection !== 'UNKNOWN' ? ` (${row.logDirection})` : ''
    return `${row.normalizedTime}${dir}`
  }
  if (!row.slots) return '—'
  const parts: string[] = []
  if (row.slots.amIn) parts.push(`AM In ${row.slots.amIn}`)
  if (row.slots.amOut) parts.push(`AM Out ${row.slots.amOut}`)
  if (row.slots.pmIn) parts.push(`PM In ${row.slots.pmIn}`)
  if (row.slots.pmOut) parts.push(`PM Out ${row.slots.pmOut}`)
  if (row.slots.timeIn) parts.push(`In ${row.slots.timeIn}`)
  if (row.slots.timeOut) parts.push(`Out ${row.slots.timeOut}`)
  return parts.length > 0 ? parts.join(' • ') : '—'
}

function SksuWorkbookInspector({ workbook }: { workbook: UploadedWorkbook }) {
  const { state, dispatch } = useAppState()
  const { showToast } = useToast()
  const [sksuTab, setSksuTab] = useState<SksuTab>('timesheet')
  const [page, setPage] = useState(1)

  const sksuData = workbook.sksuData
  const fileRecords = useMemo(
    () => state.sourceAttendanceRecords.filter((r) => r.fileId === workbook.id),
    [state.sourceAttendanceRecords, workbook.id],
  )
  const fileIssues = useMemo(
    () => state.importIssues.filter((issue) => issue.fileId === workbook.id),
    [state.importIssues, workbook.id],
  )

  if (!sksuData) return null

  const completeCount = fileRecords.filter((r) => r.status === 'complete').length
  const incompleteCount = fileRecords.filter(
    (r) => r.status === 'incomplete' || r.status === 'invalid',
  ).length
  const emptyCount = fileRecords.filter((r) => r.status === 'empty').length

  const totalPages = Math.max(1, Math.ceil(fileRecords.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const sliceStart = (safePage - 1) * PAGE_SIZE
  const sliceEnd = sliceStart + PAGE_SIZE

  return (
    <div className="space-y-6">
      {/* 1. Workbook Information */}
      <ContentCard>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-slate-600" aria-hidden={true} />
              <CardTitle className="truncate">{workbook.fileName}</CardTitle>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="info">SKSU TimeSheet</Badge>
              <Badge variant="neutral">Reference Year: {sksuData.referenceYear}</Badge>
              <Badge variant="neutral">{formatFileSize(workbook.fileSize)}</Badge>
            </div>
          </div>
          <CardDescription>
            Uploaded {formatTimestamp(workbook.uploadedAt)} • Summary columns (S:Y) and Schedule
            entries are isolated from daily attendance records.
          </CardDescription>
        </CardHeader>
      </ContentCard>

      {/* 2. Import Summary and Validation Statistics */}
      <section aria-label="Import summary statistics" className="space-y-3">
        <SectionHeader title="Import Summary &amp; Validation Statistics" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total Extracted Rows"
            value={fileRecords.length}
            meta={`${sksuData.employeeGroups.length} employee group(s)`}
            icon={Table2}
          />
          <StatCard
            label="Complete Logs"
            value={completeCount}
            meta="Valid Time In &amp; Time Out"
            tone="success"
            icon={CheckCircle2}
          />
          <StatCard
            label="Incomplete / Flagged"
            value={incompleteCount}
            meta={fileIssues.length > 0 ? `${fileIssues.length} import issue(s)` : 'Needs review'}
            tone={incompleteCount > 0 ? 'warning' : 'default'}
            icon={AlertTriangle}
          />
          <StatCard
            label="Empty / Weekend Rows"
            value={emptyCount}
            meta="Preserved without fabrication"
            icon={Clock}
          />
        </div>
      </section>

      {/* 3. Worksheet Information */}
      <ContentCard>
        <CardHeader>
          <CardTitle>Worksheet Information</CardTitle>
          <CardDescription>
            Detected {workbook.sheetNames.length} worksheet(s) in {workbook.fileName}.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          {workbook.sheetNames.map((name) => {
            const sheet = workbook.sheets[name]
            return (
              <div
                key={name}
                className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">{name}</p>
                  <p className="text-[11px] text-slate-500">
                    {sheet?.isEmpty ? 'Empty worksheet' : `${sheet?.rowCount ?? 0} row(s)`}
                  </p>
                </div>
                <Badge variant={sheet?.isEmpty ? 'neutral' : 'info'}>
                  {sheet?.isEmpty ? 'Empty' : 'Active'}
                </Badge>
              </div>
            )
          })}
        </CardContent>
      </ContentCard>

      {/* 4. Employee Mapping */}
      <ContentCard>
        <CardHeader>
          <CardTitle>Employee Mapping</CardTitle>
          <CardDescription>
            TimeSheet column groups matched automatically to Work worksheet personnel metadata.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <DataTable ariaLabel="Employee group mapping" maxHeightClassName="max-h-96">
            <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700">
              <tr>
                <th scope="col" className="border-b border-slate-200 px-4 py-2.5 font-semibold">
                  TimeSheet Group
                </th>
                <th scope="col" className="border-b border-slate-200 px-4 py-2.5 font-semibold">
                  Matched Work Employee
                </th>
                <th scope="col" className="border-b border-slate-200 px-4 py-2.5 font-semibold">
                  TBI Project
                </th>
                <th scope="col" className="border-b border-slate-200 px-4 py-2.5 font-semibold">
                  Match Status
                </th>
                <th scope="col" className="border-b border-slate-200 px-4 py-2.5 font-semibold">
                  Manual Override
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {sksuData.employeeGroups.map((group) => {
                const matchedMeta = sksuData.workMetadata.find(
                  (w) => w.id === group.matchedWorkMetadataId,
                )
                return (
                  <tr key={group.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-semibold text-slate-900 whitespace-nowrap">
                      {group.groupLabel}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {matchedMeta?.fullName ?? 'Unmatched'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {matchedMeta?.tbiProject ?? '—'}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <StatusBadge status={group.matchConfidence} />
                    </td>
                    <td className="px-4 py-2.5">
                      <select
                        aria-label={`Assign Work employee for ${group.groupLabel}`}
                        value={group.matchedWorkMetadataId ?? ''}
                        onChange={(e) => {
                          dispatch({
                            type: 'REASSIGN_SKSU_GROUP_EMPLOYEE',
                            payload: {
                              workbookId: workbook.id,
                              groupId: group.id,
                              workMetadataId: e.target.value,
                            },
                          })
                          showToast({
                            title: 'Employee mapping updated',
                            description: `Updated mapping for TimeSheet group "${group.groupLabel}".`,
                            variant: 'info',
                          })
                        }}
                        className="w-full max-w-xs rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      >
                        <option value="">— Unassigned —</option>
                        {sksuData.workMetadata.map((meta) => (
                          <option key={meta.id} value={meta.id}>
                            {meta.fullName}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </DataTable>
        </CardContent>
      </ContentCard>

      {/* 5. Imported Records & Validation Issues */}
      <ContentCard>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Imported Records &amp; Validation Issues</CardTitle>
              <CardDescription>
                Inspect TimeSheet logs, Work metadata, Schedule entries, and S:Y summary cells.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button
                variant={sksuTab === 'timesheet' ? 'primary' : 'outline'}
                size="sm"
                onClick={() => {
                  setSksuTab('timesheet')
                  setPage(1)
                }}
              >
                TimeSheet Logs ({fileRecords.length})
              </Button>
              <Button
                variant={sksuTab === 'work' ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setSksuTab('work')}
              >
                Work ({sksuData.workMetadata.length})
              </Button>
              <Button
                variant={sksuTab === 'schedule' ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setSksuTab('schedule')}
              >
                Schedule ({sksuData.scheduleEntries.length})
              </Button>
              <Button
                variant={sksuTab === 'summary' ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setSksuTab('summary')}
              >
                Summary S:Y ({sksuData.summaryRows.length})
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {sksuTab === 'timesheet' ? (
            <DataTable
              ariaLabel="Extracted TimeSheet attendance logs"
              maxHeightClassName="max-h-[28rem]"
              footer={
                fileRecords.length > PAGE_SIZE ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-600">
                    <p className="tabular-nums">
                      Showing {sliceStart + 1}–{Math.min(sliceEnd, fileRecords.length)} of{' '}
                      {fileRecords.length} rows
                    </p>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                      >
                        Previous
                      </Button>
                      <span className="tabular-nums font-medium text-slate-800">
                        Page {safePage} of {totalPages}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                ) : null
              }
            >
              <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700">
                <tr>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Row
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Group
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Date
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Weekday
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Source Time In
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Source Time Out
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    TS Hours
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Status
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Validation Notes
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {fileRecords.slice(sliceStart, sliceEnd).map((rec) => (
                  <tr
                    key={rec.id}
                    className={
                      rec.status === 'incomplete' || rec.status === 'invalid'
                        ? 'bg-amber-50/50'
                        : rec.status === 'empty'
                          ? 'bg-slate-50/40 text-slate-500'
                          : 'hover:bg-slate-50'
                    }
                  >
                    <td className="tabular-nums px-3 py-2 font-medium text-slate-500">
                      {rec.rowIndex}
                    </td>
                    <td className="px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                      {rec.employeeGroupLabel}
                    </td>
                    <td className="tabular-nums px-3 py-2 whitespace-nowrap">
                      {rec.date ?? rec.sourceDateRaw}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">{rec.weekday ?? '—'}</td>
                    <td className="tabular-nums px-3 py-2 whitespace-nowrap">
                      {rec.normalizedTimeInDisplay ?? rec.sourceTimeIn ?? '—'}
                    </td>
                    <td className="tabular-nums px-3 py-2 whitespace-nowrap">
                      {rec.normalizedTimeOutDisplay ?? rec.sourceTimeOut ?? '—'}
                    </td>
                    <td className="tabular-nums px-3 py-2 whitespace-nowrap">
                      {rec.calculatedHours !== null ? rec.calculatedHours.toFixed(2) : '—'}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <StatusBadge status={rec.status} />
                    </td>
                    <td className="min-w-52 px-3 py-2 text-slate-600">
                      {rec.flagMessages.length > 0 ? rec.flagMessages.join(' ') : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          ) : null}

          {sksuTab === 'work' ? (
            <DataTable ariaLabel="Work metadata" maxHeightClassName="max-h-96">
              <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700">
                <tr>
                  <th scope="col" className="border-b border-slate-200 px-4 py-2.5 font-semibold">
                    Row
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-4 py-2.5 font-semibold">
                    Name (Work Sheet)
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-4 py-2.5 font-semibold">
                    TBI Project
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-4 py-2.5 font-semibold">
                    Capstone / Thesis (SKSU)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {sksuData.workMetadata.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="tabular-nums px-4 py-2.5 text-slate-500">{item.rowIndex}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{item.fullName}</td>
                    <td className="px-4 py-2.5 text-slate-700">{item.tbiProject ?? '—'}</td>
                    <td className="px-4 py-2.5 text-slate-600">{item.capstoneTitle ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          ) : null}

          {sksuTab === 'schedule' ? (
            <div className="space-y-3 p-4">
              <div className="flex items-center gap-1.5 text-xs text-slate-600">
                <CalendarDays className="h-3.5 w-3.5 text-slate-500" aria-hidden={true} />
                <span>Reference calendar dates from the Schedule worksheet</span>
                <InfoTooltip
                  label="About Schedule worksheet"
                  content="The Schedule worksheet is preserved for reference only and is never treated as employee attendance logs."
                />
              </div>
              <DataTable
                ariaLabel="Schedule worksheet entries"
                maxHeightClassName="max-h-96"
                bordered
              >
                <thead className="sticky top-0 bg-slate-100 text-slate-700">
                  <tr>
                    <th scope="col" className="border-b border-slate-200 px-4 py-2 font-semibold">
                      Row
                    </th>
                    <th scope="col" className="border-b border-slate-200 px-4 py-2 font-semibold">
                      Normalized Date
                    </th>
                    <th scope="col" className="border-b border-slate-200 px-4 py-2 font-semibold">
                      Source Label
                    </th>
                    <th scope="col" className="border-b border-slate-200 px-4 py-2 font-semibold">
                      Weekday
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {sksuData.scheduleEntries.map((entry) => (
                    <tr key={entry.rowIndex} className="hover:bg-slate-50/70">
                      <td className="tabular-nums px-4 py-2 text-slate-500">{entry.rowIndex}</td>
                      <td className="tabular-nums px-4 py-2 font-medium text-slate-900">
                        {entry.date ?? '—'}
                      </td>
                      <td className="px-4 py-2 text-slate-700">{entry.rawDate}</td>
                      <td className="px-4 py-2 text-slate-600">{entry.weekday ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            </div>
          ) : null}

          {sksuTab === 'summary' ? (
            <div className="space-y-3 p-4">
              <div className="flex items-start gap-2 rounded border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden={true} />
                <span>
                  Summary columns S:Y (Date Count reference:{' '}
                  <strong>{sksuData.summaryReferenceDate ?? 'N/A'}</strong>) are read-only workbook
                  reference cells and are excluded from daily employee attendance parsing.
                </span>
              </div>
              <DataTable ariaLabel="Excel summary reference" maxHeightClassName="max-h-96" bordered>
                <thead className="bg-slate-100 text-slate-700">
                  <tr>
                    <th scope="col" className="border-b border-slate-200 px-4 py-2 font-semibold">
                      Label (Col S)
                    </th>
                    <th scope="col" className="border-b border-slate-200 px-4 py-2 font-semibold">
                      Required
                    </th>
                    <th scope="col" className="border-b border-slate-200 px-4 py-2 font-semibold">
                      Cached Total
                    </th>
                    <th scope="col" className="border-b border-slate-200 px-4 py-2 font-semibold">
                      Cached Remaining
                    </th>
                    <th scope="col" className="border-b border-slate-200 px-4 py-2 font-semibold">
                      Cached Days
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {sksuData.summaryRows.map((row, idx) => (
                    <tr key={`${row.label}-${idx}`} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2 font-medium text-slate-900">{row.label}</td>
                      <td className="tabular-nums px-4 py-2 text-slate-700">
                        {row.requiredHours ?? '—'}
                      </td>
                      <td className="tabular-nums px-4 py-2 text-slate-700">
                        {row.totalHours ?? '—'}
                      </td>
                      <td className="tabular-nums px-4 py-2 text-slate-700">
                        {row.remainingHours ?? '—'}
                      </td>
                      <td className="tabular-nums px-4 py-2 text-slate-700">
                        {row.remainingDays ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            </div>
          ) : null}
        </CardContent>
      </ContentCard>
    </div>
  )
}

export function ImportedDataPage() {
  const { state, dispatch } = useAppState()
  const { showToast } = useToast()

  const [activeTab, setActiveTab] = useState<GenericTab>('normalized')
  const [page, setPage] = useState(1)
  const [sheetWarningsOpen, setSheetWarningsOpen] = useState(false)

  const activeWorkbook = useMemo(
    () =>
      state.workbooks.find((wb) => wb.id === state.activeWorkbookId) ??
      state.workbooks[0] ??
      null,
    [state.workbooks, state.activeWorkbookId],
  )

  const activeSheet = useMemo(() => {
    if (!activeWorkbook) return null
    return activeWorkbook.sheets[activeWorkbook.selectedSheet] ?? null
  }, [activeWorkbook])

  const mappingValidation = useMemo(() => {
    if (!activeWorkbook || !activeSheet) {
      return { valid: false, missingFields: [] as string[] }
    }
    return validateColumnMapping(activeSheet.columnMapping, activeWorkbook.useSheetNameAsEmployee)
  }, [activeWorkbook, activeSheet])

  const workbookRows = useMemo(() => {
    if (!activeWorkbook) return []
    return state.rawRows.filter((row) => row.fileId === activeWorkbook.id)
  }, [state.rawRows, activeWorkbook])

  const validRows = useMemo(
    () => workbookRows.filter((row) => row.status === 'valid'),
    [workbookRows],
  )

  const flaggedRows = useMemo(
    () => workbookRows.filter((row) => row.status === 'invalid'),
    [workbookRows],
  )

  const workbookIssues = useMemo(() => {
    if (!activeWorkbook) return []
    return state.importIssues.filter((issue) => issue.fileId === activeWorkbook.id)
  }, [state.importIssues, activeWorkbook])

  const sheetLevelErrors = useMemo(
    () => workbookIssues.filter((issue) => issue.rowIndex === 0),
    [workbookIssues],
  )

  if (!activeWorkbook || !activeSheet) {
    return (
      <PageLayout>
        <PageHeader
          title="Imported Data"
          description="Inspect parsed worksheets, adjust column mappings, and review rows flagged during import."
          actions={
            <Link to="/upload">
              <Button variant="primary">
                <Upload className="h-4 w-4" aria-hidden={true} />
                Upload Workbook
              </Button>
            </Link>
          }
        />

        <EmptyState
          icon={Table2}
          badge={<Badge variant="neutral">No Workbook Loaded</Badge>}
          title="No imported spreadsheet data yet"
          description="Upload an Excel attendance workbook to inspect its worksheets, employee mappings, and validation diagnostics."
          action={
            <Link to="/upload">
              <Button variant="primary">Go to Upload Excel</Button>
            </Link>
          }
        />
      </PageLayout>
    )
  }

  if (activeWorkbook.kind === 'sksu_timesheet') {
    return (
      <PageLayout>
        <PageHeader
          title="Imported Data"
          description="Verify workbook metadata, TimeSheet-to-Work employee mappings, and extracted attendance rows."
          actions={
            <>
              {state.workbooks.length > 1 ? (
                <select
                  aria-label="Select active workbook"
                  value={activeWorkbook.id}
                  onChange={(e) =>
                    dispatch({ type: 'SET_ACTIVE_WORKBOOK', payload: e.target.value })
                  }
                  className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                >
                  {state.workbooks.map((wb) => (
                    <option key={wb.id} value={wb.id}>
                      {wb.fileName}
                    </option>
                  ))}
                </select>
              ) : null}
              <Link to="/employees">
                <Button variant="primary" size="sm">
                  View Employees ({state.employees.length})
                  <ArrowRight className="h-4 w-4" aria-hidden={true} />
                </Button>
              </Link>
            </>
          }
        />

        <SksuWorkbookInspector workbook={activeWorkbook} />
      </PageLayout>
    )
  }

  const handleMappingChange = (field: keyof ColumnMapping, columnName: string) => {
    const nextMapping: ColumnMapping = {
      ...activeSheet.columnMapping,
      [field]: columnName === '' ? null : columnName,
    }
    dispatch({
      type: 'UPDATE_SHEET_COLUMN_MAPPING',
      payload: {
        workbookId: activeWorkbook.id,
        sheetName: activeSheet.name,
        columnMapping: nextMapping,
      },
    })
    setPage(1)
  }

  const handleAutoDetectColumns = () => {
    const detected = detectColumnMapping(activeSheet.headers)
    dispatch({
      type: 'UPDATE_SHEET_COLUMN_MAPPING',
      payload: {
        workbookId: activeWorkbook.id,
        sheetName: activeSheet.name,
        columnMapping: detected,
      },
    })
    setPage(1)
    showToast({
      title: 'Columns auto-detected',
      description: `Re-scanned headers for worksheet "${activeSheet.name}".`,
      variant: 'info',
    })
  }

  const maxHeaderRowOptions = Math.min(Math.max(activeSheet.rawGrid.length, 1), 15)
  const currentTableRows = activeTab === 'flagged' ? flaggedRows : workbookRows
  const totalItems = activeTab === 'raw' ? activeSheet.rows.length : currentTableRows.length
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const sliceStart = (safePage - 1) * PAGE_SIZE
  const sliceEnd = sliceStart + PAGE_SIZE

  return (
    <PageLayout>
      <PageHeader
        title="Imported Data &amp; Column Mapping"
        description="Review workbook details, configure worksheet column mapping, and inspect normalized or flagged rows."
        actions={
          <>
            <Link to="/upload">
              <Button variant="outline" size="sm">
                <Upload className="h-4 w-4" aria-hidden={true} />
                Upload More
              </Button>
            </Link>
            <Link to="/employees">
              <Button variant="primary" size="sm">
                Continue to Employees
                <ArrowRight className="h-4 w-4" aria-hidden={true} />
              </Button>
            </Link>
          </>
        }
      />

      {/* 1. Workbook Information & 2. Import Summary Statistics */}
      <section aria-label="Import summary statistics" className="space-y-3">
        <SectionHeader
          title="Workbook &amp; Import Summary"
          description={`${activeWorkbook.fileName} • ${formatFileSize(activeWorkbook.fileSize)} • Uploaded ${formatTimestamp(activeWorkbook.uploadedAt)}`}
        />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Worksheets"
            value={activeWorkbook.sheetNames.length}
            meta={`Active: ${activeWorkbook.selectedSheet}`}
            icon={FileSpreadsheet}
          />
          <StatCard
            label="Parsed Rows"
            value={workbookRows.length}
            meta="Normalized across active strategy"
            icon={Table2}
          />
          <StatCard
            label="Valid Rows"
            value={validRows.length}
            meta="Ready for employee grouping"
            tone="success"
            icon={CheckCircle2}
          />
          <StatCard
            label="Flagged Rows"
            value={flaggedRows.length}
            meta={workbookIssues.length > 0 ? `${workbookIssues.length} diagnostic(s)` : 'No issues'}
            tone={flaggedRows.length > 0 ? 'warning' : 'default'}
            icon={AlertTriangle}
          />
        </div>
      </section>

      {/* 3. Worksheet Information & Strategy */}
      <FilterPanel
        title="Worksheet Configuration"
        description="Choose the active workbook, worksheet, header row, and multi-sheet import behavior."
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="workbook-select" className="block text-xs font-medium text-slate-700">
                Active Workbook
              </label>
              <select
                id="workbook-select"
                value={activeWorkbook.id}
                onChange={(e) => {
                  dispatch({ type: 'SET_ACTIVE_WORKBOOK', payload: e.target.value })
                  setPage(1)
                }}
                className="mt-1.5 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {state.workbooks.map((wb) => (
                  <option key={wb.id} value={wb.id}>
                    {wb.fileName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="worksheet-select" className="block text-xs font-medium text-slate-700">
                Worksheet ({activeWorkbook.sheetNames.length})
              </label>
              <select
                id="worksheet-select"
                value={activeWorkbook.selectedSheet}
                onChange={(e) => {
                  dispatch({
                    type: 'SELECT_WORKBOOK_SHEET',
                    payload: { workbookId: activeWorkbook.id, sheetName: e.target.value },
                  })
                  setPage(1)
                }}
                className="mt-1.5 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {activeWorkbook.sheetNames.map((name) => {
                  const sheet = activeWorkbook.sheets[name]
                  return (
                    <option key={name} value={name}>
                      {name} ({sheet?.isEmpty ? 'Empty' : `${sheet?.rowCount ?? 0} rows`})
                    </option>
                  )
                })}
              </select>
            </div>

            <div>
              <label htmlFor="header-row-select" className="block text-xs font-medium text-slate-700">
                Header Row Position
              </label>
              <select
                id="header-row-select"
                value={activeSheet.headerRowIndex}
                onChange={(e) => {
                  dispatch({
                    type: 'SET_SHEET_HEADER_ROW',
                    payload: {
                      workbookId: activeWorkbook.id,
                      sheetName: activeSheet.name,
                      headerRowIndex: Number(e.target.value),
                    },
                  })
                  setPage(1)
                }}
                className="mt-1.5 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {Array.from({ length: maxHeaderRowOptions }, (_, idx) => (
                  <option key={idx} value={idx}>
                    Row {idx + 1}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-200 pt-3.5 sm:flex-row sm:items-center sm:justify-between">
            <fieldset className="space-y-1">
              <legend className="text-xs font-medium text-slate-700">
                Multi-Worksheet Import Strategy
              </legend>
              <div className="flex flex-wrap gap-4 pt-1">
                {(['single_sheet', 'all_sheets'] as ImportStrategy[]).map((strategy) => (
                  <label
                    key={strategy}
                    className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                  >
                    <input
                      type="radio"
                      name={`strategy-${activeWorkbook.id}`}
                      value={strategy}
                      checked={activeWorkbook.importStrategy === strategy}
                      onChange={() => {
                        dispatch({
                          type: 'SET_WORKBOOK_IMPORT_OPTIONS',
                          payload: { workbookId: activeWorkbook.id, importStrategy: strategy },
                        })
                        setPage(1)
                      }}
                      className="h-4 w-4 border-slate-300 accent-slate-900"
                    />
                    <span>
                      {strategy === 'single_sheet'
                        ? 'Selected worksheet only'
                        : 'All non-empty worksheets'}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={activeWorkbook.useSheetNameAsEmployee}
                onChange={(e) => {
                  dispatch({
                    type: 'SET_WORKBOOK_IMPORT_OPTIONS',
                    payload: {
                      workbookId: activeWorkbook.id,
                      useSheetNameAsEmployee: e.target.checked,
                    },
                  })
                  setPage(1)
                }}
                className="h-4 w-4 rounded border-slate-300 accent-slate-900"
              />
              <span>Use worksheet name as employee when ID/Name column is unmapped</span>
            </label>
          </div>
        </div>
      </FilterPanel>

      {/* 4. Column Mapping */}
      <ContentCard>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>Column Mapping — {activeSheet.name}</CardTitle>
                {sheetLevelErrors.length > 0 ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSheetWarningsOpen(true)}
                  >
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-hidden={true} />
                    {sheetLevelErrors.length} Worksheet{' '}
                    {sheetLevelErrors.length === 1 ? 'Warning' : 'Warnings'}
                  </Button>
                ) : null}
              </div>
              <CardDescription>
                Match spreadsheet columns to attendance fields. Leave unused fields set to
                &ldquo;Not mapped&rdquo;.
              </CardDescription>
              {!mappingValidation.valid ? (
                <FormFieldError
                  message={`Missing required column mapping: ${mappingValidation.missingFields.join(', ')}.`}
                />
              ) : null}
            </div>
            <Button variant="outline" size="sm" onClick={handleAutoDetectColumns}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden={true} />
              Auto-Detect Columns
            </Button>
          </div>
        </CardHeader>

      <AlertDialog
        open={sheetWarningsOpen}
        variant="warning"
        title="Worksheet import warnings"
        description="One or more worksheets encountered issues with the active header row or column mapping."
        details={sheetLevelErrors.map((issue) => issue.message)}
        closeLabel="Close"
        onClose={() => setSheetWarningsOpen(false)}
      />
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {MAPPING_FIELDS.map((field) => {
              const value = activeSheet.columnMapping[field.key] ?? ''
              const selectId = `map-${field.key}`
              return (
                <div key={field.key} className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={selectId} className="text-xs font-medium text-slate-800">
                      {field.label}
                    </label>
                    {value ? (
                      <span className="text-[10px] font-medium text-emerald-700">Mapped</span>
                    ) : null}
                  </div>
                  <select
                    id={selectId}
                    value={value}
                    onChange={(e) => handleMappingChange(field.key, e.target.value)}
                    className="block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="">— Not mapped —</option>
                    {activeSheet.headers.map((header) => (
                      <option key={header} value={header}>
                        {header}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500">{field.hint}</p>
                </div>
              )
            })}
          </div>
        </CardContent>
      </ContentCard>

      {/* 5. Imported Records & Validation Issues */}
      <ContentCard>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Imported Records &amp; Validation Issues</CardTitle>
              <CardDescription>
                Inspect normalized values or review flagged rows that require attention.
              </CardDescription>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <Button
                variant={activeTab === 'normalized' ? 'primary' : 'outline'}
                size="sm"
                onClick={() => {
                  setActiveTab('normalized')
                  setPage(1)
                }}
              >
                Normalized Rows ({workbookRows.length})
              </Button>
              <Button
                variant={activeTab === 'flagged' ? 'primary' : 'outline'}
                size="sm"
                onClick={() => {
                  setActiveTab('flagged')
                  setPage(1)
                }}
              >
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden={true} />
                Flagged Rows ({flaggedRows.length})
              </Button>
              <Button
                variant={activeTab === 'raw' ? 'primary' : 'outline'}
                size="sm"
                onClick={() => {
                  setActiveTab('raw')
                  setPage(1)
                }}
              >
                Raw Sheet ({activeSheet.rowCount})
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {totalItems === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-600">
              {activeTab === 'flagged'
                ? 'No flagged or invalid rows in the current import.'
                : 'No rows available to display with the current worksheet mapping.'}
            </div>
          ) : activeTab === 'raw' ? (
            <DataTable
              ariaLabel="Raw Excel worksheet preview"
              maxHeightClassName="max-h-[28rem]"
              footer={
                totalItems > PAGE_SIZE ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-600">
                    <p className="tabular-nums">
                      Showing {sliceStart + 1}–{Math.min(sliceEnd, totalItems)} of {totalItems} rows
                    </p>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                      >
                        Previous
                      </Button>
                      <span className="tabular-nums font-medium text-slate-800">
                        Page {safePage} of {totalPages}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                ) : null
              }
            >
              <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700">
                <tr>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Excel Row
                  </th>
                  {activeSheet.headers.map((header) => (
                    <th
                      key={header}
                      scope="col"
                      className="border-b border-slate-200 px-3 py-2.5 font-semibold whitespace-nowrap"
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {activeSheet.rows.slice(sliceStart, sliceEnd).map((row, idx) => {
                  const excelRow = activeSheet.headerRowIndex + 2 + sliceStart + idx
                  return (
                    <tr key={excelRow} className="hover:bg-slate-50">
                      <td className="tabular-nums px-3 py-2 font-medium text-slate-500">
                        {excelRow}
                      </td>
                      {activeSheet.headers.map((header) => (
                        <td
                          key={header}
                          className="max-w-52 truncate px-3 py-2 text-slate-800 whitespace-nowrap"
                          title={String(row[header] ?? '')}
                        >
                          {row[header] !== undefined && row[header] !== ''
                            ? String(row[header])
                            : '—'}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </DataTable>
          ) : (
            <DataTable
              ariaLabel="Normalized attendance import preview"
              maxHeightClassName="max-h-[28rem]"
              footer={
                totalItems > PAGE_SIZE ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-600">
                    <p className="tabular-nums">
                      Showing {sliceStart + 1}–{Math.min(sliceEnd, totalItems)} of {totalItems} rows
                    </p>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                      >
                        Previous
                      </Button>
                      <span className="tabular-nums font-medium text-slate-800">
                        Page {safePage} of {totalPages}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                ) : null
              }
            >
              <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700">
                <tr>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Sheet / Row
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Employee ID
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Employee Name
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Normalized Date
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Normalized Time(s)
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Status
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Validation Notes
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {currentTableRows.slice(sliceStart, sliceEnd).map((row) => (
                  <tr
                    key={row.id}
                    className={row.status === 'invalid' ? 'bg-red-50/40' : 'hover:bg-slate-50'}
                  >
                    <td className="tabular-nums px-3 py-2 font-medium text-slate-600 whitespace-nowrap">
                      {row.sheetName} #{row.rowIndex}
                    </td>
                    <td className="px-3 py-2 text-slate-800 whitespace-nowrap">
                      {row.employeeCode ?? '—'}
                    </td>
                    <td className="px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                      {row.employeeName ?? '—'}
                    </td>
                    <td className="tabular-nums px-3 py-2 text-slate-800 whitespace-nowrap">
                      {row.normalizedDate ?? 'Invalid / Missing'}
                    </td>
                    <td className="tabular-nums px-3 py-2 text-slate-800 whitespace-nowrap">
                      {formatSlotSummary(row)}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <StatusBadge status={row.status === 'valid' ? 'valid' : 'flagged'} />
                    </td>
                    <td className="min-w-56 px-3 py-2 text-slate-700">
                      {row.issues.length > 0 ? row.issues.join(' ') : 'OK'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          )}
        </CardContent>
      </ContentCard>
    </PageLayout>
  )
}
