import assert from 'node:assert/strict'
import test from 'node:test'
import {
  computeAttendanceSummary,
  buildSourceRecordsFromGenericRows,
  getEffectiveWorkedHours,
} from '../src/features/attendance/attendanceProcessing.ts'
import { appStateReducer, createInitialAppState } from '../src/app/providers/appStateReducer.ts'
import { transformationConfigSchema } from '../src/utils/scheduleValidation.ts'
import {
  buildCscForm48Document,
  buildDtrAllMonthsPdfFileName,
  buildDtrPdfFileName,
  calculateDailyUndertime,
  DTR_FORMAT_LABELS,
  formatCscCellTime,
  formatDtrWorkedHours,
  getDtrColumnGroups,
  getDtrExpectedHoursText,
  getDaysInMonth,
  getPopulatedDtrRows,
  isLeapYear,
} from '../src/features/dtr/cscForm48.ts'
import type { CscForm48DayRow } from '../src/features/dtr/cscForm48.ts'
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

function makeRecord(
  date: string,
  overrides: Partial<AttendanceSourceRecord> = {},
): AttendanceSourceRecord {
  return {
    id: `rec-${date}`,
    fileId: 'wb-1',
    fileName: 'SKSU.xlsx',
    sheetName: 'TimeSheet',
    rowIndex: 2,
    employeeId: 'emp-1',
    employeeGroupLabel: 'Balolong',
    date,
    year: 2026,
    month: 9,
    weekday: 'Mon',
    sourceDateRaw: date,
    normalizedTimeIn: '07:00',
    normalizedTimeOut: '17:00',
    calculatedHours: 10,
    isManuallyEdited: false,
    status: 'complete',
    flags: [],
    flagMessages: [],
    ...overrides,
  }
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

test('buildCscForm48Document generates 31 rows, applies each format, and totals monthly undertime', () => {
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

  const simpleDoc = buildCscForm48Document({
    employee: sampleEmployee,
    year: 2026,
    month: 2,
    sourceRecords,
    transformationConfig: { mode: 'simple', lunchStart: '12:00', lunchEnd: '13:00' },
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })

  assert.equal(simpleDoc.rows.length, 31)
  assert.equal(simpleDoc.daysInMonth, 28)
  assert.equal(simpleDoc.format, 'simple')
  assert.equal(simpleDoc.rows[28]?.status, 'out_of_month')
  assert.equal(simpleDoc.rows[30]?.status, 'out_of_month')
  assert.equal(simpleDoc.unresolvedDaysCount, 0)
  assert.equal(simpleDoc.rows[1]?.timeIn, '8:30')
  assert.equal(simpleDoc.rows[1]?.timeOut, '4:15')
  assert.equal(simpleDoc.rows[1]?.amArrival, '8:30')
  assert.equal(simpleDoc.rows[1]?.amDeparture, '')
  assert.equal(simpleDoc.rows[1]?.pmArrival, '')
  assert.equal(simpleDoc.rows[1]?.pmDeparture, '4:15')
  assert.equal(simpleDoc.warnings.length, 0)

  const splitDoc = buildCscForm48Document({
    employee: sampleEmployee,
    year: 2026,
    month: 2,
    sourceRecords,
    transformationConfig: { mode: 'full_day', lunchStart: '12:00', lunchEnd: '13:00' },
    scheduleConfig: { ...DEFAULT_SCHEDULE_CONFIG, defaultInChargeName: 'Dr. Maria Santos' },
  })

  assert.equal(splitDoc.format, 'full_day')
  assert.equal(splitDoc.completeDaysCount, 2)
  assert.equal(splitDoc.unresolvedDaysCount, 0)
  assert.equal(splitDoc.rows[1]?.amArrival, '8:30')
  assert.equal(splitDoc.rows[1]?.amDeparture, '12:00')
  assert.equal(splitDoc.rows[1]?.pmArrival, '1:00')
  assert.equal(splitDoc.rows[1]?.pmDeparture, '4:15')
  assert.deepEqual(splitDoc.rows[1]?.inferredSlots, ['lunchStart', 'lunchEnd'])
  assert.equal(splitDoc.totalUndertimeHours, 1)
  assert.equal(splitDoc.totalUndertimeMinutes, 30)
  assert.equal(splitDoc.inChargeName, 'Dr. Maria Santos')
  assert.ok(splitDoc.warnings.some((warning) => warning.includes('inferred settings')))

  // Half-day shifts under full_day map cleanly to AM-only or PM-only slots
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
    transformationConfig: { mode: 'full_day', lunchStart: '12:00', lunchEnd: '13:00' },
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

test('every DTR format uses one shared column layout for the preview and PDF', () => {
  assert.deepEqual(
    getDtrColumnGroups('full_day').map((group) => group.columns.map((column) => column.key)),
    [
      ['amArrival', 'amDeparture'],
      ['pmArrival', 'pmDeparture'],
    ],
  )
  assert.deepEqual(
    getDtrColumnGroups('morning_only').map((group) => group.columns.map((column) => column.key)),
    [['amArrival', 'amDeparture']],
  )
  assert.deepEqual(
    getDtrColumnGroups('afternoon_only').map((group) => group.columns.map((column) => column.key)),
    [['pmArrival', 'pmDeparture']],
  )
  assert.deepEqual(
    getDtrColumnGroups('simple').map((group) => group.columns.map((column) => column.key)),
    [
      ['amArrival', 'amDeparture'],
      ['pmArrival', 'pmDeparture'],
    ],
  )
  assert.deepEqual(Object.keys(DTR_FORMAT_LABELS), [
    'full_day',
    'morning_only',
    'afternoon_only',
    'simple',
  ])
  assert.equal(getDtrExpectedHoursText('simple', DEFAULT_SCHEDULE_CONFIG), '8:00-5:00')
  assert.equal(
    getDtrExpectedHoursText('full_day', DEFAULT_SCHEDULE_CONFIG),
    '8:00-12:00 / 1:00-5:00',
  )
  assert.equal(getDtrExpectedHoursText('morning_only', DEFAULT_SCHEDULE_CONFIG), '8:00-12:00')
  assert.equal(getDtrExpectedHoursText('afternoon_only', DEFAULT_SCHEDULE_CONFIG), '1:00-5:00')
})

test('morning_only and afternoon_only formats populate only their own slots', () => {
  const morningDoc = buildCscForm48Document({
    employee: sampleEmployee,
    year: 2026,
    month: 9,
    sourceRecords: [makeRecord('2026-09-07', { normalizedTimeOut: '11:30' })],
    transformationConfig: { mode: 'morning_only', lunchStart: '12:00', lunchEnd: '13:00' },
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })
  const morning = getPopulatedDtrRows(morningDoc.rows)[0]
  assert.equal(morningDoc.format, 'morning_only')
  assert.equal(morning?.amArrival, '7:00')
  assert.equal(morning?.amDeparture, '11:30')
  assert.equal(morning?.pmArrival, '')

  const afternoonDoc = buildCscForm48Document({
    employee: sampleEmployee,
    year: 2026,
    month: 9,
    sourceRecords: [makeRecord('2026-09-08', { normalizedTimeIn: '13:00' })],
    transformationConfig: { mode: 'afternoon_only', lunchStart: '12:00', lunchEnd: '13:00' },
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })
  const afternoon = getPopulatedDtrRows(afternoonDoc.rows)[0]
  assert.equal(afternoonDoc.format, 'afternoon_only')
  assert.equal(afternoon?.amArrival, '')
  assert.equal(afternoon?.pmArrival, '1:00')
  assert.equal(afternoon?.pmDeparture, '5:00')
})

test('lunch and expected-hour changes update the generated DTR dynamically', () => {
  const record = makeRecord('2026-09-08', { normalizedTimeIn: '10:00' })
  const base = {
    employee: sampleEmployee,
    year: 2026,
    month: 9,
    sourceRecords: [record],
    transformationConfig: { mode: 'full_day' as const, lunchStart: '12:00', lunchEnd: '13:00' },
  }

  const defaultLunchDoc = buildCscForm48Document({
    ...base,
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })
  const customLunchDoc = buildCscForm48Document({
    ...base,
    transformationConfig: { ...base.transformationConfig, lunchStart: '11:30', lunchEnd: '12:30' },
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })
  assert.equal(getPopulatedDtrRows(defaultLunchDoc.rows)[0]?.amDeparture, '12:00')
  assert.equal(getPopulatedDtrRows(customLunchDoc.rows)[0]?.amDeparture, '11:30')
  assert.equal(getPopulatedDtrRows(customLunchDoc.rows)[0]?.pmArrival, '12:30')

  const lateDoc = buildCscForm48Document({
    ...base,
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })
  const earlierExpectedInDoc = buildCscForm48Document({
    ...base,
    scheduleConfig: { ...DEFAULT_SCHEDULE_CONFIG, amArrival: '11:00', amDeparture: '12:00' },
  })
  assert.equal(lateDoc.totalUndertimeHours, 2)
  assert.equal(lateDoc.totalUndertimeMinutes, 0)
  assert.equal(earlierExpectedInDoc.totalUndertimeHours, 0)
  assert.equal(earlierExpectedInDoc.totalUndertimeMinutes, 0)
})

test('missing punches stay flagged and manual CSC overrides are preserved', () => {
  const incomplete = makeRecord('2026-09-09', {
    status: 'incomplete',
    normalizedTimeOut: undefined,
    calculatedHours: null,
    flagMessages: ['Missing Time Out.'],
    flags: ['missing_time_out'],
  })
  const incompleteDoc = buildCscForm48Document({
    employee: sampleEmployee,
    year: 2026,
    month: 9,
    sourceRecords: [incomplete],
    transformationConfig: { mode: 'full_day', lunchStart: '12:00', lunchEnd: '13:00' },
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })
  const flagged = getPopulatedDtrRows(incompleteDoc.rows)[0]
  assert.equal(flagged?.status, 'needs_review')
  assert.ok(flagged?.warningMessage?.includes('Missing Time Out.'))
  assert.equal(flagged?.amArrival, '')
  assert.equal(incomplete.normalizedTimeIn, '07:00')

  const corrected = makeRecord('2026-09-10', {
    cscSlotOverrides: { amArrival: '07:30', amDeparture: '11:45' },
  })
  const correctedDoc = buildCscForm48Document({
    employee: sampleEmployee,
    year: 2026,
    month: 9,
    sourceRecords: [corrected],
    transformationConfig: { mode: 'full_day', lunchStart: '12:00', lunchEnd: '13:00' },
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })
  const row = getPopulatedDtrRows(correctedDoc.rows)[0]
  assert.equal(row?.amArrival, '7:30')
  assert.equal(row?.amDeparture, '11:45')
  assert.equal(row?.inferredSlots, undefined)
  assert.equal(corrected.normalizedTimeIn, '07:00')
})

test('getPopulatedDtrRows keeps only logged rows for the month', () => {
  const row = (day: number, status: CscForm48DayRow['status']): CscForm48DayRow => ({
    day,
    isValidDayOfMonth: status !== 'out_of_month',
    isWeekend: false,
    amArrival: '',
    amDeparture: '',
    pmArrival: '',
    pmDeparture: '',
    timeIn: '',
    timeOut: '',
    undertimeHours: null,
    undertimeMinutes: null,
    totalUndertimeMinutes: 0,
    status,
    needsReview: status === 'needs_review',
  })

  const rows = [
    row(1, 'complete'),
    row(2, 'empty'),
    row(3, 'needs_review'),
    row(29, 'out_of_month'),
  ]
  const populated = getPopulatedDtrRows(rows)

  assert.deepEqual(
    populated.map((item) => item.day),
    [1, 3],
  )
  assert.equal(rows.length, 4)
})

test('buildDtrPdfFileName sanitizes employee name and formats filename', () => {
  assert.equal(
    buildDtrPdfFileName('Balolong, Juan D.', 2026, 9),
    'DTR_Balolong,_Juan_D._September_2026.pdf',
  )
})

test('buildDtrAllMonthsPdfFileName sanitizes employee name', () => {
  assert.equal(
    buildDtrAllMonthsPdfFileName('Balolong, Juan D.'),
    'DTR_Balolong,_Juan_D._All_Months.pdf',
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

test('optional lunch break affects total worked hours and undertime', () => {
  const eightToFour = makeRecord('2026-09-14', {
    normalizedTimeIn: '08:00',
    normalizedTimeOut: '16:00',
    calculatedHours: 8,
  })
  const nineToFive = makeRecord('2026-09-15', {
    normalizedTimeIn: '09:00',
    normalizedTimeOut: '17:00',
    calculatedHours: 8,
  })
  const eightToFive = makeRecord('2026-09-16', {
    normalizedTimeIn: '08:00',
    normalizedTimeOut: '17:00',
    calculatedHours: 9,
  })

  const withLunchConfig = { mode: 'full_day' as const, lunchStart: '12:00', lunchEnd: '13:00' }
  const withoutLunchConfig = { mode: 'full_day' as const, lunchStart: '', lunchEnd: '' }

  // 8:00-16:00: 7h worked and 1h undertime with lunch; 8h worked and 0h undertime without lunch
  assert.equal(getEffectiveWorkedHours(eightToFour, withLunchConfig), 7)
  assert.equal(getEffectiveWorkedHours(eightToFour, withoutLunchConfig), 8)
  assert.equal(getEffectiveWorkedHours(eightToFive, withLunchConfig), 8)
  assert.equal(getEffectiveWorkedHours(eightToFive, withoutLunchConfig), 9)

  const summaryWithLunch = computeAttendanceSummary([eightToFour, nineToFive], withLunchConfig)
  const summaryWithoutLunch = computeAttendanceSummary([eightToFour, nineToFive], withoutLunchConfig)
  assert.equal(summaryWithLunch.totalWorkedHours, 14)
  assert.equal(summaryWithoutLunch.totalWorkedHours, 16)

  const docWithLunch = buildCscForm48Document({
    employee: sampleEmployee,
    year: 2026,
    month: 9,
    sourceRecords: [eightToFour],
    transformationConfig: withLunchConfig,
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })
  assert.equal(docWithLunch.totalWorkedHours, 7)
  assert.equal(docWithLunch.totalUndertimeHours, 1)
  assert.equal(docWithLunch.totalUndertimeMinutes, 0)

  const docWithoutLunch = buildCscForm48Document({
    employee: sampleEmployee,
    year: 2026,
    month: 9,
    sourceRecords: [eightToFour],
    transformationConfig: withoutLunchConfig,
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })
  assert.equal(docWithoutLunch.totalWorkedHours, 8)
  assert.equal(docWithoutLunch.totalUndertimeHours, 0)
  assert.equal(docWithoutLunch.totalUndertimeMinutes, 0)
  assert.equal(getPopulatedDtrRows(docWithoutLunch.rows)[0]?.amDeparture, '')
  assert.equal(getPopulatedDtrRows(docWithoutLunch.rows)[0]?.pmArrival, '')
  assert.equal(
    getDtrExpectedHoursText('full_day', DEFAULT_SCHEDULE_CONFIG, withoutLunchConfig),
    '8:00-5:00',
  )

  // 9:00-17:00 also becomes 0h undertime when lunch break is removed
  const lateShiftWithoutLunch = buildCscForm48Document({
    employee: sampleEmployee,
    year: 2026,
    month: 9,
    sourceRecords: [nineToFive],
    transformationConfig: withoutLunchConfig,
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })
  assert.equal(lateShiftWithoutLunch.totalWorkedHours, 8)
  assert.equal(lateShiftWithoutLunch.totalUndertimeHours, 0)
  assert.equal(lateShiftWithoutLunch.totalUndertimeMinutes, 0)

  // Simple mode respects optional lunch break removal as well
  const simpleWithoutLunch = buildCscForm48Document({
    employee: sampleEmployee,
    year: 2026,
    month: 9,
    sourceRecords: [eightToFour],
    transformationConfig: { mode: 'simple', lunchStart: '', lunchEnd: '' },
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })
  assert.equal(simpleWithoutLunch.totalWorkedHours, 8)
  assert.equal(simpleWithoutLunch.totalUndertimeHours, 0)
  assert.equal(simpleWithoutLunch.totalUndertimeMinutes, 0)

  // Morning-only shifts do not get lunch credit when lunch is removed
  const morningShort = makeRecord('2026-09-17', {
    normalizedTimeIn: '08:00',
    normalizedTimeOut: '11:00',
    calculatedHours: 3,
  })
  const morningDoc = buildCscForm48Document({
    employee: sampleEmployee,
    year: 2026,
    month: 9,
    sourceRecords: [morningShort],
    transformationConfig: { mode: 'morning_only', lunchStart: '', lunchEnd: '' },
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })
  assert.equal(morningDoc.totalWorkedHours, 3)
  assert.equal(morningDoc.totalUndertimeHours, 1)
  assert.equal(morningDoc.totalUndertimeMinutes, 0)
})

test('transformationConfigSchema allows removing both lunch fields and rejects half-filled lunch', () => {
  assert.equal(
    transformationConfigSchema.safeParse({
      mode: 'full_day',
      lunchStart: '',
      lunchEnd: '',
    }).success,
    true,
  )
  assert.equal(
    transformationConfigSchema.safeParse({
      mode: 'full_day',
      lunchStart: '12:00',
      lunchEnd: '13:00',
    }).success,
    true,
  )
  assert.equal(
    transformationConfigSchema.safeParse({
      mode: 'full_day',
      lunchStart: '12:00',
      lunchEnd: '',
    }).success,
    false,
  )
  assert.equal(
    transformationConfigSchema.safeParse({
      mode: 'full_day',
      lunchStart: '',
      lunchEnd: '13:00',
    }).success,
    false,
  )
})

test('SET_TRANSFORMATION_CONFIG updates employee totalWorkedHours when lunch break changes', () => {
  const initial = createInitialAppState()
  const rawRow: RawAttendanceRow = {
    id: 'row-1',
    fileId: 'wb-1',
    fileName: 'generic.xlsx',
    sheetName: 'Logs',
    rowIndex: 2,
    employeeCode: 'E001',
    employeeName: 'Ana Reyes',
    normalizedDate: '2026-10-05',
    slots: { timeIn: '08:00', timeOut: '16:00' },
    rawValues: {},
    status: 'valid',
    issues: [],
  }
  const loaded = appStateReducer(initial, {
    type: 'ADD_WORKBOOK',
    payload: {
      id: 'wb-1',
      fileName: 'generic.xlsx',
      fileSize: 100,
      uploadedAt: 1,
      date1904: false,
      kind: 'generic',
      sheetNames: ['Logs'],
      selectedSheet: 'Logs',
      importStrategy: 'single_sheet',
      useSheetNameAsEmployee: false,
      sheets: {
        Logs: {
          name: 'Logs',
          rawGrid: [],
          headerRowIndex: 0,
          rowCount: 1,
          headers: [],
          rows: [],
          sampleRows: [],
          columnMapping: {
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
          },
          isEmpty: false,
        },
      },
    },
  })
  // Inject a generic source record directly via state transition test
  const withRecord = {
    ...loaded,
    employees: [{ ...sampleEmployee, id: 'generic-e001' }],
    sourceAttendanceRecords: [
      makeRecord('2026-10-05', {
        id: 'generic-src-wb-1-generic-e001-2026-10-05',
        employeeId: 'generic-e001',
        normalizedTimeIn: '08:00',
        normalizedTimeOut: '16:00',
        calculatedHours: 8,
      }),
    ],
    rawRows: [rawRow],
  }

  const withLunch = appStateReducer(withRecord, {
    type: 'SET_TRANSFORMATION_CONFIG',
    payload: { mode: 'full_day', lunchStart: '12:00', lunchEnd: '13:00' },
  })
  assert.equal(withLunch.employees[0]?.totalWorkedHours, 7)

  const withoutLunch = appStateReducer(withLunch, {
    type: 'SET_TRANSFORMATION_CONFIG',
    payload: { mode: 'full_day', lunchStart: '', lunchEnd: '' },
  })
  assert.equal(withoutLunch.employees[0]?.totalWorkedHours, 8)
})

test('DTR rows include daily workedHours for the Total Hours column', () => {
  const sevenToFive = makeRecord('2026-09-18', {
    normalizedTimeIn: '07:00',
    normalizedTimeOut: '17:00',
    calculatedHours: 10,
  })

  const docNoLunch = buildCscForm48Document({
    employee: sampleEmployee,
    year: 2026,
    month: 9,
    sourceRecords: [sevenToFive],
    transformationConfig: { mode: 'full_day', lunchStart: '', lunchEnd: '' },
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })
  const rowNoLunch = getPopulatedDtrRows(docNoLunch.rows)[0]
  assert.equal(rowNoLunch?.workedHours, 10)
  assert.equal(formatDtrWorkedHours(rowNoLunch?.workedHours), '10.00')
  assert.equal(formatDtrWorkedHours(docNoLunch.totalWorkedHours), '10.00')

  const docWithLunch = buildCscForm48Document({
    employee: sampleEmployee,
    year: 2026,
    month: 9,
    sourceRecords: [sevenToFive],
    transformationConfig: { mode: 'full_day', lunchStart: '12:00', lunchEnd: '13:00' },
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })
  const rowWithLunch = getPopulatedDtrRows(docWithLunch.rows)[0]
  assert.equal(rowWithLunch?.workedHours, 9)
  assert.equal(formatDtrWorkedHours(rowWithLunch?.workedHours), '9.00')
  assert.equal(formatDtrWorkedHours(docWithLunch.totalWorkedHours), '9.00')
  assert.equal(formatDtrWorkedHours(null), '')
})
