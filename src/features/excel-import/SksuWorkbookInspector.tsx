import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Table2,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  Badge,
  Button,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ContentCard,
  DataTable,
  InfoTooltip,
  SectionHeader,
  StatCard,
  StatusBadge,
} from '../../components/ui/index.ts'
import { useAppState } from '../../hooks/useAppState.ts'
import { useToast } from '../../hooks/useToast.ts'
import type { UploadedWorkbook } from '../../types/index.ts'
import { formatFileSize, formatTimestamp } from '../../utils/format.ts'

type SksuTab = 'timesheet' | 'work' | 'schedule' | 'summary'

const PAGE_SIZE = 50

export interface SksuWorkbookInspectorProps {
  workbook: UploadedWorkbook
}

export function SksuWorkbookInspector({ workbook }: SksuWorkbookInspectorProps) {
  const { state, dispatch } = useAppState()
  const { toast } = useToast()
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
                          toast.info(
                            'Employee mapping updated',
                            `Updated mapping for TimeSheet group "${group.groupLabel}".`,
                          )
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
              <p className="text-xs text-slate-600">
                Reference date parsed from <code className="rounded bg-slate-100 px-1">S1</code>:{' '}
                <strong className="font-semibold text-slate-900">
                  {sksuData.summaryReferenceDate ?? '—'}
                </strong>
                . These summary rows remain separate from employee attendance logs.
              </p>
              <DataTable
                ariaLabel="TimeSheet S through Y summary block"
                maxHeightClassName="max-h-96"
                bordered
              >
                <thead className="sticky top-0 bg-slate-100 text-slate-700">
                  <tr>
                    <th scope="col" className="border-b border-slate-200 px-4 py-2 font-semibold">
                      Name
                    </th>
                    <th scope="col" className="border-b border-slate-200 px-4 py-2 font-semibold">
                      Required Hours
                    </th>
                    <th scope="col" className="border-b border-slate-200 px-4 py-2 font-semibold">
                      Total Hours
                    </th>
                    <th scope="col" className="border-b border-slate-200 px-4 py-2 font-semibold">
                      Remaining Hours
                    </th>
                    <th scope="col" className="border-b border-slate-200 px-4 py-2 font-semibold">
                      Remaining Days
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {sksuData.summaryRows.map((row) => (
                    <tr key={row.label} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2 font-semibold text-slate-900">{row.label}</td>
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
