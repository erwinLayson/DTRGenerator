import type {
  AttendanceFlag,
  AttendanceSourceRecord,
  AttendanceTransformationConfig,
  CscSlotOverrides,
  Employee,
  MonthOption,
  RawAttendanceRow,
  UploadedWorkbook,
} from '../../types/index.ts'
import { normalizeExcelTime } from '../excel-import/excelDateTime.ts'

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export function formatMonthLabel(year: number, month: number): string {
  const name = MONTH_NAMES[month - 1] ?? `Month ${month}`
  return `${name} ${year}`
}

export function extractAvailableMonths(records: AttendanceSourceRecord[]): MonthOption[] {
  const seen = new Map<string, MonthOption>()
  for (const rec of records) {
    if (!rec.year || !rec.month) continue
    const key = `${rec.year}-${String(rec.month).padStart(2, '0')}`
    if (!seen.has(key)) {
      seen.set(key, {
        year: rec.year,
        month: rec.month,
        key,
        label: formatMonthLabel(rec.year, rec.month),
      })
    }
  }
  return Array.from(seen.values()).sort((a, b) =>
    a.year !== b.year ? a.year - b.year : a.month - b.month,
  )
}

export function groupAttendanceByEmployee(
  records: AttendanceSourceRecord[],
): Record<string, AttendanceSourceRecord[]> {
  const grouped: Record<string, AttendanceSourceRecord[]> = {}
  for (const record of records) {
    if (!grouped[record.employeeId]) {
      grouped[record.employeeId] = []
    }
    grouped[record.employeeId].push(record)
  }
  for (const list of Object.values(grouped)) {
    list.sort((a, b) => {
      if (a.date && b.date && a.date !== b.date) {
        return a.date.localeCompare(b.date)
      }
      return a.rowIndex - b.rowIndex
    })
  }
  return grouped
}

export function filterAttendanceByEmployeeAndMonth(
  records: AttendanceSourceRecord[],
  employeeId: string,
  year: number | null,
  month: number | null,
): AttendanceSourceRecord[] {
  return records
    .filter((rec) => {
      if (rec.employeeId !== employeeId) return false
      if (year !== null && rec.year !== year) return false
      if (month !== null && rec.month !== month) return false
      return true
    })
    .sort((a, b) => {
      if (a.date && b.date && a.date !== b.date) {
        return a.date.localeCompare(b.date)
      }
      return a.rowIndex - b.rowIndex
    })
}

export interface AttendanceSummaryStats {
  totalDays: number
  loggedDays: number
  completeDays: number
  incompleteDays: number
  invalidDays: number
  emptyDays: number
  flaggedDays: number
  totalWorkedHours: number
}

export function computeAttendanceSummary(
  records: AttendanceSourceRecord[],
): AttendanceSummaryStats {
  let completeDays = 0
  let incompleteDays = 0
  let invalidDays = 0
  let emptyDays = 0
  let flaggedDays = 0
  let totalWorkedHours = 0

  for (const rec of records) {
    if (rec.flags.length > 0) flaggedDays += 1
    if (rec.status === 'complete') {
      completeDays += 1
      if (rec.calculatedHours !== null) {
        totalWorkedHours += rec.calculatedHours
      }
    } else if (rec.status === 'incomplete') {
      incompleteDays += 1
    } else if (rec.status === 'invalid') {
      invalidDays += 1
    } else {
      emptyDays += 1
    }
  }

  return {
    totalDays: records.length,
    loggedDays: completeDays + incompleteDays + invalidDays,
    completeDays,
    incompleteDays,
    invalidDays,
    emptyDays,
    flaggedDays,
    totalWorkedHours: Number(totalWorkedHours.toFixed(2)),
  }
}

/**
 * Builds unified Employee records from uploaded SKSU TimeSheet workbooks
 * (and any generic workbooks), preserving full Work metadata and monthly availability.
 */
