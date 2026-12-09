import * as XLSX from 'xlsx'
import type {
  AttendanceFlag,
  AttendanceSourceRecord,
  ImportIssue,
  ScheduleSheetEntry,
  SksuWorkbookData,
  TimeSheetEmployeeGroup,
  TimeSheetSummaryRow,
  WorkEmployeeMetadata,
} from '../../types/index.ts'
import { mapTimeSheetGroupsToWorkMetadata } from '../employees/employeeMapping.ts'
import {
  normalizeExcelDate,
  normalizeExcelTime,
  parseMonthDayWithFallbackYear,
} from './excelDateTime.ts'

function findSheetName(workbook: XLSX.WorkBook, target: string): string | undefined {
  const lowerTarget = target.toLowerCase()
  return workbook.SheetNames.find((name) => name.trim().toLowerCase() === lowerTarget)
}

function getCell(ws: XLSX.WorkSheet, rowIdx: number, colIdx: number): XLSX.CellObject | undefined {
  const addr = XLSX.utils.encode_cell({ r: rowIdx, c: colIdx })
  return ws[addr] as XLSX.CellObject | undefined
}

function getCellText(ws: XLSX.WorkSheet, rowIdx: number, colIdx: number): string {
  const cell = getCell(ws, rowIdx, colIdx)
  if (!cell) return ''
  if (cell.w !== undefined && String(cell.w).trim() !== '') {
    return String(cell.w).trim()
  }
  if (cell.v !== undefined && cell.v !== null) {
    return String(cell.v).trim()
  }
  return ''
}

function getMergedOwnerText(ws: XLSX.WorkSheet, rowIdx: number, colIdx: number): string {
  const direct = getCellText(ws, rowIdx, colIdx)
  if (direct) return direct

  const merges = ws['!merges'] ?? []
  for (const range of merges) {
    if (
      rowIdx >= range.s.r &&
      rowIdx <= range.e.r &&
      colIdx >= range.s.c &&
      colIdx <= range.e.c
    ) {
      return getCellText(ws, range.s.r, range.s.c)
    }
  }
  return ''
}

function getSheetDimensions(ws: XLSX.WorkSheet): { maxRow: number; maxCol: number } {
  const ref = ws['!ref']
  if (!ref) return { maxRow: -1, maxCol: -1 }
  const range = XLSX.utils.decode_range(ref)
  return { maxRow: range.e.r, maxCol: range.e.c }
}

/**
 * Checks if a workbook matches the SKSU Internship structured 3-sheet format:
 * Work + TimeSheet (grouped Time In / Time Out columns) + Schedule.
 */
export function isSksuTimeSheetWorkbook(workbook: XLSX.WorkBook): boolean {
  const workName = findSheetName(workbook, 'Work')
  const timeSheetName = findSheetName(workbook, 'TimeSheet')
  if (!workName || !timeSheetName) return false

  const timeSheet = workbook.Sheets[timeSheetName]
  if (!timeSheet) return false

  const groups = detectTimeSheetEmployeeGroups(timeSheet)
  return groups.length > 0
}

/**
 * Dynamically detects employee column groups in the TimeSheet worksheet
 * by scanning Row 2 (index 1) for Time In / Time Out column pairs and stopping
 * before summary columns (e.g. Date Count / Required / Total).
 */
