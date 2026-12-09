import assert from 'node:assert/strict'
import test from 'node:test'
import { buildSourceRecordsFromGenericRows } from '../src/features/attendance/attendanceProcessing.ts'
import {
  buildCscForm48Document,
  buildDtrPdfFileName,
  calculateDailyUndertime,
  formatCscCellTime,
  getDaysInMonth,
  isLeapYear,
} from '../src/features/dtr/cscForm48.ts'
import type {
  AttendanceSourceRecord,
  Employee,
  RawAttendanceRow,
} from '../src/types/index.ts'
import { DEFAULT_SCHEDULE_CONFIG } from '../src/utils/scheduleValidation.ts'

const sampleEmployee: Employee = {
  id: 'emp-1',
  code: 'BALOLONG',
  name: 'Balolong, Juan D.',
  recordCount: 2,
  completeCount: 2,
  incompleteCount: 0,
  emptyCount: 0,
  flaggedCount: 0,
  totalWorkedHours: 16,
}

test('isLeapYear and getDaysInMonth handle leap years and month lengths', () => {
  assert.equal(isLeapYear(2024), true)
  assert.equal(isLeapYear(2026), false)
  assert.equal(isLeapYear(2000), true)
  assert.equal(isLeapYear(1900), false)

  assert.equal(getDaysInMonth(2024, 2), 29)
  assert.equal(getDaysInMonth(2026, 2), 28)
  assert.equal(getDaysInMonth(2026, 9), 30)
  assert.equal(getDaysInMonth(2026, 12), 31)
})

test('formatCscCellTime formats 24h HH:MM into compact 12h CSC cell format', () => {
  assert.equal(formatCscCellTime('08:00'), '8:00')
  assert.equal(formatCscCellTime('12:00'), '12:00')
  assert.equal(formatCscCellTime('13:05'), '1:05')
  assert.equal(formatCscCellTime('17:30'), '5:30')
  assert.equal(formatCscCellTime(undefined), '')
})

test('calculateDailyUndertime computes late and early-out undertime with grace period', () => {
  // Exact schedule: 0 undertime
  assert.deepEqual(
    calculateDailyUndertime(
      {
        amArrival: '08:00',
        amDeparture: '12:00',
        pmArrival: '13:00',
        pmDeparture: '17:00',
      },
      DEFAULT_SCHEDULE_CONFIG,
    ),
    { totalMinutes: 0, hours: 0, minutes: 0 },
  )

  // 25 min late AM + 45 min early out PM = 70 min (1h 10m)
  assert.deepEqual(
    calculateDailyUndertime(
      {
        amArrival: '08:25',
        amDeparture: '12:00',
        pmArrival: '13:00',
        pmDeparture: '16:15',
      },
      DEFAULT_SCHEDULE_CONFIG,
    ),
    { totalMinutes: 70, hours: 1, minutes: 10 },
  )

  // With 15-minute grace period: 08:10 AM is 0 late; 08:25 AM is 10 min late
  assert.deepEqual(
    calculateDailyUndertime(
      {
        amArrival: '08:10',
        amDeparture: '12:00',
        pmArrival: '13:00',
        pmDeparture: '17:00',
      },
      { ...DEFAULT_SCHEDULE_CONFIG, gracePeriodMinutes: 15 },
    ),
    { totalMinutes: 0, hours: 0, minutes: 0 },
  )

  assert.deepEqual(
    calculateDailyUndertime(
      {
        amArrival: '08:25',
        amDeparture: '12:00',
        pmArrival: '13:00',
        pmDeparture: '16:15',
      },
      { ...DEFAULT_SCHEDULE_CONFIG, gracePeriodMinutes: 15 },
    ),
    { totalMinutes: 55, hours: 0, minutes: 55 },
  )
})

