import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Pencil,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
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
  PageHeader,
  PageLayout,
  StatCard,
  StatusBadge,
} from '../../components/ui/index.ts'
import { useAppState } from '../../hooks/useAppState.ts'
import { useToast } from '../../hooks/useToast.ts'
import type {
  AttendanceSourceRecord,
  AttendanceTransformationMode,
} from '../../types/index.ts'
import { DEFAULT_TRANSFORMATION_CONFIG } from '../../utils/scheduleValidation.ts'
import { DTR_FORMAT_LABELS } from '../dtr/cscForm48.ts'
import {
  computeAttendanceSummary,
  evaluateCscTransformation,
  extractAvailableMonths,
  filterAttendanceByEmployeeAndMonth,
  getEffectiveWorkedHours,
  hasConfiguredLunch,
} from './attendanceProcessing.ts'

type StatusFilter = 'all' | 'logged' | 'flagged' | 'empty'

export function AttendanceRecordsPage() {
  const { state, dispatch } = useAppState()
  const { showToast } = useToast()

  const [selectedMonthKey, setSelectedMonthKey] = useState<string>('ALL')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('logged')
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null)
  const [editTimeIn, setEditTimeIn] = useState('')
  const [editTimeOut, setEditTimeOut] = useState('')
  const [editNote, setEditNote] = useState('')
  const [editAmIn, setEditAmIn] = useState('')
  const [editAmOut, setEditAmOut] = useState('')
  const [editPmIn, setEditPmIn] = useState('')
  const [editPmOut, setEditPmOut] = useState('')
  const lastLunchRef = useRef({
    lunchStart:
      state.transformationConfig.lunchStart || DEFAULT_TRANSFORMATION_CONFIG.lunchStart,
    lunchEnd: state.transformationConfig.lunchEnd || DEFAULT_TRANSFORMATION_CONFIG.lunchEnd,
  })
  const hasLunchBreak = Boolean(
    state.transformationConfig.lunchStart || state.transformationConfig.lunchEnd,
  )
  const isLunchActive =
    hasConfiguredLunch(state.transformationConfig) &&
    state.transformationConfig.mode !== 'morning_only' &&
    state.transformationConfig.mode !== 'afternoon_only'

  const selectedEmployee = useMemo(
    () =>
      state.employees.find((e) => e.id === state.selectedEmployeeId) ??
      state.employees[0] ??
      null,
    [state.employees, state.selectedEmployeeId],
  )

  const availableMonths = useMemo(
    () => extractAvailableMonths(state.sourceAttendanceRecords),
    [state.sourceAttendanceRecords],
  )

  const effectiveMonthSelection = useMemo(() => {
    if (selectedMonthKey === 'ALL') return { year: null, month: null }
    const found = availableMonths.find((m) => m.key === selectedMonthKey)
    return found ? { year: found.year, month: found.month } : { year: null, month: null }
  }, [selectedMonthKey, availableMonths])

  const employeeMonthRecords = useMemo(() => {
    if (!selectedEmployee) return []
    return filterAttendanceByEmployeeAndMonth(
      state.sourceAttendanceRecords,
      selectedEmployee.id,
      effectiveMonthSelection.year,
      effectiveMonthSelection.month,
    )
  }, [state.sourceAttendanceRecords, selectedEmployee, effectiveMonthSelection])

  const summary = useMemo(
    () => computeAttendanceSummary(employeeMonthRecords, state.transformationConfig),
    [employeeMonthRecords, state.transformationConfig],
  )

  const filteredRecords = useMemo(() => {
    switch (statusFilter) {
      case 'logged':
        return employeeMonthRecords.filter((r) => r.status !== 'empty')
      case 'flagged':
        return employeeMonthRecords.filter(
          (r) => r.status === 'incomplete' || r.status === 'invalid' || r.flags.length > 0,
        )
      case 'empty':
        return employeeMonthRecords.filter((r) => r.status === 'empty')
      default:
        return employeeMonthRecords
    }
  }, [employeeMonthRecords, statusFilter])

  const transformationStats = useMemo(() => {
    let reliableCount = 0
    let reviewCount = 0
    for (const rec of employeeMonthRecords) {
      if (rec.status === 'empty') continue
      const result = evaluateCscTransformation(rec, state.transformationConfig)
      if (result.isReliable) reliableCount += 1
      else reviewCount += 1
    }
    return { reliableCount, reviewCount }
  }, [employeeMonthRecords, state.transformationConfig])

  if (state.sourceAttendanceRecords.length === 0 || !selectedEmployee) {
    return (
      <PageLayout>
        <PageHeader
          title="Attendance Records"
          description="Filter attendance by employee and month, review incomplete logs, and configure CSC Form 48 transformation rules."
          actions={
            <Link to="/settings">
              <Button variant="outline">Schedule Rules</Button>
            </Link>
          }
        />

        <EmptyState
          icon={Clock}
          badge={<Badge variant="neutral">0 Records</Badge>}
          title="No attendance records imported yet"
          description="Upload an Excel attendance workbook (such as SKSU Internship.xlsx) to group employees, filter by month, and inspect daily entries."
          action={
            <Link to="/upload">
              <Button variant="primary">
                <Upload className="h-4 w-4" aria-hidden={true} />
                Upload Workbook
              </Button>
            </Link>
          }
        />
      </PageLayout>
    )
  }

  const startEditRow = (rec: AttendanceSourceRecord) => {
    setEditingRecordId(rec.id)
    setEditTimeIn(rec.correctedTimeIn ?? rec.normalizedTimeIn ?? '')
    setEditTimeOut(rec.correctedTimeOut ?? rec.normalizedTimeOut ?? '')
    setEditNote(rec.correctionNote ?? '')
    setEditAmIn(rec.cscSlotOverrides?.amArrival ?? '')
    setEditAmOut(rec.cscSlotOverrides?.amDeparture ?? '')
    setEditPmIn(rec.cscSlotOverrides?.pmArrival ?? '')
    setEditPmOut(rec.cscSlotOverrides?.pmDeparture ?? '')
  }

  const saveEditRow = (rec: AttendanceSourceRecord) => {
    const hasCscOverrides = Boolean(
      editAmIn.trim() || editAmOut.trim() || editPmIn.trim() || editPmOut.trim(),
    )

    dispatch({
      type: 'UPDATE_SOURCE_ATTENDANCE_RECORD',
      payload: {
        recordId: rec.id,
        correctedTimeIn: editTimeIn,
        correctedTimeOut: editTimeOut,
        correctionNote: editNote.trim() || undefined,
        cscSlotOverrides: hasCscOverrides
          ? {
              amArrival: editAmIn.trim() || undefined,
              amDeparture: editAmOut.trim() || undefined,
              pmArrival: editPmIn.trim() || undefined,
              pmDeparture: editPmOut.trim() || undefined,
            }
          : undefined,
      },
    })
    setEditingRecordId(null)
    showToast({
      title: 'Attendance entry updated',
      description: `Updated ${rec.date ?? rec.sourceDateRaw} while preserving original Excel source values.`,
      variant: 'success',
    })
  }

  const resetEditRow = (rec: AttendanceSourceRecord) => {
    dispatch({
      type: 'UPDATE_SOURCE_ATTENDANCE_RECORD',
      payload: { recordId: rec.id, resetToSource: true },
    })
    if (editingRecordId === rec.id) setEditingRecordId(null)
    showToast({
      title: 'Restored original source values',
      description: `Reverted manual changes for ${rec.date ?? rec.sourceDateRaw}.`,
      variant: 'info',
    })
  }

  return (
    <PageLayout>
      {/* 1. Page Heading */}
      <PageHeader
        title="Attendance Records"
        description="Filter preserved Time In / Time Out logs by employee and month, resolve flagged entries, and configure DTR format rules."
        actions={
          <>
            <Link to="/employees">
              <Button variant="outline" size="sm">
                All Employees ({state.employees.length})
              </Button>
            </Link>
            <Link to="/dtr-preview">
              <Button variant="primary" size="sm">
                Open DTR Preview
                <ArrowRight className="h-4 w-4" aria-hidden={true} />
              </Button>
            </Link>
          </>
        }
      />

      {/* 2. Employee, Month, and Row Filters */}
      <FilterPanel>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="att-employee-select" className="block text-xs font-medium text-slate-700">
              Employee
            </label>
            <select
              id="att-employee-select"
              value={selectedEmployee.id}
              onChange={(e) => {
                dispatch({ type: 'SELECT_EMPLOYEE', payload: e.target.value })
                setEditingRecordId(null)
              }}
              className="mt-1.5 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {state.employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.groupLabel ?? emp.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="att-month-select" className="block text-xs font-medium text-slate-700">
              Covered Month &amp; Year
            </label>
            <select
              id="att-month-select"
              value={selectedMonthKey}
              onChange={(e) => {
                setSelectedMonthKey(e.target.value)
                const matched = availableMonths.find((m) => m.key === e.target.value)
                if (matched) {
                  dispatch({
                    type: 'SET_DTR_PERIOD',
                    payload: { year: matched.year, month: matched.month },
                  })
                }
              }}
              className="mt-1.5 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="ALL">All Covered Months ({availableMonths.length})</option>
              {availableMonths.map((month) => (
                <option key={month.key} value={month.key}>
                  {month.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="att-status-filter" className="block text-xs font-medium text-slate-700">
              Row Filter
            </label>
            <select
              id="att-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="mt-1.5 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="logged">Logged Days Only ({summary.loggedDays})</option>
              <option value="flagged">
                Incomplete / Flagged Only ({summary.flaggedDays})
              </option>
              <option value="all">All Calendar Rows ({summary.totalDays})</option>
              <option value="empty">Empty / Weekends ({summary.emptyDays})</option>
            </select>
          </div>
        </div>
      </FilterPanel>

      {/* 3. Attendance Summary Statistics */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Complete Days"
          value={summary.completeDays}
          tone="success"
          icon={CheckCircle2}
        />
        <StatCard
          label="Incomplete / Invalid"
          value={summary.incompleteDays + summary.invalidDays}
          tone={summary.incompleteDays + summary.invalidDays > 0 ? 'warning' : 'default'}
          icon={AlertTriangle}
        />
        <StatCard label="Empty / Unlogged Days" value={summary.emptyDays} icon={Clock} />
        <StatCard
          label="Total Worked Hours"
          value={`${summary.totalWorkedHours.toFixed(2)} hrs`}
          meta={
            isLunchActive
              ? `Lunch deducted (${state.transformationConfig.lunchStart}–${state.transformationConfig.lunchEnd})`
              : 'No lunch break deducted'
          }
          icon={Clock}
        />
      </div>

      {/* 4. DTR Display Format and Normalization Settings */}
      <ContentCard>
        <CardHeader className="py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>DTR Display Format &amp; Lunch Normalization</CardTitle>
              <CardDescription>
                Choose how daily Time In / Time Out entries map to CSC Form 48 AM/PM columns.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="success">{transformationStats.reliableCount} ready</Badge>
              {transformationStats.reviewCount > 0 ? (
                <Badge variant="warning">{transformationStats.reviewCount} flagged for review</Badge>
              ) : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 px-4 py-3.5 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-5">
            <label htmlFor="csc-transform-mode" className="block text-xs font-medium text-slate-700">
              Display Format
            </label>
            <select
              id="csc-transform-mode"
              value={state.transformationConfig.mode}
              onChange={(e) =>
                dispatch({
                  type: 'SET_TRANSFORMATION_CONFIG',
                  payload: {
                    ...state.transformationConfig,
                    mode: e.target.value as AttendanceTransformationMode,
                  },
                })
              }
              className="mt-1.5 block w-full rounded border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
            >
              {Object.entries(DTR_FORMAT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5 lg:col-span-3">
            <div>
              <label htmlFor="lunch-start" className="block text-xs font-medium text-slate-700">
                Lunch Out (optional)
              </label>
              <input
                id="lunch-start"
                type="time"
                disabled={!hasLunchBreak}
                value={state.transformationConfig.lunchStart}
                onChange={(e) => {
                  if (e.target.value) lastLunchRef.current.lunchStart = e.target.value
                  dispatch({
                    type: 'SET_TRANSFORMATION_CONFIG',
                    payload: { ...state.transformationConfig, lunchStart: e.target.value },
                  })
                }}
                className="mt-1.5 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
              />
            </div>
            <div>
              <label htmlFor="lunch-end" className="block text-xs font-medium text-slate-700">
                Lunch In (optional)
              </label>
              <input
                id="lunch-end"
                type="time"
                disabled={!hasLunchBreak}
                value={state.transformationConfig.lunchEnd}
                onChange={(e) => {
                  if (e.target.value) lastLunchRef.current.lunchEnd = e.target.value
                  dispatch({
                    type: 'SET_TRANSFORMATION_CONFIG',
                    payload: { ...state.transformationConfig, lunchEnd: e.target.value },
                  })
                }}
                className="mt-1.5 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
              />
            </div>
          </div>

          <div className="lg:col-span-4 lg:pb-1.5">
            <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={hasLunchBreak}
                onChange={(e) => {
                  if (e.target.checked) {
                    dispatch({
                      type: 'SET_TRANSFORMATION_CONFIG',
                      payload: {
                        ...state.transformationConfig,
                        lunchStart: lastLunchRef.current.lunchStart,
                        lunchEnd: lastLunchRef.current.lunchEnd,
                      },
                    })
                  } else {
                    if (
                      state.transformationConfig.lunchStart ||
                      state.transformationConfig.lunchEnd
                    ) {
                      lastLunchRef.current = {
                        lunchStart:
                          state.transformationConfig.lunchStart ||
                          DEFAULT_TRANSFORMATION_CONFIG.lunchStart,
                        lunchEnd:
                          state.transformationConfig.lunchEnd ||
                          DEFAULT_TRANSFORMATION_CONFIG.lunchEnd,
                      }
                    }
                    dispatch({
                      type: 'SET_TRANSFORMATION_CONFIG',
                      payload: {
                        ...state.transformationConfig,
                        lunchStart: '',
                        lunchEnd: '',
                      },
                    })
                  }
                }}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-slate-900"
              />
              <span>
                Include lunch break (optional) — uncheck to count full shift hours without lunch
                deduction.
              </span>
            </label>
          </div>
        </CardContent>
      </ContentCard>

      {/* 5. Attendance Records Table (Primary Focus) */}
      <ContentCard>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>
                {selectedEmployee.name} — Attendance Records ({filteredRecords.length} row(s))
              </CardTitle>
              <CardDescription>
                Original Excel Time In/Out values remain preserved whenever manual corrections or
                CSC AM/PM overrides are saved.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {filteredRecords.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-600">
              No attendance entries match the selected month and filter.
            </div>
          ) : (
            <DataTable
              ariaLabel="Employee monthly attendance preview"
              maxHeightClassName="max-h-[38rem]"
            >
              <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700">
                <tr>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Date
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Day
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Source In / Out
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Active In / Out
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Worked Hours
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    CSC Form 48 Interpretation
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Status
                  </th>
                  <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {filteredRecords.map((rec) => {
                  const cscPreview = evaluateCscTransformation(rec, state.transformationConfig)
                  const effectiveHours = getEffectiveWorkedHours(rec, state.transformationConfig)
                  const isEditing = editingRecordId === rec.id
                  const activeIn =
                    rec.correctedTimeIn ?? rec.normalizedTimeInDisplay ?? rec.normalizedTimeIn
                  const activeOut =
                    rec.correctedTimeOut ?? rec.normalizedTimeOutDisplay ?? rec.normalizedTimeOut

                  return (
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
                      <td className="tabular-nums px-3 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                        {rec.date ?? rec.sourceDateRaw}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{rec.weekday ?? '—'}</td>
                      <td className="tabular-nums px-3 py-2.5 text-slate-600 whitespace-nowrap">
                        {rec.sourceTimeIn || rec.sourceTimeOut
                          ? `${rec.sourceTimeIn ?? 'Missing'} → ${rec.sourceTimeOut ?? 'Missing'}`
                          : '—'}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                        {isEditing ? (
                          <div className="flex min-w-44 flex-col gap-1.5">
                            <div className="flex gap-1.5">
                              <input
                                aria-label="Corrected Time In"
                                type="text"
                                placeholder="08:00"
                                value={editTimeIn}
                                onChange={(e) => setEditTimeIn(e.target.value)}
                                className="w-20 rounded border border-slate-300 px-2 py-1 text-xs"
                              />
                              <input
                                aria-label="Corrected Time Out"
                                type="text"
                                placeholder="16:00"
                                value={editTimeOut}
                                onChange={(e) => setEditTimeOut(e.target.value)}
                                className="w-20 rounded border border-slate-300 px-2 py-1 text-xs"
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-1">
                              <input
                                aria-label="AM Arrival override"
                                type="text"
                                placeholder="AM In"
                                value={editAmIn}
                                onChange={(e) => setEditAmIn(e.target.value)}
                                className="rounded border border-slate-300 px-1.5 py-0.5 text-[11px]"
                              />
                              <input
                                aria-label="AM Departure override"
                                type="text"
                                placeholder="AM Out"
                                value={editAmOut}
                                onChange={(e) => setEditAmOut(e.target.value)}
                                className="rounded border border-slate-300 px-1.5 py-0.5 text-[11px]"
                              />
                              <input
                                aria-label="PM Arrival override"
                                type="text"
                                placeholder="PM In"
                                value={editPmIn}
                                onChange={(e) => setEditPmIn(e.target.value)}
                                className="rounded border border-slate-300 px-1.5 py-0.5 text-[11px]"
                              />
                              <input
                                aria-label="PM Departure override"
                                type="text"
                                placeholder="PM Out"
                                value={editPmOut}
                                onChange={(e) => setEditPmOut(e.target.value)}
                                className="rounded border border-slate-300 px-1.5 py-0.5 text-[11px]"
                              />
                            </div>
                            <input
                              aria-label="Correction note"
                              type="text"
                              placeholder="Reason / note"
                              value={editNote}
                              onChange={(e) => setEditNote(e.target.value)}
                              className="rounded border border-slate-300 px-2 py-1 text-[11px]"
                            />
                          </div>
                        ) : activeIn || activeOut ? (
                          <span className="inline-flex items-center gap-1.5">
                            <span>
                              {activeIn ?? 'Missing'} → {activeOut ?? 'Missing'}
                            </span>
                            {rec.isManuallyEdited ? <Badge variant="info">Edited</Badge> : null}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="tabular-nums px-3 py-2.5 whitespace-nowrap">
                        {effectiveHours !== null ? (
                          <span>
                            {effectiveHours.toFixed(2)}
                            {rec.calculatedHours !== null &&
                            Math.abs(rec.calculatedHours - effectiveHours) > 0.001 ? (
                              <span className="ml-1 text-[10px] text-slate-400">
                                ({rec.calculatedHours.toFixed(2)} raw)
                              </span>
                            ) : null}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="min-w-52 px-3 py-2.5">
                        {cscPreview.isEmpty ? (
                          <span className="text-slate-400">No attendance log</span>
                        ) : cscPreview.isReliable ? (
                          <span className="tabular-nums text-slate-800" title={cscPreview.message}>
                            {state.transformationConfig.mode === 'simple'
                              ? cscPreview.timeIn
                                ? `In ${cscPreview.timeIn}–${cscPreview.timeOut ?? '?'}`
                                : ''
                              : [
                                  cscPreview.amArrival
                                    ? `AM ${cscPreview.amArrival}–${cscPreview.amDeparture ?? '?'}`
                                    : null,
                                  cscPreview.pmArrival
                                    ? `PM ${cscPreview.pmArrival}–${cscPreview.pmDeparture ?? '?'}`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(' | ')}
                          </span>
                        ) : (
                          <span className="text-amber-800">{cscPreview.message}</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <StatusBadge status={rec.status} showIcon={rec.status === 'incomplete' || rec.status === 'invalid'} />
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {isEditing ? (
                          <div className="flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => saveEditRow(rec)}
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden={true} />
                              Save
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setEditingRecordId(null)}
                            >
                              <X className="h-3.5 w-3.5" aria-hidden={true} />
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Edit attendance for ${rec.date ?? rec.sourceDateRaw}`}
                              onClick={() => startEditRow(rec)}
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden={true} />
                              Edit
                            </Button>
                            {rec.isManuallyEdited ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                aria-label={`Reset ${rec.date ?? rec.sourceDateRaw} to source`}
                                onClick={() => resetEditRow(rec)}
                              >
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden={true} />
                              </Button>
                            ) : null}
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </DataTable>
          )}
        </CardContent>
      </ContentCard>
    </PageLayout>
  )
}
