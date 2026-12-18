import type {
  AttendanceSourceRecord,
  AttendanceTransformationConfig,
  DtrDisplayFormat,
  Employee,
  ScheduleConfig,
} from '../../types/index.ts'
import type { CscInferredSlot } from '../attendance/attendanceProcessing.ts'
import {
  evaluateCscTransformation,
  filterAttendanceByEmployeeAndMonth,
  formatMonthLabel,
  getConfiguredLunchRangeMinutes,
  getEffectiveWorkedHours,
  getIntervalOverlapMinutes,
  hasConfiguredLunch,
} from '../attendance/attendanceProcessing.ts'

export const CSC_FORM_48_FONT_FAMILY = {
  css: 'Helvetica, Arial, sans-serif',
  pdf: 'Helvetica',
} as const

export const CSC_FORM_48_FONT_WEIGHT = {
  regular: 400,
  bold: 700,
} as const

export interface UndertimeResult {
  totalMinutes: number
  hours: number
  minutes: number
}

export type DtrTimeColumnKey =
  | 'amArrival'
  | 'amDeparture'
  | 'pmArrival'
  | 'pmDeparture'
  | 'timeIn'
  | 'timeOut'

export interface DtrTimeColumn {
  key: DtrTimeColumnKey
  label: string
}

export interface DtrColumnGroup {
  label: string
  columns: DtrTimeColumn[]
}

export function getDtrColumnGroups(format: DtrDisplayFormat): DtrColumnGroup[] {
  const arrival = { key: 'amArrival', label: 'Arrival' } as const
  const amDeparture = { key: 'amDeparture', label: 'Departure' } as const
  const pmArrival = { key: 'pmArrival', label: 'Arrival' } as const
  const pmDeparture = { key: 'pmDeparture', label: 'Departure' } as const

  switch (format) {
    case 'full_day':
      return [
        { label: 'A.M.', columns: [arrival, amDeparture] },
        { label: 'P.M.', columns: [pmArrival, pmDeparture] },
      ]
    case 'morning_only':
      return [{ label: 'A.M.', columns: [arrival, amDeparture] }]
    case 'afternoon_only':
      return [{ label: 'P.M.', columns: [pmArrival, pmDeparture] }]
    case 'simple':
      return [
        { label: 'A.M.', columns: [arrival, amDeparture] },
        { label: 'P.M.', columns: [pmArrival, pmDeparture] },
      ]
  }
}

export const DTR_FORMAT_LABELS: Record<DtrDisplayFormat, string> = {
  full_day: 'Full Day (AM + PM)',
  morning_only: 'Morning Only (AM)',
  afternoon_only: 'Afternoon Only (PM)',
  simple: 'Simple (Time In / Time Out)',
}

export function getDtrExpectedHoursText(
  format: DtrDisplayFormat,
  schedule: ScheduleConfig,
  transformationConfig?: AttendanceTransformationConfig,
): string {
  const timeIn = formatCscCellTime(schedule.amArrival)
  const timeOut = formatCscCellTime(schedule.pmDeparture)
  if (format === 'morning_only') {
    return `${timeIn}-${formatCscCellTime(schedule.amDeparture)}`
  }
  if (format === 'afternoon_only') {
    return `${formatCscCellTime(schedule.pmArrival)}-${timeOut}`
  }
  if (
    format === 'simple' ||
    (format === 'full_day' && transformationConfig && !hasConfiguredLunch(transformationConfig))
  ) {
    return `${timeIn}-${timeOut}`
  }
  return `${timeIn}-${formatCscCellTime(schedule.amDeparture)} / ${formatCscCellTime(schedule.pmArrival)}-${timeOut}`
}

export interface CscForm48DayRow {
  day: number
  isValidDayOfMonth: boolean
  date?: string
  weekday?: string
  isWeekend: boolean
  amArrival: string
  amDeparture: string
  pmArrival: string
  pmDeparture: string
  timeIn: string
  timeOut: string
  inferredSlots?: CscInferredSlot[]
  workedHours?: number | null
  undertimeHours: number | null
  undertimeMinutes: number | null
  totalUndertimeMinutes: number
  status: 'empty' | 'complete' | 'needs_review' | 'out_of_month'
  needsReview: boolean
  warningMessage?: string
  sourceRecordId?: string
}

export interface CscForm48Document {
  employee: Employee
  year: number
  month: number
  monthLabel: string
  daysInMonth: number
  format: DtrDisplayFormat
  rows: CscForm48DayRow[]
  totalUndertimeHours: number
  totalUndertimeMinutes: number
  totalWorkedHours: number
  loggedDaysCount: number
  completeDaysCount: number
  unresolvedDaysCount: number
  inChargeName: string
  inChargeTitle: string
  schedule: ScheduleConfig
  transformationConfig?: AttendanceTransformationConfig
  warnings: string[]
}

