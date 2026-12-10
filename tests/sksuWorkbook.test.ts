import assert from 'node:assert/strict'
import test from 'node:test'
import * as XLSX from 'xlsx'
import {
  applyManualRecordCorrection,
  buildEmployeesFromWorkbooks,
  computeAttendanceSummary,
  evaluateCscTransformation,
  extractAvailableMonths,
  filterAttendanceByEmployeeAndMonth,
} from '../src/features/attendance/attendanceProcessing.ts'
import { matchGroupToWorkEmployee } from '../src/features/employees/employeeMapping.ts'
import { parseExcelWorkbookBundle } from '../src/features/excel-import/excelParser.ts'

function excelSerialForUtc(year: number, month: number, day: number): number {
  const diffDays =
    (Date.UTC(year, month - 1, day) - Date.UTC(1899, 11, 30)) / 86400000
  return diffDays
}

function buildSksuWorkbookFile(): File {
  const wb = XLSX.utils.book_new()

  // 1. Work worksheet
  const workWs = XLSX.utils.aoa_to_sheet([
    ['Name (Last Name, First Name)', 'TBI Project', 'Capstone/Thesis (SKSU)'],
    [
      'Vergara, Von Esson A. ',
      'TTDO - Web System',
      'SKSUScholarSync: An Integrated Scholarship Processing, Verification, and Monitoring System',
    ],
    [
      'BALOLONG, DORKWIL ',
      'STARTUP TRACKER',
      'OSAS SCHOLARSHIP APPLICATION SYSTEM WITH APPLICATION STATUS TRACKING AND AI SUPPORT',
    ],
    [
      'Erwin B. Layson',
      'ModuLearn Startup',
      'GradySync: Streamlining Grading and Report Management at Abang-Suizo Integrated School',
    ],
    [
      'Gelbolingo, Joshua Rey M.',
      'TTBDO web Prototype',
      'SOAS: Development of a Student Organization Accreditation System with Automated Email Notification Engine',
    ],
  ])
  XLSX.utils.book_append_sheet(wb, workWs, 'Work')

  // 2. TimeSheet worksheet matching exact SKSU layout (A:Y, merges C1:D1, G1:H1, K1:L1, O1:P1)
  const tsRows: unknown[][] = [
    [
      '',
      '',
      'Balolong',
      '',
      '',
      '',
      'Gelbolingo',
      '',
      '',
      '',
      'Layson',
      '',
      '',
      '',
      'Vergara',
      '',
      '',
      '',
      'Date Count',
      excelSerialForUtc(2026, 10, 30),
    ],
    [
      '',
      '',
      'Time In',
      'Time Out',
      '',
      '',
      'Time In',
      'Time Out',
      '',
      '',
      'Time In',
      'Time Out',
      '',
      '',
      'Time In',
      'Time Out',
      '',
      '',
      '',
      'Required',
      'Total',
      'Remaining',
      'Days',
    ],
    // Row 3: Sept 7, 2026 (Monday) - all 4 employees present
    [
      excelSerialForUtc(2026, 9, 7),
      'Monday',
      (7 * 60 + 55) / 1440,
      (16 * 60 + 3) / 1440,
      8.13,
      '',
      8 / 24,
      16 / 24,
      8.0,
      '',
      8 / 24,
      16 / 24,
      8.0,
      '',
      8 / 24,
      16 / 24,
      8.0,
      '',
      'Balolong',
      486,
      509.77,
      -23.77,
      -3,
    ],
    // Row 4: Sept 12, 2026 (Saturday) - empty weekend
    [
      excelSerialForUtc(2026, 9, 12),
      'Saturday',
      '',
      '',
      0.0,
      '',
      '',
      '',
      0.0,
      '',
      '',
      '',
      0.0,
      '',
      '',
      '',
      0.0,
      '',
      'Gelbolingo',
      486,
      528.85,
      -42.85,
      -5,
    ],
    // Row 5: Oct 1, 2026 (Thursday) - all 4 present
    [
      excelSerialForUtc(2026, 10, 1),
      'Thursday',
      (7 * 60 + 59) / 1440,
      (16 * 60 + 3) / 1440,
      8.07,
      '',
      (7 * 60 + 59) / 1440,
      16 / 24,
      8.02,
      '',
      8 / 24,
      16 / 24,
      8.0,
      '',
      8 / 24,
      16 / 24,
      8.0,
      '',
      'Layson',
      486,
      497.6,
      -11.6,
      -1,
    ],
    // Row 6: Nov 11, 2026 (Wednesday) - Vergara has seconds 8:00:05 AM
    [
      excelSerialForUtc(2026, 11, 11),
      'Wednesday',
      (7 * 60 + 40) / 1440,
      17 / 24,
      9.33,
      '',
      8 / 24,
      (16 * 60 + 59) / 1440,
      8.98,
      '',
      8 / 24,
      17 / 24,
      9.0,
      '',
      (8 * 3600 + 5) / 86400,
      17 / 24,
      9.0,
      '',
      'Veragra',
      486,
      487.42,
      -1.42,
      0,
    ],
    // Row 7: Nov 16, 2026 (Monday) - Gelbolingo empty, Vergara half-day 8:05 AM - 12:08 PM
    [
      excelSerialForUtc(2026, 11, 16),
      'Monday',
      (8 * 60 + 10) / 1440,
      (17 * 60 + 3) / 1440,
      8.88,
      '',
      '',
      '',
      0.0,
      '',
      (7 * 60 + 50) / 1440,
      17 / 24,
      9.17,
      '',
      (8 * 60 + 5) / 1440,
      (12 * 60 + 8) / 1440,
      4.05,
    ],
    // Row 8: Dec 1, 2026 (Tuesday) - Balolong missing Time Out (-8.45 cached formula)
    [
      excelSerialForUtc(2026, 12, 1),
      'Tuesday',
      (8 * 60 + 27) / 1440,
      '',
      -8.45,
      '',
      (7 * 60 + 45) / 1440,
      16 / 24,
      8.25,
      '',
      '',
      '',
      '',
      '',
      (8 * 60 + 8) / 1440,
      (17 * 60 + 15) / 1440,
      9.12,
    ],
    // Row 9: Dec 9, 2026 (Wednesday) - Gelbolingo afternoon shift 1:00 PM - 5:00 PM
    [
      excelSerialForUtc(2026, 12, 9),
      'Wednesday',
      '',
      '',
      0.0,
      '',
      13 / 24,
      17 / 24,
      4.0,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
    ],
  ]

  const tsWs = XLSX.utils.aoa_to_sheet(tsRows)
  tsWs['!merges'] = [
    { s: { r: 0, c: 2 }, e: { r: 0, c: 3 } },
    { s: { r: 0, c: 6 }, e: { r: 0, c: 7 } },
    { s: { r: 0, c: 10 }, e: { r: 0, c: 11 } },
    { s: { r: 0, c: 14 }, e: { r: 0, c: 15 } },
  ]
  XLSX.utils.book_append_sheet(wb, tsWs, 'TimeSheet')

  // 3. Schedule worksheet
  const schedWs = XLSX.utils.aoa_to_sheet([
    ['', ''],
    [excelSerialForUtc(2026, 10, 19), 'Monday'],
    [excelSerialForUtc(2026, 10, 20), 'Tuesday'],
  ])
  XLSX.utils.book_append_sheet(wb, schedWs, 'Schedule')

  const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
  return new File([buffer], 'SKSU Internship.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}

test('SKSU employee mapping matches both "Last, First" and "First M. Last" formats', () => {
  const workMetadata = [
    { id: 'w1', rowIndex: 2, fullName: 'Vergara, Von Esson A. ' },
    { id: 'w2', rowIndex: 3, fullName: 'BALOLONG, DORKWIL ' },
    { id: 'w3', rowIndex: 4, fullName: 'Erwin B. Layson' },
    { id: 'w4', rowIndex: 5, fullName: 'Gelbolingo, Joshua Rey M.' },
  ]

  assert.equal(matchGroupToWorkEmployee('Balolong', workMetadata).matchedMetadata?.id, 'w2')
  assert.equal(matchGroupToWorkEmployee('Gelbolingo', workMetadata).matchedMetadata?.id, 'w4')
  assert.equal(matchGroupToWorkEmployee('Layson', workMetadata).matchedMetadata?.id, 'w3')
  assert.equal(matchGroupToWorkEmployee('Vergara', workMetadata).matchedMetadata?.id, 'w1')
  assert.equal(matchGroupToWorkEmployee('UnknownPerson', workMetadata).confidence, 'unmatched')
})

test('SKSU Internship.xlsx extracts all 4 employees, multi-month attendance, incomplete rows, and Schedule separation', async () => {
  const file = buildSksuWorkbookFile()
  const bundle = await parseExcelWorkbookBundle(file)

  assert.equal(bundle.workbook.kind, 'sksu_timesheet')
  assert.ok(bundle.workbook.sksuData)

  const sksu = bundle.workbook.sksuData
  assert.equal(sksu.workMetadata.length, 4)
  assert.equal(sksu.employeeGroups.length, 4)
  assert.equal(sksu.scheduleEntries.length, 2)
  assert.equal(sksu.summaryRows.length, 4)
  assert.equal(sksu.summaryReferenceDate, '2026-10-30')

  const employees = buildEmployeesFromWorkbooks(
    [bundle.workbook],
    bundle.initialSourceRecords,
    [],
  )
  assert.equal(employees.length, 4)
  assert.deepEqual(
    employees.map((e) => e.name),
    [
      'BALOLONG, DORKWIL',
      'Gelbolingo, Joshua Rey M.',
      'Erwin B. Layson',
      'Vergara, Von Esson A.',
    ],
  )

  // Verify 4 covered months
  const months = extractAvailableMonths(bundle.initialSourceRecords)
  assert.deepEqual(
    months.map((m) => m.key),
    ['2026-09', '2026-10', '2026-11', '2026-12'],
  )

  // Verify Balolong Dec 1 incomplete entry (-8.45 ignored, missing_time_out flagged)
  const balolong = employees[0]
  const balolongDec = filterAttendanceByEmployeeAndMonth(
    bundle.initialSourceRecords,
    balolong.id,
    2026,
    12,
  )
  assert.equal(balolongDec.length, 2)
  assert.equal(balolongDec[0].date, '2026-12-01')
  assert.equal(balolongDec[0].status, 'incomplete')
  assert.equal(balolongDec[0].calculatedHours, null)
  assert.ok(balolongDec[0].flags.includes('missing_time_out'))
  assert.equal(balolongDec[1].status, 'empty')

  // Verify manual correction preserves original source values and resets cleanly
  const corrected = applyManualRecordCorrection(balolongDec[0], {
    correctedTimeOut: '16:30',
    correctionNote: 'Verified logbook sign-out',
  })
  assert.equal(corrected.status, 'complete')
  assert.equal(corrected.normalizedTimeIn, '08:27')
  assert.equal(corrected.sourceTimeIn, '8:27 AM')
  assert.equal(corrected.sourceTimeOut, undefined)
  assert.equal(corrected.calculatedHours, 8.05)

  const reset = applyManualRecordCorrection(corrected, { resetToSource: true })
  assert.equal(reset.status, 'incomplete')
  assert.equal(reset.calculatedHours, null)

  // Verify the selected DTR format controls how AM/PM slots are populated
  const gelbolingo = employees[1]
  const gelbolingoDec9 = filterAttendanceByEmployeeAndMonth(
    bundle.initialSourceRecords,
    gelbolingo.id,
    2026,
    12,
  ).find((r) => r.date === '2026-12-09')!

  const simpleRes = evaluateCscTransformation(gelbolingoDec9, {
    mode: 'simple',
    lunchStart: '12:00',
    lunchEnd: '13:00',
  })
  assert.equal(simpleRes.isReliable, true)
  assert.equal(simpleRes.timeIn, '13:00')
  assert.equal(simpleRes.timeOut, '17:00')
  assert.equal(simpleRes.amArrival, '13:00')
  assert.equal(simpleRes.amDeparture, undefined)
  assert.equal(simpleRes.pmArrival, undefined)
  assert.equal(simpleRes.pmDeparture, '17:00')

  const splitRes = evaluateCscTransformation(gelbolingoDec9, {
    mode: 'full_day',
    lunchStart: '12:00',
    lunchEnd: '13:00',
  })
  // 1:00 PM - 5:00 PM maps cleanly to PM-only slots without fabricating AM entries
  assert.equal(splitRes.isReliable, true)
  assert.equal(splitRes.amArrival, undefined)
  assert.equal(splitRes.pmArrival, '13:00')
  assert.equal(splitRes.pmDeparture, '17:00')

  const afternoonRes = evaluateCscTransformation(gelbolingoDec9, {
    mode: 'afternoon_only',
    lunchStart: '12:00',
    lunchEnd: '13:00',
  })
  assert.equal(afternoonRes.isReliable, true)
  assert.equal(afternoonRes.pmArrival, '13:00')
  assert.equal(afternoonRes.pmDeparture, '17:00')
  assert.equal(afternoonRes.amArrival, undefined)

  // Verify Vergara Nov 11 (8:00:05 AM -> 5:00 PM) and summary stats
  const vergara = employees[3]
  const vergaraStats = computeAttendanceSummary(
    filterAttendanceByEmployeeAndMonth(bundle.initialSourceRecords, vergara.id, null, null),
  )
  assert.equal(vergaraStats.completeDays, 5)
  assert.equal(vergaraStats.emptyDays, 2)
})
