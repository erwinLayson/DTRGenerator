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
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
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
import type { DtrPaperSize, DtrPdfLayout } from '../../types/index.ts'
import {
  extractAvailableMonths,
  formatMonthLabel,
  hasConfiguredLunch,
} from '../attendance/attendanceProcessing.ts'
import {
  buildBatchDtrPdfFileName,
  buildPdfLayoutPageSummary,
  chunkDocumentsForPdfLayout,
  DTR_PAPER_SIZE_PRESETS,
  DTR_PDF_LAYOUT_PRESETS,
  DtrOutputPanel,
  triggerBlobDownload,
  useDtrPdfOutput,
} from '../export/index.ts'
import { DtrFormatControls } from './DtrFormatControls.tsx'
import {
  buildCscForm48Document,
  buildDtrAllMonthsPdfFileName,
  buildDtrPdfFileName,
} from './cscForm48.ts'

type PdfPreviewScope = 'employee_all_months' | 'all_employees_month'

export interface DtrPreviewPageProps {
  embedded?: boolean
  onSwitchToCustom?: () => void
}

export function DtrPreviewPage({
  embedded = false,
  onSwitchToCustom,
}: DtrPreviewPageProps = {}) {
  const { state, dispatch } = useAppState()
  const navigate = useNavigate()

  const [pdfPreviewScope, setPdfPreviewScope] = useState<PdfPreviewScope>('employee_all_months')
  const [warningsDialogOpen, setWarningsDialogOpen] = useState(false)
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

  const selectedLayoutPreset = DTR_PDF_LAYOUT_PRESETS[state.pdfLayout]
  const selectedPaperPreset = DTR_PAPER_SIZE_PRESETS[state.paperSize]

  const sideBySideMonthPages = useMemo(
    () => chunkDocumentsForPdfLayout(allMonthsDtrDocuments, 'side_by_side'),
    [allMonthsDtrDocuments],
  )

  const pdfOutput = useDtrPdfOutput({
    previewDocuments: activePreviewDocuments,
    printDocumentTitle: selectedEmployee
      ? buildDtrPdfFileName(
          selectedEmployee.name,
          state.dtrPeriod.year,
          state.dtrPeriod.month,
        ).replace(/\.pdf$/i, '')
      : 'CSC_Form_48_DTR',
  })

  const {
    isGeneratingPdf,
    isPdfPreviewOpen,
    pdfPreviewUrl,
    closePdfPreview,
    setPdfLayout,
    setPaperSize,
    renderPreviewBlob,
    openPdfPreview,
    downloadPdf,
    handlePrint,
  } = pdfOutput

  const activePreviewSummary = useMemo(
    () => buildPdfLayoutPageSummary(activePreviewDocuments, state.pdfLayout, state.paperSize),
    [activePreviewDocuments, state.pdfLayout, state.paperSize],
  )

  const handlePreviewScopeChange = (nextScope: PdfPreviewScope) => {
    setPdfPreviewScope(nextScope)
    const docs =
      nextScope === 'all_employees_month' ? allEmployeesDtrDocuments : allMonthsDtrDocuments
    if (isPdfPreviewOpen) {
      void renderPreviewBlob(docs, state.pdfLayout, state.paperSize)
    }
  }

  const handleDownloadIndividualPdf = () => {
    if (!selectedEmployee || allMonthsDtrDocuments.length === 0) return
    const fileName = buildDtrAllMonthsPdfFileName(selectedEmployee.name)
    const pageSummary = buildPdfLayoutPageSummary(
      allMonthsDtrDocuments,
      state.pdfLayout,
      state.paperSize,
    )
    void downloadPdf({
      documents: allMonthsDtrDocuments,
      fileName,
      toastTitle: 'PDF downloaded',
      toastDescription: `Saved ${fileName} (${allMonthsDtrDocuments.length} month(s), ${pageSummary.pageCount} page(s) • ${selectedPaperPreset.shortLabel} ${selectedLayoutPreset.shortLabel}).`,
    })
  }

  const handlePreviewPdf = (scope: PdfPreviewScope = 'employee_all_months') => {
    const docs = scope === 'all_employees_month' ? allEmployeesDtrDocuments : allMonthsDtrDocuments
    if (docs.length === 0) return
    setPdfPreviewScope(scope)
    openPdfPreview(docs)
  }

  const handleBatchExportPdf = () => {
    if (allEmployeesDtrDocuments.length === 0) return
    const fileName = buildBatchDtrPdfFileName(state.dtrPeriod.year, state.dtrPeriod.month)
    const pageSummary = buildPdfLayoutPageSummary(
      allEmployeesDtrDocuments,
      state.pdfLayout,
      state.paperSize,
    )
    void downloadPdf({
      documents: allEmployeesDtrDocuments,
      fileName,
      toastTitle: 'Batch PDF downloaded',
      toastDescription: `Exported ${allEmployeesDtrDocuments.length} employee DTR(s) across ${pageSummary.pageCount} page(s) (${selectedPaperPreset.shortLabel} ${selectedLayoutPreset.shortLabel}) to ${fileName}.`,
    })
  }

  if (state.employees.length === 0 || !selectedEmployee || !dtrDocument) {
    const emptyContent = (
      <EmptyState
        icon={FileText}
        badge={<Badge variant="neutral">No Document Selected</Badge>}
        title="No employee DTR ready for preview"
        description="Import attendance records and select an employee, or create a custom DTR record manually without an Excel file."
        action={
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Link to="/import?upload=1">
              <Button variant="primary">
                <Upload className="h-4 w-4" aria-hidden={true} />
                Start by Importing Excel
              </Button>
            </Link>
            {onSwitchToCustom ? (
              <Button variant="outline" onClick={onSwitchToCustom}>
                <CalendarPlus className="h-4 w-4" aria-hidden={true} />
                Create Custom DTR
              </Button>
            ) : (
              <Link to="/dtr?mode=custom">
                <Button variant="outline">
                  <CalendarPlus className="h-4 w-4" aria-hidden={true} />
                  Create Custom DTR
                </Button>
              </Link>
            )}
          </div>
        }
      />
    )

    if (embedded) return emptyContent

    return (
      <PageLayout>
        <PageHeader
          title="DTR Preview"
          description="Preview the official Philippine Civil Service Commission (CSC) Form No. 48 document before printing or exporting to PDF."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Link to="/dtr?mode=custom">
                <Button variant="primary">
                  <CalendarPlus className="h-4 w-4" aria-hidden={true} />
                  Create Custom DTR
                </Button>
              </Link>
              <Link to="/attendance">
                <Button variant="outline">Select Employee</Button>
              </Link>
            </div>
          }
        />
        {emptyContent}
      </PageLayout>
    )
  }

  const headerActions = (
    <>
      {!embedded ? (
        <Link to="/dtr?mode=custom">
          <Button variant="outline" size="sm">
            <CalendarPlus className="h-3.5 w-3.5" aria-hidden={true} />
            Create Custom DTR
          </Button>
        </Link>
      ) : null}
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
  )

  const content = (
    <>
      <div className="no-print space-y-6">
        {/* Section A: Page Header or Embedded Action Bar */}
        {embedded ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-4 py-3">
            <div className="text-xs text-slate-600">
              Previewing imported logs for{' '}
              <strong className="font-semibold text-slate-900">{selectedEmployee.name}</strong> (
              {dtrDocument.monthLabel})
            </div>
            <div className="flex flex-wrap items-center gap-2">{headerActions}</div>
          </div>
        ) : (
          <PageHeader
            title="DTR Preview"
            description="Preview, print, and export official Philippine Civil Service Commission (CSC) Form No. 48 Daily Time Records."
            actions={headerActions}
          />
        )}

        {/* Section B: Document Controls */}
        <FilterPanel
          title="Document Controls"
          description="Configure the employee, covered month, DTR display format, and PDF arrangement."
        >
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
                  <span>PDF Layout</span>
                  <InfoTooltip
                    label="About PDF Layout"
                    content="Single (1 × 1) prints one Form 48 per page. Side-by-Side (1 × 2) arranges two monthly/employee DTRs per page."
                  />
                </span>
                <select
                  aria-label="PDF Layout"
                  value={state.pdfLayout}
                  onChange={(e) => setPdfLayout(e.target.value as DtrPdfLayout)}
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
                  onChange={(e) => setPaperSize(e.target.value as DtrPaperSize)}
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

            <div className="flex flex-col gap-3 border-t border-slate-200 pt-3 lg:flex-row lg:items-end lg:justify-between">
              <div className="flex-1">
                <DtrFormatControls
                  mode={state.transformationConfig.mode}
                  lunchBreakEnabled={hasLunchBreak}
                  lunchStart={state.transformationConfig.lunchStart}
                  lunchEnd={state.transformationConfig.lunchEnd}
                  onChange={(patch) => {
                    closePdfPreview()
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
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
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
      </div>

      {/* Section D: Shared PDF Modal & Printable CSC Form No. 48 Sheet(s) */}
      <DtrOutputPanel
        controller={pdfOutput}
        singleViewDocuments={[dtrDocument]}
        sideBySideDocuments={allMonthsDtrDocuments}
        previewDialogAriaLabel="All employee attendance records PDF preview"
        previewModalSubtitle={`${
          pdfPreviewScope === 'all_employees_month'
            ? `All Employees (${allEmployeesDtrDocuments.length}) — ${dtrDocument.monthLabel}`
            : `${selectedEmployee.name} — ${allMonthsDtrDocuments.length} month(s)`
        } · ${activePreviewSummary.pageCount} ${
          activePreviewSummary.pageCount === 1 ? 'page' : 'pages'
        } (${selectedPaperPreset.shortLabel} · ${selectedLayoutPreset.shortLabel})`}
        previewModalExtraControls={
          state.employees.length > 1 ? (
            <select
              aria-label="Preview document scope"
              value={pdfPreviewScope}
              onChange={(e) => handlePreviewScopeChange(e.target.value as PdfPreviewScope)}
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="employee_all_months">{selectedEmployee.name} (All Months)</option>
              <option value="all_employees_month">All Employees ({dtrDocument.monthLabel})</option>
            </select>
          ) : null
        }
        sectionTitle="Printable Document Preview"
        sectionDescription={
          state.pdfLayout === 'side_by_side'
            ? `${sideBySideMonthPages.length} ${selectedPaperPreset.shortLabel} portrait page(s) arranged in 1 × 2 side-by-side pairs.`
            : `Single ${selectedPaperPreset.shortLabel} portrait sheet for ${selectedEmployee.name} (${dtrDocument.monthLabel}).`
        }
        onDownloadCurrent={() => void handleDownloadIndividualPdf()}
        onDownloadFromPreviewModal={() => {
          if (!pdfPreviewUrl) return
          const fileName =
            pdfPreviewScope === 'all_employees_month'
              ? buildBatchDtrPdfFileName(state.dtrPeriod.year, state.dtrPeriod.month)
              : buildDtrAllMonthsPdfFileName(selectedEmployee.name)
          triggerBlobDownload(pdfPreviewUrl, fileName)
        }}
      />
    </>
  )

  return embedded ? <div className="space-y-6">{content}</div> : <PageLayout>{content}</PageLayout>
}
