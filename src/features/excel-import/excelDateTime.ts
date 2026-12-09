import type { AttendancePeriod } from '../../types/index.ts'

export type DateParseResult =
  | { ok: true; date: string; embeddedTime?: string }
  | { ok: false; reason: string }

export type TimeParseResult =
  | {
      ok: true
      time: string
      timeWithSeconds: string
      display12h: string
      seconds: number
      totalSeconds: number
      period: AttendancePeriod
    }
  | { ok: false; reason: string }

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false
  }
  if (year < 1900 || year > 2199 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false
  }
  const check = new Date(Date.UTC(year, month - 1, day))
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  )
}

function formatDateParts(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`
}

function formatTimeFromSeconds(totalSeconds: number): {
  time: string
  timeWithSeconds: string
  display12h: string
  seconds: number
  totalSeconds: number
  period: AttendancePeriod
} {
  const normalized = ((totalSeconds % 86400) + 86400) % 86400
  const hours = Math.floor(normalized / 3600)
  const minutes = Math.floor((normalized % 3600) / 60)
  const seconds = normalized % 60
  const period: AttendancePeriod = hours < 12 ? 'AM' : 'PM'
  const hour12 = hours % 12 === 0 ? 12 : hours % 12
  const display12h =
    seconds > 0
      ? `${hour12}:${pad2(minutes)}:${pad2(seconds)} ${period}`
      : `${hour12}:${pad2(minutes)} ${period}`

  return {
    time: `${pad2(hours)}:${pad2(minutes)}`,
    timeWithSeconds: `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`,
    display12h,
    seconds,
    totalSeconds: normalized,
    period,
  }
}

/**
 * Parses a "Month Day" string without year (e.g. "September 7") using a known reference year.
 */
export function parseMonthDayWithFallbackYear(
  rawText: string,
  fallbackYear: number,
): DateParseResult {
  const trimmed = rawText.trim()
  const match = trimmed.match(/^([A-Za-z]+)\s+(\d{1,2})$/)
  if (!match) {
    return { ok: false, reason: `Unrecognized month/day string "${rawText}".` }
  }
  const month = MONTH_MAP[match[1].toLowerCase()]
  const day = Number(match[2])
  if (!month || !isValidCalendarDate(fallbackYear, month, day)) {
    return { ok: false, reason: `Invalid date "${rawText}" for year ${fallbackYear}.` }
  }
  return { ok: true, date: formatDateParts(fallbackYear, month, day) }
}

const MS_PER_DAY = 86400000
const EXCEL_1900_EPOCH_BEFORE_BUG = Date.UTC(1899, 11, 31)
const EXCEL_1900_EPOCH_AFTER_BUG = Date.UTC(1899, 11, 30)
const EXCEL_1904_EPOCH = Date.UTC(1904, 0, 1)

function parseExcelSerialDate(serial: number, date1904: boolean): DateParseResult {
  if (!Number.isFinite(serial) || serial < 0 || serial > 2958465) {
    return { ok: false, reason: `Excel serial "${serial}" is out of valid date range.` }
  }

  // Separate day integer and fractional time carefully to avoid midnight rounding carry bugs
  let dayPart = Math.floor(serial)
  let totalSeconds = Math.round((serial - dayPart) * 86400)
  if (totalSeconds >= 86400) {
    dayPart += 1
    totalSeconds -= 86400
  }

  let utcMs: number
  if (date1904) {
    utcMs = EXCEL_1904_EPOCH + dayPart * MS_PER_DAY
  } else {
    if (dayPart === 60) {
      return {
        ok: false,
        reason: 'Excel serial "60" corresponds to non-existent 1900-02-29.',
      }
    }
    utcMs =
      (dayPart < 60 ? EXCEL_1900_EPOCH_BEFORE_BUG : EXCEL_1900_EPOCH_AFTER_BUG) +
      dayPart * MS_PER_DAY
  }

  const utcDate = new Date(utcMs)
  const year = utcDate.getUTCFullYear()
  const month = utcDate.getUTCMonth() + 1
  const day = utcDate.getUTCDate()

  if (!isValidCalendarDate(year, month, day)) {
    return { ok: false, reason: `Excel serial "${serial}" could not be converted to a valid date.` }
  }

  const date = formatDateParts(year, month, day)
  if (totalSeconds > 0) {
    const { time } = formatTimeFromSeconds(totalSeconds)
    return { ok: true, date, embeddedTime: time }
  }

  return { ok: true, date }
}

function parseDateStringOnly(rawText: string): DateParseResult {
  const text = rawText.trim()

  // ISO YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/)
  if (isoMatch) {
    const year = Number(isoMatch[1])
    const month = Number(isoMatch[2])
    const day = Number(isoMatch[3])
    if (isValidCalendarDate(year, month, day)) {
      return { ok: true, date: formatDateParts(year, month, day) }
    }
    return { ok: false, reason: `Invalid calendar date "${text}".` }
  }

  // Numeric MM/DD/YYYY or DD/MM/YYYY (disambiguate when first > 12; default MM/DD/YYYY per PH/US exports)
  const slashMatch = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/)
  if (slashMatch) {
    const part1 = Number(slashMatch[1])
    const part2 = Number(slashMatch[2])
    let year = Number(slashMatch[3])
    if (year < 100) {
      year += year >= 70 ? 1900 : 2000
    }

    let month = part1
    let day = part2
    if (part1 > 12 && part2 <= 12) {
      day = part1
      month = part2
    }

    if (isValidCalendarDate(year, month, day)) {
      return { ok: true, date: formatDateParts(year, month, day) }
    }
    return { ok: false, reason: `Invalid date "${text}".` }
  }

  // DD-MMM-YYYY or DD MMM YYYY (e.g. 09-Dec-2026)
  const dmyTextMatch = text.match(/^(\d{1,2})[\s-]+([A-Za-z]+)[\s,-]+(\d{2,4})$/)
  if (dmyTextMatch) {
    const day = Number(dmyTextMatch[1])
    const month = MONTH_MAP[dmyTextMatch[2].toLowerCase()]
    let year = Number(dmyTextMatch[3])
    if (year < 100) year += year >= 70 ? 1900 : 2000
    if (month && isValidCalendarDate(year, day ? month : 0, day)) {
      return { ok: true, date: formatDateParts(year, month, day) }
    }
    return { ok: false, reason: `Invalid date "${text}".` }
  }

  // MMM D, YYYY (e.g. Dec 9, 2026)
  const mdyTextMatch = text.match(/^([A-Za-z]+)[\s.-]+(\d{1,2}),?\s+(\d{2,4})$/)
  if (mdyTextMatch) {
    const month = MONTH_MAP[mdyTextMatch[1].toLowerCase()]
    const day = Number(mdyTextMatch[2])
    let year = Number(mdyTextMatch[3])
    if (year < 100) year += year >= 70 ? 1900 : 2000
    if (month && isValidCalendarDate(year, month, day)) {
      return { ok: true, date: formatDateParts(year, month, day) }
    }
    return { ok: false, reason: `Invalid date "${text}".` }
  }

  return { ok: false, reason: `Unrecognized date format "${text}".` }
}

export function normalizeExcelDate(value: unknown, date1904 = false): DateParseResult {
  if (value === null || value === undefined || value === '') {
    return { ok: false, reason: 'Date value is empty.' }
  }

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      return { ok: false, reason: 'Invalid Date object.' }
    }
    const year = value.getFullYear()
    const month = value.getMonth() + 1
    const day = value.getDate()
    const date = formatDateParts(year, month, day)
    const hours = value.getHours()
    const minutes = value.getMinutes()
    const seconds = value.getSeconds()
    if (hours !== 0 || minutes !== 0 || seconds !== 0) {
      return { ok: true, date, embeddedTime: `${pad2(hours)}:${pad2(minutes)}` }
    }
    return { ok: true, date }
  }

  if (typeof value === 'number') {
    if (value < 1) {
      return { ok: false, reason: `Numeric value "${value}" appears to be a time fraction, not a date.` }
    }
    return parseExcelSerialDate(value, date1904)
  }

  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) {
      return { ok: false, reason: 'Date value is blank.' }
    }

    // Numeric string that represents an Excel serial (e.g. "46365")
    if (/^\d{4,6}(\.\d+)?$/.test(trimmed)) {
      return parseExcelSerialDate(Number(trimmed), date1904)
    }

    // Combined date + time string (e.g. "2026-12-09 08:05:00" or "12/09/2026 8:05 AM" or ISO "2026-12-09T08:05:00")
    const combinedMatch = trimmed.match(/^(.+?)[T\s]+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AaPp]\.?[Mm]\.?)?)$/)
    if (combinedMatch) {
      const datePart = parseDateStringOnly(combinedMatch[1])
      if (datePart.ok) {
        const timePart = normalizeExcelTime(combinedMatch[2])
        if (timePart.ok) {
          return { ok: true, date: datePart.date, embeddedTime: timePart.time }
        }
        return { ok: true, date: datePart.date }
      }
    }

    return parseDateStringOnly(trimmed)
  }

  return { ok: false, reason: `Unsupported date value type (${typeof value}).` }
}

export function normalizeExcelTime(value: unknown): TimeParseResult {
  if (value === null || value === undefined || value === '') {
    return { ok: false, reason: 'Time value is empty.' }
  }

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      return { ok: false, reason: 'Invalid Date object for time.' }
    }
    const totalSeconds = value.getHours() * 3600 + value.getMinutes() * 60 + value.getSeconds()
    return { ok: true, ...formatTimeFromSeconds(totalSeconds) }
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) {
      return { ok: false, reason: `Invalid numeric time "${value}".` }
    }
    const fraction = value >= 1 ? value - Math.floor(value) : value
    const totalSeconds = Math.round(fraction * 86400)
    return { ok: true, ...formatTimeFromSeconds(totalSeconds) }
  }

  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) {
      return { ok: false, reason: 'Time value is blank.' }
    }

    // Handle Excel serial fraction stored as string (e.g. "0.333333")
    if (/^0?\.\d+$/.test(trimmed)) {
      const totalSeconds = Math.round(Number(trimmed) * 86400)
      return { ok: true, ...formatTimeFromSeconds(totalSeconds) }
    }

    // Handle Excel datetime serial stored as string (e.g. "46365.333333")
    if (/^\d{4,6}\.\d+$/.test(trimmed)) {
      const num = Number(trimmed)
      const fraction = num - Math.floor(num)
      const totalSeconds = Math.round(fraction * 86400)
      return { ok: true, ...formatTimeFromSeconds(totalSeconds) }
    }

    // If combined datetime string, extract trailing time expression
    const datetimeSplit = trimmed.match(/^.+?[T\s]+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AaPp]\.?[Mm]\.?)?)$/)
    const timeCandidate = datetimeSplit ? datetimeSplit[1].trim() : trimmed

    // Match 12-hour or 24-hour time strings: "8:05", "08:05:30", "8:05 AM", "12:30 p.m."
    const match = timeCandidate.match(
      /^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([AaPp])\.?[Mm]\.?)?$/,
    )
    if (!match) {
      return { ok: false, reason: `Unrecognized time format "${trimmed}".` }
    }

    let hours = Number(match[1])
    const minutes = Number(match[2])
    const seconds = match[3] ? Number(match[3]) : 0
    const meridiem = match[4]?.toUpperCase()

    if (minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) {
      return { ok: false, reason: `Time "${trimmed}" has out-of-range minutes or seconds.` }
    }

    if (meridiem) {
      if (hours < 1 || hours > 12) {
        return { ok: false, reason: `12-hour time "${trimmed}" must have hours between 1 and 12.` }
      }
      if (meridiem === 'A') {
        hours = hours === 12 ? 0 : hours
      } else {
        hours = hours === 12 ? 12 : hours + 12
      }
    } else if (hours < 0 || hours > 23) {
      return { ok: false, reason: `24-hour time "${trimmed}" must have hours between 0 and 23.` }
    }

    const totalSeconds = hours * 3600 + minutes * 60 + seconds
    return { ok: true, ...formatTimeFromSeconds(totalSeconds) }
  }

  return { ok: false, reason: `Unsupported time value type (${typeof value}).` }
}

export function classifyLogDirection(value: unknown): 'IN' | 'OUT' | 'UNKNOWN' {
  if (value === null || value === undefined) return 'UNKNOWN'
  const text = String(value).trim().toLowerCase()
  if (!text) return 'UNKNOWN'

  if (
    /\b(in|c\/in|check[\s_-]?in|clock[\s_-]?in|time[\s_-]?in|arrival|entry|login)\b/.test(text) ||
    text === 'i' ||
    text === '0'
  ) {
    return 'IN'
  }

  if (
    /\b(out|c\/out|check[\s_-]?out|clock[\s_-]?out|time[\s_-]?out|departure|exit|logout)\b/.test(
      text,
    ) ||
    text === 'o' ||
    text === '1'
  ) {
    return 'OUT'
  }

  return 'UNKNOWN'
}