export function formatDtrWorkedHours(hours?: number | null): string {
  if (hours === null || hours === undefined || !Number.isFinite(hours)) return ''
  return hours.toFixed(2)
}

export function getPopulatedDtrRows(rows: CscForm48DayRow[]): CscForm48DayRow[] {
  return rows.filter((row) => row.status !== 'empty' && row.status !== 'out_of_month')
}

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
]

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function getDaysInMonth(year: number, month: number): number {
  if (month === 2) {
    return isLeapYear(year) ? 29 : 28
  }
  if ([4, 6, 9, 11].includes(month)) {
    return 30
  }
  return 31
}

export function getWeekdayName(year: number, month: number, day: number): string {
  const date = new Date(Date.UTC(year, month - 1, day))
  return WEEKDAY_NAMES[date.getUTCDay()] ?? ''
}

export function isWeekendDay(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day))
  const dayOfWeek = date.getUTCDay()
  return dayOfWeek === 0 || dayOfWeek === 6
}

function toTotalMinutes(hhmm: string): number | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim())
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

/**
 * Formats 24-hour HH:MM into compact 12-hour CSC Form No. 48 cell text (e.g. "08:00" -> "8:00", "13:30" -> "1:30").
 * The AM/PM column header provides the period context.
 */
export function formatCscCellTime(hhmm?: string): string {
  if (!hhmm) return ''
  const totalMin = toTotalMinutes(hhmm)
  if (totalMin === null) return hhmm
  const hours24 = Math.floor(totalMin / 60)
  const mins = totalMin % 60
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12
  return `${hours12}:${String(mins).padStart(2, '0')}`
}

export function resolveEmployeeSchedule(
  baseSchedule: ScheduleConfig,
  customSchedule?: Partial<ScheduleConfig>,
): ScheduleConfig {
  if (!customSchedule) return baseSchedule
  return {
    ...baseSchedule,
    ...customSchedule,
  }
}

/**
 * Calculates daily undertime (in hours & minutes) against the resolved ScheduleConfig.
 * Only evaluates slots that are actually present; never fabricates missing punches.
 */
export function calculateDailyUndertime(
  slots: {
    amArrival?: string
    amDeparture?: string
    pmArrival?: string
    pmDeparture?: string
  },
  schedule: ScheduleConfig,
  options?: {
    lunchCreditMinutes?: number
  },
): UndertimeResult {
  const schedAmIn = toTotalMinutes(schedule.amArrival)
  const schedAmOut = toTotalMinutes(schedule.amDeparture)
  const schedPmIn = toTotalMinutes(schedule.pmArrival)
  const schedPmOut = toTotalMinutes(schedule.pmDeparture)

  if (
    schedAmIn === null ||
    schedAmOut === null ||
    schedPmIn === null ||
    schedPmOut === null
  ) {
    return { totalMinutes: 0, hours: 0, minutes: 0 }
  }

  const grace = Math.max(0, schedule.gracePeriodMinutes)
  let rawUndertime = 0

  if (schedule.countLateAsUndertime) {
    const amIn = slots.amArrival ? toTotalMinutes(slots.amArrival) : null
    if (amIn !== null && amIn > schedAmIn + grace) {
      rawUndertime += amIn - (schedAmIn + grace)
    }

    const pmIn = slots.pmArrival ? toTotalMinutes(slots.pmArrival) : null
    if (pmIn !== null && pmIn > schedPmIn + grace) {
      rawUndertime += pmIn - (schedPmIn + grace)
    }
  }

  if (schedule.countEarlyOutAsUndertime) {
    const amOut = slots.amDeparture ? toTotalMinutes(slots.amDeparture) : null
    if (amOut !== null && amOut < schedAmOut) {
      rawUndertime += schedAmOut - amOut
    }

    const pmOut = slots.pmDeparture ? toTotalMinutes(slots.pmDeparture) : null
    if (pmOut !== null && pmOut < schedPmOut) {
      rawUndertime += schedPmOut - pmOut
    }
  }

  const lunchCredit = Math.max(0, options?.lunchCreditMinutes ?? 0)
  const adjustedUndertime = Math.max(0, rawUndertime - lunchCredit)

  const totalMinutes = schedule.roundUndertimeToNearestMinute
    ? Math.round(adjustedUndertime)
    : Math.floor(adjustedUndertime)

  return {
    totalMinutes,
    hours: Math.floor(totalMinutes / 60),
    minutes: totalMinutes % 60,
  }
}

