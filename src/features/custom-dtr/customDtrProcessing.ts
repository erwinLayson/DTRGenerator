import type {
  AttendanceFlag,
  AttendanceSourceRecord,
  AttendanceTransformationConfig,
  CustomDtrAutoSchedule,
  CustomDtrDayEntry,
  CustomDtrRecord,
  CustomDtrRowStatus,
  DtrDisplayFormat,
  Employee,
  MonthOption,
  ScheduleConfig,
} from '../../types/index.ts'
import {
  formatMonthLabel,
  getIntervalOverlapMinutes,
  parseTimeMinutes,
} from '../attendance/attendanceProcessing.ts'
import {
  buildCscForm48Document,
  getDaysInMonth,
  getWeekdayName,
  isWeekendDay,
  type CscForm48Document,
} from '../dtr/cscForm48.ts'
import { isValidCalendarDate, normalizeExcelTime } from '../excel-import/excelDateTime.ts'

export const MAX_CUSTOM_DTR_RANGE_DAYS = 366

export const DEFAULT_CUSTOM_AUTO_SCHEDULE: CustomDtrAutoSchedule = {
  simpleTimeIn: '08:00',
  simpleTimeOut: '17:00',
  amArrival: '08:00',
  amDeparture: '12:00',
  pmArrival: '13:00',
  pmDeparture: '17:00',
  workingDays: [1, 2, 3, 4, 5],
  excludedDates: [],
}

export const CUSTOM_WEEKDAY_OPTIONS: Array<{ value: number; label: string; shortLabel: string }> = [
  { value: 1, label: 'Monday', shortLabel: 'Mon' },
  { value: 2, label: 'Tuesday', shortLabel: 'Tue' },
  { value: 3, label: 'Wednesday', shortLabel: 'Wed' },
  { value: 4, label: 'Thursday', shortLabel: 'Thu' },
  { value: 5, label: 'Friday', shortLabel: 'Fri' },
  { value: 6, label: 'Saturday', shortLabel: 'Sat' },
  { value: 0, label: 'Sunday', shortLabel: 'Sun' },
]

export interface CustomDateRangeInput {
  employeeName: string
  startDate: string
  endDate: string
  startMonth?: number
  startYear?: number
  endMonth?: number
  endYear?: number
}

export interface CustomDateRangeValidation {
  valid: boolean
  errors: string[]
  dayCount: number
}

