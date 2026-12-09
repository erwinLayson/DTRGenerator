import * as XLSX from 'xlsx'
import type {
  AttendanceSourceRecord,
  ColumnMapping,
  ImportIssue,
  NormalizedTimeSlots,
  RawAttendanceRow,
  SheetData,
  SksuWorkbookData,
  UploadedWorkbook,
} from '../../types/index.ts'
import {
  buildSheetTable,
  detectColumnMapping,
  detectHeaderRowIndex,
  validateColumnMapping,
} from './columnDetection.ts'
import {
  classifyLogDirection,
  normalizeExcelDate,
  normalizeExcelTime,
} from './excelDateTime.ts'
import {
  extractSksuWorkbookData,
  isSksuTimeSheetWorkbook,
} from './sksuWorkbookParser.ts'

const ALLOWED_EXTENSIONS = ['.xlsx', '.xls']
const MAX_RECOMMENDED_FILE_BYTES = 25 * 1024 * 1024

export interface FileValidationResult {
  ok: boolean
  error?: string
  warning?: string
}

export function validateExcelFile(file: File): FileValidationResult {
  const lowerName = file.name.toLowerCase()
  const hasSupportedExtension = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext))

  if (!hasSupportedExtension) {
    return {
      ok: false,
      error: `Unsupported file format for "${file.name}". Please upload an Excel file (.xlsx or .xls).`,
    }
  }

  if (file.size === 0) {
    return {
      ok: false,
      error: `The file "${file.name}" is empty (0 bytes).`,
    }
  }

  if (file.size > MAX_RECOMMENDED_FILE_BYTES) {
    return {
      ok: true,
      warning: `"${file.name}" is larger than 25 MB. Parsing may take a few seconds in browser memory.`,
    }
  }

  return { ok: true }
}

export function reparseSheetAtHeaderRow(sheet: SheetData, headerRowIndex: number): SheetData {
  const table = buildSheetTable(sheet.rawGrid, headerRowIndex)
  const columnMapping = detectColumnMapping(table.headers)

  return {
    ...sheet,
    headerRowIndex,
    rowCount: table.rows.length,
    headers: table.headers,
    rows: table.rows,
    sampleRows: table.sampleRows,
    columnMapping,
    isEmpty: table.rows.length === 0,
  }
}

export interface ParsedWorkbookBundle {
  workbook: UploadedWorkbook
  initialSourceRecords: AttendanceSourceRecord[]
  initialIssues: ImportIssue[]
}

export async function parseExcelWorkbookBundle(file: File): Promise<ParsedWorkbookBundle> {
  let buffer: ArrayBuffer
  try {
    buffer = await file.arrayBuffer()
  } catch {
    throw new Error(`Could not read "${file.name}". Check file permissions or try selecting it again.`)
  }

  let workbook: XLSX.WorkBook
  try {
    workbook = XLSX.read(buffer, {
      type: 'array',
      cellDates: false,
      cellNF: true,
    })
  } catch {
    throw new Error(
      `Unable to parse "${file.name}". The file may be corrupted, password-protected, or not a valid Excel workbook.`,
    )
  }

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error(`"${file.name}" does not contain any worksheets.`)
  }

  const date1904 = Boolean(workbook.Workbook?.WBProps?.date1904)
  const sheets: Record<string, SheetData> = {}

  for (const sheetName of workbook.SheetNames) {
    const worksheet = workbook.Sheets[sheetName]
    if (!worksheet) continue

    const rawGrid = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
      header: 1,
      defval: '',
      blankrows: false,
      raw: true,
    })

    if (rawGrid.length === 0) {
      sheets[sheetName] = {
        name: sheetName,
        rawGrid: [],
        headerRowIndex: 0,
        rowCount: 0,
        headers: [],
        rows: [],
        sampleRows: [],
        columnMapping: detectColumnMapping([]),
        isEmpty: true,
      }
      continue
    }

    const headerRowIndex = detectHeaderRowIndex(rawGrid)
    const table = buildSheetTable(rawGrid, headerRowIndex)
    const columnMapping = detectColumnMapping(table.headers)

    sheets[sheetName] = {
      name: sheetName,
      rawGrid,
      headerRowIndex,
      rowCount: table.rows.length,
      headers: table.headers,
      rows: table.rows,
      sampleRows: table.sampleRows,
      columnMapping,
      isEmpty: table.rows.length === 0,
    }
  }

  const nonEmptySheets = workbook.SheetNames.filter((name) => !sheets[name]?.isEmpty)
  if (nonEmptySheets.length === 0) {
    throw new Error(`All worksheets in "${file.name}" appear to be empty.`)
  }

  const fileId = crypto.randomUUID()
  const isSksu = isSksuTimeSheetWorkbook(workbook)
  let sksuData: SksuWorkbookData | undefined
  let initialSourceRecords: AttendanceSourceRecord[] = []
  let initialIssues: ImportIssue[] = []

  if (isSksu) {
    const extracted = extractSksuWorkbookData(workbook, fileId, file.name, date1904)
    sksuData = extracted.sksuData
    initialSourceRecords = extracted.sourceRecords
    initialIssues = extracted.importIssues
  }

  const timeSheetName =
    workbook.SheetNames.find((name) => name.trim().toLowerCase() === 'timesheet') ??
    nonEmptySheets[0]

  const parsedWorkbook: UploadedWorkbook = {
    id: fileId,
    fileName: file.name,
    fileSize: file.size,
    uploadedAt: Date.now(),
    date1904,
    kind: isSksu ? 'sksu_timesheet' : 'generic',
    sheetNames: workbook.SheetNames,
    selectedSheet: timeSheetName,
    importStrategy: 'single_sheet',
    useSheetNameAsEmployee: false,
    sheets,
    sksuData,
  }

  return {
    workbook: parsedWorkbook,
    initialSourceRecords,
    initialIssues,
  }
}

