import {
  AlertTriangle,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Download,
  Eraser,
  Eye,
  FileText,
  Info,
  PencilLine,
  Plus,
  Printer,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  AlertDialog,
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
  InfoTooltip,
  PageHeader,
  PageLayout,
  SectionHeader,
  StatCard,
  StatusBadge,
  Tooltip,
} from '../../components/ui/index.ts'
import { useAppState } from '../../hooks/useAppState.ts'
import { useToast } from '../../hooks/useToast.ts'
import type {
  CustomDtrAutoSchedule,
  CustomDtrGenerationMode,
  CustomDtrRecord,
  DtrDisplayFormat,
} from '../../types/index.ts'
import { DEFAULT_TRANSFORMATION_CONFIG } from '../../utils/scheduleValidation.ts'
import { DtrFormatControls } from '../dtr/DtrFormatControls.tsx'
import {
  buildDtrAllMonthsPdfFileName,
  buildDtrPdfFileName,
} from '../dtr/cscForm48.ts'
import {
  buildPdfLayoutPageSummary,
  DTR_PAPER_SIZE_PRESETS,
  DTR_PDF_LAYOUT_PRESETS,
  DtrOutputPanel,
  triggerBlobDownload,
  useDtrPdfOutput,
} from '../export/index.ts'
import {
  applyAutomaticAttendance,
  buildCustomDtrDocuments,
  clampDateToMonth,
  computeCustomDtrSummary,
  countManuallyEditedRows,
  CUSTOM_WEEKDAY_OPTIONS,
  DEFAULT_CUSTOM_AUTO_SCHEDULE,
  DEFAULT_CUSTOM_TIME_RANDOMIZATION,
  extractMonthsInRange,
  generateCustomDtrRows,
  getRowStatusLabel,
  validateCustomAutoSchedule,
  validateCustomDateRange,
} from './customDtrProcessing.ts'

const MONTH_OPTIONS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
]

function getDefaultDateRange(): { startDate: string; endDate: string } {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const lastDay = new Date(y, now.getMonth() + 1, 0).getDate()
  return {
    startDate: `${y}-${m}-01`,
    endDate: `${y}-${m}-${String(lastDay).padStart(2, '0')}`,
  }
}

export interface CustomDtrPageProps {
  embedded?: boolean
}