export function buildEmployeesFromWorkbooks(
  workbooks: UploadedWorkbook[],
  sourceRecords: AttendanceSourceRecord[],
  rawRows: RawAttendanceRow[],
  existingEmployees: Employee[] = [],
): Employee[] {
  const existingById = new Map(existingEmployees.map((emp) => [emp.id, emp]))
  const groupedSource = groupAttendanceByEmployee(sourceRecords)
  const employeesMap = new Map<string, Employee>()

  for (const workbook of workbooks) {
    if (workbook.kind === 'sksu_timesheet' && workbook.sksuData) {
      const { workMetadata, employeeGroups } = workbook.sksuData
      const metadataById = new Map(workMetadata.map((item) => [item.id, item]))

      for (const group of employeeGroups) {
        const employeeId = group.matchedEmployeeId ?? group.id
        const matchedMeta = group.matchedWorkMetadataId
          ? metadataById.get(group.matchedWorkMetadataId)
          : undefined
        const previous = existingById.get(employeeId)
        const empRecords = groupedSource[employeeId] ?? []
        const stats = computeAttendanceSummary(empRecords)
        const availableMonths = extractAvailableMonths(empRecords)

        employeesMap.set(employeeId, {
          id: employeeId,
          code: previous?.code ?? group.groupLabel.toUpperCase(),
          name: previous?.name ?? matchedMeta?.fullName ?? group.groupLabel,
          groupLabel: group.groupLabel,
          department: previous?.department ?? matchedMeta?.tbiProject,
          position: previous?.position ?? 'Intern',
          tbiProject: matchedMeta?.tbiProject,
          capstoneTitle: matchedMeta?.capstoneTitle,
          matchConfidence: group.matchConfidence,
          workMetadataId: matchedMeta?.id,
          customSchedule: previous?.customSchedule,
          availableMonths,
          recordCount: stats.loggedDays,
          completeCount: stats.completeDays,
          incompleteCount: stats.incompleteDays + stats.invalidDays,
          emptyCount: stats.emptyDays,
          flaggedCount:
            stats.flaggedDays + (group.matchConfidence === 'unmatched' ? 1 : 0),
          totalWorkedHours: stats.totalWorkedHours,
        })
      }
    }
  }

  // Fallback support for generic workbooks when no SKSU TimeSheet groups exist for a row
  for (const row of rawRows) {
    if (row.status !== 'valid') continue
    const key = row.employeeCode
      ? `generic-${row.employeeCode.toLowerCase()}`
      : row.employeeName
        ? `generic-${row.employeeName.toLowerCase()}`
        : null
    if (!key) continue

    const existing = employeesMap.get(key)
    const previous = existingById.get(key)
    const empRecords = groupedSource[key] ?? []
    const year = row.normalizedDate ? Number(row.normalizedDate.slice(0, 4)) : undefined
    const month = row.normalizedDate ? Number(row.normalizedDate.slice(5, 7)) : undefined

    if (!existing) {
      if (empRecords.length > 0) {
        const stats = computeAttendanceSummary(empRecords)
        const availableMonths = extractAvailableMonths(empRecords)
        employeesMap.set(key, {
          id: key,
          code: previous?.code ?? row.employeeCode ?? 'N/A',
          name: previous?.name ?? row.employeeName ?? row.employeeCode ?? 'Unnamed Employee',
          department: previous?.department ?? row.department,
          position: previous?.position,
          customSchedule: previous?.customSchedule,
          availableMonths,
          recordCount: stats.loggedDays,
          completeCount: stats.completeDays,
          incompleteCount: stats.incompleteDays + stats.invalidDays,
          emptyCount: stats.emptyDays,
          flaggedCount: stats.flaggedDays,
          totalWorkedHours: stats.totalWorkedHours,
        })
      } else {
        employeesMap.set(key, {
          id: key,
          code: previous?.code ?? row.employeeCode ?? 'N/A',
          name: previous?.name ?? row.employeeName ?? row.employeeCode ?? 'Unnamed Employee',
          department: previous?.department ?? row.department,
          availableMonths:
            year && month
              ? [
                  {
                    year,
                    month,
                    key: `${year}-${String(month).padStart(2, '0')}`,
                    label: formatMonthLabel(year, month),
                  },
                ]
              : [],
          recordCount: 1,
          completeCount: 1,
          incompleteCount: 0,
          emptyCount: 0,
          flaggedCount: 0,
          totalWorkedHours: 0,
        })
      }
    } else if (empRecords.length === 0) {
      existing.recordCount += 1
      existing.completeCount += 1
      if (year && month) {
        const monthKey = `${year}-${String(month).padStart(2, '0')}`
        if (!existing.availableMonths?.some((m) => m.key === monthKey)) {
          existing.availableMonths = [
            ...(existing.availableMonths ?? []),
            {
              year,
              month,
              key: monthKey,
              label: formatMonthLabel(year, month),
            },
          ]
        }
      }
    }
  }

  return Array.from(employeesMap.values())
}

function toTotalMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/**
 * Applies user corrections to a source attendance record while keeping
 * original imported values intact.
 */
export function applyManualRecordCorrection(
  record: AttendanceSourceRecord,
  updates: {
    correctedTimeIn?: string
    correctedTimeOut?: string
    cscSlotOverrides?: CscSlotOverrides
    correctionNote?: string
    resetToSource?: boolean
  },
): AttendanceSourceRecord {
  if (updates.resetToSource) {
    const flags: AttendanceFlag[] = []
    const flagMessages: string[] = []
    let calculatedHours: number | null = null

    if (!record.sourceTimeIn && !record.sourceTimeOut) {
      return {
        ...record,
        correctedTimeIn: undefined,
        correctedTimeOut: undefined,
        cscSlotOverrides: undefined,
        isManuallyEdited: false,
        correctionNote: undefined,
        calculatedHours: null,
        status: record.date ? 'empty' : 'invalid',
        flags: record.date ? [] : ['invalid_date'],
        flagMessages: record.date ? [] : ['Invalid date.'],
      }
    }

    if (!record.normalizedTimeIn) {
      flags.push(record.sourceTimeIn ? 'invalid_time' : 'missing_time_in')
      flagMessages.push(record.sourceTimeIn ? 'Invalid source Time In.' : 'Missing Time In entry.')
    }
    if (!record.normalizedTimeOut) {
      flags.push(record.sourceTimeOut ? 'invalid_time' : 'missing_time_out')
      flagMessages.push(
        record.sourceTimeOut ? 'Invalid source Time Out.' : 'Missing Time Out entry.',
      )
    }

    if (record.normalizedTimeIn && record.normalizedTimeOut) {
      const inMin = toTotalMinutes(record.normalizedTimeIn)
      const outMin = toTotalMinutes(record.normalizedTimeOut)
      if (outMin <= inMin) {
        flags.push('negative_duration')
        flagMessages.push('Time Out is earlier than or equal to Time In.')
      } else {
        calculatedHours = Number(((outMin - inMin) / 60).toFixed(2))
      }
    }

    const hasInvalid = flags.some((f) => ['invalid_time', 'negative_duration', 'invalid_date'].includes(f))
    const hasIncomplete = flags.some((f) => ['missing_time_in', 'missing_time_out'].includes(f))

    return {
      ...record,
      correctedTimeIn: undefined,
      correctedTimeOut: undefined,
      cscSlotOverrides: undefined,
      isManuallyEdited: false,
      correctionNote: undefined,
      calculatedHours,
      status: hasInvalid ? 'invalid' : hasIncomplete ? 'incomplete' : 'complete',
      flags,
      flagMessages,
    }
  }

  const effectiveInRaw =
    updates.correctedTimeIn !== undefined
      ? updates.correctedTimeIn
      : (record.correctedTimeIn ?? record.normalizedTimeIn ?? '')
  const effectiveOutRaw =
    updates.correctedTimeOut !== undefined
      ? updates.correctedTimeOut
      : (record.correctedTimeOut ?? record.normalizedTimeOut ?? '')

  const flags: AttendanceFlag[] = []
  const flagMessages: string[] = []

  if (!record.date) {
    flags.push('invalid_date')
    flagMessages.push('Missing or invalid date.')
  }

  const trimmedIn = effectiveInRaw.trim()
  const trimmedOut = effectiveOutRaw.trim()

  if (!trimmedIn && !trimmedOut) {
    return {
      ...record,
      correctedTimeIn: '',
      correctedTimeOut: '',
      cscSlotOverrides: updates.cscSlotOverrides ?? record.cscSlotOverrides,
      isManuallyEdited: true,
      correctionNote: updates.correctionNote ?? record.correctionNote,
      calculatedHours: null,
      status: 'empty',
      flags,
      flagMessages,
    }
  }

  let validIn: string | undefined
  let validOut: string | undefined
  let inSeconds: number | undefined
  let outSeconds: number | undefined

  if (trimmedIn) {
    const parsedIn = normalizeExcelTime(trimmedIn)
    if (parsedIn.ok) {
      validIn = parsedIn.time
      inSeconds = parsedIn.totalSeconds
    } else {
      flags.push('invalid_time')
      flagMessages.push(`Corrected Time In error: ${parsedIn.reason}`)
    }
  } else {
    flags.push('missing_time_in')
    flagMessages.push('Missing Time In entry.')
  }

  if (trimmedOut) {
    const parsedOut = normalizeExcelTime(trimmedOut)
    if (parsedOut.ok) {
      validOut = parsedOut.time
      outSeconds = parsedOut.totalSeconds
    } else {
      flags.push('invalid_time')
      flagMessages.push(`Corrected Time Out error: ${parsedOut.reason}`)
    }
  } else {
    flags.push('missing_time_out')
    flagMessages.push('Missing Time Out entry.')
  }

  let calculatedHours: number | null = null
  if (inSeconds !== undefined && outSeconds !== undefined) {
    if (outSeconds <= inSeconds) {
      flags.push('negative_duration')
      flagMessages.push('Time Out must be later than Time In.')
    } else {
      calculatedHours = Number(((outSeconds - inSeconds) / 3600).toFixed(2))
    }
  }

  const hasInvalid = flags.some((f) => ['invalid_time', 'negative_duration', 'invalid_date'].includes(f))
  const hasIncomplete = flags.some((f) => ['missing_time_in', 'missing_time_out'].includes(f))

  return {
    ...record,
    correctedTimeIn: validIn ?? (trimmedIn || undefined),
    correctedTimeOut: validOut ?? (trimmedOut || undefined),
    cscSlotOverrides: updates.cscSlotOverrides ?? record.cscSlotOverrides,
    isManuallyEdited: true,
    correctionNote: updates.correctionNote ?? record.correctionNote,
    calculatedHours,
    status: hasInvalid ? 'invalid' : hasIncomplete ? 'incomplete' : 'complete',
    flags,
    flagMessages,
  }
}

