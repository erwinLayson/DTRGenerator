import {
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  Trash2,
  Upload,
} from 'lucide-react'
import { useCallback, useId, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertDialog,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  LoadingState,
  PageHeader,
  PageLayout,
  Tooltip,
} from '../../components/ui/index.ts'
import { useAppState } from '../../hooks/useAppState.ts'
import { useToast } from '../../hooks/useToast.ts'
import type { AttendanceSourceRecord, ImportIssue, UploadedWorkbook } from '../../types/index.ts'
import { formatFileSize, formatTimestamp } from '../../utils/format.ts'
import { ImportTemplatesSection } from './ImportTemplatesSection.tsx'
import { parseExcelWorkbookBundle, validateExcelFile } from './excelParser.ts'

export function UploadExcelPage() {
  const { state, dispatch } = useAppState()
  const { toast } = useToast()
  const navigate = useNavigate()

  const fileInputId = useId()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [isDragging, setIsDragging] = useState(false)
  const [isParsing, setIsParsing] = useState(false)
  const [parsingFileName, setParsingFileName] = useState<string | null>(null)
  const [uploadErrors, setUploadErrors] = useState<string[]>([])
  const [pendingRemove, setPendingRemove] = useState<{ id: string; fileName: string } | null>(null)
  const [pendingReplace, setPendingReplace] = useState<{
    existingId: string
    bundle: {
      workbook: UploadedWorkbook
      initialSourceRecords: AttendanceSourceRecord[]
      initialIssues: ImportIssue[]
    }
  } | null>(null)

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
        toast.success(
          `${addedCount} workbook${addedCount > 1 ? 's' : ''} imported`,
          'Review detected columns and normalized dates in Imported Data.',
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
    toast.success(
      'Workbook replaced',
      `Replaced "${pendingReplace.bundle.workbook.fileName}" and refreshed attendance records.`,
    )
    setPendingReplace(null)
  }

  const handleKeepBothWorkbooks = () => {
    if (!pendingReplace) return
    dispatch({ type: 'ADD_WORKBOOK_BUNDLE', payload: pendingReplace.bundle })
    toast.success(
      'Workbook added',
      `Added another copy of "${pendingReplace.bundle.workbook.fileName}" to this session.`,
    )
    setPendingReplace(null)
  }

  return (
    <PageLayout>
      <PageHeader
        title="Upload Excel"
        description="Select or drop .xlsx / .xls attendance workbooks. All parsing happens locally in your browser memory."
        actions={
          state.workbooks.length > 0 ? (
            <Link to="/imported-data">
              <Button variant="primary">
                Review Imported Data
                <ArrowRight className="h-4 w-4" aria-hidden={true} />
              </Button>
            </Link>
          ) : null
        }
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

      {/* Drag & Drop Upload Zone */}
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
              className={`flex flex-col items-center justify-center rounded-md border-2 border-dashed px-6 py-12 text-center transition-colors ${
                isDragging
                  ? 'border-slate-900 bg-slate-100/80'
                  : 'border-slate-300 bg-slate-50/50 hover:border-slate-400'
              }`}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 shadow-2xs">
                <Upload className="h-5 w-5" aria-hidden={true} />
              </div>

              <h2 className="mt-4 text-base font-semibold text-slate-900">
                Drop Excel attendance files here
              </h2>
              <p className="mt-1 max-w-md text-sm text-slate-600">
                Supports <code className="rounded bg-slate-200/70 px-1 py-0.5 text-xs">.xlsx</code>{' '}
                and <code className="rounded bg-slate-200/70 px-1 py-0.5 text-xs">.xls</code>{' '}
                workbooks, single or multiple worksheets, and mixed biometric or summary formats.
              </p>

              <input
                ref={fileInputRef}
                id={fileInputId}
                type="file"
                accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                multiple
                onChange={handleFileInputChange}
                className="visually-hidden"
              />

              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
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

      {/* Loaded Workbooks List */}
      {state.workbooks.length > 0 ? (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Loaded Workbooks ({state.workbooks.length})</CardTitle>
                <CardDescription>
                  Select a workbook to inspect its worksheets, adjust column mappings, or review
                  flagged rows.
                </CardDescription>
              </div>
              <Link to="/imported-data">
                <Button variant="outline" size="sm">
                  Open Mapping &amp; Preview
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden={true} />
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent className="divide-y divide-slate-200 p-0">
            {state.workbooks.map((workbook) => {
              const nonEmptyCount = workbook.sheetNames.filter(
                (name) => !workbook.sheets[name]?.isEmpty,
              ).length
              const isSksu = workbook.kind === 'sksu_timesheet'
              const sksuRows = state.sourceAttendanceRecords.filter(
                (row) => row.fileId === workbook.id,
              )
              const fileRows = state.rawRows.filter((row) => row.fileId === workbook.id)
              const validCount = isSksu
                ? sksuRows.filter((row) => row.status === 'complete').length
                : fileRows.filter((row) => row.status === 'valid').length
              const invalidCount = isSksu
                ? sksuRows.filter(
                    (row) => row.status === 'incomplete' || row.status === 'invalid',
                  ).length
                : fileRows.filter((row) => row.status === 'invalid').length

              return (
                <div
                  key={workbook.id}
                  className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-700">
                      <FileSpreadsheet className="h-4 w-4" aria-hidden={true} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {workbook.fileName}
                        </p>
                        <Badge variant="neutral">{formatFileSize(workbook.fileSize)}</Badge>
                        {isSksu ? (
                          <Badge variant="info">
                            SKSU TimeSheet ({workbook.sksuData?.employeeGroups.length ?? 0}{' '}
                            employees)
                          </Badge>
                        ) : null}
                        {workbook.date1904 ? (
                          <Badge variant="info">1904 Date System</Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {nonEmptyCount} of {workbook.sheetNames.length} worksheet(s) with data •
                        Uploaded {formatTimestamp(workbook.uploadedAt)}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3" aria-hidden={true} />
                          {validCount} {isSksu ? 'complete log(s)' : 'valid row(s)'}
                        </Badge>
                        {invalidCount > 0 ? (
                          <Badge variant="warning">
                            {invalidCount} {isSksu ? 'incomplete/flagged' : 'flagged row(s)'}
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isSksu ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          dispatch({ type: 'SET_ACTIVE_WORKBOOK', payload: workbook.id })
                          navigate('/employees')
                        }}
                      >
                        View Employees
                      </Button>
                    ) : null}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        dispatch({ type: 'SET_ACTIVE_WORKBOOK', payload: workbook.id })
                        navigate('/imported-data')
                      }}
                    >
                      Inspect Data
                    </Button>
                    <Tooltip content="Remove this workbook and its extracted records from memory">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove ${workbook.fileName}`}
                        onClick={() =>
                          setPendingRemove({ id: workbook.id, fileName: workbook.fileName })
                        }
                        className="text-red-700 hover:bg-red-50 hover:text-red-800"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden={true} />
                        Remove
                      </Button>
                    </Tooltip>
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      ) : null}

      {/* Acceptable Excel Templates & Format Guide */}
      <ImportTemplatesSection />
    </PageLayout>
  )
}
