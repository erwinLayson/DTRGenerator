import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Printer,
  Settings,
  Timer,
  Upload,
  Users,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useReactToPrint } from 'react-to-print'
import {
  AlertDialog,
  Badge,
  Button,
  EmptyState,
  FilterPanel,
  InfoTooltip,
  PageHeader,
  PageLayout,
  SectionHeader,
  StatCard,
} from '../../components/ui/index.ts'
import { useAppState } from '../../hooks/useAppState.ts'
import { useToast } from '../../hooks/useToast.ts'
import type {
  AttendanceTransformationMode,
  DtrPaperSize,
  DtrPdfLayout,
} from '../../types/index.ts'
import {
  extractAvailableMonths,
  formatMonthLabel,
  hasConfiguredLunch,
} from '../attendance/attendanceProcessing.ts'
import { DEFAULT_TRANSFORMATION_CONFIG } from '../../utils/scheduleValidation.ts'
import {
  buildBatchDtrPdfFileName,
  buildPdfLayoutPageSummary,
  chunkDocumentsForPdfLayout,
  createTrackedPdfObjectUrl,
  DTR_PAPER_SIZE_PRESETS,
  DTR_PDF_LAYOUT_PRESETS,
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

type PdfPreviewScope = 'employee_all_months' | 'all_employees_month'

export function DtrPreviewPage() {
  const { state, dispatch } = useAppState()
  const { toast } = useToast()
  const navigate = useNavigate()
  const printRef = useRef<HTMLDivElement>(null)
  const pdfPreviewDialogRef = useRef<HTMLDialogElement>(null)

  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false)
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null)
  const [isPdfPreviewOpen, setIsPdfPreviewOpen] = useState(false)
  const [pdfPreviewScope, setPdfPreviewScope] = useState<PdfPreviewScope>('employee_all_months')
  const [pdfErrorDialog, setPdfErrorDialog] = useState<{ title: string; message: string } | null>(
    null,
  )
  const [warningsDialogOpen, setWarningsDialogOpen] = useState(false)
  const pdfPreviewUrlRef = useRef<string | null>(null)
  const previewRequestSeqRef = useRef(0)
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

  const allEmployeesDtrDocuments = useMemo(
    () =>
      state.employees.map((employee) =>
        buildCscForm48Document({
          employee,
          year: state.dtrPeriod.year,
          month: state.dtrPeriod.month,
          sourceRecords: state.sourceAttendanceRecords,
          transformationConfig: state.transformationConfig,
          scheduleConfig: state.scheduleConfig,
        }),
      ),
    [
      state.employees,
      state.dtrPeriod.year,
      state.dtrPeriod.month,
      state.sourceAttendanceRecords,
      state.transformationConfig,
      state.scheduleConfig,
    ],
  )

  const activePreviewDocuments =
    pdfPreviewScope === 'all_employees_month' && allEmployeesDtrDocuments.length > 0
      ? allEmployeesDtrDocuments
      : allMonthsDtrDocuments

  const activePreviewSummary = useMemo(
    () => buildPdfLayoutPageSummary(activePreviewDocuments, state.pdfLayout, state.paperSize),
    [activePreviewDocuments, state.pdfLayout, state.paperSize],
  )

  const selectedLayoutPreset = DTR_PDF_LAYOUT_PRESETS[state.pdfLayout]
  const selectedPaperPreset = DTR_PAPER_SIZE_PRESETS[state.paperSize]

  const sideBySideMonthPages = useMemo(
    () => chunkDocumentsForPdfLayout(allMonthsDtrDocuments, 'side_by_side'),
    [allMonthsDtrDocuments],
  )

  useEffect(() => {
    pdfPreviewUrlRef.current = pdfPreviewUrl
  }, [pdfPreviewUrl])

  useEffect(() => {
    const dialog = pdfPreviewDialogRef.current
    if (!dialog) return

    if (isPdfPreviewOpen && !dialog.open) {
      dialog.showModal()
    } else if (!isPdfPreviewOpen && dialog.open) {
      dialog.close()
    }
  }, [isPdfPreviewOpen])

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    pageStyle: `@page { size: ${selectedPaperPreset.cssPageSize}; margin: 10mm; }`,
    documentTitle: selectedEmployee
      ? buildDtrPdfFileName(
          selectedEmployee.name,
          state.dtrPeriod.year,
          state.dtrPeriod.month,
        ).replace(/\.pdf$/i, '')
      : 'CSC_Form_48_DTR',
  })

  const closePdfPreview = useCallback(() => {
    setIsPdfPreviewOpen(false)
    if (pdfPreviewUrlRef.current) {
      dispatch({ type: 'REVOKE_OBJECT_URL', payload: pdfPreviewUrlRef.current })
      pdfPreviewUrlRef.current = null
      setPdfPreviewUrl(null)
    }
  }, [dispatch])

  const renderPreviewBlob = useCallback(
    async (
      docs: typeof activePreviewDocuments,
      layout: DtrPdfLayout,
      paperSize: DtrPaperSize,
    ) => {
      if (docs.length === 0) return
      const requestSeq = ++previewRequestSeqRef.current
      setIsGeneratingPdf(true)
      try {
        const blob = await generateCscForm48PdfBlob(docs, layout, paperSize)
        if (requestSeq !== previewRequestSeqRef.current) return
        if (pdfPreviewUrlRef.current) {
          dispatch({ type: 'REVOKE_OBJECT_URL', payload: pdfPreviewUrlRef.current })
        }
        const url = createTrackedPdfObjectUrl(blob, (createdUrl) =>
          dispatch({ type: 'REGISTER_OBJECT_URL', payload: createdUrl }),
        )
        pdfPreviewUrlRef.current = url
        setPdfPreviewUrl(url)
      } catch (error) {
        if (requestSeq !== previewRequestSeqRef.current) return
        const msg = error instanceof Error ? error.message : 'Unable to render PDF preview.'
        toast.error('PDF preview failed', msg)
        setPdfErrorDialog({ title: 'PDF preview failed', message: msg })
      } finally {
        if (requestSeq === previewRequestSeqRef.current) {
          setIsGeneratingPdf(false)
        }
      }
    },
    [dispatch, toast],
  )

  const handleLayoutChange = (nextLayout: DtrPdfLayout) => {
    dispatch({ type: 'SET_PDF_LAYOUT', payload: nextLayout })
    if (isPdfPreviewOpen) {
      void renderPreviewBlob(activePreviewDocuments, nextLayout, state.paperSize)
    }
  }

  const handlePaperSizeChange = (nextPaperSize: DtrPaperSize) => {
    dispatch({ type: 'SET_PAPER_SIZE', payload: nextPaperSize })
    if (isPdfPreviewOpen) {
      void renderPreviewBlob(activePreviewDocuments, state.pdfLayout, nextPaperSize)
    }
  }

  const handlePreviewScopeChange = (nextScope: PdfPreviewScope) => {
    setPdfPreviewScope(nextScope)
    const docs =
      nextScope === 'all_employees_month' ? allEmployeesDtrDocuments : allMonthsDtrDocuments
    if (isPdfPreviewOpen) {
      void renderPreviewBlob(docs, state.pdfLayout, state.paperSize)
    }
  }

  const handleDownloadIndividualPdf = async () => {
    if (!selectedEmployee || allMonthsDtrDocuments.length === 0) return
    setIsGeneratingPdf(true)
    try {
      const blob = await generateCscForm48PdfBlob(
        allMonthsDtrDocuments,
        state.pdfLayout,
        state.paperSize,
      )
      const url = createTrackedPdfObjectUrl(blob, (createdUrl) =>
        dispatch({ type: 'REGISTER_OBJECT_URL', payload: createdUrl }),
      )
      const fileName = buildDtrAllMonthsPdfFileName(selectedEmployee.name)
      triggerBlobDownload(url, fileName)
      const pageSummary = buildPdfLayoutPageSummary(
        allMonthsDtrDocuments,
        state.pdfLayout,
        state.paperSize,
      )
      toast.success(
        'PDF downloaded',
        `Saved ${fileName} (${allMonthsDtrDocuments.length} month(s), ${pageSummary.pageCount} page(s) • ${selectedPaperPreset.shortLabel} ${selectedLayoutPreset.shortLabel}).`,
      )
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to generate PDF document.'
      toast.error('PDF export failed', msg)
      setPdfErrorDialog({ title: 'PDF export failed', message: msg })
    } finally {
      setIsGeneratingPdf(false)
    }
  }

  const handlePreviewPdf = (scope: PdfPreviewScope = 'employee_all_months') => {
    const docs = scope === 'all_employees_month' ? allEmployeesDtrDocuments : allMonthsDtrDocuments
    if (docs.length === 0) return
    setPdfPreviewScope(scope)
    setIsPdfPreviewOpen(true)
    void renderPreviewBlob(docs, state.pdfLayout, state.paperSize)
  }

  const handleBatchExportPdf = async () => {
    if (allEmployeesDtrDocuments.length === 0) return
    setIsGeneratingPdf(true)
    try {
      const blob = await generateCscForm48PdfBlob(
        allEmployeesDtrDocuments,
        state.pdfLayout,
        state.paperSize,
      )
      const url = createTrackedPdfObjectUrl(blob, (createdUrl) =>
        dispatch({ type: 'REGISTER_OBJECT_URL', payload: createdUrl }),
      )
      const fileName = buildBatchDtrPdfFileName(state.dtrPeriod.year, state.dtrPeriod.month)
      triggerBlobDownload(url, fileName)
      const pageSummary = buildPdfLayoutPageSummary(
        allEmployeesDtrDocuments,
        state.pdfLayout,
        state.paperSize,
      )
      toast.success(
        'Batch PDF downloaded',
        `Exported ${allEmployeesDtrDocuments.length} employee DTR(s) across ${pageSummary.pageCount} page(s) (${selectedPaperPreset.shortLabel} ${selectedLayoutPreset.shortLabel}) to ${fileName}.`,
      )
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to generate batch PDF.'
      toast.error('Batch PDF export failed', msg)
      setPdfErrorDialog({ title: 'Batch PDF export failed', message: msg })
    } finally {
      setIsGeneratingPdf(false)
    }
  }

  if (state.employees.length === 0 || !selectedEmployee || !dtrDocument) {
    return (
      <PageLayout>
        <PageHeader
          title="DTR Preview"
          description="Preview the official Philippine Civil Service Commission (CSC) Form No. 48 document before printing or exporting to PDF."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Link to="/custom-dtr">
                <Button variant="primary">
                  <CalendarPlus className="h-4 w-4" aria-hidden={true} />
                  Create Custom DTR
                </Button>
              </Link>
              <Link to="/employees">
                <Button variant="outline">Select Employee</Button>
              </Link>
            </div>
          }
        />

        <EmptyState
          icon={FileText}
          badge={<Badge variant="neutral">No Document Selected</Badge>}
          title="No employee DTR ready for preview"
          description="Import attendance records and select an employee, or create a custom DTR record manually without an Excel file."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Link to="/upload">
                <Button variant="primary">
                  <Upload className="h-4 w-4" aria-hidden={true} />
                  Start by Uploading Excel
                </Button>
              </Link>
              <Link to="/custom-dtr">
                <Button variant="outline">
                  <CalendarPlus className="h-4 w-4" aria-hidden={true} />
                  Create Custom DTR
                </Button>
              </Link>
            </div>
          }
        />
      </PageLayout>
    )
  }

  return (
    <PageLayout>
      <div className="no-print space-y-6">
        {/* Section A: Page Header and Grouped Actions */}
        <PageHeader
          title="DTR Preview"
          description="Preview, print, and export official Philippine Civil Service Commission (CSC) Form No. 48 Daily Time Records."
          actions={
            <>
              <Link to="/custom-dtr">
                <Button variant="outline" size="sm">
                  <CalendarPlus className="h-3.5 w-3.5" aria-hidden={true} />
                  Create Custom DTR
                </Button>
              </Link>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handlePreviewPdf('employee_all_months')}
                disabled={isGeneratingPdf && !isPdfPreviewOpen}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden={true} />
                Preview PDF
              </Button>
              {state.employees.length > 1 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePreviewPdf('all_employees_month')}
                  disabled={isGeneratingPdf && !isPdfPreviewOpen}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden={true} />
                  Preview All ({state.employees.length})
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => handlePrint()}
                disabled={isGeneratingPdf}
              >
                <Printer className="h-3.5 w-3.5" aria-hidden={true} />
                Print DTR
              </Button>
              <span className="hidden h-5 w-px bg-slate-200 sm:inline-block" aria-hidden={true} />
              <Button
                variant="primary"
                size="sm"
                onClick={() => void handleDownloadIndividualPdf()}
                disabled={isGeneratingPdf}
              >
                <Download className="h-3.5 w-3.5" aria-hidden={true} />
                {isGeneratingPdf ? 'Generating...' : 'Download All Records'}
              </Button>
              {state.employees.length > 1 && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleBatchExportPdf()}
                  disabled={isGeneratingPdf}
                >
                  <Users className="h-3.5 w-3.5" aria-hidden={true} />
                  Export All ({state.employees.length})
                </Button>
              )}
            </>
          }
        />

        {/* Section B: Document Controls */}
        <FilterPanel
          title="Document Controls"
          description="Configure the employee, covered month, DTR display format, and PDF arrangement."
        >
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <label className="block text-xs">
                <span className="mb-1.5 block font-medium text-slate-700">Employee</span>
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
                  className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {state.employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.code})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="mb-1.5 block font-medium text-slate-700">Month &amp; Year</span>
                <select
                  value={selectedMonthKey}
                  onChange={(e) => {
                    closePdfPreview()
                    const [y, m] = e.target.value.split('-').map(Number)
                    if (y && m) {
                      dispatch({ type: 'SET_DTR_PERIOD', payload: { year: y, month: m } })
                    }
                  }}
                  className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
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

              <label className="block text-xs">
                <span className="mb-1.5 inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <span>DTR Format</span>
                  <InfoTooltip
                    label="About DTR Format"
                    content="Simple maps Time In to AM Arrival and Time Out to PM Departure. Full Day populates AM & PM shifts."
                  />
                </span>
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
                  className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {Object.entries(DTR_FORMAT_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="mb-1.5 inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <span>PDF Layout</span>
                  <InfoTooltip
                    label="About PDF Layout"
                    content="Single (1 × 1) prints one Form 48 per page. Side-by-Side (1 × 2) arranges two monthly/employee DTRs per page."
                  />
                </span>
                <select
                  aria-label="PDF Layout"
                  value={state.pdfLayout}
                  onChange={(e) => handleLayoutChange(e.target.value as DtrPdfLayout)}
                  className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {Object.values(DTR_PDF_LAYOUT_PRESETS).map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="mb-1.5 inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <span>Paper Size</span>
                  <InfoTooltip
                    label="About Paper Size"
                    content="Sets page dimensions for both browser printing and downloaded PDFs (A4, Short 8.5×11, or Long 8.5×13)."
                  />
                </span>
                <select
                  aria-label="Paper Size"
                  value={state.paperSize}
                  onChange={(e) => handlePaperSizeChange(e.target.value as DtrPaperSize)}
                  className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {Object.values(DTR_PAPER_SIZE_PRESETS).map((paper) => (
                    <option key={paper.id} value={paper.id}>
                      {paper.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-col gap-3 border-t border-slate-200 pt-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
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
                  <span className="inline-flex items-center gap-1.5">
                    <span>
                      {hasLunchBreak
                        ? `Include lunch break (${state.transformationConfig.lunchStart}–${state.transformationConfig.lunchEnd})`
                        : 'No lunch break'}
                    </span>
                    <InfoTooltip
                      label="About Lunch Break Setting"
                      content="Uncheck to disable lunch deduction so total worked hours and undertime count the entire shift duration."
                    />
                  </span>
                </label>

                <span className="text-[11px] text-slate-500">
                  {selectedPaperPreset.label} • {selectedLayoutPreset.description}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link to="/attendance" className="inline-flex">
                  <Button variant="outline" size="sm">
                    <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden={true} />
                    Edit Records
                  </Button>
                </Link>
                <Link to="/settings" className="inline-flex">
                  <Button variant="outline" size="sm">
                    <Settings className="h-3.5 w-3.5" aria-hidden={true} />
                    Schedule
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </FilterPanel>

        {/* Section C: Attendance Statistics */}
        <section aria-label="DTR attendance statistics" className="space-y-3">
          <SectionHeader
            title="Attendance Summary"
            description={`${selectedEmployee.name} • ${dtrDocument.monthLabel}`}
            actions={
              dtrDocument.warnings.length > 0 ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setWarningsDialogOpen(true)}
                >
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-hidden={true} />
                  Review Flagged Rows ({dtrDocument.unresolvedDaysCount})
                </Button>
              ) : null
            }
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <StatCard
              label="Logged Days"
              value={dtrDocument.loggedDaysCount}
              icon={FileText}
            />
            <StatCard
              label="Ready for Form 48"
              value={dtrDocument.completeDaysCount}
              tone="success"
              icon={CheckCircle2}
            />
            <StatCard
              label="Needs Review"
              value={dtrDocument.unresolvedDaysCount}
              tone={dtrDocument.unresolvedDaysCount > 0 ? 'warning' : 'default'}
              icon={AlertTriangle}
            />
            <StatCard
              label="Total Worked Hours"
              value={`${dtrDocument.totalWorkedHours.toFixed(2)} hrs`}
              icon={Clock}
            />
            <StatCard
              label="Total Undertime"
              value={`${dtrDocument.totalUndertimeHours}h ${dtrDocument.totalUndertimeMinutes}m`}
              icon={Timer}
            />
          </div>
        </section>

        <AlertDialog
          open={warningsDialogOpen}
          variant="warning"
          title="Attendance rows need review"
          description="Some logged entries for this period are incomplete or flagged and may affect CSC Form No. 48 totals."
          details={dtrDocument.warnings}
          actionLabel="Open Attendance Records"
          onAction={() => {
            setWarningsDialogOpen(false)
            navigate('/attendance')
          }}
          onClose={() => setWarningsDialogOpen(false)}
        />

        <AlertDialog
          open={pdfErrorDialog !== null}
          variant="error"
          title={pdfErrorDialog?.title ?? 'PDF generation failed'}
          description={pdfErrorDialog?.message ?? 'An unexpected error occurred while creating the PDF.'}
          closeLabel="Close"
          onClose={() => setPdfErrorDialog(null)}
        />

        <dialog
          ref={pdfPreviewDialogRef}
          aria-label="All employee attendance records PDF preview"
          {...({ closedby: 'any' } as Record<string, string>)}
          onClose={closePdfPreview}
          className="no-print m-auto h-[min(90vh,900px)] max-h-[90vh] w-[min(64rem,calc(100vw-2rem))] max-w-none rounded border border-slate-200 bg-white p-0 text-slate-900 shadow-xl"
        >
          <div className="flex h-full flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  CSC Form No. 48 PDF Preview
                </h2>
                <p className="text-xs text-slate-600">
                  {pdfPreviewScope === 'all_employees_month'
                    ? `All Employees (${allEmployeesDtrDocuments.length}) — ${dtrDocument.monthLabel}`
                    : `${selectedEmployee?.name} — ${allMonthsDtrDocuments.length} month(s)`}{' '}
                  · {activePreviewSummary.pageCount}{' '}
                  {activePreviewSummary.pageCount === 1 ? 'page' : 'pages'} (
                  {selectedPaperPreset.shortLabel} · {selectedLayoutPreset.shortLabel})
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {state.employees.length > 1 && (
                  <select
                    aria-label="Preview document scope"
                    value={pdfPreviewScope}
                    onChange={(e) =>
                      handlePreviewScopeChange(e.target.value as PdfPreviewScope)
                    }
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="employee_all_months">
                      {selectedEmployee.name} (All Months)
                    </option>
                    <option value="all_employees_month">
                      All Employees ({dtrDocument.monthLabel})
                    </option>
                  </select>
                )}
                <select
                  aria-label="Preview PDF layout"
                  value={state.pdfLayout}
                  onChange={(e) => handleLayoutChange(e.target.value as DtrPdfLayout)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  {Object.values(DTR_PDF_LAYOUT_PRESETS).map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Preview paper size"
                  value={state.paperSize}
                  onChange={(e) => handlePaperSizeChange(e.target.value as DtrPaperSize)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  {Object.values(DTR_PAPER_SIZE_PRESETS).map((paper) => (
                    <option key={paper.id} value={paper.id}>
                      {paper.label}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={isGeneratingPdf || !pdfPreviewUrl}
                  onClick={() => {
                    if (!pdfPreviewUrl) return
                    const fileName =
                      pdfPreviewScope === 'all_employees_month'
                        ? buildBatchDtrPdfFileName(state.dtrPeriod.year, state.dtrPeriod.month)
                        : buildDtrAllMonthsPdfFileName(selectedEmployee.name)
                    triggerBlobDownload(pdfPreviewUrl, fileName)
                  }}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden={true} />
                  Download PDF
                </Button>
                <button
                  type="button"
                  onClick={closePdfPreview}
                  autoFocus
                  aria-label="Close PDF preview"
                  className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden={true} />
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 bg-slate-100 p-3">
              {isGeneratingPdf && !pdfPreviewUrl ? (
                <div className="flex h-full items-center justify-center text-sm text-slate-600">
                  Generating {selectedLayoutPreset.shortLabel} PDF preview…
                </div>
              ) : pdfPreviewUrl ? (
                <iframe
                  key={pdfPreviewUrl}
                  title="CSC Form No. 48 PDF Preview"
                  src={pdfPreviewUrl}
                  className="h-full w-full rounded border border-slate-200 bg-white"
                />
              ) : null}
            </div>
          </div>
        </dialog>
      </div>

      {/* Section D: Printable HTML CSC Form No. 48 Sheet(s) */}
      <section aria-label="Printable DTR document preview" className="space-y-3">
        <div className="no-print">
          <SectionHeader
            title="Printable Document Preview"
            description={
              state.pdfLayout === 'side_by_side'
                ? `${sideBySideMonthPages.length} ${selectedPaperPreset.shortLabel} portrait page(s) arranged in 1 × 2 side-by-side pairs.`
                : `Single ${selectedPaperPreset.shortLabel} portrait sheet for ${selectedEmployee.name} (${dtrDocument.monthLabel}).`
            }
            actions={
              <Badge variant="neutral">
                {selectedPaperPreset.shortLabel} • {selectedLayoutPreset.shortLabel}
              </Badge>
            }
          />
        </div>

        <div className="overflow-x-auto rounded border border-slate-200 bg-slate-100/70 p-4 sm:p-6 print:overflow-visible print:border-0 print:bg-transparent print:p-0">
          {state.pdfLayout === 'side_by_side' ? (
            <div ref={printRef} className="space-y-6 print:space-y-0">
              {sideBySideMonthPages.map((pair, pageIndex) => (
                <div
                  key={`sheet-pair-${pageIndex}-${pair.map((d) => `${d.year}-${d.month}`).join('-')}`}
                  className="csc-form-48-sheet mx-auto w-full max-w-[820px] rounded-sm border border-slate-300 bg-white p-4 shadow-sm print:w-full print:max-w-none print:rounded-none print:border-0 print:px-0.5 print:py-0 print:shadow-none"
                >
                  <div className="mb-2 flex items-center justify-between border-b border-slate-200 pb-1 text-[11px] text-slate-500 print:hidden">
                    <span>
                      Page {pageIndex + 1} of {sideBySideMonthPages.length} (
                      {selectedPaperPreset.shortLabel} Portrait · 1 × 2)
                    </span>
                    <span>
                      {pair.map((d) => d.monthLabel).join('  |  ')}
                      {pair.length === 1 ? '  |  Blank' : ''}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 print:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] print:gap-3">
                    <div className="min-w-0">
                      <CscForm48Sheet document={pair[0]} variant="side_by_side" />
                    </div>
                    <div className="min-w-0">
                      {pair[1] ? (
                        <CscForm48Sheet document={pair[1]} variant="side_by_side" />
                      ) : (
                        <div className="hidden h-full min-h-[200px] rounded border border-dashed border-slate-200 bg-slate-50/50 md:flex md:items-center md:justify-center md:text-xs md:text-slate-400 print:hidden">
                          Unused right-hand slot (blank on print/PDF)
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <CscForm48Sheet ref={printRef} document={dtrDocument} />
          )}
        </div>
      </section>
    </PageLayout>
  )
}