export interface CscTransformationResult {
  amArrival?: string
  amDeparture?: string
  pmArrival?: string
  pmDeparture?: string
  isReliable: boolean
  isEmpty: boolean
  needsReview: boolean
  message: string
}

/**
 * Evaluates how a single Time In / Time Out source record maps to CSC Form 48 AM/PM slots.
 * Never fabricates missing AM/PM entries automatically.
 */
export function evaluateCscTransformation(
  record: AttendanceSourceRecord,
  config: AttendanceTransformationConfig,
): CscTransformationResult {
  if (record.cscSlotOverrides) {
    const { amArrival, amDeparture, pmArrival, pmDeparture } = record.cscSlotOverrides
    if (amArrival || amDeparture || pmArrival || pmDeparture) {
      return {
        amArrival,
        amDeparture,
        pmArrival,
        pmDeparture,
        isReliable: true,
        isEmpty: false,
        needsReview: false,
        message: 'Using manually specified CSC Form 48 AM/PM entries.',
      }
    }
  }

  if (record.status === 'empty') {
    return {
      isReliable: true,
      isEmpty: true,
      needsReview: false,
      message: 'No attendance log recorded.',
    }
  }

  if (record.status === 'incomplete' || record.status === 'invalid') {
    return {
      isReliable: false,
      isEmpty: false,
      needsReview: true,
      message:
        record.flagMessages.join(' ') ||
        'Incomplete or invalid entry; resolve before transforming.',
    }
  }

  const timeIn = record.correctedTimeIn ?? record.normalizedTimeIn
  const timeOut = record.correctedTimeOut ?? record.normalizedTimeOut
  if (!timeIn || !timeOut) {
    return {
      isReliable: false,
      isEmpty: false,
      needsReview: true,
      message: 'Missing normalized Time In or Time Out.',
    }
  }

  const inMin = toTotalMinutes(timeIn)
  const outMin = toTotalMinutes(timeOut)
  const lunchStartMin = toTotalMinutes(config.lunchStart)
  const lunchEndMin = toTotalMinutes(config.lunchEnd)

  switch (config.mode) {
    case 'preserve_only':
      return {
        isReliable: false,
        isEmpty: false,
        needsReview: true,
        message:
          'Single Time In / Time Out preserved. Select an official AM/PM interpretation rule or specify CSC slots explicitly.',
      }

    case 'split_with_lunch':
      if (inMin <= lunchStartMin && outMin >= lunchEndMin) {
        return {
          amArrival: timeIn,
          amDeparture: config.lunchStart,
          pmArrival: config.lunchEnd,
          pmDeparture: timeOut,
          isReliable: true,
          isEmpty: false,
          needsReview: false,
          message: `Split using configured lunch break (${config.lunchStart}–${config.lunchEnd}).`,
        }
      }
      if (outMin <= lunchEndMin) {
        return {
          amArrival: timeIn,
          amDeparture: timeOut,
          isReliable: true,
          isEmpty: false,
          needsReview: false,
          message: 'Morning-only shift mapped to AM Arrival / Departure.',
        }
      }
      if (inMin >= lunchStartMin) {
        return {
          pmArrival: timeIn,
          pmDeparture: timeOut,
          isReliable: true,
          isEmpty: false,
          needsReview: false,
          message: 'Afternoon-only shift mapped to PM Arrival / Departure.',
        }
      }
      return {
        isReliable: false,
        isEmpty: false,
        needsReview: true,
        message: `Shift (${timeIn}–${timeOut}) overlaps lunch (${config.lunchStart}–${config.lunchEnd}); verify AM/PM split manually.`,
      }

    case 'morning_only':
      if (outMin <= lunchEndMin) {
        return {
          amArrival: timeIn,
          amDeparture: timeOut,
          isReliable: true,
          isEmpty: false,
          needsReview: false,
          message: 'Interpreted as morning shift only.',
        }
      }
      return {
        isReliable: false,
        isEmpty: false,
        needsReview: true,
        message: `Departure (${timeOut}) extends into afternoon; verify AM/PM split manually.`,
      }

    case 'afternoon_only':
      if (inMin >= lunchStartMin) {
        return {
          pmArrival: timeIn,
          pmDeparture: timeOut,
          isReliable: true,
          isEmpty: false,
          needsReview: false,
          message: 'Interpreted as afternoon shift only.',
        }
      }
      return {
        isReliable: false,
        isEmpty: false,
        needsReview: true,
        message: `Arrival (${timeIn}) starts in morning; verify AM/PM split manually.`,
      }
  }
}