export function buildCscForm48Document(params: {
  employee: Employee
  year: number
  month: number
  sourceRecords: AttendanceSourceRecord[]
  transformationConfig: AttendanceTransformationConfig
  scheduleConfig: ScheduleConfig
}): CscForm48Document {
  const {
    employee,
    year,
    month,
    sourceRecords,
    transformationConfig,
    scheduleConfig,
  } = params

  const schedule = resolveEmployeeSchedule(scheduleConfig, employee.customSchedule)
  const daysInMonth = getDaysInMonth(year, month)
  const monthRecords = filterAttendanceByEmployeeAndMonth(
    sourceRecords,
    employee.id,
    year,
    month,
  )

  const recordByDate = new Map<string, AttendanceSourceRecord>()
  for (const rec of monthRecords) {
    if (rec.date && !recordByDate.has(rec.date)) {
      recordByDate.set(rec.date, rec)
    }
  }

  const rows: CscForm48DayRow[] = []
  let totalUndertimeAllMinutes = 0
  let totalWorkedHours = 0
  let loggedDaysCount = 0
  let completeDaysCount = 0
  let unresolvedDaysCount = 0
  let inferredLunchCount = 0
  let ambiguousReviewCount = 0
  let incompleteOrInvalidCount = 0

  for (let day = 1; day <= 31; day++) {
    if (day > daysInMonth) {
      rows.push({
        day,
        isValidDayOfMonth: false,
        isWeekend: false,
        amArrival: '',
        amDeparture: '',
        pmArrival: '',
        pmDeparture: '',
        timeIn: '',
        timeOut: '',
        workedHours: null,
        undertimeHours: null,
        undertimeMinutes: null,
        totalUndertimeMinutes: 0,
        status: 'out_of_month',
        needsReview: false,
      })
      continue
    }

    const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    const weekday = getWeekdayName(year, month, day)
    const isWeekend = isWeekendDay(year, month, day)
    const record = recordByDate.get(isoDate)

    if (!record || record.status === 'empty') {
      rows.push({
        day,
        isValidDayOfMonth: true,
        date: isoDate,
        weekday,
        isWeekend,
        amArrival: '',
        amDeparture: '',
        pmArrival: '',
        pmDeparture: '',
        timeIn: '',
        timeOut: '',
        workedHours: null,
        undertimeHours: null,
        undertimeMinutes: null,
        totalUndertimeMinutes: 0,
        status: 'empty',
        needsReview: false,
        sourceRecordId: record?.id,
      })
      continue
    }

    loggedDaysCount += 1
    const effectiveHours = getEffectiveWorkedHours(record, transformationConfig)
    if (effectiveHours !== null) {
      totalWorkedHours += effectiveHours
    }

    const csc = evaluateCscTransformation(record, transformationConfig)

    if (!csc.isReliable || csc.needsReview) {
      unresolvedDaysCount += 1
      if (record.status === 'incomplete' || record.status === 'invalid') {
        incompleteOrInvalidCount += 1
      } else {
        ambiguousReviewCount += 1
      }

      rows.push({
        day,
        isValidDayOfMonth: true,
        date: isoDate,
        weekday,
        isWeekend,
        amArrival: formatCscCellTime(csc.amArrival),
        amDeparture: formatCscCellTime(csc.amDeparture),
        pmArrival: formatCscCellTime(csc.pmArrival),
        pmDeparture: formatCscCellTime(csc.pmDeparture),
        timeIn: formatCscCellTime(csc.timeIn),
        timeOut: formatCscCellTime(csc.timeOut),
        inferredSlots: csc.inferredSlots,
        workedHours: effectiveHours,
        undertimeHours: null,
        undertimeMinutes: null,
        totalUndertimeMinutes: 0,
        status: 'needs_review',
        needsReview: true,
        warningMessage: csc.message,
        sourceRecordId: record.id,
      })
      continue
    }

    completeDaysCount += 1
    if (csc.inferredSlots?.includes('lunchStart')) {
      inferredLunchCount += 1
    }

    const undertimeSlots = {
      amArrival: transformationConfig.mode === 'afternoon_only' ? undefined : csc.amArrival,
      amDeparture:
        transformationConfig.mode === 'afternoon_only' || transformationConfig.mode === 'simple'
          ? undefined
          : csc.amDeparture,
      pmArrival: transformationConfig.mode === 'morning_only' ? undefined : csc.pmArrival,
      pmDeparture:
        transformationConfig.mode === 'morning_only' || transformationConfig.mode === 'simple'
          ? undefined
          : csc.pmDeparture,
      ...(transformationConfig.mode === 'simple'
        ? { amArrival: csc.amArrival, pmDeparture: csc.pmDeparture }
        : {}),
    }
    let lunchCreditMinutes = 0
    const hasExplicitLunchOverride = Boolean(
      record.cscSlotOverrides?.amDeparture || record.cscSlotOverrides?.pmArrival,
    )
    if (
      (transformationConfig.mode === 'full_day' || transformationConfig.mode === 'simple') &&
      !hasExplicitLunchOverride
    ) {
      const schedAmOut = toTotalMinutes(schedule.amDeparture)
      const schedPmIn = toTotalMinutes(schedule.pmArrival)
      const shiftIn = toTotalMinutes(
        record.cscSlotOverrides?.amArrival ?? record.correctedTimeIn ?? record.normalizedTimeIn ?? '',
      )
      const shiftOut = toTotalMinutes(
        record.cscSlotOverrides?.pmDeparture ??
          record.correctedTimeOut ??
          record.normalizedTimeOut ??
          '',
      )

      if (
        schedAmOut !== null &&
        schedPmIn !== null &&
        schedPmIn > schedAmOut &&
        shiftIn !== null &&
        shiftOut !== null &&
        shiftOut > shiftIn
      ) {
        const scheduleLunchOverlap = getIntervalOverlapMinutes(
          shiftIn,
          shiftOut,
          schedAmOut,
          schedPmIn,
        )
        const configuredLunch = getConfiguredLunchRangeMinutes(transformationConfig)
        const actualLunchOverlap = configuredLunch
          ? getIntervalOverlapMinutes(
              shiftIn,
              shiftOut,
              configuredLunch.start,
              configuredLunch.end,
            )
          : 0
        lunchCreditMinutes = Math.max(0, scheduleLunchOverlap - actualLunchOverlap)
      }
    }

    const undertime = calculateDailyUndertime(undertimeSlots, schedule, { lunchCreditMinutes })
    totalUndertimeAllMinutes += undertime.totalMinutes

    rows.push({
      day,
      isValidDayOfMonth: true,
      date: isoDate,
      weekday,
      isWeekend,
      amArrival: formatCscCellTime(csc.amArrival),
      amDeparture: formatCscCellTime(csc.amDeparture),
      pmArrival: formatCscCellTime(csc.pmArrival),
      pmDeparture: formatCscCellTime(csc.pmDeparture),
      timeIn: formatCscCellTime(csc.timeIn),
      timeOut: formatCscCellTime(csc.timeOut),
      inferredSlots: csc.inferredSlots,
      workedHours: effectiveHours,
      undertimeHours: undertime.totalMinutes > 0 ? undertime.hours : 0,
      undertimeMinutes: undertime.totalMinutes > 0 ? undertime.minutes : 0,
      totalUndertimeMinutes: undertime.totalMinutes,
      status: 'complete',
      needsReview: false,
      sourceRecordId: record.id,
    })
  }

  const warnings: string[] = []
  if (incompleteOrInvalidCount > 0) {
    warnings.push(
      `${incompleteOrInvalidCount} day(s) have incomplete or invalid punches (e.g. missing Time Out). Review and correct them in Attendance Records.`,
    )
  }
  if (ambiguousReviewCount > 0) {
    warnings.push(
      `${ambiguousReviewCount} day(s) do not fit the selected ${DTR_FORMAT_LABELS[transformationConfig.mode]} format and need manual review in Attendance Records.`,
    )
  }
  if (inferredLunchCount > 0) {
    warnings.push(
      `${inferredLunchCount} day(s) use the configured lunch break (${transformationConfig.lunchStart}–${transformationConfig.lunchEnd}) to split a single Time In/Out. Those values are inferred settings, not independently recorded punches.`,
    )
  }

  return {
    employee,
    year,
    month,
    monthLabel: formatMonthLabel(year, month),
    daysInMonth,
    format: transformationConfig.mode,
    rows,
    totalUndertimeHours: Math.floor(totalUndertimeAllMinutes / 60),
    totalUndertimeMinutes: totalUndertimeAllMinutes % 60,
    totalWorkedHours: Number(totalWorkedHours.toFixed(2)),
    loggedDaysCount,
    completeDaysCount,
    unresolvedDaysCount,
    inChargeName: schedule.defaultInChargeName.trim(),
    inChargeTitle: schedule.defaultInChargeTitle.trim() || 'In Charge',
    schedule,
    transformationConfig,
    warnings,
  }
}

function buildDtrFileNameEmployeePart(employeeName: string): string {
  return (
    employeeName
      .trim()
      .replace(/[<>:"/\\|?*]+/g, '')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_') || 'Employee'
  )
}

export function buildDtrPdfFileName(
  employeeName: string,
  year: number,
  month: number,
): string {
  const monthName = formatMonthLabel(year, month).split(' ')[0] ?? String(month)
  return `DTR_${buildDtrFileNameEmployeePart(employeeName)}_${monthName}_${year}.pdf`
}

export function buildDtrAllMonthsPdfFileName(employeeName: string): string {
  return `DTR_${buildDtrFileNameEmployeePart(employeeName)}_All_Months.pdf`
}
