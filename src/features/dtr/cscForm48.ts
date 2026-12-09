import type {
  AttendanceSourceRecord,
  AttendanceTransformationConfig,
  Employee,
  ScheduleConfig,
} from '../../types/index.ts'
import {
  evaluateCscTransformation,
  filterAttendanceByEmployeeAndMonth,
  formatMonthLabel,
} from '../attendance/attendanceProcessing.ts'

export interface UndertimeResult {
  totalMinutes: number
  hours: number
  minutes: number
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
  warnings: string[]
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

  const totalMinutes = schedule.roundUndertimeToNearestMinute
    ? Math.round(rawUndertime)
    : Math.floor(rawUndertime)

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
  let preserveOnlyUnresolvedCount = 0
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
    if (record.calculatedHours !== null) {
      totalWorkedHours += record.calculatedHours
    }

    const csc = evaluateCscTransformation(record, transformationConfig)

    if (!csc.isReliable || csc.needsReview) {
      unresolvedDaysCount += 1
      if (record.status === 'incomplete' || record.status === 'invalid') {
        incompleteOrInvalidCount += 1
      } else if (transformationConfig.mode === 'preserve_only') {
        preserveOnlyUnresolvedCount += 1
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
    const undertime = calculateDailyUndertime(
      {
        amArrival: csc.amArrival,
        amDeparture: csc.amDeparture,
        pmArrival: csc.pmArrival,
        pmDeparture: csc.pmDeparture,
      },
      schedule,
    )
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
      undertimeHours: undertime.totalMinutes > 0 ? undertime.hours : 0,
      undertimeMinutes: undertime.totalMinutes > 0 ? undertime.minutes : 0,
      totalUndertimeMinutes: undertime.totalMinutes,
      status: 'complete',
      needsReview: false,
      sourceRecordId: record.id,
    })
  }

  const warnings: string[] = []
  if (preserveOnlyUnresolvedCount > 0) {
    warnings.push(
      `${preserveOnlyUnresolvedCount} logged day(s) have single Time In/Out entries under "Preserve Only" mode. Choose an AM/PM interpretation rule in Attendance Records or set manual CSC slots to populate Form 48.`,
    )
  }
  if (incompleteOrInvalidCount > 0) {
    warnings.push(
      `${incompleteOrInvalidCount} day(s) have incomplete or invalid punches (e.g. missing Time Out). Review and correct them in Attendance Records.`,
    )
  }
  if (unresolvedDaysCount > preserveOnlyUnresolvedCount + incompleteOrInvalidCount) {
    const otherCount =
      unresolvedDaysCount - preserveOnlyUnresolvedCount - incompleteOrInvalidCount
    warnings.push(
      `${otherCount} day(s) could not be split automatically under the current AM/PM rule and require manual CSC slot review.`,
    )
  }

  return {
    employee,
    year,
    month,
    monthLabel: formatMonthLabel(year, month),
    daysInMonth,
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
    warnings,
  }
}

export function buildDtrPdfFileName(
  employeeName: string,
  year: number,
  month: number,
): string {
  const safeName = employeeName
    .trim()
    .replace(/[<>:"/\\|?*]+/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_') || 'Employee'
  const monthName = formatMonthLabel(year, month).split(' ')[0] ?? String(month)
  return `DTR_${safeName}_${monthName}_${year}.pdf`
}
