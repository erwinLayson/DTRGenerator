import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Pencil,
  RotateCcw,
  Search,
  Upload,
  Users,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Badge,
  Button,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  ContentCard,
  DataTable,
  EmptyState,
  FilterPanel,
  FormFieldError,
  PageHeader,
  PageLayout,
  StatCard,
  StatusBadge,
  Tooltip,
} from '../../components/ui/index.ts'
import { useAppState } from '../../hooks/useAppState.ts'
import { useToast } from '../../hooks/useToast.ts'
import type { AttendanceSourceRecord } from '../../types/index.ts'
import {
  computeAttendanceSummary,
  evaluateCscTransformation,
  extractAvailableMonths,
  filterAttendanceByEmployeeAndMonth,
  getEffectiveWorkedHours,
  hasConfiguredLunch,
  parseTimeMinutes,
} from '../attendance/attendanceProcessing.ts'
import { DtrFormatControls } from '../dtr/DtrFormatControls.tsx'

type StatusFilter = 'all' | 'logged' | 'flagged' | 'empty'

export function EmployeesAttendancePage() {
  const { state, dispatch } = useAppState()
  const { toast } = useToast()
  const navigate = useNavigate()

  // Employee list / metadata editing state
  const [query, setQuery] = useState('')
  const [onlyFlaggedEmployees, setOnlyFlaggedEmployees] = useState(false)
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(null)
  const [editEmpName, setEditEmpName] = useState('')
  const [editEmpCode, setEditEmpCode] = useState('')
  const [empNameError, setEmpNameError] = useState<string | null>(null)

  // Attendance filter & row editing state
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
  const [rowEditError, setRowEditError] = useState<string | null>(null)
  const [pendingResetRecord, setPendingResetRecord] = useState<AttendanceSourceRecord | null>(null)

  const hasLunchBreak = Boolean(
    state.transformationConfig.lunchStart || state.transformationConfig.lunchEnd,
  )
  const isLunchActive =
    hasConfiguredLunch(state.transformationConfig) &&
    state.transformationConfig.mode !== 'morning_only' &&
    state.transformationConfig.mode !== 'afternoon_only'

  const filteredEmployees = useMemo(() => {
    const q = query.trim().toLowerCase()
    return state.employees.filter((emp) => {
      if (onlyFlaggedEmployees && emp.incompleteCount === 0 && emp.flaggedCount === 0) {
        return false
      }
      if (!q) return true
      return [emp.name, emp.code, emp.groupLabel, emp.tbiProject, emp.capstoneTitle]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q))
    })
  }, [state.employees, query, onlyFlaggedEmployees])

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

  if (state.employees.length === 0 || !selectedEmployee) {
    return (
      <PageLayout>
        <PageHeader
          title="Employees &amp; Attendance"
          description="Review grouped employees, verify Work metadata, inspect monthly punches, and resolve flagged logs."
          actions={
            <>
              <Link to="/settings">
                <Button variant="outline">Schedule Rules</Button>
              </Link>
              <Link to="/import?upload=1">
                <Button variant="primary">
                  <Upload className="h-4 w-4" aria-hidden={true} />
                  Upload Excel
                </Button>
              </Link>
            </>
          }
        />

        <EmptyState
          icon={Users}
          badge={<Badge variant="neutral">0 Employees</Badge>}
          title="No employees or attendance records imported yet"
          description="Upload an Excel attendance workbook (such as SKSU Internship.xlsx) to extract employees, filter by month, and inspect daily entries."
          action={
            <Link to="/import?upload=1">
              <Button variant="primary">
                <Upload className="h-4 w-4" aria-hidden={true} />
                Upload Attendance File
              </Button>
            </Link>
          }
        />
      </PageLayout>
    )
  }

  const startEditEmployee = (id: string, name: string, code: string) => {
    setEditingEmployeeId(id)
    setEditEmpName(name)
    setEditEmpCode(code)
    setEmpNameError(null)
  }

  const saveEditEmployee = (id: string) => {
    const trimmedName = editEmpName.trim()
    if (!trimmedName) {
      setEmpNameError('Employee name cannot be empty.')
      return
    }
    setEmpNameError(null)
    dispatch({
      type: 'UPDATE_EMPLOYEE',
      payload: {
        id,
        updates: {
          name: trimmedName,
          code: editEmpCode.trim() || trimmedName.toUpperCase(),
        },
      },
    })
    setEditingEmployeeId(null)
    toast.success('Employee information updated', `Saved updated name "${trimmedName}".`)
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
    setRowEditError(null)
  }

  const saveEditRow = (rec: AttendanceSourceRecord) => {
    const tIn = editTimeIn.trim()
    const tOut = editTimeOut.trim()
    const inMin = tIn ? parseTimeMinutes(tIn) : null
    const outMin = tOut ? parseTimeMinutes(tOut) : null

    if (tIn && inMin === null) {
      setRowEditError('Invalid Time In format (use HH:MM, e.g. 08:00).')
      return
    }
    if (tOut && outMin === null) {
      setRowEditError('Invalid Time Out format (use HH:MM, e.g. 17:00).')
      return
    }
    if (inMin !== null && outMin !== null && outMin <= inMin) {
      setRowEditError('Time Out must be later than Time In.')
      return
    }

    const slotPairs: Array<[string, string, string]> = [
      [editAmIn.trim(), editAmOut.trim(), 'AM'],
      [editPmIn.trim(), editPmOut.trim(), 'PM'],
    ]
    for (const [sIn, sOut, label] of slotPairs) {
      const sInMin = sIn ? parseTimeMinutes(sIn) : null
      const sOutMin = sOut ? parseTimeMinutes(sOut) : null
      if ((sIn && sInMin === null) || (sOut && sOutMin === null)) {
        setRowEditError(`Invalid ${label} override time format (use HH:MM).`)
        return
      }
      if (sInMin !== null && sOutMin !== null && sOutMin <= sInMin) {
        setRowEditError(`${label} Departure override must be later than ${label} Arrival.`)
        return
      }
    }

    setRowEditError(null)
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
    toast.success(
      'Attendance entry updated',
      `Updated ${rec.date ?? rec.sourceDateRaw} while preserving original Excel source values.`,
    )
  }

  const handleConfirmResetRow = () => {
    if (!pendingResetRecord) return
    dispatch({
      type: 'UPDATE_SOURCE_ATTENDANCE_RECORD',
      payload: { recordId: pendingResetRecord.id, resetToSource: true },
    })
    if (editingRecordId === pendingResetRecord.id) {
      setEditingRecordId(null)
      setRowEditError(null)
    }
    toast.info(
      'Restored original source values',
      `Reverted manual edits for ${pendingResetRecord.date ?? pendingResetRecord.sourceDateRaw}.`,
    )
    setPendingResetRecord(null)
  }

  return (
    <PageLayout>
      <PageHeader
        title="Employees &amp; Attendance"
        description="Select or edit an employee, inspect Work project metadata, correct incomplete punches, and configure DTR format rules."
        actions={
          <Link to="/dtr?mode=imported">
            <Button variant="primary" size="sm">
              Open DTR Workspace
              <ArrowRight className="h-4 w-4" aria-hidden={true} />
            </Button>
          </Link>
        }
      />

      <div className="grid gap-6 xl:grid-cols-12 xl:items-start">
        {/* Master Roster Rail (Sticky Left on xl:, Top on smaller viewports) */}
        <aside
          aria-label="Employee roster"
          className="space-y-3 xl:sticky xl:top-20 xl:col-span-4 xl:self-start"
        >
          <ContentCard className="flex flex-col xl:max-h-[calc(100dvh-6.25rem)]">
            <CardHeader className="shrink-0 px-4 py-3.5">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm">
                  Employees ({filteredEmployees.length}/{state.employees.length})
                </CardTitle>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyFlaggedEmployees}
                    onChange={(e) => setOnlyFlaggedEmployees(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900"
                  />
                  <span>Flagged only</span>
                </label>
              </div>
              <search className="mt-2">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden={true}
                  />
                  <label htmlFor="hub-employee-search" className="visually-hidden">
                    Search employees by name, group, or project
                  </label>
                  <input
                    id="hub-employee-search"
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search name, group, or TBI project…"
                    className="block w-full rounded border border-slate-300 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400"
                  />
                </div>
              </search>
            </CardHeader>

            <CardContent className="max-h-[24rem] divide-y divide-slate-200 overflow-y-auto p-0 xl:min-h-0 xl:max-h-none xl:flex-1">
              {filteredEmployees.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-slate-500">
                  No employees match your current filter.
                </div>
              ) : (
                filteredEmployees.map((emp) => {
                  const isSelected = emp.id === selectedEmployee.id
                  const isEditing = editingEmployeeId === emp.id

                  return (
                    <div
                      key={emp.id}
                      className={`px-4 py-3 transition-colors ${
                        isSelected
                          ? 'bg-slate-900/5 border-l-4 border-l-slate-900'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      {isEditing ? (
                        <div className="space-y-2">
                          <div>
                            <label
                              htmlFor={`hub-emp-name-${emp.id}`}
                              className="block text-[11px] font-medium text-slate-600"
                            >
                              Employee Name
                            </label>
                            <input
                              id={`hub-emp-name-${emp.id}`}
                              type="text"
                              value={editEmpName}
                              aria-invalid={Boolean(empNameError)}
                              aria-describedby={
                                empNameError ? `hub-emp-name-err-${emp.id}` : undefined
                              }
                              onChange={(e) => {
                                setEditEmpName(e.target.value)
                                if (empNameError) setEmpNameError(null)
                              }}
                              className="mt-0.5 block w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                            />
                            <FormFieldError
                              id={`hub-emp-name-err-${emp.id}`}
                              message={empNameError}
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`hub-emp-code-${emp.id}`}
                              className="block text-[11px] font-medium text-slate-600"
                            >
                              Identifier / Code
                            </label>
                            <input
                              id={`hub-emp-code-${emp.id}`}
                              type="text"
                              value={editEmpCode}
                              onChange={(e) => setEditEmpCode(e.target.value)}
                              className="mt-0.5 block w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                            />
                          </div>
                          <div className="flex gap-1.5">
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => saveEditEmployee(emp.id)}
                            >
                              <Check className="h-3 w-3" aria-hidden={true} />
                              Save
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditingEmployeeId(null)
                                setEmpNameError(null)
                              }}
                            >
                              <X className="h-3 w-3" aria-hidden={true} />
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                dispatch({ type: 'SELECT_EMPLOYEE', payload: emp.id })
                                setEditingRecordId(null)
                                setRowEditError(null)
                              }}
                              className="min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-sm font-semibold text-slate-900">
                                  {emp.name}
                                </span>
                                {isSelected ? <Badge variant="info">Active</Badge> : null}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1">
                                <Badge variant="neutral">ID: {emp.code}</Badge>
                                {emp.groupLabel ? (
                                  <Badge variant="info">Group: {emp.groupLabel}</Badge>
                                ) : null}
                                {emp.matchConfidence ? (
                                  <StatusBadge status={emp.matchConfidence} showIcon={false} />
                                ) : null}
                              </div>
                            </button>

                            <Tooltip content="Edit employee name or identifier" align="end">
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Edit ${emp.name}`}
                                onClick={() => startEditEmployee(emp.id, emp.name, emp.code)}
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden={true} />
                              </Button>
                            </Tooltip>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 tabular-nums">
                            <span>
                              {emp.recordCount} logged •{' '}
                              <span
                                className={
                                  emp.incompleteCount > 0 ? 'font-semibold text-amber-700' : ''
                                }
                              >
                                {emp.incompleteCount} flagged
                              </span>{' '}
                              • {emp.totalWorkedHours.toFixed(1)}h
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                dispatch({ type: 'SELECT_EMPLOYEE', payload: emp.id })
                                navigate('/dtr?mode=imported')
                              }}
                              className="inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
                            >
                              <FileText className="h-3 w-3" aria-hidden={true} />
                              DTR
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </CardContent>
          </ContentCard>
        </aside>

        {/* Detail Attendance Panel (Right on xl:) */}
        <div className="xl:col-span-8 space-y-5 min-w-0">
          {/* Selected Employee Summary & Filter Controls */}
          <FilterPanel
            title={selectedEmployee.name}
            description={
              selectedEmployee.tbiProject || selectedEmployee.capstoneTitle
                ? [selectedEmployee.tbiProject, selectedEmployee.capstoneTitle]
                    .filter(Boolean)
                    .join(' — ')
                : `ID: ${selectedEmployee.code}${
                    selectedEmployee.availableMonths && selectedEmployee.availableMonths.length > 0
                      ? ` • Covered months: ${selectedEmployee.availableMonths
                          .map((m) => m.label)
                          .join(', ')}`
                      : ''
                  }`
            }
            actions={
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate('/dtr?mode=imported')}
              >
                <FileText className="h-3.5 w-3.5" aria-hidden={true} />
                Preview Employee DTR
              </Button>
            }
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="att-month-select"
                  className="block text-xs font-medium text-slate-700"
                >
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
                <label
                  htmlFor="att-status-filter"
                  className="block text-xs font-medium text-slate-700"
                >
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

          {/* Attendance Summary Statistics */}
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

          {/* Shared DTR Display Format and Lunch Normalization Settings */}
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
                    <Badge variant="warning">
                      {transformationStats.reviewCount} flagged for review
                    </Badge>
                  ) : null}
                </div>
              </div>
            </CardHeader>
            <CardContent className="px-4 py-3.5">
              <DtrFormatControls
                mode={state.transformationConfig.mode}
                lunchBreakEnabled={hasLunchBreak}
                lunchStart={state.transformationConfig.lunchStart}
                lunchEnd={state.transformationConfig.lunchEnd}
                onChange={(patch) =>
                  dispatch({
                    type: 'SET_TRANSFORMATION_CONFIG',
                    payload: {
                      ...state.transformationConfig,
                      ...(patch.mode !== undefined ? { mode: patch.mode } : {}),
                      ...(patch.lunchStart !== undefined
                        ? { lunchStart: patch.lunchStart }
                        : {}),
                      ...(patch.lunchEnd !== undefined ? { lunchEnd: patch.lunchEnd } : {}),
                    },
                  })
                }
              />
            </CardContent>
          </ContentCard>

          {/* Attendance Records Table */}
          <ContentCard>
            <CardHeader>
              <div>
                <CardTitle>
                  Attendance Records ({filteredRecords.length} row(s))
                </CardTitle>
                <CardDescription>
                  Original Excel Time In/Out values remain preserved whenever manual corrections or
                  CSC AM/PM overrides are saved.
                </CardDescription>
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
                                <FormFieldError message={rowEditError} />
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
                            <StatusBadge
                              status={rec.status}
                              showIcon={rec.status === 'incomplete' || rec.status === 'invalid'}
                            />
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
                                <Tooltip content="Cancel editing without saving" align="end">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    aria-label="Cancel editing"
                                    onClick={() => {
                                      setEditingRecordId(null)
                                      setRowEditError(null)
                                    }}
                                  >
                                    <X className="h-3.5 w-3.5" aria-hidden={true} />
                                  </Button>
                                </Tooltip>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1">
                                <Tooltip content="Manually correct attendance punches">
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    aria-label={`Edit attendance for ${rec.date ?? rec.sourceDateRaw}`}
                                    onClick={() => startEditRow(rec)}
                                  >
                                    <Pencil className="h-3.5 w-3.5" aria-hidden={true} />
                                    Edit
                                  </Button>
                                </Tooltip>
                                {rec.isManuallyEdited ? (
                                  <Tooltip
                                    content="Discard manual edits and restore source Excel times"
                                    align="end"
                                  >
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      aria-label={`Reset ${rec.date ?? rec.sourceDateRaw} to source`}
                                      onClick={() => setPendingResetRecord(rec)}
                                    >
                                      <RotateCcw className="h-3.5 w-3.5" aria-hidden={true} />
                                    </Button>
                                  </Tooltip>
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
        </div>
      </div>

      <ConfirmDialog
        open={pendingResetRecord !== null}
        title="Discard manual attendance edits?"
        description={
          pendingResetRecord
            ? `Reverting ${pendingResetRecord.date ?? pendingResetRecord.sourceDateRaw} will discard your manual time adjustments and restore the original Excel punch times.`
            : ''
        }
        confirmLabel="Discard Edits"
        cancelLabel="Keep Changes"
        destructive
        onConfirm={handleConfirmResetRow}
        onCancel={() => setPendingResetRecord(null)}
      />
    </PageLayout>
  )
}