function parseIsoDateParts(
  isoDate: string,
): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (!isValidCalendarDate(year, month, day)) return null
  return { year, month, day }
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function validateCustomDateRange(
  input: CustomDateRangeInput,
): CustomDateRangeValidation {
  const errors: string[] = []

  if (!input.employeeName.trim()) {
    errors.push('Employee Name is required.')
  }

  const startParts = parseIsoDateParts(input.startDate)
  const endParts = parseIsoDateParts(input.endDate)

  if (!startParts) {
    errors.push('Select a valid Start Date.')
  }
  if (!endParts) {
    errors.push('Select a valid End Date.')
  }

  if (startParts) {
    if (input.startYear !== undefined && input.startYear !== startParts.year) {
      errors.push('Start Year must match the selected Start Date.')
    }
    if (input.startMonth !== undefined && input.startMonth !== startParts.month) {
      errors.push('Start Month must match the selected Start Date.')
    }
  }

  if (endParts) {
    if (input.endYear !== undefined && input.endYear !== endParts.year) {
      errors.push('End Year must match the selected End Date.')
    }
    if (input.endMonth !== undefined && input.endMonth !== endParts.month) {
      errors.push('End Month must match the selected End Date.')
    }
  }

  let dayCount = 0
  if (startParts && endParts) {
    const startUtc = Date.UTC(startParts.year, startParts.month - 1, startParts.day)
    const endUtc = Date.UTC(endParts.year, endParts.month - 1, endParts.day)
    if (startUtc > endUtc) {
      errors.push('Start Date cannot be later than End Date.')
    } else {
      dayCount = Math.floor((endUtc - startUtc) / 86400000) + 1
      if (dayCount > MAX_CUSTOM_DTR_RANGE_DAYS) {
        errors.push(`Date range cannot exceed ${MAX_CUSTOM_DTR_RANGE_DAYS} calendar days.`)
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    dayCount,
  }
}

export function buildDateRangeList(startDate: string, endDate: string): string[] {
  const startParts = parseIsoDateParts(startDate)
  const endParts = parseIsoDateParts(endDate)
  if (!startParts || !endParts) return []

  const startUtc = Date.UTC(startParts.year, startParts.month - 1, startParts.day)
  const endUtc = Date.UTC(endParts.year, endParts.month - 1, endParts.day)
  if (startUtc > endUtc) return []

  const totalDays = Math.floor((endUtc - startUtc) / 86400000) + 1
  if (totalDays > MAX_CUSTOM_DTR_RANGE_DAYS) return []

  const dates: string[] = []
  for (let offset = 0; offset < totalDays; offset++) {
    const d = new Date(startUtc + offset * 86400000)
    dates.push(toIsoDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()))
  }
  return dates
}

export function extractMonthsInRange(startDate: string, endDate: string): MonthOption[] {
  const dates = buildDateRangeList(startDate, endDate)
  const seen = new Map<string, MonthOption>()
  for (const iso of dates) {
    const year = Number(iso.slice(0, 4))
    const month = Number(iso.slice(5, 7))
    const key = `${year}-${String(month).padStart(2, '0')}`
    if (!seen.has(key)) {
      seen.set(key, {
        year,
        month,
        key,
        label: formatMonthLabel(year, month),
      })
    }
  }
  return Array.from(seen.values())
}

function parseSlotTime(raw: string, label: string): {
  empty: boolean
  minutes?: number
  normalized?: string
  error?: string
} {
  const trimmed = raw.trim()
  if (!trimmed) return { empty: true }

  const direct = parseTimeMinutes(trimmed)
  if (direct !== null) {
    const hh = String(Math.floor(direct / 60)).padStart(2, '0')
    const mm = String(direct % 60).padStart(2, '0')
    return { empty: false, minutes: direct, normalized: `${hh}:${mm}` }
  }

  const parsed = normalizeExcelTime(trimmed)
  if (parsed.ok) {
    const minutes = parseTimeMinutes(parsed.time)
    if (minutes !== null) {
      return { empty: false, minutes, normalized: parsed.time }
    }
  }

  return { empty: false, error: `Invalid ${label} time.` }
}

export function evaluateCustomDtrRow(
  entry: Omit<CustomDtrDayEntry, 'workedHours' | 'status' | 'issues'>,
  options: {
    format: DtrDisplayFormat
    lunchBreakEnabled: boolean
    lunchStart: string
    lunchEnd: string
  },
): CustomDtrDayEntry {
  const issues: string[] = []
  let hasIncomplete = false
  let hasInvalid = false

  const amIn = parseSlotTime(entry.amArrival, 'AM Arrival')
  const amOut = parseSlotTime(entry.amDeparture, 'AM Departure')
  const pmIn = parseSlotTime(entry.pmArrival, 'PM Arrival')
  const pmOut = parseSlotTime(entry.pmDeparture, 'PM Departure')

  if (options.format === 'simple') {
    if (amIn.empty && pmOut.empty) {
      return { ...entry, workedHours: null, status: 'empty', issues: [] }
    }
    if (amIn.empty) {
      hasIncomplete = true
      issues.push('Missing Time In (AM Arrival).')
    } else if (amIn.error) {
      hasInvalid = true
      issues.push(amIn.error)
    }

    if (pmOut.empty) {
      hasIncomplete = true
      issues.push('Missing Time Out (PM Departure).')
    } else if (pmOut.error) {
      hasInvalid = true
      issues.push(pmOut.error)
    }

    if (
      !hasIncomplete &&
      !hasInvalid &&
      amIn.minutes !== undefined &&
      pmOut.minutes !== undefined
    ) {
      if (pmOut.minutes <= amIn.minutes) {
        hasInvalid = true
        issues.push('Time Out must be later than Time In.')
      } else {
        let netMinutes = pmOut.minutes - amIn.minutes
        if (options.lunchBreakEnabled) {
          const lunchStartMin = parseTimeMinutes(options.lunchStart)
          const lunchEndMin = parseTimeMinutes(options.lunchEnd)
          if (lunchStartMin !== null && lunchEndMin !== null && lunchEndMin > lunchStartMin) {
            const overlap = getIntervalOverlapMinutes(
              amIn.minutes,
              pmOut.minutes,
              lunchStartMin,
              lunchEndMin,
            )
            netMinutes = Math.max(0, netMinutes - overlap)
          }
        }
        return {
          ...entry,
          workedHours: Number((netMinutes / 60).toFixed(2)),
          status: 'complete',
          issues: [],
        }
      }
    }

    return {
      ...entry,
      workedHours: null,
      status: hasInvalid ? 'invalid' : 'incomplete',
      issues,
    }
  }

  if (options.format === 'morning_only') {
    if (amIn.empty && amOut.empty) {
      return { ...entry, workedHours: null, status: 'empty', issues: [] }
    }
    if (amIn.empty) {
      hasIncomplete = true
      issues.push('Missing AM Arrival.')
    } else if (amIn.error) {
      hasInvalid = true
      issues.push(amIn.error)
    }
    if (amOut.empty) {
      hasIncomplete = true
      issues.push('Missing AM Departure.')
    } else if (amOut.error) {
      hasInvalid = true
      issues.push(amOut.error)
    }
    if (!hasIncomplete && !hasInvalid && amIn.minutes !== undefined && amOut.minutes !== undefined) {
      if (amOut.minutes <= amIn.minutes) {
        hasInvalid = true
        issues.push('AM Departure must be later than AM Arrival.')
      } else {
        return {
          ...entry,
          workedHours: Number(((amOut.minutes - amIn.minutes) / 60).toFixed(2)),
          status: 'complete',
          issues: [],
        }
      }
    }
    return {
      ...entry,
      workedHours: null,
      status: hasInvalid ? 'invalid' : 'incomplete',
      issues,
    }
  }

  if (options.format === 'afternoon_only') {
    if (pmIn.empty && pmOut.empty) {
      return { ...entry, workedHours: null, status: 'empty', issues: [] }
    }
    if (pmIn.empty) {
      hasIncomplete = true
      issues.push('Missing PM Arrival.')
    } else if (pmIn.error) {
      hasInvalid = true
      issues.push(pmIn.error)
    }
    if (pmOut.empty) {
      hasIncomplete = true
      issues.push('Missing PM Departure.')
    } else if (pmOut.error) {
      hasInvalid = true
      issues.push(pmOut.error)
    }
    if (!hasIncomplete && !hasInvalid && pmIn.minutes !== undefined && pmOut.minutes !== undefined) {
      if (pmOut.minutes <= pmIn.minutes) {
        hasInvalid = true
        issues.push('PM Departure must be later than PM Arrival.')
      } else {
        return {
          ...entry,
          workedHours: Number(((pmOut.minutes - pmIn.minutes) / 60).toFixed(2)),
          status: 'complete',
          issues: [],
        }
      }
    }
    return {
      ...entry,
      workedHours: null,
      status: hasInvalid ? 'invalid' : 'incomplete',
      issues,
    }
  }

  // Full Day (AM + PM)
  if (amIn.empty && amOut.empty && pmIn.empty && pmOut.empty) {
    return { ...entry, workedHours: null, status: 'empty', issues: [] }
  }

  const hasAmAny = !amIn.empty || !amOut.empty
  const hasPmAny = !pmIn.empty || !pmOut.empty

  let amMinutes: number | null = null
  if (hasAmAny) {
    if (amIn.empty) {
      hasIncomplete = true
      issues.push('Missing AM Arrival.')
    } else if (amIn.error) {
      hasInvalid = true
      issues.push(amIn.error)
    }
    if (amOut.empty) {
      hasIncomplete = true
      issues.push('Missing AM Departure.')
    } else if (amOut.error) {
      hasInvalid = true
      issues.push(amOut.error)
    }
    if (
      !amIn.empty &&
      !amOut.empty &&
      !amIn.error &&
      !amOut.error &&
      amIn.minutes !== undefined &&
      amOut.minutes !== undefined
    ) {
      if (amOut.minutes <= amIn.minutes) {
        hasInvalid = true
        issues.push('AM Departure must be later than AM Arrival.')
      } else {
        amMinutes = amOut.minutes - amIn.minutes
      }
    }
  }

  let pmMinutes: number | null = null
  if (hasPmAny) {
    if (pmIn.empty) {
      hasIncomplete = true
      issues.push('Missing PM Arrival.')
    } else if (pmIn.error) {
      hasInvalid = true
      issues.push(pmIn.error)
    }
    if (pmOut.empty) {
      hasIncomplete = true
      issues.push('Missing PM Departure.')
    } else if (pmOut.error) {
      hasInvalid = true
      issues.push(pmOut.error)
    }
    if (
      !pmIn.empty &&
      !pmOut.empty &&
      !pmIn.error &&
      !pmOut.error &&
      pmIn.minutes !== undefined &&
      pmOut.minutes !== undefined
    ) {
      if (pmOut.minutes <= pmIn.minutes) {
        hasInvalid = true
        issues.push('PM Departure must be later than PM Arrival.')
      } else {
        pmMinutes = pmOut.minutes - pmIn.minutes
      }
    }
  }

  // Prevent double-counting overlapping AM and PM periods
  if (
    amMinutes !== null &&
    pmMinutes !== null &&
    amOut.minutes !== undefined &&
    pmIn.minutes !== undefined &&
    pmIn.minutes < amOut.minutes
  ) {
    hasInvalid = true
    issues.push('AM and PM shifts overlap (PM Arrival must be at or after AM Departure).')
  }

  if (hasInvalid || hasIncomplete) {
    return {
      ...entry,
      workedHours: null,
      status: hasInvalid ? 'invalid' : 'incomplete',
      issues,
    }
  }

  const totalMinutes = (amMinutes ?? 0) + (pmMinutes ?? 0)
  return {
    ...entry,
    workedHours: Number((totalMinutes / 60).toFixed(2)),
    status: 'complete',
    issues: [],
  }
}

export function generateCustomDtrRows(
  startDate: string,
  endDate: string,
  existingRows: CustomDtrDayEntry[] = [],
  options: {
    format: DtrDisplayFormat
    lunchBreakEnabled: boolean
    lunchStart: string
    lunchEnd: string
  },
): CustomDtrDayEntry[] {
  const existingByDate = new Map(existingRows.map((row) => [row.date, row]))
  const dates = buildDateRangeList(startDate, endDate)

  return dates.map((isoDate) => {
    const year = Number(isoDate.slice(0, 4))
    const month = Number(isoDate.slice(5, 7))
    const day = Number(isoDate.slice(8, 10))
    const prev = existingByDate.get(isoDate)

    return evaluateCustomDtrRow(
      {
        date: isoDate,
        year,
        month,
        day,
        weekday: getWeekdayName(year, month, day),
        isWeekend: isWeekendDay(year, month, day),
        amArrival: prev?.amArrival ?? '',
        amDeparture: prev?.amDeparture ?? '',
        pmArrival: prev?.pmArrival ?? '',
        pmDeparture: prev?.pmDeparture ?? '',
        remarks: prev?.remarks ?? '',
        entrySource: prev?.entrySource ?? 'blank',
        isManuallyEdited: prev?.isManuallyEdited ?? false,
      },
      options,
    )
  })
}

export interface AutoScheduleValidationResult {
  valid: boolean
  errors: string[]
}

export function validateCustomAutoSchedule(
  format: DtrDisplayFormat,
  schedule: CustomDtrAutoSchedule,
  lunchBreakEnabled: boolean,
  lunchStart: string,
  lunchEnd: string,
): AutoScheduleValidationResult {
  const errors: string[] = []

  if (schedule.workingDays.length === 0) {
    errors.push('Select at least one working day for automatic generation.')
  }

  if (format === 'simple') {
    const timeIn = parseSlotTime(schedule.simpleTimeIn, 'Expected Time In')
    const timeOut = parseSlotTime(schedule.simpleTimeOut, 'Expected Time Out')
    if (timeIn.empty) errors.push('Expected Time In is required.')
    else if (timeIn.error) errors.push(timeIn.error)

    if (timeOut.empty) errors.push('Expected Time Out is required.')
    else if (timeOut.error) errors.push(timeOut.error)

    if (
      !timeIn.empty &&
      !timeOut.empty &&
      timeIn.minutes !== undefined &&
      timeOut.minutes !== undefined &&
      timeOut.minutes <= timeIn.minutes
    ) {
      errors.push('Expected Time Out must be later than Expected Time In.')
    }

    if (lunchBreakEnabled) {
      const lStart = parseSlotTime(lunchStart, 'Lunch Start')
      const lEnd = parseSlotTime(lunchEnd, 'Lunch End')
      if (lStart.empty || lEnd.empty) {
        errors.push('Provide both Lunch Start and Lunch End, or enable No Lunch Break.')
      } else if (lStart.error || lEnd.error) {
        if (lStart.error) errors.push(lStart.error)
        if (lEnd.error) errors.push(lEnd.error)
      } else if (
        lStart.minutes !== undefined &&
        lEnd.minutes !== undefined &&
        lEnd.minutes <= lStart.minutes
      ) {
        errors.push('Lunch End must be later than Lunch Start.')
      }
    }
  } else if (format === 'full_day') {
    const amIn = parseSlotTime(schedule.amArrival, 'Expected AM Arrival')
    const amOut = parseSlotTime(schedule.amDeparture, 'Expected AM Departure')
    const pmIn = parseSlotTime(schedule.pmArrival, 'Expected PM Arrival')
    const pmOut = parseSlotTime(schedule.pmDeparture, 'Expected PM Departure')

    const hasAmAny = !amIn.empty || !amOut.empty
    const hasPmAny = !pmIn.empty || !pmOut.empty
    if (!hasAmAny && !hasPmAny) {
      errors.push('Enter expected AM and/or PM arrival and departure times.')
    }

    if (hasAmAny) {
      if (amIn.empty) errors.push('Expected AM Arrival is required when AM shift is enabled.')
      else if (amIn.error) errors.push(amIn.error)
      if (amOut.empty) errors.push('Expected AM Departure is required when AM shift is enabled.')
      else if (amOut.error) errors.push(amOut.error)
      if (
        amIn.minutes !== undefined &&
        amOut.minutes !== undefined &&
        amOut.minutes <= amIn.minutes
      ) {
        errors.push('Expected AM Departure must be later than Expected AM Arrival.')
      }
    }

    if (hasPmAny) {
      if (pmIn.empty) errors.push('Expected PM Arrival is required when PM shift is enabled.')
      else if (pmIn.error) errors.push(pmIn.error)
      if (pmOut.empty) errors.push('Expected PM Departure is required when PM shift is enabled.')
      else if (pmOut.error) errors.push(pmOut.error)
      if (
        pmIn.minutes !== undefined &&
        pmOut.minutes !== undefined &&
        pmOut.minutes <= pmIn.minutes
      ) {
        errors.push('Expected PM Departure must be later than Expected PM Arrival.')
      }
    }

    if (
      amOut.minutes !== undefined &&
      pmIn.minutes !== undefined &&
      pmIn.minutes < amOut.minutes
    ) {
      errors.push('Expected AM and PM shifts overlap (PM Arrival must be at or after AM Departure).')
    }
  } else if (format === 'morning_only') {
    const amIn = parseSlotTime(schedule.amArrival, 'Expected AM Arrival')
    const amOut = parseSlotTime(schedule.amDeparture, 'Expected AM Departure')
    if (amIn.empty) errors.push('Expected AM Arrival is required.')
    else if (amIn.error) errors.push(amIn.error)
    if (amOut.empty) errors.push('Expected AM Departure is required.')
    else if (amOut.error) errors.push(amOut.error)
    if (
      amIn.minutes !== undefined &&
      amOut.minutes !== undefined &&
      amOut.minutes <= amIn.minutes
    ) {
      errors.push('Expected AM Departure must be later than Expected AM Arrival.')
    }
  } else {
    const pmIn = parseSlotTime(schedule.pmArrival, 'Expected PM Arrival')
    const pmOut = parseSlotTime(schedule.pmDeparture, 'Expected PM Departure')
    if (pmIn.empty) errors.push('Expected PM Arrival is required.')
    else if (pmIn.error) errors.push(pmIn.error)
    if (pmOut.empty) errors.push('Expected PM Departure is required.')
    else if (pmOut.error) errors.push(pmOut.error)
    if (
      pmIn.minutes !== undefined &&
      pmOut.minutes !== undefined &&
      pmOut.minutes <= pmIn.minutes
    ) {
      errors.push('Expected PM Departure must be later than Expected PM Arrival.')
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  }
}

export function getUtcDayOfWeek(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}

export function countManuallyEditedRows(rows: CustomDtrDayEntry[]): number {
  return rows.filter((row) => Boolean(row.isManuallyEdited)).length
}

export function clearCustomDtrRows(rows: CustomDtrDayEntry[]): CustomDtrDayEntry[] {
  return rows.map((row) => ({
    ...row,
    amArrival: '',
    amDeparture: '',
    pmArrival: '',
    pmDeparture: '',
    remarks: '',
    workedHours: null,
    status: 'empty',
    issues: [],
    entrySource: 'blank',
    isManuallyEdited: false,
  }))
}

export function applyAutomaticAttendance(
  rows: CustomDtrDayEntry[],
  options: {
    format: DtrDisplayFormat
    lunchBreakEnabled: boolean
    lunchStart: string
    lunchEnd: string
    autoSchedule: CustomDtrAutoSchedule
    preserveManualEdits: boolean
  },
): CustomDtrDayEntry[] {
  const workingDaySet = new Set(options.autoSchedule.workingDays)
  const excludedSet = new Set(options.autoSchedule.excludedDates)

  return rows.map((row) => {
    if (options.preserveManualEdits && row.isManuallyEdited) {
      return evaluateCustomDtrRow(row, options)
    }

    const dayOfWeek = getUtcDayOfWeek(row.year, row.month, row.day)
    const isWorkingDay = workingDaySet.has(dayOfWeek) && !excludedSet.has(row.date)

    if (!isWorkingDay) {
      return evaluateCustomDtrRow(
        {
          ...row,
          amArrival: '',
          amDeparture: '',
          pmArrival: '',
          pmDeparture: '',
          remarks: '',
          entrySource: 'blank',
          isManuallyEdited: false,
        },
        options,
      )
    }

    const slots =
      options.format === 'simple'
        ? {
            amArrival: options.autoSchedule.simpleTimeIn,
            amDeparture: '',
            pmArrival: '',
            pmDeparture: options.autoSchedule.simpleTimeOut,
          }
        : options.format === 'morning_only'
          ? {
              amArrival: options.autoSchedule.amArrival,
              amDeparture: options.autoSchedule.amDeparture,
              pmArrival: '',
              pmDeparture: '',
            }
          : options.format === 'afternoon_only'
            ? {
                amArrival: '',
                amDeparture: '',
                pmArrival: options.autoSchedule.pmArrival,
                pmDeparture: options.autoSchedule.pmDeparture,
              }
            : {
                amArrival: options.autoSchedule.amArrival,
                amDeparture: options.autoSchedule.amDeparture,
                pmArrival: options.autoSchedule.pmArrival,
                pmDeparture: options.autoSchedule.pmDeparture,
              }

    return evaluateCustomDtrRow(
      {
        ...row,
        ...slots,
        remarks: '',
        entrySource: 'auto',
        isManuallyEdited: false,
      },
      options,
    )
  })
}

export function recalculateCustomDtrRecord(record: CustomDtrRecord): CustomDtrRecord {
  const options = {
    format: record.format,
    lunchBreakEnabled: record.lunchBreakEnabled,
    lunchStart: record.lunchStart,
    lunchEnd: record.lunchEnd,
  }
  return {
    ...record,
    rows: record.rows.map((row) => evaluateCustomDtrRow(row, options)),
  }
}

export interface CustomDtrSummaryStats {
  calendarDays: number
  loggedDays: number
  completeDays: number
  incompleteOrFlaggedDays: number
  emptyDays: number
  totalWorkedHours: number
  monthsCount: number
}

export function computeCustomDtrSummary(record: CustomDtrRecord): CustomDtrSummaryStats {
  let completeDays = 0
  let incompleteOrFlaggedDays = 0
  let emptyDays = 0
  let totalWorkedHours = 0

  for (const row of record.rows) {
    if (row.status === 'complete') {
      completeDays += 1
      if (row.workedHours !== null) {
        totalWorkedHours += row.workedHours
      }
    } else if (row.status === 'incomplete' || row.status === 'invalid') {
      incompleteOrFlaggedDays += 1
    } else {
      emptyDays += 1
    }
  }

  return {
    calendarDays: record.rows.length,
    loggedDays: completeDays + incompleteOrFlaggedDays,
    completeDays,
    incompleteOrFlaggedDays,
    emptyDays,
    totalWorkedHours: Number(totalWorkedHours.toFixed(2)),
    monthsCount: extractMonthsInRange(record.startDate, record.endDate).length,
  }
}

export function buildCustomDtrEmployee(record: CustomDtrRecord): Employee {
  const stats = computeCustomDtrSummary(record)
  return {
    id: record.linkedEmployeeId ?? `custom-emp-${record.id}`,
    code: record.employeeCode?.trim() || 'CUSTOM',
    name: record.employeeName.trim(),
    position: record.position?.trim() || undefined,
    department: record.department?.trim() || undefined,
    availableMonths: extractMonthsInRange(record.startDate, record.endDate),
    recordCount: stats.loggedDays,
    completeCount: stats.completeDays,
    incompleteCount: stats.incompleteOrFlaggedDays,
    emptyCount: stats.emptyDays,
    flaggedCount: stats.incompleteOrFlaggedDays,
    totalWorkedHours: stats.totalWorkedHours,
  }
}

function toNormalizedHHMM(raw: string): string | undefined {
  const parsed = parseSlotTime(raw, 'time')
  return parsed.normalized
}

export function buildCustomDtrDocuments(
  record: CustomDtrRecord,
  scheduleConfig: ScheduleConfig,
): CscForm48Document[] {
  const employee = buildCustomDtrEmployee(record)
  const months = extractMonthsInRange(record.startDate, record.endDate)
  const transformationConfig: AttendanceTransformationConfig = {
    mode: record.format,
    lunchStart:
      record.format === 'simple' && record.lunchBreakEnabled ? record.lunchStart : '',
    lunchEnd:
      record.format === 'simple' && record.lunchBreakEnabled ? record.lunchEnd : '',
  }

  const adaptedRecords: AttendanceSourceRecord[] = []
  for (const row of record.rows) {
    if (row.status === 'empty') continue

    const amIn = toNormalizedHHMM(row.amArrival)
    const amOut = toNormalizedHHMM(row.amDeparture)
    const pmIn = toNormalizedHHMM(row.pmArrival)
    const pmOut = toNormalizedHHMM(row.pmDeparture)

    const sourceStatus: AttendanceSourceRecord['status'] =
      row.status === 'invalid'
        ? 'invalid'
        : row.status === 'incomplete'
          ? 'incomplete'
          : 'complete'

    const flags: AttendanceFlag[] =
      row.status === 'invalid'
        ? ['invalid_time']
        : row.status === 'incomplete'
          ? ['incomplete_entry']
          : []

    const timeIn =
      record.format === 'afternoon_only' ? pmIn : (amIn ?? pmIn)
    const timeOut =
      record.format === 'morning_only' ? amOut : (pmOut ?? amOut)

    const cscSlotOverrides =
      row.status === 'complete' && record.format !== 'simple'
        ? {
            amArrival: record.format === 'afternoon_only' ? undefined : amIn,
            amDeparture: record.format === 'afternoon_only' ? undefined : amOut,
            pmArrival: record.format === 'morning_only' ? undefined : pmIn,
            pmDeparture: record.format === 'morning_only' ? undefined : pmOut,
          }
        : undefined

    adaptedRecords.push({
      id: `custom-src-${record.id}-${row.date}`,
      fileId: record.id,
      fileName: 'Custom DTR',
      sheetName: 'Custom',
      rowIndex: row.day,
      employeeId: employee.id,
      employeeGroupLabel: employee.name,
      date: row.date,
      year: row.year,
      month: row.month,
      weekday: row.weekday,
      sourceDateRaw: row.date,
      normalizedTimeIn: timeIn,
      normalizedTimeOut: timeOut,
      calculatedHours: record.format === 'simple' ? null : row.workedHours,
      cscSlotOverrides,
      isManuallyEdited: true,
      correctionNote: row.remarks || undefined,
      status: sourceStatus,
      flags,
      flagMessages: row.issues,
    })
  }

  return months.map(({ year, month }) =>
    buildCscForm48Document({
      employee,
      year,
      month,
      sourceRecords: adaptedRecords,
      transformationConfig,
      scheduleConfig,
    }),
  )
}

export function clampDateToMonth(year: number, month: number, desiredDay: number): string {
  const maxDay = getDaysInMonth(year, month)
  const day = Math.max(1, Math.min(desiredDay, maxDay))
  return toIsoDate(year, month, day)
}

export function getRowStatusLabel(status: CustomDtrRowStatus): string {
  switch (status) {
    case 'complete':
      return 'Complete'
    case 'incomplete':
      return 'Incomplete'
    case 'invalid':
      return 'Invalid'
    case 'empty':
      return 'Blank'
  }
}
