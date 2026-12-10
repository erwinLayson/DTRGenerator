import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  HelpCircle,
  RefreshCw,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertDialog,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  ContentCard,
  DataTable,
  FilterPanel,
  FormFieldError,
  LoadingState,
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
  AttendanceSourceRecord,
  ColumnMapping,
  ImportIssue,
  ImportStrategy,
  RawAttendanceRow,
  UploadedWorkbook,
} from '../../types/index.ts'
import { formatFileSize, formatTimestamp } from '../../utils/format.ts'
import { detectColumnMapping, validateColumnMapping } from './columnDetection.ts'
import { parseExcelWorkbookBundle, validateExcelFile } from './excelParser.ts'
import { ImportTemplatesSection } from './ImportTemplatesSection.tsx'
import { SksuWorkbookInspector } from './SksuWorkbookInspector.tsx'

type GenericTab = 'normalized' | 'flagged' | 'raw'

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

export interface ImportWorkspacePageProps {
  /** Legacy compatibility hint; when true and workbooks already exist, expands upload dropzone */
  defaultUploadExpanded?: boolean
}

export function ImportWorkspacePage({
  defaultUploadExpanded = false,
}: ImportWorkspacePageProps) {
  const { state, dispatch } = useAppState()
  const { toast } = useToast()
  const [searchParams] = useSearchParams()

  const fileInputId = useId()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const templatesDialogRef = useRef<HTMLDialogElement>(null)

  const [isDragging, setIsDragging] = useState(false)
  const [isParsing, setIsParsing] = useState(false)
  const [parsingFileName, setParsingFileName] = useState<string | null>(null)
  const [uploadErrors, setUploadErrors] = useState<string[]>([])
  const [showUploadDropzone, setShowUploadDropzone] = useState(
    defaultUploadExpanded || searchParams.get('upload') === '1',
  )
  const [templatesDialogOpen, setTemplatesDialogOpen] = useState(false)
  const [pendingRemove, setPendingRemove] = useState<{ id: string; fileName: string } | null>(null)
  const [pendingReplace, setPendingReplace] = useState<{
    existingId: string
    bundle: {
      workbook: UploadedWorkbook
      initialSourceRecords: AttendanceSourceRecord[]
      initialIssues: ImportIssue[]
    }
  } | null>(null)

  const [activeTab, setActiveTab] = useState<GenericTab>('normalized')
  const [page, setPage] = useState(1)
  const [sheetWarningsOpen, setSheetWarningsOpen] = useState(false)

  useEffect(() => {
    const dialog = templatesDialogRef.current
    if (!dialog) return
    if (templatesDialogOpen && !dialog.open) {
      dialog.showModal()
    } else if (!templatesDialogOpen && dialog.open) {
      dialog.close()
    }
  }, [templatesDialogOpen])

  const processFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList)
      if (files.length === 0) return

      setUploadErrors([])
      setIsParsing(true)
      const errors: string[] = []
      let addedCount = 0

      for (const file of files) {
        const validation = validateExcelFile(file)
        if (!validation.ok) {
          if (validation.error) errors.push(validation.error)
          continue
        }

        if (validation.warning) {
          toast.warning('Large workbook detected', validation.warning)
        }

        setParsingFileName(file.name)
        try {
          const bundle = await parseExcelWorkbookBundle(file)
          const existingMatch = state.workbooks.find(
            (wb) => wb.fileName.toLowerCase() === file.name.toLowerCase(),
          )
          if (existingMatch && files.length === 1) {
            setPendingReplace({ existingId: existingMatch.id, bundle })
          } else {
            dispatch({ type: 'ADD_WORKBOOK_BUNDLE', payload: bundle })
            addedCount += 1
          }
        } catch (error) {
          const message =
            error instanceof Error
              ? error.message
              : `An unexpected error occurred while reading "${file.name}".`
          errors.push(message)
        }
      }

      setIsParsing(false)
      setParsingFileName(null)
      setUploadErrors(errors)

      if (addedCount > 0) {
        setShowUploadDropzone(false)
        setPage(1)
        toast.success(
          `${addedCount} workbook${addedCount > 1 ? 's' : ''} imported`,
          'Inspect worksheets, mappings, and extracted records below.',
        )
      } else if (errors.length > 0) {
        toast.error('Excel import failed', errors[0])
      }
    },
    [dispatch, state.workbooks, toast],
  )

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length > 0) {
      void processFiles(event.target.files)
    }
    event.target.value = ''
  }

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    if (!isDragging) setIsDragging(true)
  }

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
    setIsDragging(false)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(false)
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      void processFiles(event.dataTransfer.files)
    }
  }

  const handleConfirmRemoveWorkbook = () => {
    if (!pendingRemove) return
    dispatch({ type: 'REMOVE_WORKBOOK', payload: pendingRemove.id })
    toast.info('Workbook removed', `"${pendingRemove.fileName}" was removed from browser memory.`)
    setPendingRemove(null)
  }

  const handleConfirmReplaceWorkbook = () => {
    if (!pendingReplace) return
    dispatch({ type: 'REMOVE_WORKBOOK', payload: pendingReplace.existingId })
    dispatch({ type: 'ADD_WORKBOOK_BUNDLE', payload: pendingReplace.bundle })
    setShowUploadDropzone(false)
    setPage(1)
    toast.success(
      'Workbook replaced',
      `Replaced "${pendingReplace.bundle.workbook.fileName}" and refreshed attendance records.`,
    )
    setPendingReplace(null)
  }

  const handleKeepBothWorkbooks = () => {
    if (!pendingReplace) return
    dispatch({ type: 'ADD_WORKBOOK_BUNDLE', payload: pendingReplace.bundle })
    setShowUploadDropzone(false)
    setPage(1)
    toast.success(
      'Workbook added',
      `Added another copy of "${pendingReplace.bundle.workbook.fileName}" to this session.`,
    )
    setPendingReplace(null)
  }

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

  const handleMappingChange = (field: keyof ColumnMapping, columnName: string) => {
    if (!activeWorkbook || !activeSheet) return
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
    if (!activeWorkbook || !activeSheet) return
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
    toast.info(
      'Columns auto-detected',
      `Re-scanned headers for worksheet "${activeSheet.name}".`,
    )
  }

  const maxHeaderRowOptions = activeSheet
    ? Math.min(Math.max(activeSheet.rawGrid.length, 1), 15)
    : 1
  const currentTableRows = activeTab === 'flagged' ? flaggedRows : workbookRows
  const totalItems =
    activeSheet && activeTab === 'raw' ? activeSheet.rows.length : currentTableRows.length
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const sliceStart = (safePage - 1) * PAGE_SIZE
  const sliceEnd = sliceStart + PAGE_SIZE

  return (
    <PageLayout>
      <PageHeader
        title="Import &amp; Workbook Data"
        description="Upload .xlsx / .xls attendance workbooks, verify worksheet mappings, and inspect parsed or flagged rows locally in browser memory."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setTemplatesDialogOpen(true)}
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden={true} />
              Templates &amp; Guide
            </Button>
            {state.workbooks.length > 0 ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowUploadDropzone((prev) => !prev)}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden={true} />
                {showUploadDropzone ? 'Hide Uploader' : 'Upload Excel'}
              </Button>
            ) : null}
            {state.employees.length > 0 ? (
              <Link to="/attendance">
                <Button variant="primary" size="sm">
                  Continue to Employees &amp; Attendance ({state.employees.length})
                  <ArrowRight className="h-4 w-4" aria-hidden={true} />
                </Button>
              </Link>
            ) : null}
          </>
        }
      />

      <input
        ref={fileInputRef}
        id={fileInputId}
        type="file"
        accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
        multiple
        onChange={handleFileInputChange}
        className="visually-hidden"
      />

      <AlertDialog
        open={uploadErrors.length > 0}
        variant="error"
        title="Unable to import Excel file"
        description="One or more selected files could not be processed. Ensure the file is a valid .xlsx or .xls workbook containing attendance rows."
        details={uploadErrors}
        actionLabel="Choose Another File"
        onAction={() => {
          setUploadErrors([])
          fileInputRef.current?.click()
        }}
        onClose={() => setUploadErrors([])}
      />

      <ConfirmDialog
        open={pendingRemove !== null}
        title="Remove uploaded workbook?"
        description={
          pendingRemove
            ? `Removing "${pendingRemove.fileName}" deletes its worksheets, extracted employees, and attendance rows from this browser session.`
            : ''
        }
        confirmLabel="Remove Workbook"
        cancelLabel="Keep Workbook"
        destructive
        onConfirm={handleConfirmRemoveWorkbook}
        onCancel={() => setPendingRemove(null)}
      />

      <ConfirmDialog
        open={pendingReplace !== null}
        title="Replace existing workbook?"
        description={
          pendingReplace
            ? `"${pendingReplace.bundle.workbook.fileName}" is already loaded in this session. Replace the existing workbook or keep both copies?`
            : ''
        }
        confirmLabel="Replace Existing"
        secondaryLabel="Keep Both"
        cancelLabel="Cancel Upload"
        onConfirm={handleConfirmReplaceWorkbook}
        onSecondary={handleKeepBothWorkbooks}
        onCancel={() => setPendingReplace(null)}
      />

      {/* Upload Dropzone (always open when empty or toggled open) */}
      {state.workbooks.length === 0 || showUploadDropzone || isParsing ? (
        <Card>
          <CardContent className="p-6">
            {isParsing ? (
              <LoadingState
                label={`Parsing "${parsingFileName ?? 'workbook'}"…`}
                description="Reading worksheets, detecting headers, and normalizing Excel dates/times."
              />
            ) : (
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center rounded-md border-2 border-dashed px-6 py-10 text-center transition-colors ${
                  isDragging
                    ? 'border-slate-900 bg-slate-100/80'
                    : 'border-slate-300 bg-slate-50/50 hover:border-slate-400'
                }`}
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 shadow-2xs">
                  <Upload className="h-5 w-5" aria-hidden={true} />
                </div>

                <h2 className="mt-3 text-base font-semibold text-slate-900">
                  Drop Excel attendance files here
                </h2>
                <p className="mt-1 max-w-md text-sm text-slate-600">
                  Supports <code className="rounded bg-slate-200/70 px-1 py-0.5 text-xs">.xlsx</code>{' '}
                  and <code className="rounded bg-slate-200/70 px-1 py-0.5 text-xs">.xls</code>{' '}
                  workbooks, SKSU multi-sheet exports, and generic biometric tables.
                </p>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                  <Button
                    variant="primary"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <FileSpreadsheet className="h-4 w-4" aria-hidden={true} />
                    Browse Excel Files
                  </Button>
                  <span className="text-xs text-slate-500">or drag &amp; drop multiple files</span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Loaded Workbooks Switcher & Management Bar */}
      {state.workbooks.length > 0 && activeWorkbook ? (
        <FilterPanel
          title={`Loaded Workbooks (${state.workbooks.length})`}
          description="Select an imported workbook to inspect its worksheets, employee mapping, or column configuration."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden={true} />
                Add Workbook
              </Button>
              <Tooltip content="Remove the active workbook and its extracted rows from memory" align="end">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove ${activeWorkbook.fileName}`}
                  onClick={() =>
                    setPendingRemove({ id: activeWorkbook.id, fileName: activeWorkbook.fileName })
                  }
                  className="text-red-700 hover:bg-red-50 hover:text-red-800"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden={true} />
                  Remove
                </Button>
              </Tooltip>
            </div>
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            {state.workbooks.map((workbook) => {
              const isSelected = workbook.id === activeWorkbook.id
              const isSksu = workbook.kind === 'sksu_timesheet'
              return (
                <button
                  key={workbook.id}
                  type="button"
                  onClick={() => {
                    dispatch({ type: 'SET_ACTIVE_WORKBOOK', payload: workbook.id })
                    setPage(1)
                  }}
                  className={`inline-flex items-center gap-2 rounded border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  <span className="max-w-48 truncate">{workbook.fileName}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] ${
                      isSelected ? 'bg-slate-700 text-slate-100' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {isSksu
                      ? `SKSU (${workbook.sksuData?.employeeGroups.length ?? 0})`
                      : formatFileSize(workbook.fileSize)}
                  </span>
                </button>
              )
            })}
          </div>
        </FilterPanel>
      ) : null}

      {/* Inspector Section */}
      {!activeWorkbook || !activeSheet ? (
        <ImportTemplatesSection />
      ) : activeWorkbook.kind === 'sksu_timesheet' ? (
        <SksuWorkbookInspector workbook={activeWorkbook} />
      ) : (
        <>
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
            description="Choose the worksheet, header row, and multi-sheet import behavior."
          >
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="worksheet-select"
                    className="block text-xs font-medium text-slate-700"
                  >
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
                  <label
                    htmlFor="header-row-select"
                    className="block text-xs font-medium text-slate-700"
                  >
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
        </>
      )}

      {/* Templates & Format Guide Modal */}
      <dialog
        ref={templatesDialogRef}
        aria-label="Acceptable Excel Templates and Formats"
        {...({ closedby: 'any' } as Record<string, string>)}
        onClose={() => setTemplatesDialogOpen(false)}
        className="no-print m-auto h-[min(88vh,860px)] max-h-[88vh] w-[min(64rem,calc(100vw-2rem))] max-w-none rounded-md border border-slate-200 bg-white p-0 text-slate-900 shadow-xl"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
            <div>
              <h1 className="text-base font-semibold text-slate-900">
                Acceptable Excel Templates &amp; Format Guide
              </h1>
              <p className="text-xs text-slate-600">
                Download sample spreadsheets or review accepted date, time, and workbook formats.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTemplatesDialogOpen(false)}
              autoFocus
              aria-label="Close templates dialog"
              className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden={true} />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">
            <ImportTemplatesSection />
          </div>
        </div>
      </dialog>
    </PageLayout>
  )
}
