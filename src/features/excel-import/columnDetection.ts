import type { ColumnMapping } from '../../types/index.ts'

export const EMPTY_COLUMN_MAPPING: ColumnMapping = {
  employeeId: null,
  employeeName: null,
  department: null,
  date: null,
  timestamp: null,
  timeIn: null,
  timeOut: null,
  amIn: null,
  amOut: null,
  pmIn: null,
  pmOut: null,
  logType: null,
  remarks: null,
}

type MappingField = keyof ColumnMapping

interface HeaderRule {
  field: MappingField
  exact: string[]
  includes: string[]
}

const HEADER_RULES: HeaderRule[] = [
  {
    field: 'employeeId',
    exact: [
      'employee id',
      'emp id',
      'emp no',
      'employee no',
      'id no',
      'id number',
      'biometric id',
      'badge no',
      'badge number',
      'pin',
      'user id',
      'acct no',
      'account no',
      'staff id',
      'id',
    ],
    includes: ['emp id', 'employee id', 'biometric', 'badge', 'emp no', 'user id', 'acct no'],
  },
  {
    field: 'employeeName',
    exact: [
      'employee name',
      'full name',
      'name',
      'emp name',
      'personnel name',
      'staff name',
      'employee',
      'worker name',
    ],
    includes: ['employee name', 'full name', 'emp name', 'staff name', 'personnel'],
  },
  {
    field: 'department',
    exact: ['department', 'dept', 'office', 'division', 'unit', 'section'],
    includes: ['department', 'division', 'office'],
  },
  {
    field: 'timestamp',
    exact: [
      'date/time',
      'datetime',
      'date time',
      'timestamp',
      'punch time',
      'log time',
      'clock time',
      'time/date',
    ],
    includes: ['date/time', 'datetime', 'timestamp', 'punch time'],
  },
  {
    field: 'date',
    exact: ['date', 'work date', 'log date', 'attendance date', 'dtr date', 'day'],
    includes: ['work date', 'log date', 'attendance date', 'date'],
  },
  {
    field: 'amIn',
    exact: ['am in', 'am arrival', 'morning in', 'in am', 'time in am', 'am time in'],
    includes: ['am in', 'am arrival', 'morning in', 'time in am'],
  },
  {
    field: 'amOut',
    exact: ['am out', 'am departure', 'morning out', 'out am', 'time out am', 'am time out', 'lunch out'],
    includes: ['am out', 'am departure', 'morning out', 'time out am', 'lunch out'],
  },
  {
    field: 'pmIn',
    exact: ['pm in', 'pm arrival', 'afternoon in', 'in pm', 'time in pm', 'pm time in', 'lunch in'],
    includes: ['pm in', 'pm arrival', 'afternoon in', 'time in pm', 'lunch in'],
  },
  {
    field: 'pmOut',
    exact: ['pm out', 'pm departure', 'afternoon out', 'out pm', 'time out pm', 'pm time out'],
    includes: ['pm out', 'pm departure', 'afternoon out', 'time out pm'],
  },
  {
    field: 'timeIn',
    exact: ['time in', 'in', 'clock in', 'check in', 'arrival', 'punch in', 'time_in', 'time'],
    includes: ['time in', 'clock in', 'check in', 'arrival', 'punch in'],
  },
  {
    field: 'timeOut',
    exact: ['time out', 'out', 'clock out', 'check out', 'departure', 'punch out', 'time_out'],
    includes: ['time out', 'clock out', 'check out', 'departure', 'punch out'],
  },
  {
    field: 'logType',
    exact: ['log type', 'punch state', 'state', 'type', 'status', 'in/out', 'mode', 'c/state'],
    includes: ['log type', 'punch state', 'c/state', 'in/out', 'direction'],
  },
  {
    field: 'remarks',
    exact: ['remarks', 'notes', 'note', 'comment', 'comments', 'observation'],
    includes: ['remark', 'comment', 'note'],
  },
]

function normalizeHeaderText(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
}

export function detectHeaderRowIndex(rawGrid: unknown[][]): number {
  const maxScan = Math.min(rawGrid.length, 15)
  let bestIndex = 0
  let bestScore = -1

  for (let rowIdx = 0; rowIdx < maxScan; rowIdx++) {
    const row = rawGrid[rowIdx] ?? []
    const nonEmptyCells = row.filter(
      (cell) => cell !== null && cell !== undefined && String(cell).trim() !== '',
    )

    if (nonEmptyCells.length === 0) continue

    let score = 0
    for (const cell of nonEmptyCells) {
      if (typeof cell !== 'string') continue
      const normalized = normalizeHeaderText(cell)
      if (!normalized) continue
      score += 1

      for (const rule of HEADER_RULES) {
        if (rule.exact.includes(normalized)) {
          score += 10
          break
        }
        if (rule.includes.some((token) => normalized.includes(token))) {
          score += 5
          break
        }
      }
    }

    if (score > bestScore) {
      bestScore = score
      bestIndex = rowIdx
    }
  }

  return bestIndex
}