const WEEKDAY_NAMES_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/**
 * Converts generic (non-SKSU) RawAttendanceRow entries into AttendanceSourceRecord[]
 * so generic workbooks flow into AttendanceRecordsPage and CSC Form No. 48 preview/export.
 */
export function buildSourceRecordsFromGenericRows(
  rawRows: RawAttendanceRow[],
  existingSourceRecords: AttendanceSourceRecord[] = [],
): AttendanceSourceRecord[] {
  const existingEditedById = new Map<string, AttendanceSourceRecord>()
  for (const rec of existingSourceRecords) {
    if (rec.id.startsWith('generic-src-') && rec.isManuallyEdited) {
      existingEditedById.set(rec.id, rec)
    }
  }

  const grouped = new Map<string, RawAttendanceRow[]>()
  for (const row of rawRows) {
    if (row.status !== 'valid' || !row.normalizedDate) continue
    const empKey = row.employeeCode
      ? `generic-${row.employeeCode.toLowerCase()}`
      : row.employeeName
        ? `generic-${row.employeeName.toLowerCase()}`
        : null
    if (!empKey) continue

    const groupKey = `${row.fileId}::${empKey}::${row.normalizedDate}`
    const list = grouped.get(groupKey)
    if (list) {
      list.push(row)
    } else {
      grouped.set(groupKey, [row])
    }
  }

  const results: AttendanceSourceRecord[] = []

  for (const [groupKey, dayRows] of grouped.entries()) {
    const first = dayRows[0]
    const [, empKey, date] = groupKey.split('::')
    const id = `generic-src-${first.fileId}-${empKey}-${date}`

    const preserved = existingEditedById.get(id)
    if (preserved) {
      results.push(preserved)
      continue
    }

    const year = Number(date.slice(0, 4))
    const month = Number(date.slice(5, 7))
    const day = Number(date.slice(8, 10))
    const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
    const weekday = WEEKDAY_NAMES_SHORT[utcDay]

    let cscSlotOverrides: CscSlotOverrides | undefined
    let timeIn: string | undefined
    let timeOut: string | undefined

    const slotRow = dayRows.find(
      (r) => r.slots?.amIn || r.slots?.amOut || r.slots?.pmIn || r.slots?.pmOut,
    )
    if (slotRow?.slots) {
      cscSlotOverrides = {
        amArrival: slotRow.slots.amIn,
        amDeparture: slotRow.slots.amOut,
        pmArrival: slotRow.slots.pmIn,
        pmDeparture: slotRow.slots.pmOut,
      }
      timeIn = slotRow.slots.amIn ?? slotRow.slots.pmIn
      timeOut = slotRow.slots.pmOut ?? slotRow.slots.amOut
    } else {
      const pairRow = dayRows.find((r) => r.slots?.timeIn || r.slots?.timeOut)
      if (pairRow?.slots) {
        timeIn = pairRow.slots.timeIn
        timeOut = pairRow.slots.timeOut
      } else {
        const punches = dayRows
          .filter((r) => r.normalizedTime)
          .sort((a, b) => (a.normalizedTime ?? '').localeCompare(b.normalizedTime ?? ''))
        const inPunch = punches.find((r) => r.logDirection === 'IN') ?? punches[0]
        const outPunch =
          [...punches].reverse().find((r) => r.logDirection === 'OUT') ??
          (punches.length > 1 ? punches[punches.length - 1] : undefined)
        timeIn = inPunch?.normalizedTime
        timeOut = outPunch && outPunch.id !== inPunch?.id ? outPunch.normalizedTime : undefined
      }
    }

    const flags: AttendanceFlag[] = []
    const flagMessages: string[] = []

    if (!timeIn) {
      flags.push('missing_time_in')
      flagMessages.push('Missing Time In entry.')
    }
    if (!timeOut) {
      flags.push('missing_time_out')
      flagMessages.push('Missing Time Out entry.')
    }

    let calculatedHours: number | null = null
    if (timeIn && timeOut) {
      const inMin = toTotalMinutes(timeIn)
      const outMin = toTotalMinutes(timeOut)
      if (outMin <= inMin) {
        flags.push('negative_duration')
        flagMessages.push('Time Out is earlier than or equal to Time In.')
      } else {
        calculatedHours = Number(((outMin - inMin) / 60).toFixed(2))
      }
    }

    const hasInvalid = flags.some((f) => ['invalid_time', 'negative_duration', 'invalid_date'].includes(f))
    const hasIncomplete = flags.some((f) => ['missing_time_in', 'missing_time_out'].includes(f))

    results.push({
      id,
      fileId: first.fileId,
      fileName: first.fileName,
      sheetName: first.sheetName,
      rowIndex: first.rowIndex,
      employeeId: empKey,
      employeeGroupLabel: first.employeeName ?? first.employeeCode ?? empKey,
      date,
      year,
      month,
      weekday,
      sourceDateRaw: date,
      sourceTimeIn: timeIn,
      sourceTimeOut: timeOut,
      normalizedTimeIn: timeIn,
      normalizedTimeOut: timeOut,
      calculatedHours,
      cscSlotOverrides,
      isManuallyEdited: false,
      status: hasInvalid ? 'invalid' : hasIncomplete ? 'incomplete' : 'complete',
      flags,
      flagMessages,
    })
  }

  return results
}