export async function parseExcelWorkbook(file: File): Promise<UploadedWorkbook> {
  const bundle = await parseExcelWorkbookBundle(file)
  return bundle.workbook
}

function readCellString(row: Record<string, unknown>, columnName: string | null): string | undefined {
  if (!columnName) return undefined
  const value = row[columnName]
  if (value === null || value === undefined) return undefined
  const trimmed = String(value).trim()
  return trimmed.length > 0 ? trimmed : undefined
}

function extractRowWithMapping(
  row: Record<string, unknown>,
  rowNumber: number,
  file: UploadedWorkbook,
  sheetName: string,
  mapping: ColumnMapping,
): { rawRow: RawAttendanceRow; issues: ImportIssue[] } {
  const rowIssues: string[] = []
  const importIssues: ImportIssue[] = []

  const addIssue = (code: string, message: string, severity: 'error' | 'warning' = 'error') => {
    rowIssues.push(message)
    importIssues.push({
      id: `${file.id}-${sheetName}-${rowNumber}-${code}-${importIssues.length}`,
      fileId: file.id,
      fileName: file.fileName,
      sheetName,
      rowIndex: rowNumber,
      severity,
      code,
      message,
      rawRow: row,
    })
  }

  let employeeCode = readCellString(row, mapping.employeeId)
  let employeeName = readCellString(row, mapping.employeeName)
  const department = readCellString(row, mapping.department)
  const remarks = readCellString(row, mapping.remarks)

  if (!employeeCode && !employeeName && file.useSheetNameAsEmployee) {
    employeeName = sheetName
  }

  if (!employeeCode && !employeeName) {
    addIssue('missing_employee', 'Missing both Employee ID and Employee Name.')
  }

  let normalizedDate: string | undefined
  let embeddedTime: string | undefined

  if (mapping.date) {
    const rawDate = row[mapping.date]
    const dateRes = normalizeExcelDate(rawDate, file.date1904)
    if (dateRes.ok) {
      normalizedDate = dateRes.date
      embeddedTime = dateRes.embeddedTime
    } else {
      addIssue('invalid_date', dateRes.reason)
    }
  } else if (mapping.timestamp) {
    const rawTimestamp = row[mapping.timestamp]
    const tsDateRes = normalizeExcelDate(rawTimestamp, file.date1904)
    if (tsDateRes.ok) {
      normalizedDate = tsDateRes.date
      embeddedTime = tsDateRes.embeddedTime
    } else {
      addIssue('invalid_date', `Timestamp date error: ${tsDateRes.reason}`)
    }
  } else {
    addIssue('missing_date_mapping', 'No Date or Timestamp column is mapped.')
  }

  let normalizedTime: string | undefined
  let period: 'AM' | 'PM' | undefined
  let logDirection: 'IN' | 'OUT' | 'UNKNOWN' | undefined
  const slots: NormalizedTimeSlots = {}

  if (mapping.timestamp) {
    const rawTs = row[mapping.timestamp]
    const tsTimeRes = normalizeExcelTime(rawTs)
    if (tsTimeRes.ok) {
      normalizedTime = tsTimeRes.time
      period = tsTimeRes.period
    } else if (embeddedTime) {
      normalizedTime = embeddedTime
      const hour = Number(embeddedTime.split(':')[0])
      period = hour < 12 ? 'AM' : 'PM'
    } else {
      addIssue('invalid_time', `Timestamp time error: ${tsTimeRes.reason}`)
    }

    logDirection = mapping.logType ? classifyLogDirection(row[mapping.logType]) : 'UNKNOWN'
  }

  const slotPairs: Array<{
    key: keyof NormalizedTimeSlots
    column: string | null
    label: string
  }> = [
    { key: 'timeIn', column: mapping.timeIn, label: 'Time In' },
    { key: 'timeOut', column: mapping.timeOut, label: 'Time Out' },
    { key: 'amIn', column: mapping.amIn, label: 'AM Arrival' },
    { key: 'amOut', column: mapping.amOut, label: 'AM Departure' },
    { key: 'pmIn', column: mapping.pmIn, label: 'PM Arrival' },
    { key: 'pmOut', column: mapping.pmOut, label: 'PM Departure' },
  ]

  let hasAnySlotValue = false
  for (const slot of slotPairs) {
    if (!slot.column) continue
    const rawCell = row[slot.column]
    if (rawCell === null || rawCell === undefined || String(rawCell).trim() === '') {
      continue
    }

    const parsed = normalizeExcelTime(rawCell)
    if (parsed.ok) {
      slots[slot.key] = parsed.time
      hasAnySlotValue = true
    } else {
      addIssue('invalid_time', `${slot.label}: ${parsed.reason}`)
    }
  }

  if (!normalizedTime && !hasAnySlotValue) {
    addIssue('missing_time', 'Row contains no valid time entries.')
  }

  if (!normalizedTime && slots.timeIn && !slots.timeOut && mapping.logType) {
    normalizedTime = slots.timeIn
    const hour = Number(slots.timeIn.split(':')[0])
    period = hour < 12 ? 'AM' : 'PM'
    logDirection = classifyLogDirection(row[mapping.logType])
  }

  const rawRow: RawAttendanceRow = {
    id: `${file.id}-${sheetName}-${rowNumber}`,
    fileId: file.id,
    fileName: file.fileName,
    sheetName,
    rowIndex: rowNumber,
    employeeCode,
    employeeName,
    department,
    normalizedDate,
    normalizedTime,
    logDirection,
    period,
    slots: Object.keys(slots).length > 0 ? slots : undefined,
    remarks,
    rawValues: row,
    status: rowIssues.length === 0 ? 'valid' : 'invalid',
    issues: rowIssues,
  }

  return { rawRow, issues: importIssues }
}