export function buildSheetTable(
  rawGrid: unknown[][],
  headerRowIndex: number,
): { headers: string[]; rows: Record<string, unknown>[]; sampleRows: Record<string, unknown>[] } {
  const safeHeaderIndex = Math.max(0, Math.min(headerRowIndex, Math.max(0, rawGrid.length - 1)))
  const rawHeaders = rawGrid[safeHeaderIndex] ?? []

  // Determine widest row among header + first 50 data rows so trailing columns aren't missed
  let colCount = rawHeaders.length
  const scanLimit = Math.min(rawGrid.length, safeHeaderIndex + 50)
  for (let r = safeHeaderIndex + 1; r < scanLimit; r++) {
    colCount = Math.max(colCount, (rawGrid[r] ?? []).length)
  }

  const seenHeaders = new Map<string, number>()
  const headers: string[] = []

  for (let col = 0; col < colCount; col++) {
    const rawVal = rawHeaders[col]
    const baseName =
      rawVal !== null && rawVal !== undefined && String(rawVal).trim() !== ''
        ? String(rawVal).trim()
        : `Column ${col + 1}`

    const count = seenHeaders.get(baseName) ?? 0
    seenHeaders.set(baseName, count + 1)
    headers.push(count === 0 ? baseName : `${baseName} (${count + 1})`)
  }

  const rows: Record<string, unknown>[] = []
  for (let r = safeHeaderIndex + 1; r < rawGrid.length; r++) {
    const rowArray = rawGrid[r] ?? []
    const hasAnyValue = rowArray.some(
      (cell) => cell !== null && cell !== undefined && String(cell).trim() !== '',
    )
    if (!hasAnyValue) continue

    const record: Record<string, unknown> = {}
    for (let col = 0; col < headers.length; col++) {
      record[headers[col]] = rowArray[col] ?? ''
    }
    rows.push(record)
  }

  return {
    headers,
    rows,
    sampleRows: rows.slice(0, 50),
  }
}

export function detectColumnMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = { ...EMPTY_COLUMN_MAPPING }
  const usedHeaders = new Set<string>()
  const normalizedEntries = headers.map((header) => ({
    raw: header,
    normalized: normalizeHeaderText(header),
  }))

  // Pass 1: exact matches
  for (const rule of HEADER_RULES) {
    if (mapping[rule.field]) continue
    const match = normalizedEntries.find(
      (entry) => !usedHeaders.has(entry.raw) && rule.exact.includes(entry.normalized),
    )
    if (match) {
      mapping[rule.field] = match.raw
      usedHeaders.add(match.raw)
    }
  }

  // Pass 2: substring matches
  for (const rule of HEADER_RULES) {
    if (mapping[rule.field]) continue
    const match = normalizedEntries.find(
      (entry) =>
        !usedHeaders.has(entry.raw) &&
        rule.includes.some((token) => entry.normalized.includes(token)),
    )
    if (match) {
      mapping[rule.field] = match.raw
      usedHeaders.add(match.raw)
    }
  }

  return mapping
}

export interface MappingValidationResult {
  valid: boolean
  missingFields: string[]
}

export function validateColumnMapping(
  mapping: ColumnMapping,
  useSheetNameAsEmployee = false,
): MappingValidationResult {
  const missingFields: string[] = []

  const hasEmployeeIdentifier =
    Boolean(mapping.employeeId) || Boolean(mapping.employeeName) || useSheetNameAsEmployee
  if (!hasEmployeeIdentifier) {
    missingFields.push('Employee ID or Employee Name (or enable worksheet-name fallback)')
  }

  const hasDateSource = Boolean(mapping.date) || Boolean(mapping.timestamp)
  if (!hasDateSource) {
    missingFields.push('Date or Combined Timestamp column')
  }

  const hasTimeSource = Boolean(
    mapping.timestamp ||
      mapping.timeIn ||
      mapping.timeOut ||
      mapping.amIn ||
      mapping.amOut ||
      mapping.pmIn ||
      mapping.pmOut,
  )
  if (!hasTimeSource) {
    missingFields.push('At least one Time column (Timestamp, Time In/Out, or AM/PM columns)')
  }

  return {
    valid: missingFields.length === 0,
    missingFields,
  }
}