test('buildCscForm48Document generates 31 rows, respects preserve_only, and totals monthly undertime', () => {
  const sourceRecords: AttendanceSourceRecord[] = [
    {
      id: 'rec-1',
      fileId: 'wb-1',
      fileName: 'SKSU.xlsx',
      sheetName: 'TimeSheet',
      rowIndex: 2,
      employeeId: 'emp-1',
      employeeGroupLabel: 'Balolong',
      date: '2026-02-02',
      year: 2026,
      month: 2,
      weekday: 'Mon',
      sourceDateRaw: '2026-02-02',
      normalizedTimeIn: '08:30',
      normalizedTimeOut: '16:15',
      calculatedHours: 7.75,
      isManuallyEdited: false,
      status: 'complete',
      flags: [],
      flagMessages: [],
    },
    {
      id: 'rec-2',
      fileId: 'wb-1',
      fileName: 'SKSU.xlsx',
      sheetName: 'TimeSheet',
      rowIndex: 3,
      employeeId: 'emp-1',
      employeeGroupLabel: 'Balolong',
      date: '2026-02-03',
      year: 2026,
      month: 2,
      weekday: 'Tue',
      sourceDateRaw: '2026-02-03',
      normalizedTimeIn: '08:00',
      normalizedTimeOut: '16:45',
      calculatedHours: 8.75,
      isManuallyEdited: false,
      status: 'complete',
      flags: [],
      flagMessages: [],
    },
  ]

  // In preserve_only mode, single Time In/Out entries are flagged for review rather than fabricated
  const preserveDoc = buildCscForm48Document({
    employee: sampleEmployee,
    year: 2026,
    month: 2,
    sourceRecords,
    transformationConfig: { mode: 'preserve_only', lunchStart: '12:00', lunchEnd: '13:00' },
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })

  assert.equal(preserveDoc.rows.length, 31)
  assert.equal(preserveDoc.daysInMonth, 28)
  assert.equal(preserveDoc.rows[28]?.status, 'out_of_month')
  assert.equal(preserveDoc.rows[30]?.status, 'out_of_month')
  assert.equal(preserveDoc.unresolvedDaysCount, 2)
  assert.equal(preserveDoc.warnings.length, 1)

  // In split_with_lunch mode, both days populate AM/PM and sum 75 + 15 = 90 min -> 1h 30m
  const splitDoc = buildCscForm48Document({
    employee: sampleEmployee,
    year: 2026,
    month: 2,
    sourceRecords,
    transformationConfig: { mode: 'split_with_lunch', lunchStart: '12:00', lunchEnd: '13:00' },
    scheduleConfig: { ...DEFAULT_SCHEDULE_CONFIG, defaultInChargeName: 'Dr. Maria Santos' },
  })

  assert.equal(splitDoc.completeDaysCount, 2)
  assert.equal(splitDoc.unresolvedDaysCount, 0)
  assert.equal(splitDoc.rows[1]?.amArrival, '8:30')
  assert.equal(splitDoc.rows[1]?.amDeparture, '12:00')
  assert.equal(splitDoc.rows[1]?.pmArrival, '1:00')
  assert.equal(splitDoc.rows[1]?.pmDeparture, '4:15')
  assert.equal(splitDoc.totalUndertimeHours, 1)
  assert.equal(splitDoc.totalUndertimeMinutes, 30)
  assert.equal(splitDoc.inChargeName, 'Dr. Maria Santos')

  // Half-day shifts under split_with_lunch map cleanly to AM-only or PM-only slots
  const halfDayRecords: AttendanceSourceRecord[] = [
    {
      ...sourceRecords[0],
      id: 'rec-am',
      date: '2026-02-04',
      normalizedTimeIn: '08:05',
      normalizedTimeOut: '12:08',
    },
    {
      ...sourceRecords[0],
      id: 'rec-pm',
      date: '2026-02-05',
      normalizedTimeIn: '13:00',
      normalizedTimeOut: '17:00',
    },
  ]
  const halfDayDoc = buildCscForm48Document({
    employee: sampleEmployee,
    year: 2026,
    month: 2,
    sourceRecords: halfDayRecords,
    transformationConfig: { mode: 'split_with_lunch', lunchStart: '12:00', lunchEnd: '13:00' },
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })
  assert.equal(halfDayDoc.completeDaysCount, 2)
  assert.equal(halfDayDoc.rows[3]?.amArrival, '8:05')
  assert.equal(halfDayDoc.rows[3]?.amDeparture, '12:08')
  assert.equal(halfDayDoc.rows[3]?.pmArrival, '')
  assert.equal(halfDayDoc.rows[4]?.amArrival, '')
  assert.equal(halfDayDoc.rows[4]?.pmArrival, '1:00')
  assert.equal(halfDayDoc.rows[4]?.pmDeparture, '5:00')
})

test('buildDtrPdfFileName sanitizes employee name and formats filename', () => {
  assert.equal(
    buildDtrPdfFileName('Balolong, Juan D.', 2026, 9),
    'DTR_Balolong,_Juan_D._September_2026.pdf',
  )
})

test('buildSourceRecordsFromGenericRows converts generic rows into AttendanceSourceRecord[]', () => {
  const rawRows: RawAttendanceRow[] = [
    {
      id: 'row-1',
      fileId: 'wb-gen',
      fileName: 'generic.xlsx',
      sheetName: 'Logs',
      rowIndex: 2,
      employeeCode: 'E001',
      employeeName: 'Ana Reyes',
      normalizedDate: '2026-10-05',
      normalizedTime: '08:05',
      logDirection: 'IN',
      rawValues: {},
      status: 'valid',
      issues: [],
    },
    {
      id: 'row-2',
      fileId: 'wb-gen',
      fileName: 'generic.xlsx',
      sheetName: 'Logs',
      rowIndex: 3,
      employeeCode: 'E001',
      employeeName: 'Ana Reyes',
      normalizedDate: '2026-10-05',
      normalizedTime: '17:00',
      logDirection: 'OUT',
      rawValues: {},
      status: 'valid',
      issues: [],
    },
  ]

  const records = buildSourceRecordsFromGenericRows(rawRows)
  assert.equal(records.length, 1)
  assert.equal(records[0]?.employeeId, 'generic-e001')
  assert.equal(records[0]?.normalizedTimeIn, '08:05')
  assert.equal(records[0]?.normalizedTimeOut, '17:00')
  assert.equal(records[0]?.status, 'complete')
})