export function extractWorkbookAttendanceRows(workbooks: UploadedWorkbook[]): {
  rawRows: RawAttendanceRow[]
  importIssues: ImportIssue[]
} {
  const rawRows: RawAttendanceRow[] = []
  const importIssues: ImportIssue[] = []

  for (const workbook of workbooks) {
    if (workbook.kind === 'sksu_timesheet') {
      continue
    }

    const targetSheetNames =
      workbook.importStrategy === 'all_sheets'
        ? workbook.sheetNames.filter((name) => !workbook.sheets[name]?.isEmpty)
        : [workbook.selectedSheet]

    for (const sheetName of targetSheetNames) {
      const sheet = workbook.sheets[sheetName]
      if (!sheet || sheet.isEmpty) {
        importIssues.push({
          id: `${workbook.id}-${sheetName}-empty`,
          fileId: workbook.id,
          fileName: workbook.fileName,
          sheetName,
          rowIndex: 0,
          severity: 'warning',
          code: 'empty_worksheet',
          message: `Worksheet "${sheetName}" is empty and has no rows to import.`,
        })
        continue
      }

      const mappingCheck = validateColumnMapping(
        sheet.columnMapping,
        workbook.useSheetNameAsEmployee,
      )
      if (!mappingCheck.valid) {
        importIssues.push({
          id: `${workbook.id}-${sheetName}-mapping`,
          fileId: workbook.id,
          fileName: workbook.fileName,
          sheetName,
          rowIndex: 0,
          severity: 'error',
          code: 'missing_required_columns',
          message: `Worksheet "${sheetName}" is missing required column mappings: ${mappingCheck.missingFields.join('; ')}.`,
        })
        continue
      }

      for (let i = 0; i < sheet.rows.length; i++) {
        const excelRowNumber = sheet.headerRowIndex + 2 + i
        const { rawRow, issues } = extractRowWithMapping(
          sheet.rows[i],
          excelRowNumber,
          workbook,
          sheetName,
          sheet.columnMapping,
        )
        rawRows.push(rawRow)
        importIssues.push(...issues)
      }
    }
  }

  return { rawRows, importIssues }
}