export function detectTimeSheetEmployeeGroups(
  ws: XLSX.WorkSheet,
): TimeSheetEmployeeGroup[] {
  const { maxCol } = getSheetDimensions(ws)
  if (maxCol < 3) return []

  const groups: TimeSheetEmployeeGroup[] = []

  for (let c = 2; c <= maxCol - 1; c++) {
    const topLabel = getMergedOwnerText(ws, 0, c)
    const subLabel = getCellText(ws, 1, c)

    if (
      /date\s*count/i.test(topLabel) ||
      /required/i.test(subLabel) ||
      /total/i.test(subLabel)
    ) {
      break
    }

    const nextSubLabel = getCellText(ws, 1, c + 1)
    if (/^time\s*in$/i.test(subLabel) && /^time\s*out$/i.test(nextSubLabel)) {
      const groupLabel = topLabel || `Employee ${groups.length + 1}`

      // Check if c+2 is the calculated hours column (no subheader in Row 2 and not a new Time In)
      let hoursCol: number | undefined
      if (c + 2 <= maxCol) {
        const col2Top = getCellText(ws, 0, c + 2)
        const col2Sub = getCellText(ws, 1, c + 2)
        if (!col2Top && !col2Sub) {
          hoursCol = c + 2
        }
      }

      groups.push({
        id: `group-${groups.length + 1}-${groupLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        groupLabel,
        startCol: c,
        timeInCol: c,
        timeOutCol: c + 1,
        hoursCol,
        matchConfidence: 'unmatched',
      })

      c += hoursCol !== undefined ? 2 : 1
    }
  }

  return groups
}

export function parseWorkWorksheet(ws: XLSX.WorkSheet): WorkEmployeeMetadata[] {
  const { maxRow } = getSheetDimensions(ws)
  if (maxRow < 1) return []

  const entries: WorkEmployeeMetadata[] = []
  for (let r = 1; r <= maxRow; r++) {
    const fullName = getCellText(ws, r, 0)
    const tbiProject = getCellText(ws, r, 1)
    const capstoneTitle = getCellText(ws, r, 2)

    if (!fullName && !tbiProject && !capstoneTitle) continue
    if (/^name\b/i.test(fullName)) continue

    entries.push({
      id: `work-emp-${r + 1}`,
      rowIndex: r + 1,
      fullName,
      tbiProject: tbiProject || undefined,
      capstoneTitle: capstoneTitle || undefined,
    })
  }

  return entries
}

function resolveReferenceYear(
  timeSheet: XLSX.WorkSheet,
  date1904: boolean,
): { year: number; summaryReferenceDate?: string } {
  const { maxRow, maxCol } = getSheetDimensions(timeSheet)

  // Inspect summary header area (e.g. T1 = "October 30, 2026")
  for (let c = 15; c <= Math.min(maxCol, 26); c++) {
    const label = getCellText(timeSheet, 0, c)
    if (/date\s*count/i.test(label) && c + 1 <= maxCol) {
      const refCell = getCell(timeSheet, 0, c + 1)
      if (refCell) {
        const parsed = normalizeExcelDate(refCell.v ?? refCell.w, date1904)
        if (parsed.ok) {
          return {
            year: Number(parsed.date.slice(0, 4)),
            summaryReferenceDate: parsed.date,
          }
        }
      }
    }
  }

  // Fallback: inspect first valid Excel serial date in Column A
  for (let r = 2; r <= Math.min(maxRow, 20); r++) {
    const cell = getCell(timeSheet, r, 0)
    if (cell && typeof cell.v === 'number') {
      const parsed = normalizeExcelDate(cell.v, date1904)
      if (parsed.ok) {
        return { year: Number(parsed.date.slice(0, 4)) }
      }
    }
  }

  return { year: new Date().getFullYear() }
}

export function parseScheduleWorksheet(
  ws: XLSX.WorkSheet,
  date1904: boolean,
  fallbackYear: number,
): ScheduleSheetEntry[] {
  const { maxRow } = getSheetDimensions(ws)
  if (maxRow < 0) return []

  const entries: ScheduleSheetEntry[] = []
  for (let r = 0; r <= maxRow; r++) {
    const dateCell = getCell(ws, r, 0)
    const weekday = getCellText(ws, r, 1)
    const rawDate = getCellText(ws, r, 0)

    if (!rawDate && !weekday) continue
    if (/^date$/i.test(rawDate)) continue

    let normalizedDate: string | undefined
    if (dateCell && dateCell.v !== undefined && dateCell.v !== null && dateCell.v !== '') {
      const direct = normalizeExcelDate(dateCell.v, date1904)
      if (direct.ok) {
        normalizedDate = direct.date
      } else if (typeof dateCell.v === 'string' || rawDate) {
        const fallback = parseMonthDayWithFallbackYear(rawDate || String(dateCell.v), fallbackYear)
        if (fallback.ok) normalizedDate = fallback.date
      }
    }

    entries.push({
      rowIndex: r + 1,
      date: normalizedDate,
      rawDate: rawDate || String(dateCell?.v ?? ''),
      weekday: weekday || undefined,
    })
  }

  return entries
}

function parseSummaryBlock(ws: XLSX.WorkSheet): TimeSheetSummaryRow[] {
  const { maxRow, maxCol } = getSheetDimensions(ws)
  let summaryStartCol = -1

  for (let c = 0; c <= maxCol; c++) {
    if (/date\s*count/i.test(getCellText(ws, 0, c)) || /^required$/i.test(getCellText(ws, 1, c))) {
      summaryStartCol = /^required$/i.test(getCellText(ws, 1, c)) ? Math.max(0, c - 1) : c
      break
    }
  }

  if (summaryStartCol < 0) return []

  const rows: TimeSheetSummaryRow[] = []
  for (let r = 2; r <= Math.min(maxRow, 20); r++) {
    const label = getCellText(ws, r, summaryStartCol)
    if (!label) continue

    const toNum = (colOffset: number): number | undefined => {
      const cell = getCell(ws, r, summaryStartCol + colOffset)
      if (!cell || typeof cell.v !== 'number') return undefined
      return Number(cell.v.toFixed(2))
    }

    rows.push({
      label,
      requiredHours: toNum(1),
      totalHours: toNum(2),
      remainingHours: toNum(3),
      remainingDays: toNum(4),
      rawRow: {
        label,
        required: getCellText(ws, r, summaryStartCol + 1),
        total: getCellText(ws, r, summaryStartCol + 2),
        remaining: getCellText(ws, r, summaryStartCol + 3),
        days: getCellText(ws, r, summaryStartCol + 4),
      },
    })
  }

  return rows
}

function readTimeCellRaw(ws: XLSX.WorkSheet, rowIdx: number, colIdx: number): {
  hasValue: boolean
  rawValue: unknown
  sourceDisplay: string | undefined
} {
  const cell = getCell(ws, rowIdx, colIdx)
  if (!cell || cell.v === undefined || cell.v === null || String(cell.v).trim() === '') {
    return { hasValue: false, rawValue: '', sourceDisplay: undefined }
  }
  const sourceDisplay =
    cell.w !== undefined && String(cell.w).trim() !== ''
      ? String(cell.w).trim()
      : String(cell.v).trim()
  return { hasValue: true, rawValue: cell.v, sourceDisplay }
}

export interface SksuExtractionResult {
  sksuData: SksuWorkbookData
  sourceRecords: AttendanceSourceRecord[]
  importIssues: ImportIssue[]
}

export function extractSksuWorkbookData(
  workbook: XLSX.WorkBook,
  fileId: string,
  fileName: string,
  date1904: boolean,
): SksuExtractionResult {
  const workName = findSheetName(workbook, 'Work')
  const timeSheetName = findSheetName(workbook, 'TimeSheet') ?? 'TimeSheet'
  const scheduleName = findSheetName(workbook, 'Schedule')

  const workMetadata = workName ? parseWorkWorksheet(workbook.Sheets[workName]) : []
  const timeSheet = workbook.Sheets[timeSheetName]

  const { year: referenceYear, summaryReferenceDate } = resolveReferenceYear(
    timeSheet,
    date1904,
  )

  const rawGroups = detectTimeSheetEmployeeGroups(timeSheet)
  const mappedGroups = mapTimeSheetGroupsToWorkMetadata(rawGroups, workMetadata)

  // Assign stable employee IDs to each group (using matched Work metadata ID if unique, else group ID)
  const employeeGroups: TimeSheetEmployeeGroup[] = mappedGroups.map((group) => ({
    ...group,
    matchedEmployeeId: group.matchedWorkMetadataId ?? group.id,
  }))

  const scheduleEntries = scheduleName
    ? parseScheduleWorksheet(workbook.Sheets[scheduleName], date1904, referenceYear)
    : []

  const summaryRows = parseSummaryBlock(timeSheet)

  const { maxRow } = getSheetDimensions(timeSheet)
  const sourceRecords: AttendanceSourceRecord[] = []
  const importIssues: ImportIssue[] = []

  // Flag any unmatched or partial employee groups for manual mapping
  for (const group of employeeGroups) {
    if (group.matchConfidence === 'unmatched') {
      importIssues.push({
        id: `${fileId}-group-${group.id}`,
        fileId,
        fileName,
        sheetName: timeSheetName,
        rowIndex: 1,
        severity: 'warning',
        code: 'unmatched_employee_group',
        message: `TimeSheet employee group "${group.groupLabel}" could not be matched to the Work worksheet. Please assign manually.`,
      })
    } else if (group.matchConfidence === 'partial') {
      importIssues.push({
        id: `${fileId}-group-${group.id}`,
        fileId,
        fileName,
        sheetName: timeSheetName,
        rowIndex: 1,
        severity: 'warning',
        code: 'partial_employee_match',
        message: `TimeSheet employee group "${group.groupLabel}" had a partial/ambiguous match in the Work worksheet. Please verify.`,
      })
    }
  }

  for (let r = 2; r <= maxRow; r++) {
    const dateCell = getCell(timeSheet, r, 0)
    const weekday = getCellText(timeSheet, r, 1)
    const sourceDateRaw = getCellText(timeSheet, r, 0)

    const hasAnyEmployeeCell = employeeGroups.some(
      (g) =>
        readTimeCellRaw(timeSheet, r, g.timeInCol).hasValue ||
        readTimeCellRaw(timeSheet, r, g.timeOutCol).hasValue,
    )

    if (!sourceDateRaw && !weekday && !hasAnyEmployeeCell) {
      continue
    }

    let normalizedDate: string | undefined
    let year: number | undefined
    let month: number | undefined
    let dateError: string | undefined

    if (dateCell && dateCell.v !== undefined && dateCell.v !== null && dateCell.v !== '') {
      const parsedDate = normalizeExcelDate(dateCell.v, date1904)
      if (parsedDate.ok) {
        normalizedDate = parsedDate.date
      } else {
        const fallback = parseMonthDayWithFallbackYear(
          sourceDateRaw || String(dateCell.v),
          referenceYear,
        )
        if (fallback.ok) {
          normalizedDate = fallback.date
        } else {
          dateError = parsedDate.reason
        }
      }
    } else if (sourceDateRaw) {
      const fallback = parseMonthDayWithFallbackYear(sourceDateRaw, referenceYear)
      if (fallback.ok) {
        normalizedDate = fallback.date
      } else {
        dateError = fallback.reason
      }
    } else {
      dateError = 'Missing date cell in Column A.'
    }

    if (normalizedDate) {
      year = Number(normalizedDate.slice(0, 4))
      month = Number(normalizedDate.slice(5, 7))
    }

    const excelRowNum = r + 1

    for (const group of employeeGroups) {
      const employeeId = group.matchedEmployeeId ?? group.id
      const timeInCell = readTimeCellRaw(timeSheet, r, group.timeInCol)
      const timeOutCell = readTimeCellRaw(timeSheet, r, group.timeOutCol)

      let sourceHoursCached: number | undefined
      if (group.hoursCol !== undefined) {
        const hoursCell = getCell(timeSheet, r, group.hoursCol)
        if (hoursCell && typeof hoursCell.v === 'number' && Number.isFinite(hoursCell.v)) {
          sourceHoursCached = Number(hoursCell.v.toFixed(2))
        }
      }

      const flags: AttendanceFlag[] = []
      const flagMessages: string[] = []

      if (dateError) {
        flags.push('invalid_date')
        flagMessages.push(dateError)
      }

      // Case 1: Empty row (weekend or unlogged day)
      if (!timeInCell.hasValue && !timeOutCell.hasValue) {
        sourceRecords.push({
          id: `${fileId}-${group.id}-r${excelRowNum}`,
          fileId,
          fileName,
          sheetName: timeSheetName,
          rowIndex: excelRowNum,
          employeeId,
          employeeGroupLabel: group.groupLabel,
          date: normalizedDate,
          year,
          month,
          weekday: weekday || undefined,
          sourceDateRaw,
          sourceHoursCached,
          calculatedHours: null,
          isManuallyEdited: false,
          status: dateError ? 'invalid' : 'empty',
          flags,
          flagMessages,
        })
        continue
      }

      // Parse Time In & Time Out when present
      let normalizedTimeIn: string | undefined
      let normalizedTimeInDisplay: string | undefined
      let inTotalSeconds: number | undefined

      if (timeInCell.hasValue) {
        const parsedIn = normalizeExcelTime(timeInCell.rawValue)
        if (parsedIn.ok) {
          normalizedTimeIn = parsedIn.time
          normalizedTimeInDisplay = parsedIn.display12h
          inTotalSeconds = parsedIn.totalSeconds
        } else if (timeInCell.sourceDisplay) {
          const parsedDisplay = normalizeExcelTime(timeInCell.sourceDisplay)
          if (parsedDisplay.ok) {
            normalizedTimeIn = parsedDisplay.time
            normalizedTimeInDisplay = parsedDisplay.display12h
            inTotalSeconds = parsedDisplay.totalSeconds
          } else {
            flags.push('invalid_time')
            flagMessages.push(`Invalid Time In (${timeInCell.sourceDisplay}): ${parsedIn.reason}`)
          }
        } else {
          flags.push('invalid_time')
          flagMessages.push(`Invalid Time In: ${parsedIn.reason}`)
        }
      } else {
        flags.push('missing_time_in')
        flagMessages.push('Missing Time In entry.')
      }

      let normalizedTimeOut: string | undefined
      let normalizedTimeOutDisplay: string | undefined
      let outTotalSeconds: number | undefined

      if (timeOutCell.hasValue) {
        const parsedOut = normalizeExcelTime(timeOutCell.rawValue)
        if (parsedOut.ok) {
          normalizedTimeOut = parsedOut.time
          normalizedTimeOutDisplay = parsedOut.display12h
          outTotalSeconds = parsedOut.totalSeconds
        } else if (timeOutCell.sourceDisplay) {
          const parsedDisplay = normalizeExcelTime(timeOutCell.sourceDisplay)
          if (parsedDisplay.ok) {
            normalizedTimeOut = parsedDisplay.time
            normalizedTimeOutDisplay = parsedDisplay.display12h
            outTotalSeconds = parsedDisplay.totalSeconds
          } else {
            flags.push('invalid_time')
            flagMessages.push(`Invalid Time Out (${timeOutCell.sourceDisplay}): ${parsedOut.reason}`)
          }
        } else {
          flags.push('invalid_time')
          flagMessages.push(`Invalid Time Out: ${parsedOut.reason}`)
        }
      } else {
        flags.push('missing_time_out')
        flagMessages.push(
          sourceHoursCached !== undefined && sourceHoursCached < 0
            ? `Missing Time Out entry (Excel formula cached ${sourceHoursCached.toFixed(2)} hrs ignored).`
            : 'Missing Time Out entry.',
        )
      }

      let calculatedHours: number | null = null
      if (inTotalSeconds !== undefined && outTotalSeconds !== undefined) {
        if (outTotalSeconds <= inTotalSeconds) {
          flags.push('negative_duration')
          flagMessages.push('Time Out is earlier than or equal to Time In.')
        } else {
          calculatedHours = Number(((outTotalSeconds - inTotalSeconds) / 3600).toFixed(2))
          if (
            sourceHoursCached !== undefined &&
            Math.abs(sourceHoursCached - calculatedHours) > 0.05
          ) {
            flags.push('hours_mismatch')
            flagMessages.push(
              `Excel cached hours (${sourceHoursCached.toFixed(2)}) differs from calculated duration (${calculatedHours.toFixed(2)}).`,
            )
          }
        }
      }

      const hasInvalid = flags.some((f) =>
        ['invalid_date', 'invalid_time', 'negative_duration'].includes(f),
      )
      const hasIncomplete = flags.some((f) =>
        ['missing_time_in', 'missing_time_out'].includes(f),
      )

      const status = hasInvalid ? 'invalid' : hasIncomplete ? 'incomplete' : 'complete'

      if (flags.length > 0) {
        importIssues.push({
          id: `${fileId}-${group.id}-r${excelRowNum}-issue`,
          fileId,
          fileName,
          sheetName: timeSheetName,
          rowIndex: excelRowNum,
          severity: hasInvalid || hasIncomplete ? 'error' : 'warning',
          code: flags[0],
          message: `${group.groupLabel} (${normalizedDate ?? sourceDateRaw}, Row ${excelRowNum}): ${flagMessages.join(' ')}`,
        })
      }

      sourceRecords.push({
        id: `${fileId}-${group.id}-r${excelRowNum}`,
        fileId,
        fileName,
        sheetName: timeSheetName,
        rowIndex: excelRowNum,
        employeeId,
        employeeGroupLabel: group.groupLabel,
        date: normalizedDate,
        year,
        month,
        weekday: weekday || undefined,
        sourceDateRaw,
        sourceTimeIn:
          timeInCell.sourceDisplay && !/^0\.\d+$/.test(timeInCell.sourceDisplay)
            ? timeInCell.sourceDisplay
            : normalizedTimeInDisplay,
        sourceTimeOut:
          timeOutCell.sourceDisplay && !/^0\.\d+$/.test(timeOutCell.sourceDisplay)
            ? timeOutCell.sourceDisplay
            : normalizedTimeOutDisplay,
        sourceHoursCached,
        normalizedTimeIn,
        normalizedTimeInDisplay,
        normalizedTimeOut,
        normalizedTimeOutDisplay,
        calculatedHours,
        isManuallyEdited: false,
        status,
        flags,
        flagMessages,
      })
    }
  }

  return {
    sksuData: {
      workMetadata,
      employeeGroups,
      scheduleEntries,
      summaryReferenceDate,
      summaryRows,
      referenceYear,
    },
    sourceRecords,
    importIssues,
  }
}
