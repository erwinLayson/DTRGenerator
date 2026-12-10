import {
  AlertTriangle,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Printer,
  Settings,
  Upload,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useReactToPrint } from 'react-to-print'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
} from '../../components/ui/index.ts'
import { useAppState } from '../../hooks/useAppState.ts'
import { useToast } from '../../hooks/useToast.ts'
import type { AttendanceTransformationMode } from '../../types/index.ts'
import {
  extractAvailableMonths,
  formatMonthLabel,
  hasConfiguredLunch,
} from '../attendance/attendanceProcessing.ts'
import { DEFAULT_TRANSFORMATION_CONFIG } from '../../utils/scheduleValidation.ts'
import {
  buildBatchDtrPdfFileName,
  createTrackedPdfObjectUrl,
  generateCscForm48PdfBlob,
  triggerBlobDownload,
} from '../export/index.ts'
import { CscForm48Sheet } from './CscForm48Sheet.tsx'
import {
  DTR_FORMAT_LABELS,
  buildCscForm48Document,
  buildDtrAllMonthsPdfFileName,
  buildDtrPdfFileName,
} from './cscForm48.ts'

export function DtrPreviewPage() {
  const { state, dispatch } = useAppState()
  const { showToast } = useToast()
  const printRef = useRef<HTMLDivElement>(null)
  const pdfPreviewDialogRef = useRef<HTMLDialogElement>(null)

  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false)
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null)
  const lastLunchRef = useRef({
    lunchStart:
      state.transformationConfig.lunchStart || DEFAULT_TRANSFORMATION_CONFIG.lunchStart,
    lunchEnd: state.transformationConfig.lunchEnd || DEFAULT_TRANSFORMATION_CONFIG.lunchEnd,
  })
  const hasLunchBreak = hasConfiguredLunch(state.transformationConfig)

  const selectedEmployee = useMemo(
    () =>
      state.employees.find((emp) => emp.id === state.selectedEmployeeId) ??
      state.employees[0] ??
      null,
    [state.employees, state.selectedEmployeeId],
  )

  const availableMonths = useMemo(() => {
    const months = extractAvailableMonths(state.sourceAttendanceRecords)
    const currentKey = `${state.dtrPeriod.year}-${String(state.dtrPeriod.month).padStart(2, '0')}`
    if (months.length === 0) {
      return [
        {
          year: state.dtrPeriod.year,
          month: state.dtrPeriod.month,
          key: currentKey,
          label: formatMonthLabel(state.dtrPeriod.year, state.dtrPeriod.month),
        },
      ]
    }
    return months
  }, [state.sourceAttendanceRecords, state.dtrPeriod])

  const selectedMonthKey = `${state.dtrPeriod.year}-${String(state.dtrPeriod.month).padStart(2, '0')}`

  const loggedDaysByMonthKey = useMemo(() => {
    const counts = new Map<string, number>()
    if (!selectedEmployee) return counts
    for (const rec of state.sourceAttendanceRecords) {
      if (rec.employeeId !== selectedEmployee.id || rec.status === 'empty') continue
      if (!rec.year || !rec.month) continue
      const key = `${rec.year}-${String(rec.month).padStart(2, '0')}`
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return counts
  }, [selectedEmployee, state.sourceAttendanceRecords])

  // If the selected employee has 0 logged days in the current month (e.g. Layson in Dec),
  // automatically switch to the latest month that has logged records for that employee.
  useEffect(() => {
    if (!selectedEmployee) return
    if ((loggedDaysByMonthKey.get(selectedMonthKey) ?? 0) > 0) return
    const monthsWithLogs = availableMonths.filter(
      (opt) => (loggedDaysByMonthKey.get(opt.key) ?? 0) > 0,
    )
    const fallback = monthsWithLogs[monthsWithLogs.length - 1]
    if (fallback) {
      dispatch({
        type: 'SET_DTR_PERIOD',
        payload: { year: fallback.year, month: fallback.month },
      })
    }
  }, [selectedEmployee, selectedMonthKey, loggedDaysByMonthKey, availableMonths, dispatch])

  const dtrDocument = useMemo(() => {
    if (!selectedEmployee) return null
    return buildCscForm48Document({
      employee: selectedEmployee,
      year: state.dtrPeriod.year,
      month: state.dtrPeriod.month,
      sourceRecords: state.sourceAttendanceRecords,
      transformationConfig: state.transformationConfig,
      scheduleConfig: state.scheduleConfig,
    })
  }, [
    selectedEmployee,
    state.dtrPeriod.year,
    state.dtrPeriod.month,
    state.sourceAttendanceRecords,
    state.transformationConfig,
    state.scheduleConfig,
  ])

  const employeeMonths = useMemo(() => {
    if (!selectedEmployee) return []
    const employeeRecords = state.sourceAttendanceRecords.filter(
      (rec) => rec.employeeId === selectedEmployee.id,
    )
    const months = extractAvailableMonths(employeeRecords)
    if (months.length > 0) return months
    const key = `${state.dtrPeriod.year}-${String(state.dtrPeriod.month).padStart(2, '0')}`
    return [
      {
        year: state.dtrPeriod.year,
        month: state.dtrPeriod.month,
        key,
        label: formatMonthLabel(state.dtrPeriod.year, state.dtrPeriod.month),
      },
    ]
  }, [selectedEmployee, state.sourceAttendanceRecords, state.dtrPeriod])

  const allMonthsDtrDocuments = useMemo(() => {
    if (!selectedEmployee) return []
    return employeeMonths.map(({ year, month }) =>
      buildCscForm48Document({
        employee: selectedEmployee,
        year,
        month,
        sourceRecords: state.sourceAttendanceRecords,
        transformationConfig: state.transformationConfig,
        scheduleConfig: state.scheduleConfig,
      }),
    )
  }, [
    employeeMonths,
    selectedEmployee,
    state.sourceAttendanceRecords,
    state.transformationConfig,
    state.scheduleConfig,
  ])

  useEffect(() => {
    const dialog = pdfPreviewDialogRef.current
    if (!dialog) return

    if (pdfPreviewUrl && !dialog.open) {
      dialog.showModal()
    } else if (!pdfPreviewUrl && dialog.open) {
      dialog.close()
    }
  }, [pdfPreviewUrl])

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: selectedEmployee
      ? buildDtrPdfFileName(
          selectedEmployee.name,
          state.dtrPeriod.year,
          state.dtrPeriod.month,
        ).replace(/\.pdf$/i, '')
      : 'CSC_Form_48_DTR',
  })

  const closePdfPreview = () => {
    if (pdfPreviewUrl) {
      dispatch({ type: 'REVOKE_OBJECT_URL', payload: pdfPreviewUrl })
      setPdfPreviewUrl(null)
    }
  }

  const handleDownloadIndividualPdf = async () => {
    if (!selectedEmployee || allMonthsDtrDocuments.length === 0) return
    setIsGeneratingPdf(true)
    try {
      const blob = await generateCscForm48PdfBlob(allMonthsDtrDocuments)
      const url = createTrackedPdfObjectUrl(blob, (createdUrl) =>
        dispatch({ type: 'REGISTER_OBJECT_URL', payload: createdUrl }),
      )
      const fileName = buildDtrAllMonthsPdfFileName(selectedEmployee.name)
      triggerBlobDownload(url, fileName)
      showToast({
        title: 'PDF downloaded',
        description: `Saved ${fileName} (${allMonthsDtrDocuments.length} month(s))`,
        variant: 'success',
      })
    } catch (error) {
      showToast({
        title: 'PDF export failed',
        description:
          error instanceof Error ? error.message : 'Unable to generate PDF document.',
        variant: 'error',
      })
    } finally {
      setIsGeneratingPdf(false)
    }
  }

  const handlePreviewPdf = async () => {
    if (!selectedEmployee || allMonthsDtrDocuments.length === 0) return
    setIsGeneratingPdf(true)
    try {
      if (pdfPreviewUrl) {
        dispatch({ type: 'REVOKE_OBJECT_URL', payload: pdfPreviewUrl })
      }
      const blob = await generateCscForm48PdfBlob(allMonthsDtrDocuments)
      const url = createTrackedPdfObjectUrl(blob, (createdUrl) =>
        dispatch({ type: 'REGISTER_OBJECT_URL', payload: createdUrl }),
      )
      setPdfPreviewUrl(url)
    } catch (error) {
      showToast({
        title: 'PDF preview failed',
        description:
          error instanceof Error ? error.message : 'Unable to render PDF preview.',
        variant: 'error',
      })
    } finally {
      setIsGeneratingPdf(false)
    }
  }

  const handleBatchExportPdf = async () => {
    if (state.employees.length === 0) return
    setIsGeneratingPdf(true)
    try {
      const docs = state.employees.map((employee) =>
        buildCscForm48Document({
          employee,
          year: state.dtrPeriod.year,
          month: state.dtrPeriod.month,
          sourceRecords: state.sourceAttendanceRecords,
          transformationConfig: state.transformationConfig,
          scheduleConfig: state.scheduleConfig,
        }),
      )
      const blob = await generateCscForm48PdfBlob(docs)
      const url = createTrackedPdfObjectUrl(blob, (createdUrl) =>
        dispatch({ type: 'REGISTER_OBJECT_URL', payload: createdUrl }),
      )
      const fileName = buildBatchDtrPdfFileName(state.dtrPeriod.year, state.dtrPeriod.month)
      triggerBlobDownload(url, fileName)
      showToast({
        title: 'Batch PDF downloaded',
        description: `Exported ${docs.length} employee DTR(s) to ${fileName}.`,
        variant: 'success',
      })
    } catch (error) {
      showToast({
        title: 'Batch PDF export failed',
        description:
          error instanceof Error ? error.message : 'Unable to generate batch PDF.',
        variant: 'error',
      })
    } finally {
      setIsGeneratingPdf(false)
    }
  }

  if (state.employees.length === 0 || !selectedEmployee || !dtrDocument) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="DTR Preview"
          description="Preview the official Philippine Civil Service Commission (CSC) Form No. 48 document before printing or exporting to PDF."
          actions={
            <Link to="/employees">
              <Button variant="outline">Select Employee</Button>
            </Link>
          }
        />

        <EmptyState
          icon={FileText}
          badge={<Badge variant="neutral">No Document Selected</Badge>}
          title="No employee DTR ready for preview"
          description="Import attendance records and select an employee to render their CSC Form No. 48 Daily Time Record for printing or PDF export."
          action={
            <Link to="/upload">
              <Button variant="primary">
                <Upload className="h-4 w-4" aria-hidden={true} />
                Start by Uploading Excel
              </Button>
            </Link>
          }
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="no-print space-y-6">
        <PageHeader
          title="DTR Preview"
          description="Preview, print, and export official Philippine Civil Service Commission (CSC) Form No. 48 Daily Time Records."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                onClick={() => void handlePreviewPdf()}
                disabled={isGeneratingPdf}
              >
                <Eye className="h-4 w-4" aria-hidden={true} />
                Preview All Records
              </Button>
              <Button
                variant="outline"
                onClick={() => handlePrint()}
                disabled={isGeneratingPdf}
              >
                <Printer className="h-4 w-4" aria-hidden={true} />
                Print DTR
              </Button>
              <Button
                variant="primary"
                onClick={() => void handleDownloadIndividualPdf()}
                disabled={isGeneratingPdf}
              >
                <Download className="h-4 w-4" aria-hidden={true} />
                {isGeneratingPdf ? 'Generating...' : 'Download All Records'}
              </Button>
              {state.employees.length > 1 && (
                <Button
                  variant="secondary"
                  onClick={() => void handleBatchExportPdf()}
                  disabled={isGeneratingPdf}
                >
                  <Users className="h-4 w-4" aria-hidden={true} />
                  Export All ({state.employees.length})
                </Button>
              )}
            </div>
          }
        />

        {/* Employee & Month Selector */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Document Controls</CardTitle>
            <CardDescription>
              Choose the employee and month for the printable sheet. PDF preview and download
              include all months for the selected employee.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Employee</span>
              <select
                value={selectedEmployee.id}
                onChange={(e) => {
                  closePdfPreview()
                  const nextId = e.target.value
                  dispatch({ type: 'SELECT_EMPLOYEE', payload: nextId })

                  const hasLogsInCurrentMonth = state.sourceAttendanceRecords.some(
                    (rec) =>
                      rec.employeeId === nextId &&
                      rec.year === state.dtrPeriod.year &&
                      rec.month === state.dtrPeriod.month &&
                      rec.status !== 'empty',
                  )
                  if (!hasLogsInCurrentMonth) {
                    const nextEmp = state.employees.find((emp) => emp.id === nextId)
                    const fallbackMonth =
                      nextEmp?.availableMonths?.[nextEmp.availableMonths.length - 1]
                    if (fallbackMonth) {
                      dispatch({
                        type: 'SET_DTR_PERIOD',
                        payload: { year: fallbackMonth.year, month: fallbackMonth.month },
                      })
                    }
                  }
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {state.employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.code})
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Month & Year</span>
              <select
                value={selectedMonthKey}
                onChange={(e) => {
                  closePdfPreview()
                  const [y, m] = e.target.value.split('-').map(Number)
                  if (y && m) {
                    dispatch({ type: 'SET_DTR_PERIOD', payload: { year: y, month: m } })
                  }
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {availableMonths.map((opt) => {
                  const loggedCount = loggedDaysByMonthKey.get(opt.key) ?? 0
                  return (
                    <option key={opt.key} value={opt.key}>
                      {opt.label} ({loggedCount} {loggedCount === 1 ? 'day' : 'days'})
                    </option>
                  )
                })}
              </select>
            </label>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">DTR Format</span>
              <select
                value={state.transformationConfig.mode}
                onChange={(e) => {
                  closePdfPreview()
                  dispatch({
                    type: 'SET_TRANSFORMATION_CONFIG',
                    payload: {
                      ...state.transformationConfig,
                      mode: e.target.value as AttendanceTransformationMode,
                    },
                  })
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {Object.entries(DTR_FORMAT_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-col justify-between gap-2">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasLunchBreak}
                  onChange={(e) => {
                    closePdfPreview()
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
                  className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
                <span>
                  {hasLunchBreak
                    ? `Lunch break (${state.transformationConfig.lunchStart}–${state.transformationConfig.lunchEnd})`
                    : 'No lunch break'}
                </span>
              </label>

              <div className="flex items-center gap-2">
                <Link to="/attendance" className="inline-flex">
                  <Button variant="outline" size="sm">
                    <FileSpreadsheet className="h-4 w-4" aria-hidden={true} />
                    Edit Records
                  </Button>
                </Link>
                <Link to="/settings" className="inline-flex">
                  <Button variant="outline" size="sm">
                    <Settings className="h-4 w-4" aria-hidden={true} />
                    Schedule
                  </Button>
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Summary Metrics */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <Card>
            <CardContent className="p-4">
              <div className="text-xs font-medium text-slate-500">Logged Days</div>
              <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {dtrDocument.loggedDaysCount}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs font-medium text-slate-500">Ready for Form 48</div>
              <div className="mt-1 text-xl font-bold text-emerald-700 tabular-nums">
                {dtrDocument.completeDaysCount}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs font-medium text-slate-500">Needs Review</div>
              <div className="mt-1 text-xl font-bold text-amber-700 tabular-nums">
                {dtrDocument.unresolvedDaysCount}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs font-medium text-slate-500">Total Worked Hours</div>
              <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {dtrDocument.totalWorkedHours.toFixed(2)} hrs
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs font-medium text-slate-500">Total Undertime</div>
              <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {dtrDocument.totalUndertimeHours}h {dtrDocument.totalUndertimeMinutes}m
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Validation Warnings */}
        {dtrDocument.warnings.length > 0 && (
          <div
            role="status"
            className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden={true} />
              <div className="space-y-1">
                <div className="font-semibold">
                  Some attendance rows need review before final printing
                </div>
                <ul className="list-disc space-y-1 pl-4 text-xs text-amber-900">
                  {dtrDocument.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
                <div className="pt-1">
                  <Link
                    to="/attendance"
                    className="text-xs font-semibold text-amber-950 underline hover:text-amber-800"
                  >
                    Open Attendance Records to resolve or select an AM/PM rule →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}

        <dialog
          ref={pdfPreviewDialogRef}
          aria-label="All employee attendance records PDF preview"
          {...({ closedby: 'any' } as Record<string, string>)}
          onClose={closePdfPreview}
          className="no-print m-auto h-[min(90vh,900px)] max-h-[90vh] w-[min(64rem,calc(100vw-2rem))] max-w-none rounded-md border border-slate-200 bg-white p-0 text-slate-900 shadow-xl"
        >
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  All Records PDF Preview
                </h2>
                <p className="text-xs text-slate-600">
                  {selectedEmployee?.name} — {allMonthsDtrDocuments.length} month(s)
                </p>
              </div>
              <button
                type="button"
                onClick={closePdfPreview}
                autoFocus
                aria-label="Close PDF preview"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden={true} />
              </button>
            </div>
            <div className="min-h-0 flex-1 bg-slate-100 p-3">
              {pdfPreviewUrl && (
                <iframe
                  title="CSC Form No. 48 PDF Preview"
                  src={pdfPreviewUrl}
                  className="h-full w-full rounded border border-slate-200 bg-white"
                />
              )}
            </div>
          </div>
        </dialog>
      </div>

      {/* Printable HTML CSC Form No. 48 Sheet */}
      <div className="overflow-x-auto pb-4 print:overflow-visible print:pb-0">
        <CscForm48Sheet ref={printRef} document={dtrDocument} />
      </div>
    </div>
  )
}