export function CustomDtrPage({ embedded = false }: CustomDtrPageProps = {}) {
  const { state, dispatch } = useAppState()
  const { toast } = useToast()

  const activeRecord = useMemo(
    () =>
      state.customDtrRecords.find((r) => r.id === state.activeCustomDtrId) ??
      state.customDtrRecords[0] ??
      null,
    [state.customDtrRecords, state.activeCustomDtrId],
  )

  const initialDates = useMemo(() => getDefaultDateRange(), [])

  const [employeeName, setEmployeeName] = useState(activeRecord?.employeeName ?? '')
  const [position, setPosition] = useState(activeRecord?.position ?? '')
  const [department, setDepartment] = useState(activeRecord?.department ?? '')
  const [employeeCode, setEmployeeCode] = useState(activeRecord?.employeeCode ?? '')
  const [linkedEmployeeId, setLinkedEmployeeId] = useState<string | undefined>(
    activeRecord?.linkedEmployeeId,
  )
  const [startDate, setStartDate] = useState(activeRecord?.startDate ?? initialDates.startDate)
  const [endDate, setEndDate] = useState(activeRecord?.endDate ?? initialDates.endDate)
  const [startMonth, setStartMonth] = useState(
    Number((activeRecord?.startDate ?? initialDates.startDate).slice(5, 7)),
  )
  const [startYear, setStartYear] = useState(
    Number((activeRecord?.startDate ?? initialDates.startDate).slice(0, 4)),
  )
  const [endMonth, setEndMonth] = useState(
    Number((activeRecord?.endDate ?? initialDates.endDate).slice(5, 7)),
  )
  const [endYear, setEndYear] = useState(
    Number((activeRecord?.endDate ?? initialDates.endDate).slice(0, 4)),
  )
  const [generationMode, setGenerationMode] = useState<CustomDtrGenerationMode>(
    activeRecord?.generationMode ?? 'manual',
  )
  const [autoSchedule, setAutoSchedule] = useState<CustomDtrAutoSchedule>(
    activeRecord?.autoSchedule ?? DEFAULT_CUSTOM_AUTO_SCHEDULE,
  )
  const [holidayInput, setHolidayInput] = useState(
    activeRecord?.startDate ?? initialDates.startDate,
  )
  const [pendingOverwriteCount, setPendingOverwriteCount] = useState<number | null>(null)
  const [pendingClearConfirm, setPendingClearConfirm] = useState(false)
  const [pendingDeleteDialogOpen, setPendingDeleteDialogOpen] = useState(false)
  const [submittedValidation, setSubmittedValidation] = useState(false)
  const [validationAlertErrors, setValidationAlertErrors] = useState<string[]>([])

  const [format, setFormat] = useState<DtrDisplayFormat>(
    activeRecord?.format ?? state.transformationConfig.mode,
  )
  const [lunchBreakEnabled, setLunchBreakEnabled] = useState(
    activeRecord?.lunchBreakEnabled ??
      Boolean(state.transformationConfig.lunchStart && state.transformationConfig.lunchEnd),
  )
  const [lunchStart, setLunchStart] = useState(
    activeRecord?.lunchStart || DEFAULT_TRANSFORMATION_CONFIG.lunchStart,
  )
  const [lunchEnd, setLunchEnd] = useState(
    activeRecord?.lunchEnd || DEFAULT_TRANSFORMATION_CONFIG.lunchEnd,
  )

  const [monthFilter, setMonthFilter] = useState<string>('ALL')
  const [onlyLoggedOrFlagged, setOnlyLoggedOrFlagged] = useState(false)

  const randomization = autoSchedule.randomization ?? DEFAULT_CUSTOM_TIME_RANDOMIZATION

  const rangeValidation = useMemo(
    () =>
      validateCustomDateRange({
        employeeName,
        startDate,
        endDate,
        startMonth,
        startYear,
        endMonth,
        endYear,
      }),
    [employeeName, startDate, endDate, startMonth, startYear, endMonth, endYear],
  )

  const autoScheduleValidation = useMemo(
    () =>
      validateCustomAutoSchedule(
        format,
        autoSchedule,
        lunchBreakEnabled,
        lunchStart,
        lunchEnd,
        autoSchedule.randomization,
      ),
    [format, autoSchedule, lunchBreakEnabled, lunchStart, lunchEnd],
  )

  const syncStartDatePicker = (nextDate: string) => {
    setStartDate(nextDate)
    if (/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
      setStartYear(Number(nextDate.slice(0, 4)))
      setStartMonth(Number(nextDate.slice(5, 7)))
      if (holidayInput < nextDate || holidayInput > endDate) {
        setHolidayInput(nextDate)
      }
    }
    setValidationAlertErrors([])
    setPendingOverwriteCount(null)
  }

  const syncEndDatePicker = (nextDate: string) => {
    setEndDate(nextDate)
    if (/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
      setEndYear(Number(nextDate.slice(0, 4)))
      setEndMonth(Number(nextDate.slice(5, 7)))
    }
    setValidationAlertErrors([])
    setPendingOverwriteCount(null)
  }

  const syncStartMonthOrYear = (nextYear: number, nextMonth: number) => {
    setStartYear(nextYear)
    setStartMonth(nextMonth)
    if (Number.isInteger(nextYear) && nextYear >= 1900 && nextYear <= 2199) {
      const currentDay = Number(startDate.slice(8, 10)) || 1
      setStartDate(clampDateToMonth(nextYear, nextMonth, currentDay))
    }
    setValidationAlertErrors([])
  }

  const syncEndMonthOrYear = (nextYear: number, nextMonth: number) => {
    setEndYear(nextYear)
    setEndMonth(nextMonth)
    if (Number.isInteger(nextYear) && nextYear >= 1900 && nextYear <= 2199) {
      const currentDay = Number(endDate.slice(8, 10)) || 1
      setEndDate(clampDateToMonth(nextYear, nextMonth, currentDay))
    }
    setValidationAlertErrors([])
  }

  const updateAutoScheduleState = (patch: Partial<CustomDtrAutoSchedule>) => {
    const nextSchedule = { ...autoSchedule, ...patch }
    setAutoSchedule(nextSchedule)
    setValidationAlertErrors([])
    setPendingOverwriteCount(null)
    if (activeRecord) {
      dispatch({
        type: 'UPDATE_CUSTOM_DTR_OPTIONS',
        payload: {
          recordId: activeRecord.id,
          updates: { autoSchedule: nextSchedule },
        },
      })
    }
  }

  const loadDraftIntoForm = (rec: CustomDtrRecord) => {
    setEmployeeName(rec.employeeName)
    setPosition(rec.position ?? '')
    setDepartment(rec.department ?? '')
    setEmployeeCode(rec.employeeCode ?? '')
    setLinkedEmployeeId(rec.linkedEmployeeId)
    setStartDate(rec.startDate)
    setEndDate(rec.endDate)
    setStartYear(Number(rec.startDate.slice(0, 4)))
    setStartMonth(Number(rec.startDate.slice(5, 7)))
    setEndYear(Number(rec.endDate.slice(0, 4)))
    setEndMonth(Number(rec.endDate.slice(5, 7)))
    setGenerationMode(rec.generationMode ?? 'manual')
    setAutoSchedule(rec.autoSchedule ?? DEFAULT_CUSTOM_AUTO_SCHEDULE)
    setHolidayInput(rec.startDate)
    setFormat(rec.format)
    setLunchBreakEnabled(rec.lunchBreakEnabled)
    setLunchStart(rec.lunchStart || DEFAULT_TRANSFORMATION_CONFIG.lunchStart)
    setLunchEnd(rec.lunchEnd || DEFAULT_TRANSFORMATION_CONFIG.lunchEnd)
    setMonthFilter('ALL')
    setSubmittedValidation(false)
    setValidationAlertErrors([])
    setPendingOverwriteCount(null)
    setPendingClearConfirm(false)
  }

  const handleGenerateManualRows = () => {
    setSubmittedValidation(true)
    if (!rangeValidation.valid) {
      setValidationAlertErrors(rangeValidation.errors)
      return
    }

    setValidationAlertErrors([])
    setPendingOverwriteCount(null)
    setPendingClearConfirm(false)
    const now = Date.now()
    const rows = generateCustomDtrRows(
      startDate,
      endDate,
      activeRecord ? activeRecord.rows : [],
      {
        format,
        lunchBreakEnabled,
        lunchStart,
        lunchEnd,
      },
    )

    const record: CustomDtrRecord = {
      id: activeRecord?.id ?? `custom-dtr-${now}`,
      linkedEmployeeId,
      employeeName: employeeName.trim(),
      employeeCode: employeeCode.trim() || undefined,
      position: position.trim() || undefined,
      department: department.trim() || undefined,
      startDate,
      endDate,
      generationMode: 'manual',
      autoSchedule,
      format,
      lunchBreakEnabled,
      lunchStart,
      lunchEnd,
      rows,
      createdAt: activeRecord?.createdAt ?? now,
      updatedAt: now,
    }

    dispatch({ type: 'UPSERT_CUSTOM_DTR_RECORD', payload: record })
    setMonthFilter('ALL')
    toast.success(
      activeRecord ? 'Custom DTR range updated' : 'Manual DTR table generated',
      `Prepared ${rows.length} calendar day(s) from ${startDate} to ${endDate}.`,
    )
  }

  const executeAutomaticGeneration = (preserveManualEdits: boolean) => {
    const now = Date.now()
    const baseRows = generateCustomDtrRows(
      startDate,
      endDate,
      activeRecord ? activeRecord.rows : [],
      {
        format,
        lunchBreakEnabled,
        lunchStart,
        lunchEnd,
      },
    )
    const populatedRows = applyAutomaticAttendance(baseRows, {
      format,
      lunchBreakEnabled,
      lunchStart,
      lunchEnd,
      autoSchedule,
      preserveManualEdits,
    })

    const record: CustomDtrRecord = {
      id: activeRecord?.id ?? `custom-dtr-${now}`,
      linkedEmployeeId,
      employeeName: employeeName.trim(),
      employeeCode: employeeCode.trim() || undefined,
      position: position.trim() || undefined,
      department: department.trim() || undefined,
      startDate,
      endDate,
      generationMode: 'automatic',
      autoSchedule,
      format,
      lunchBreakEnabled,
      lunchStart,
      lunchEnd,
      rows: populatedRows,
      createdAt: activeRecord?.createdAt ?? now,
      updatedAt: now,
    }

    dispatch({ type: 'UPSERT_CUSTOM_DTR_RECORD', payload: record })
    setMonthFilter('ALL')
    setPendingOverwriteCount(null)
    setPendingClearConfirm(false)

    const filledCount = populatedRows.filter((row) => row.status !== 'empty').length
    toast.success(
      'Schedule-based attendance generated',
      preserveManualEdits
        ? `Populated working days while preserving manually edited entries (${filledCount} logged day(s)).`
        : `Populated ${filledCount} working day(s) from ${startDate} to ${endDate}.`,
    )
  }

  const handleRequestAutomaticGeneration = () => {
    setSubmittedValidation(true)
    const combinedErrors = [
      ...(rangeValidation.valid ? [] : rangeValidation.errors),
      ...(autoScheduleValidation.valid ? [] : autoScheduleValidation.errors),
    ]
    if (combinedErrors.length > 0) {
      setValidationAlertErrors(combinedErrors)
      return
    }

    setValidationAlertErrors([])
    if (activeRecord) {
      const candidateRows = generateCustomDtrRows(
        startDate,
        endDate,
        activeRecord.rows,
        {
          format,
          lunchBreakEnabled,
          lunchStart,
          lunchEnd,
        },
      )
      const manualCount = countManuallyEditedRows(candidateRows)
      if (manualCount > 0) {
        setPendingOverwriteCount(manualCount)
        return
      }
    }

    executeAutomaticGeneration(false)
  }

  const performClearAttendance = () => {
    if (!activeRecord) return
    dispatch({ type: 'CLEAR_ALL_CUSTOM_DTR_ROWS', payload: { recordId: activeRecord.id } })
    setPendingClearConfirm(false)
    setPendingOverwriteCount(null)
    toast.info('Attendance entries cleared', 'All attendance times and remarks were reset to blank.')
  }

  const handleRequestClearAttendance = () => {
    if (!activeRecord) return
    setPendingClearConfirm(true)
  }

  const handleToggleHolidayDate = (isoDate: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return
    const exists = autoSchedule.excludedDates.includes(isoDate)
    const nextExcluded = exists
      ? autoSchedule.excludedDates.filter((d) => d !== isoDate)
      : [...autoSchedule.excludedDates, isoDate].sort()
    updateAutoScheduleState({ excludedDates: nextExcluded })
  }

  const handleStartNewDraft = () => {
    const now = Date.now()
    const freshDates = getDefaultDateRange()
    const newId = `custom-dtr-${now}`
    const emptyDraft: CustomDtrRecord = {
      id: newId,
      employeeName: '',
      startDate: freshDates.startDate,
      endDate: freshDates.endDate,
      generationMode: 'manual',
      autoSchedule: DEFAULT_CUSTOM_AUTO_SCHEDULE,
      format: state.transformationConfig.mode,
      lunchBreakEnabled: Boolean(
        state.transformationConfig.lunchStart && state.transformationConfig.lunchEnd,
      ),
      lunchStart:
        state.transformationConfig.lunchStart || DEFAULT_TRANSFORMATION_CONFIG.lunchStart,
      lunchEnd:
        state.transformationConfig.lunchEnd || DEFAULT_TRANSFORMATION_CONFIG.lunchEnd,
      rows: [],
      createdAt: now,
      updatedAt: now,
    }
    dispatch({ type: 'SELECT_CUSTOM_DTR_RECORD', payload: null })
    loadDraftIntoForm(emptyDraft)
  }

  const summary = useMemo(
    () => (activeRecord ? computeCustomDtrSummary(activeRecord) : null),
    [activeRecord],
  )

  const monthsInRecord = useMemo(
    () =>
      activeRecord
        ? extractMonthsInRange(activeRecord.startDate, activeRecord.endDate)
        : [],
    [activeRecord],
  )

  const filteredRows = useMemo(() => {
    if (!activeRecord) return []
    return activeRecord.rows.filter((row) => {
      if (monthFilter !== 'ALL') {
        const key = `${row.year}-${String(row.month).padStart(2, '0')}`
        if (key !== monthFilter) return false
      }
      if (onlyLoggedOrFlagged && row.status === 'empty' && !row.remarks.trim()) {
        return false
      }
      return true
    })
  }, [activeRecord, monthFilter, onlyLoggedOrFlagged])

  const customDocuments = useMemo(
    () =>
      activeRecord && activeRecord.rows.length > 0 && activeRecord.employeeName.trim()
        ? buildCustomDtrDocuments(activeRecord, state.scheduleConfig)
        : [],
    [activeRecord, state.scheduleConfig],
  )

  const selectedLayoutPreset = DTR_PDF_LAYOUT_PRESETS[state.pdfLayout]
  const selectedPaperPreset = DTR_PAPER_SIZE_PRESETS[state.paperSize]

  const pdfSummary = useMemo(
    () => buildPdfLayoutPageSummary(customDocuments, state.pdfLayout, state.paperSize),
    [customDocuments, state.pdfLayout, state.paperSize],
  )

  const pdfOutput = useDtrPdfOutput({
    previewDocuments: customDocuments,
    printDocumentTitle: activeRecord
      ? buildDtrAllMonthsPdfFileName(activeRecord.employeeName).replace(/\.pdf$/i, '')
      : 'Custom_CSC_Form_48_DTR',
  })

  const {
    isGeneratingPdf,
    isPdfPreviewOpen,
    pdfPreviewUrl,
    openPdfPreview,
    downloadPdf,
    handlePrint,
  } = pdfOutput

  const customPdfFileName = useMemo(() => {
    if (!activeRecord || customDocuments.length === 0) return 'Custom_CSC_Form_48_DTR.pdf'
    return customDocuments.length === 1
      ? buildDtrPdfFileName(
          activeRecord.employeeName,
          customDocuments[0].year,
          customDocuments[0].month,
        )
      : buildDtrAllMonthsPdfFileName(activeRecord.employeeName)
  }, [activeRecord, customDocuments])

  const handlePreviewPdf = () => {
    openPdfPreview()
  }

  const handleDownloadPdf = () => {
    if (!activeRecord || customDocuments.length === 0) return
    void downloadPdf({
      documents: customDocuments,
      fileName: customPdfFileName,
      toastTitle: 'Custom DTR PDF downloaded',
      toastDescription: `Saved ${customPdfFileName} (${pdfSummary.pageCount} page(s) • ${selectedPaperPreset.shortLabel} ${selectedLayoutPreset.shortLabel}).`,
    })
  }

  const amDepartureDisabled =
    (activeRecord?.format ?? format) === 'simple' ||
    (activeRecord?.format ?? format) === 'afternoon_only'
  const pmArrivalDisabled =
    (activeRecord?.format ?? format) === 'simple' ||
    (activeRecord?.format ?? format) === 'morning_only'
  const pmDepartureDisabled = (activeRecord?.format ?? format) === 'morning_only'
  const amArrivalDisabled = (activeRecord?.format ?? format) === 'afternoon_only'

  const headerActions = (
    <>
      {state.customDtrRecords.length > 0 ? (
        <Button variant="outline" size="sm" onClick={handleStartNewDraft}>
          <Plus className="h-3.5 w-3.5" aria-hidden={true} />
          New Custom DTR
        </Button>
      ) : null}
      {customDocuments.length > 0 ? (
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={handlePreviewPdf}
            disabled={isGeneratingPdf && !isPdfPreviewOpen}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden={true} />
            Preview PDF
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handlePrint()}
            disabled={isGeneratingPdf}
          >
            <Printer className="h-3.5 w-3.5" aria-hidden={true} />
            Print DTR
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void handleDownloadPdf()}
            disabled={isGeneratingPdf}
          >
            <Download className="h-3.5 w-3.5" aria-hidden={true} />
            {isGeneratingPdf ? 'Generating...' : 'Download PDF'}
          </Button>
        </>
      ) : null}
    </>
  )

  const content = (
    <>
      <div className="no-print space-y-6">
        {embedded ? (
          state.customDtrRecords.length > 0 || customDocuments.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-4 py-3">
              <div className="text-xs text-slate-600">
                {activeRecord
                  ? `Editing custom DTR for ${activeRecord.employeeName || 'Untitled'} (${activeRecord.startDate} → ${activeRecord.endDate})`
                  : 'Create a custom DTR record without importing Excel'}
              </div>
              <div className="flex flex-wrap items-center gap-2">{headerActions}</div>
            </div>
          ) : null
        ) : (
          <PageHeader
            title="Create Custom DTR"
            description="Create a CSC Form No. 48 Daily Time Record using Manual Attendance Entry or Automatic Schedule Generation without importing an Excel file."
            actions={headerActions}
          />
        )}

        {state.customDtrRecords.length > 1 ? (
          <FilterPanel title="Saved Custom DTR Records (In-Memory)">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {state.customDtrRecords.map((rec) => (
                  <Button
                    key={rec.id}
                    size="sm"
                    variant={rec.id === activeRecord?.id ? 'primary' : 'outline'}
                    onClick={() => {
                      dispatch({ type: 'SELECT_CUSTOM_DTR_RECORD', payload: rec.id })
                      loadDraftIntoForm(rec)
                    }}
                  >
                    {rec.employeeName} ({rec.startDate} → {rec.endDate})
                  </Button>
                ))}
              </div>
              {activeRecord ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-red-700 hover:bg-red-50 hover:text-red-800"
                  onClick={() => setPendingDeleteDialogOpen(true)}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden={true} />
                  Delete Current
                </Button>
              ) : null}
            </div>
          </FilterPanel>
        ) : null}

        <AlertDialog
          open={validationAlertErrors.length > 0}
          variant="error"
          title="Invalid custom DTR configuration"
          description="Fix the following employee, date range, or schedule issues before generating rows."
          details={validationAlertErrors}
          closeLabel="Review Fields"
          onClose={() => setValidationAlertErrors([])}
        />

        <ConfirmDialog
          open={pendingOverwriteCount !== null}
          title="Regenerate automatic attendance?"
          description={
            pendingOverwriteCount
              ? `You have ${pendingOverwriteCount} manually edited ${
                  pendingOverwriteCount === 1 ? 'entry' : 'entries'
                }. Choose whether to keep your manual edits untouched and fill remaining days, or overwrite every date with the configured schedule.`
              : ''
          }
          confirmLabel="Overwrite All Entries"
          secondaryLabel="Keep Manual Edits"
          cancelLabel="Cancel"
          onConfirm={() => executeAutomaticGeneration(false)}
          onSecondary={() => executeAutomaticGeneration(true)}
          onCancel={() => setPendingOverwriteCount(null)}
        />

        <ConfirmDialog
          open={pendingClearConfirm}
          title="Clear generated DTR entries?"
          description="This will reset all daily attendance times and remarks in the current custom DTR record back to blank."
          confirmLabel="Clear Attendance"
          cancelLabel="Keep Entries"
          destructive
          onConfirm={performClearAttendance}
          onCancel={() => setPendingClearConfirm(false)}
        />

        <ConfirmDialog
          open={pendingDeleteDialogOpen && activeRecord !== null}
          title="Delete custom DTR record?"
          description={
            activeRecord
              ? `Delete "${activeRecord.employeeName}" (${activeRecord.startDate} → ${activeRecord.endDate}) from temporary session memory?`
              : ''
          }
          confirmLabel="Delete Record"
          cancelLabel="Keep Record"
          destructive
          onConfirm={() => {
            if (activeRecord) {
              dispatch({ type: 'REMOVE_CUSTOM_DTR_RECORD', payload: activeRecord.id })
              toast.info(
                'Custom DTR deleted',
                `Removed "${activeRecord.employeeName}" from session memory.`,
              )
            }
            setPendingDeleteDialogOpen(false)
          }}
          onCancel={() => setPendingDeleteDialogOpen(false)}
        />

        {/* 1. Custom DTR Configuration */}
        <FilterPanel
          title="1. Employee &amp; Date Range Configuration"
          description="Enter employee details, choose your custom date range, and pick Manual Entry or Automatic Schedule Generation."
          actions={
            <Badge variant={generationMode === 'automatic' ? 'warning' : 'neutral'}>
              Mode: {generationMode === 'automatic' ? 'Automatic Schedule' : 'Manual Entry'}
            </Badge>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label
                  htmlFor="custom-employee-name"
                  className="block text-xs font-medium text-slate-700"
                >
                  Employee Full Name *
                </label>
                <input
                  id="custom-employee-name"
                  type="text"
                  placeholder="e.g., Dela Cruz, Juan M."
                  value={employeeName}
                  onChange={(e) => {
                    const nextName = e.target.value
                    setEmployeeName(nextName)
                    setLinkedEmployeeId(undefined)
                    setValidationAlertErrors([])
                    if (activeRecord) {
                      dispatch({
                        type: 'UPDATE_CUSTOM_DTR_OPTIONS',
                        payload: {
                          recordId: activeRecord.id,
                          updates: { employeeName: nextName, linkedEmployeeId: undefined },
                        },
                      })
                    }
                  }}
                  aria-invalid={submittedValidation && !employeeName.trim()}
                  className="mt-1.5 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
                <FormFieldError
                  message={
                    submittedValidation && !employeeName.trim()
                      ? 'Employee Full Name is required.'
                      : null
                  }
                />
              </div>

              <div>
                <label
                  htmlFor="custom-employee-position"
                  className="block text-xs font-medium text-slate-700"
                >
                  Position / Designation (Optional)
                </label>
                <input
                  id="custom-employee-position"
                  type="text"
                  placeholder="e.g., Project Assistant / Intern"
                  value={position}
                  onChange={(e) => {
                    const nextPos = e.target.value
                    setPosition(nextPos)
                    if (activeRecord) {
                      dispatch({
                        type: 'UPDATE_CUSTOM_DTR_OPTIONS',
                        payload: {
                          recordId: activeRecord.id,
                          updates: { position: nextPos },
                        },
                      })
                    }
                  }}
                  className="mt-1.5 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="custom-employee-department"
                  className="block text-xs font-medium text-slate-700"
                >
                  Office / Department (Optional)
                </label>
                <input
                  id="custom-employee-department"
                  type="text"
                  placeholder="e.g., Technology Business Incubator"
                  value={department}
                  onChange={(e) => {
                    const nextDept = e.target.value
                    setDepartment(nextDept)
                    if (activeRecord) {
                      dispatch({
                        type: 'UPDATE_CUSTOM_DTR_OPTIONS',
                        payload: {
                          recordId: activeRecord.id,
                          updates: { department: nextDept },
                        },
                      })
                    }
                  }}
                  className="mt-1.5 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="custom-employee-code"
                  className="block text-xs font-medium text-slate-700"
                >
                  Employee ID / Code (Optional)
                </label>
                <input
                  id="custom-employee-code"
                  type="text"
                  placeholder="e.g., INTERN-01"
                  value={employeeCode}
                  onChange={(e) => {
                    const nextCode = e.target.value
                    setEmployeeCode(nextCode)
                    if (activeRecord) {
                      dispatch({
                        type: 'UPDATE_CUSTOM_DTR_OPTIONS',
                        payload: {
                          recordId: activeRecord.id,
                          updates: { employeeCode: nextCode },
                        },
                      })
                    }
                  }}
                  className="mt-1.5 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>

              {state.employees.length > 0 ? (
                <div>
                  <label
                    htmlFor="custom-imported-employee"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Load Imported Employee (Optional)
                  </label>
                  <select
                    id="custom-imported-employee"
                    value={linkedEmployeeId ?? ''}
                    onChange={(e) => {
                      const emp = state.employees.find((item) => item.id === e.target.value)
                      if (!emp) {
                        setLinkedEmployeeId(undefined)
                        return
                      }
                      setEmployeeName(emp.name)
                      setEmployeeCode(emp.code)
                      setPosition(emp.position ?? '')
                      setDepartment(emp.department ?? '')
                      setLinkedEmployeeId(emp.id)
                      setValidationAlertErrors([])
                      if (activeRecord) {
                        dispatch({
                          type: 'UPDATE_CUSTOM_DTR_OPTIONS',
                          payload: {
                            recordId: activeRecord.id,
                            updates: {
                              employeeName: emp.name,
                              employeeCode: emp.code,
                              position: emp.position,
                              department: emp.department,
                              linkedEmployeeId: emp.id,
                            },
                          },
                        })
                      }
                    }}
                    className="mt-1.5 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value="">— Enter manually —</option>
                    {state.employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.code})
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>

            {/* Start & End Date Pickers with synchronized Month & Year */}
            <div className="grid gap-4 border-t border-slate-200 pt-3.5 lg:grid-cols-2">
              <div className="rounded border border-slate-200 bg-slate-50/60 p-3">
                <p className="mb-2 text-xs font-semibold text-slate-800">Start Date Configuration</p>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="custom-start-date"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Start Date
                    </label>
                    <input
                      id="custom-start-date"
                      type="date"
                      value={startDate}
                      onChange={(e) => syncStartDatePicker(e.target.value)}
                      className="mt-1 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="custom-start-month"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Start Month
                    </label>
                    <select
                      id="custom-start-month"
                      value={startMonth}
                      onChange={(e) => syncStartMonthOrYear(startYear, Number(e.target.value))}
                      className="mt-1 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    >
                      {MONTH_OPTIONS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="custom-start-year"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Year
                    </label>
                    <input
                      id="custom-start-year"
                      type="number"
                      min={1900}
                      max={2199}
                      value={startYear}
                      onChange={(e) => syncStartMonthOrYear(Number(e.target.value), startMonth)}
                      className="mt-1 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded border border-slate-200 bg-slate-50/60 p-3">
                <p className="mb-2 text-xs font-semibold text-slate-800">End Date Configuration</p>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="custom-end-date"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      End Date
                    </label>
                    <input
                      id="custom-end-date"
                      type="date"
                      value={endDate}
                      onChange={(e) => syncEndDatePicker(e.target.value)}
                      className="mt-1 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="custom-end-month"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      End Month
                    </label>
                    <select
                      id="custom-end-month"
                      value={endMonth}
                      onChange={(e) => syncEndMonthOrYear(endYear, Number(e.target.value))}
                      className="mt-1 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    >
                      {MONTH_OPTIONS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="custom-end-year"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Year
                    </label>
                    <input
                      id="custom-end-year"
                      type="number"
                      min={1900}
                      max={2199}
                      value={endYear}
                      onChange={(e) => syncEndMonthOrYear(Number(e.target.value), endMonth)}
                      className="mt-1 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                </div>
                {submittedValidation && startDate && endDate && startDate > endDate ? (
                  <FormFieldError
                    message="End Date cannot be earlier than Start Date."
                    className="mt-2"
                  />
                ) : null}
              </div>
            </div>

            {/* Attendance Generation Mode Selector */}
            <div className="border-t border-slate-200 pt-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-semibold text-slate-800">
                    Attendance Generation Mode
                  </p>
                  <InfoTooltip
                    label="About Attendance Generation Modes"
                    content="Manual Entry starts with blank rows for per-day entry. Automatic Generation populates working days from a default schedule that you can edit afterward."
                  />
                </div>
                {rangeValidation.dayCount > 0 ? (
                  <span className="text-[11px] text-slate-500">
                    {rangeValidation.dayCount} calendar day(s) in range
                  </span>
                ) : null}
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setGenerationMode('manual')
                    setPendingOverwriteCount(null)
                    if (activeRecord) {
                      dispatch({
                        type: 'UPDATE_CUSTOM_DTR_OPTIONS',
                        payload: {
                          recordId: activeRecord.id,
                          updates: { generationMode: 'manual' },
                        },
                      })
                    }
                  }}
                  className={`flex items-start gap-3 rounded border p-3 text-left transition cursor-pointer ${
                    generationMode === 'manual'
                      ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <PencilLine
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      generationMode === 'manual' ? 'text-white' : 'text-slate-600'
                    }`}
                    aria-hidden={true}
                  />
                  <div>
                    <p className="text-xs font-semibold">Mode A: Manual Attendance Entry</p>
                    <p
                      className={`mt-0.5 text-[11px] leading-snug ${
                        generationMode === 'manual' ? 'text-slate-200' : 'text-slate-500'
                      }`}
                    >
                      Generate blank calendar rows and enter daily times manually per date.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setGenerationMode('automatic')
                    setPendingOverwriteCount(null)
                    if (activeRecord) {
                      dispatch({
                        type: 'UPDATE_CUSTOM_DTR_OPTIONS',
                        payload: {
                          recordId: activeRecord.id,
                          updates: { generationMode: 'automatic' },
                        },
                      })
                    }
                  }}
                  className={`flex items-start gap-3 rounded border p-3 text-left transition cursor-pointer ${
                    generationMode === 'automatic'
                      ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Sparkles
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      generationMode === 'automatic' ? 'text-white' : 'text-slate-600'
                    }`}
                    aria-hidden={true}
                  />
                  <div>
                    <p className="text-xs font-semibold">
                      Mode B: Automatic Attendance Generation
                    </p>
                    <p
                      className={`mt-0.5 text-[11px] leading-snug ${
                        generationMode === 'automatic' ? 'text-slate-200' : 'text-slate-500'
                      }`}
                    >
                      Configure a working schedule once and auto-fill applicable working days.
                    </p>
                  </div>
                </button>
              </div>

              {generationMode === 'automatic' ? (
                <div className="flex items-start gap-2.5 rounded border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden={true} />
                  <p>
                    <strong>Schedule-Based Generation Mode:</strong> Automatically generated entries
                    are schedule-based values supplied by the user — they do not represent
                    independently recorded or biometric timekeeper punches. You can edit any row
                    afterward.
                  </p>
                </div>
              ) : null}
            </div>

            {/* Format & Lunch Break Settings */}
            <div className="grid gap-3 border-t border-slate-200 pt-3.5 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-9">
                <DtrFormatControls
                  mode={format}
                  lunchBreakEnabled={lunchBreakEnabled}
                  lunchStart={lunchStart}
                  lunchEnd={lunchEnd}
                  lunchToggleStyle="no_lunch"
                  onlyShowLunchInSimpleMode
                  onChange={(patch) => {
                    if (patch.mode !== undefined) setFormat(patch.mode)
                    if (patch.lunchBreakEnabled !== undefined) {
                      setLunchBreakEnabled(patch.lunchBreakEnabled)
                    }
                    if (patch.lunchStart !== undefined) setLunchStart(patch.lunchStart)
                    if (patch.lunchEnd !== undefined) setLunchEnd(patch.lunchEnd)
                    if (activeRecord) {
                      dispatch({
                        type: 'UPDATE_CUSTOM_DTR_OPTIONS',
                        payload: {
                          recordId: activeRecord.id,
                          updates: {
                            ...(patch.mode !== undefined ? { format: patch.mode } : {}),
                            ...(patch.lunchBreakEnabled !== undefined
                              ? { lunchBreakEnabled: patch.lunchBreakEnabled }
                              : {}),
                            ...(patch.lunchStart !== undefined
                              ? { lunchStart: patch.lunchStart }
                              : {}),
                            ...(patch.lunchEnd !== undefined
                              ? { lunchEnd: patch.lunchEnd }
                              : {}),
                          },
                        },
                      })
                    }
                  }}
                />
              </div>

              {generationMode === 'manual' ? (
                <div className="flex justify-end lg:col-span-3">
                  <Button
                    variant="primary"
                    onClick={handleGenerateManualRows}
                    className="w-full lg:w-auto"
                  >
                    <CalendarPlus className="h-4 w-4" aria-hidden={true} />
                    {activeRecord ? 'Update Date Range' : 'Generate Attendance Rows'}
                  </Button>
                </div>
              ) : (
                <div className="flex justify-end lg:col-span-3">
                  <span className="pb-2 text-[11px] text-slate-500">
                    Configure schedule below to generate
                  </span>
                </div>
              )}
            </div>

            {/* Automatic Attendance Generation Schedule Panel */}
            {generationMode === 'automatic' ? (
              <div className="space-y-4 rounded border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900">
                      Automatic Schedule Configuration
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Expected times, working days, and excluded holidays used when generating
                      attendance.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {activeRecord && activeRecord.rows.some((r) => r.status !== 'empty') ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleRequestClearAttendance}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden={true} />
                        Clear Attendance
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={handleRequestAutomaticGeneration}
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden={true} />
                      {activeRecord && activeRecord.rows.length > 0
                        ? 'Regenerate Attendance'
                        : 'Generate Attendance'}
                    </Button>
                  </div>
                </div>

                {/* Schedule times matching selected DTR Display Format */}
                {format === 'simple' ? (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label
                        htmlFor="auto-simple-in"
                        className="block text-[11px] font-medium text-slate-700"
                      >
                        Expected Time In
                      </label>
                      <input
                        id="auto-simple-in"
                        type="time"
                        value={autoSchedule.simpleTimeIn}
                        onChange={(e) => updateAutoScheduleState({ simpleTimeIn: e.target.value })}
                        className="mt-1 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="auto-simple-out"
                        className="block text-[11px] font-medium text-slate-700"
                      >
                        Expected Time Out
                      </label>
                      <input
                        id="auto-simple-out"
                        type="time"
                        value={autoSchedule.simpleTimeOut}
                        onChange={(e) => updateAutoScheduleState({ simpleTimeOut: e.target.value })}
                        className="mt-1 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-2 flex items-end">
                      <p className="pb-1 text-[11px] text-slate-500">
                        Simple format maps Time In to AM Arrival and Time Out to PM Departure without
                        splitting lunch cells.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {format !== 'afternoon_only' ? (
                      <>
                        <div>
                          <label
                            htmlFor="auto-am-in"
                            className="block text-[11px] font-medium text-slate-700"
                          >
                            Expected AM Arrival
                          </label>
                          <input
                            id="auto-am-in"
                            type="time"
                            value={autoSchedule.amArrival}
                            onChange={(e) => updateAutoScheduleState({ amArrival: e.target.value })}
                            className="mt-1 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="auto-am-out"
                            className="block text-[11px] font-medium text-slate-700"
                          >
                            Expected AM Departure
                          </label>
                          <input
                            id="auto-am-out"
                            type="time"
                            value={autoSchedule.amDeparture}
                            onChange={(e) =>
                              updateAutoScheduleState({ amDeparture: e.target.value })
                            }
                            className="mt-1 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                          />
                        </div>
                      </>
                    ) : null}
                    {format !== 'morning_only' ? (
                      <>
                        <div>
                          <label
                            htmlFor="auto-pm-in"
                            className="block text-[11px] font-medium text-slate-700"
                          >
                            Expected PM Arrival
                          </label>
                          <input
                            id="auto-pm-in"
                            type="time"
                            value={autoSchedule.pmArrival}
                            onChange={(e) => updateAutoScheduleState({ pmArrival: e.target.value })}
                            className="mt-1 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="auto-pm-out"
                            className="block text-[11px] font-medium text-slate-700"
                          >
                            Expected PM Departure
                          </label>
                          <input
                            id="auto-pm-out"
                            type="time"
                            value={autoSchedule.pmDeparture}
                            onChange={(e) =>
                              updateAutoScheduleState({ pmDeparture: e.target.value })
                            }
                            className="mt-1 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                          />
                        </div>
                      </>
                    ) : null}
                  </div>
                )}

                {/* Randomized Time-In / Time-Out */}
                <div className="border-t border-slate-200 pt-3">
                  <label className="inline-flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={randomization.enabled}
                      onChange={(e) =>
                        updateAutoScheduleState({
                          randomization: { ...randomization, enabled: e.target.checked },
                        })
                      }
                      className="h-3.5 w-3.5 rounded border-slate-300 cursor-pointer"
                    />
                    <span>Randomize Time-In and Time-Out</span>
                    <InfoTooltip
                      label="About Randomized Times"
                      content="Each working day receives a different arrival and departure time within the configured variation ranges. Arrival may be up to the arrival range minutes earlier than the reference time, and departure up to the departure range minutes later, so generated days have zero undertime. Generated days must still satisfy the minimum and maximum working hours."
                    />
                  </label>

                  {randomization.enabled ? (
                    <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <div>
                        <label
                          htmlFor="random-default-arrival"
                          className="block text-[11px] font-medium text-slate-700"
                        >
                          Default Arrival Time
                        </label>
                        <input
                          id="random-default-arrival"
                          type="time"
                          value={randomization.defaultArrival}
                          onChange={(e) =>
                            updateAutoScheduleState({
                              randomization: { ...randomization, defaultArrival: e.target.value },
                            })
                          }
                          className="mt-1 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="random-arrival-variance"
                          className="block text-[11px] font-medium text-slate-700"
                        >
                          Arrival Variation Range (Minutes)
                        </label>
                        <input
                          id="random-arrival-variance"
                          type="number"
                          min={0}
                          step={1}
                          value={randomization.arrivalVarianceMinutes}
                          onChange={(e) =>
                            updateAutoScheduleState({
                              randomization: {
                                ...randomization,
                                arrivalVarianceMinutes: Number(e.target.value),
                              },
                            })
                          }
                          className="mt-1 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="random-default-departure"
                          className="block text-[11px] font-medium text-slate-700"
                        >
                          Default Departure Time
                        </label>
                        <input
                          id="random-default-departure"
                          type="time"
                          value={randomization.defaultDeparture}
                          onChange={(e) =>
                            updateAutoScheduleState({
                              randomization: { ...randomization, defaultDeparture: e.target.value },
                            })
                          }
                          className="mt-1 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="random-departure-variance"
                          className="block text-[11px] font-medium text-slate-700"
                        >
                          Departure Variation Range (Minutes)
                        </label>
                        <input
                          id="random-departure-variance"
                          type="number"
                          min={0}
                          step={1}
                          value={randomization.departureVarianceMinutes}
                          onChange={(e) =>
                            updateAutoScheduleState({
                              randomization: {
                                ...randomization,
                                departureVarianceMinutes: Number(e.target.value),
                              },
                            })
                          }
                          className="mt-1 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="random-min-hours"
                          className="block text-[11px] font-medium text-slate-700"
                        >
                          Minimum Working Hours
                        </label>
                        <input
                          id="random-min-hours"
                          type="number"
                          min={0}
                          step={0.25}
                          value={randomization.minWorkingHours}
                          onChange={(e) =>
                            updateAutoScheduleState({
                              randomization: {
                                ...randomization,
                                minWorkingHours: Number(e.target.value),
                              },
                            })
                          }
                          className="mt-1 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="random-max-hours"
                          className="block text-[11px] font-medium text-slate-700"
                        >
                          Maximum Working Hours
                        </label>
                        <input
                          id="random-max-hours"
                          type="number"
                          min={0}
                          step={0.25}
                          value={randomization.maxWorkingHours}
                          onChange={(e) =>
                            updateAutoScheduleState({
                              randomization: {
                                ...randomization,
                                maxWorkingHours: Number(e.target.value),
                              },
                            })
                          }
                          className="mt-1 block w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Disabled: every working day uses the same expected times configured above.
                    </p>
                  )}
                </div>

                {/* Working Days & Excluded Holidays */}
                <div className="grid gap-4 border-t border-slate-200 pt-3 lg:grid-cols-2">
                  <div>
                    <p className="mb-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
                      <span>Working Days (unselected days stay blank)</span>
                      <InfoTooltip
                        label="About Working Days"
                        content="Only selected days of the week are populated during Automatic Attendance Generation; unselected weekdays/weekends remain blank."
                      />
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {CUSTOM_WEEKDAY_OPTIONS.map((dayOption) => {
                        const checked = autoSchedule.workingDays.includes(dayOption.value)
                        return (
                          <button
                            key={dayOption.value}
                            type="button"
                            onClick={() => {
                              const nextDays = checked
                                ? autoSchedule.workingDays.filter((d) => d !== dayOption.value)
                                : [...autoSchedule.workingDays, dayOption.value].sort()
                              updateAutoScheduleState({ workingDays: nextDays })
                            }}
                            className={`rounded border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                              checked
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {dayOption.shortLabel}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auto-holiday-date"
                      className="mb-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700"
                    >
                      <span>Exclude Holidays / Non-Working Dates (Optional)</span>
                      <InfoTooltip
                        label="About Excluded Holidays"
                        content="Add specific calendar dates within your range that should remain blank even if they fall on a working day."
                      />
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        id="auto-holiday-date"
                        type="date"
                        min={startDate}
                        max={endDate}
                        value={holidayInput}
                        onChange={(e) => setHolidayInput(e.target.value)}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          if (!holidayInput || holidayInput < startDate || holidayInput > endDate) {
                            toast.warning(
                              'Invalid holiday date',
                              'Choose a date inside the configured Start and End Date range.',
                            )
                            return
                          }
                          if (!autoSchedule.excludedDates.includes(holidayInput)) {
                            handleToggleHolidayDate(holidayInput)
                          }
                        }}
                      >
                        Exclude Date
                      </Button>
                    </div>
                    {autoSchedule.excludedDates.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {autoSchedule.excludedDates.map((iso) => (
                          <span
                            key={iso}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] text-slate-700"
                          >
                            {iso}
                            <button
                              type="button"
                              aria-label={`Remove excluded holiday ${iso}`}
                              onClick={() => handleToggleHolidayDate(iso)}
                              className="text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              <X className="h-3 w-3" aria-hidden={true} />
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </FilterPanel>

        {!activeRecord || activeRecord.rows.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            badge={<Badge variant="neutral">No Custom Rows Yet</Badge>}
            title="Configure a date range to create a custom DTR"
            description="Enter the employee details and date range, then choose Manual Entry to generate blank rows or Automatic Generation to populate working days from a schedule."
          />
        ) : (
          <>
            {/* 2. Summary Statistics */}
            {summary ? (
              <section aria-label="Custom DTR summary" className="space-y-3">
                <SectionHeader
                  title="Custom DTR Summary"
                  description={`${activeRecord.employeeName} • ${activeRecord.startDate} to ${activeRecord.endDate}`}
                />
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  <StatCard
                    label="Date Range"
                    value={`${summary.monthsCount} ${summary.monthsCount === 1 ? 'month' : 'months'}`}
                    meta={`${activeRecord.startDate} → ${activeRecord.endDate}`}
                    icon={CalendarDays}
                  />
                  <StatCard
                    label="Generated Days"
                    value={summary.calendarDays}
                    meta="Includes weekends"
                    icon={FileText}
                  />
                  <StatCard
                    label="Completed Days"
                    value={summary.completeDays}
                    tone="success"
                    icon={CheckCircle2}
                  />
                  <StatCard
                    label="Incomplete / Flagged"
                    value={summary.incompleteOrFlaggedDays}
                    tone={summary.incompleteOrFlaggedDays > 0 ? 'warning' : 'default'}
                    icon={AlertTriangle}
                  />
                  <StatCard
                    label="Total Worked Hours"
                    value={`${summary.totalWorkedHours.toFixed(2)} hrs`}
                    icon={Clock}
                  />
                </div>
              </section>
            ) : null}

            {/* 3. Editable Attendance Table */}
            <ContentCard>
              <CardHeader className="pb-3">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle>
                        Editable Attendance Table ({filteredRows.length} day(s))
                      </CardTitle>
                      <Badge variant={activeRecord.generationMode === 'automatic' ? 'warning' : 'neutral'}>
                        {activeRecord.generationMode === 'automatic'
                          ? 'Schedule-Based + Editable'
                          : 'Manual Entry'}
                      </Badge>
                    </div>
                    <CardDescription>
                      Edit any date directly or leave non-working days blank. Worked hours and
                      validation statuses recalculate automatically.
                    </CardDescription>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {activeRecord.rows.some((r) => r.status !== 'empty' || r.remarks.trim()) ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={handleRequestClearAttendance}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden={true} />
                        Clear All
                      </Button>
                    ) : null}
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={onlyLoggedOrFlagged}
                        onChange={(e) => setOnlyLoggedOrFlagged(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900"
                      />
                      <span>Hide blank days</span>
                    </label>
                    {monthsInRecord.length > 1 ? (
                      <div className="flex flex-wrap gap-1">
                        <Button
                          size="sm"
                          variant={monthFilter === 'ALL' ? 'primary' : 'outline'}
                          onClick={() => setMonthFilter('ALL')}
                        >
                          All ({activeRecord.rows.length})
                        </Button>
                        {monthsInRecord.map((m) => (
                          <Button
                            key={m.key}
                            size="sm"
                            variant={monthFilter === m.key ? 'primary' : 'outline'}
                            onClick={() => setMonthFilter(m.key)}
                          >
                            {m.label}
                          </Button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="p-0">
                <DataTable
                  ariaLabel="Custom attendance schedule table"
                  maxHeightClassName="max-h-[34rem]"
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
                        {activeRecord.format === 'simple' ? 'Time In (AM Arrival)' : 'AM Arrival'}
                      </th>
                      <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                        AM Departure
                      </th>
                      <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                        PM Arrival
                      </th>
                      <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                        {activeRecord.format === 'simple'
                          ? 'Time Out (PM Departure)'
                          : 'PM Departure'}
                      </th>
                      <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                        Worked Hours
                      </th>
                      <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                        Remarks
                      </th>
                      <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                        Status
                      </th>
                      <th scope="col" className="border-b border-slate-200 px-3 py-2.5 font-semibold">
                        Clear
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {filteredRows.map((row) => {
                      const hasContent = Boolean(
                        row.amArrival ||
                          row.amDeparture ||
                          row.pmArrival ||
                          row.pmDeparture ||
                          row.remarks,
                      )
                      return (
                        <tr
                          key={row.date}
                          className={
                            row.status === 'invalid' || row.status === 'incomplete'
                              ? 'bg-amber-50/50'
                              : row.isWeekend
                                ? 'bg-slate-50/70'
                                : 'hover:bg-slate-50/70'
                          }
                        >
                          <td className="tabular-nums px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                            {row.date}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-slate-800">{row.weekday}</span>
                              {row.isWeekend ? (
                                <span className="rounded bg-slate-200/80 px-1 py-0.5 text-[10px] text-slate-600">
                                  Weekend
                                </span>
                              ) : null}
                              {(activeRecord.autoSchedule?.excludedDates ?? []).includes(row.date) ? (
                                <span className="rounded bg-amber-100 px-1 py-0.5 text-[10px] text-amber-800">
                                  Holiday
                                </span>
                              ) : null}
                              {row.entrySource === 'auto' && !row.isManuallyEdited ? (
                                <span className="rounded bg-blue-50 px-1 py-0.5 text-[10px] text-blue-700">
                                  Auto
                                </span>
                              ) : row.isManuallyEdited ? (
                                <span className="rounded bg-emerald-50 px-1 py-0.5 text-[10px] text-emerald-700">
                                  Manual
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="time"
                              aria-label={`${row.date} AM Arrival`}
                              disabled={amArrivalDisabled}
                              value={row.amArrival}
                              onChange={(e) =>
                                dispatch({
                                  type: 'UPDATE_CUSTOM_DTR_ROW',
                                  payload: {
                                    recordId: activeRecord.id,
                                    date: row.date,
                                    updates: { amArrival: e.target.value },
                                  },
                                })
                              }
                              className="w-28 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="time"
                              aria-label={`${row.date} AM Departure`}
                              disabled={amDepartureDisabled}
                              value={amDepartureDisabled ? '' : row.amDeparture}
                              onChange={(e) =>
                                dispatch({
                                  type: 'UPDATE_CUSTOM_DTR_ROW',
                                  payload: {
                                    recordId: activeRecord.id,
                                    date: row.date,
                                    updates: { amDeparture: e.target.value },
                                  },
                                })
                              }
                              className="w-28 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="time"
                              aria-label={`${row.date} PM Arrival`}
                              disabled={pmArrivalDisabled}
                              value={pmArrivalDisabled ? '' : row.pmArrival}
                              onChange={(e) =>
                                dispatch({
                                  type: 'UPDATE_CUSTOM_DTR_ROW',
                                  payload: {
                                    recordId: activeRecord.id,
                                    date: row.date,
                                    updates: { pmArrival: e.target.value },
                                  },
                                })
                              }
                              className="w-28 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="time"
                              aria-label={`${row.date} PM Departure`}
                              disabled={pmDepartureDisabled}
                              value={pmDepartureDisabled ? '' : row.pmDeparture}
                              onChange={(e) =>
                                dispatch({
                                  type: 'UPDATE_CUSTOM_DTR_ROW',
                                  payload: {
                                    recordId: activeRecord.id,
                                    date: row.date,
                                    updates: { pmDeparture: e.target.value },
                                  },
                                })
                              }
                              className="w-28 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
                            />
                          </td>
                          <td className="tabular-nums px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                            {row.workedHours !== null ? row.workedHours.toFixed(2) : '—'}
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              aria-label={`${row.date} Remarks`}
                              placeholder="Remarks"
                              value={row.remarks}
                              onChange={(e) =>
                                dispatch({
                                  type: 'UPDATE_CUSTOM_DTR_ROW',
                                  payload: {
                                    recordId: activeRecord.id,
                                    date: row.date,
                                    updates: { remarks: e.target.value },
                                  },
                                })
                              }
                              className="w-36 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex flex-col gap-1">
                              <StatusBadge
                                status={row.status}
                                label={getRowStatusLabel(row.status)}
                                showIcon={row.status === 'incomplete' || row.status === 'invalid'}
                              />
                              {row.issues.length > 0 ? (
                                <span className="max-w-44 text-[10px] leading-snug text-amber-800">
                                  {row.issues.join(' ')}
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-2 py-1.5 whitespace-nowrap">
                            <Tooltip content="Clear times and remarks for this day" align="end">
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={!hasContent}
                                aria-label={`Clear ${row.date}`}
                                onClick={() =>
                                  dispatch({
                                    type: 'CLEAR_CUSTOM_DTR_ROW',
                                    payload: { recordId: activeRecord.id, date: row.date },
                                  })
                                }
                              >
                                <Eraser className="h-3.5 w-3.5" aria-hidden={true} />
                              </Button>
                            </Tooltip>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </DataTable>
              </CardContent>
            </ContentCard>

          </>
        )}
      </div>

      {/* 4. Output Layout Controls, Shared PDF Modal & Printable CSC Form No. 48 Monthly Sheets */}
      {customDocuments.length > 0 ? (
        <DtrOutputPanel
          controller={pdfOutput}
          singleViewDocuments={customDocuments}
          sideBySideDocuments={customDocuments}
          showLayoutControlsCard
          layoutControlsTitle="CSC Form No. 48 Output Options"
          layoutControlsDescription="Choose how your monthly custom DTR sheets are arranged for print and PDF export."
          previewModalTitle="Custom DTR — CSC Form No. 48 PDF Preview"
          previewDialogAriaLabel="Custom DTR PDF Preview"
          previewModalSubtitle={`${activeRecord?.employeeName ?? ''} — ${customDocuments.length} month(s) · ${pdfSummary.pageCount} ${
            pdfSummary.pageCount === 1 ? 'page' : 'pages'
          } (${selectedPaperPreset.shortLabel} · ${selectedLayoutPreset.shortLabel})`}
          sectionTitle="Generated CSC Form No. 48 Sheets"
          sectionDescription={`Organized by month (${customDocuments.map((d) => d.monthLabel).join(', ')}).`}
          onDownloadCurrent={handleDownloadPdf}
          onDownloadFromPreviewModal={() => {
            if (pdfPreviewUrl) {
              triggerBlobDownload(pdfPreviewUrl, customPdfFileName)
            }
          }}
        />
      ) : null}
    </>
  )

  return embedded ? <div className="space-y-6">{content}</div> : <PageLayout>{content}</PageLayout>
}
