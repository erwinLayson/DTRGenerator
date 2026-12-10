import assert from 'node:assert/strict'
import test from 'node:test'
import { appStateReducer, createInitialAppState } from '../src/app/providers/appStateReducer.ts'
import {
  buildCscForm48Document,
  getDtrColumnGroups,
  getPopulatedDtrRows,
} from '../src/features/dtr/cscForm48.ts'
import {
  buildPdfLayoutPageSummary,
  chunkDocumentsForPdfLayout,
  DEFAULT_PAPER_SIZE,
  DEFAULT_PDF_LAYOUT,
  DTR_PAPER_SIZE_PRESETS,
  DTR_PDF_LAYOUT_PRESETS,
} from '../src/features/export/pdfLayoutConfig.ts'
import type { AttendanceSourceRecord, Employee } from '../src/types/index.ts'
import { DEFAULT_SCHEDULE_CONFIG } from '../src/utils/scheduleValidation.ts'

function makeEmployee(id: string, name: string, code: string): Employee {
  return {
    id,
    code,
    name,
    recordCount: 2,
    completeCount: 2,
    incompleteCount: 0,
    emptyCount: 0,
    flaggedCount: 0,
    totalWorkedHours: 16,
  }
}

function makeSourceRecord(
  employeeId: string,
  date: string,
  overrides: Partial<AttendanceSourceRecord> = {},
): AttendanceSourceRecord {
  const year = Number(date.slice(0, 4))
  const month = Number(date.slice(5, 7))
  return {
    id: `rec-${employeeId}-${date}`,
    fileId: 'wb-1',
    fileName: 'Attendance.xlsx',
    sheetName: 'TimeSheet',
    rowIndex: 2,
    employeeId,
    employeeGroupLabel: employeeId,
    date,
    year,
    month,
    weekday: 'Mon',
    sourceDateRaw: date,
    normalizedTimeIn: '08:00',
    normalizedTimeOut: '17:00',
    calculatedHours: 9,
    isManuallyEdited: false,
    status: 'complete',
    flags: [],
    flagMessages: [],
    ...overrides,
  }
}

test('PDF layout and paper size presets define A4, Short, and Long bond dimensions', () => {
  assert.equal(DEFAULT_PDF_LAYOUT, 'single')
  assert.equal(DEFAULT_PAPER_SIZE, 'a4')

  assert.equal(DTR_PAPER_SIZE_PRESETS.a4.pdfPageSize, 'A4')
  assert.equal(DTR_PAPER_SIZE_PRESETS.short.pdfPageSize, 'LETTER')
  assert.equal(DTR_PAPER_SIZE_PRESETS.long.pdfPageSize, 'FOLIO')
  assert.equal(DTR_PAPER_SIZE_PRESETS.short.heightPt, 792)
  assert.equal(DTR_PAPER_SIZE_PRESETS.long.heightPt, 936)

  const single = DTR_PDF_LAYOUT_PRESETS.single
  const sideBySide = DTR_PDF_LAYOUT_PRESETS.side_by_side

  assert.equal(single.orientation, 'portrait')
  assert.equal(single.copiesPerPage, 1)

  assert.equal(sideBySide.orientation, 'portrait')
  assert.equal(sideBySide.copiesPerPage, 2)

  // Distinct structured typography, margins, and table row dimensions (not identical to 1x1)
  assert.ok(sideBySide.typography.cell < single.typography.cell)
  assert.ok(sideBySide.typography.title < single.typography.title)
  assert.ok(sideBySide.spacing.rowMinHeight < single.spacing.rowMinHeight)
  assert.ok(sideBySide.pagePaddingHorizontal < single.pagePaddingHorizontal)
  assert.ok(sideBySide.columnGap > 0)

  // Verify 31-day table + header + footer fits inside even the shortest paper height (Short = 792pt)
  const shortPrintableHeight =
    DTR_PAPER_SIZE_PRESETS.short.heightPt -
    sideBySide.pagePaddingTop -
    sideBySide.pagePaddingBottom
  const estimated31RowHeight =
    31 * (sideBySide.spacing.rowMinHeight + sideBySide.spacing.rowPaddingVertical * 2) +
    sideBySide.spacing.totalRowMinHeight +
    180
  assert.ok(
    estimated31RowHeight < shortPrintableHeight,
    `Estimated 31-day side-by-side height (${estimated31RowHeight}) must fit within ${shortPrintableHeight}pt`,
  )
})

test('chunkDocumentsForPdfLayout and buildPdfLayoutPageSummary paginate 1, 2, 3, and 4 employees without duplication', () => {
  const employees = [
    makeEmployee('e1', 'Balolong, Dorkwil', 'BAL'),
    makeEmployee('e2', 'Gelbolingo, Joshua Rey M.', 'GEL'),
    makeEmployee('e3', 'Layson, Erwin B.', 'LAY'),
    makeEmployee('e4', 'Vergara, Von Esson A.', 'VER'),
  ]
  const docs = employees.map((emp) =>
    buildCscForm48Document({
      employee: emp,
      year: 2026,
      month: 9,
      sourceRecords: [makeSourceRecord(emp.id, '2026-09-07')],
      transformationConfig: { mode: 'simple', lunchStart: '12:00', lunchEnd: '13:00' },
      scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
    }),
  )

  // 1 employee
  const single1 = buildPdfLayoutPageSummary(docs.slice(0, 1), 'single')
  assert.equal(single1.pageCount, 1)
  assert.equal(single1.orientation, 'portrait')
  const side1 = buildPdfLayoutPageSummary(docs.slice(0, 1), 'side_by_side')
  assert.equal(side1.pageCount, 1)
  assert.equal(side1.orientation, 'portrait')
  assert.equal(side1.pages[0]?.left.employee.id, 'e1')
  assert.equal(side1.pages[0]?.right, null)

  // 2 employees
  assert.equal(chunkDocumentsForPdfLayout(docs.slice(0, 2), 'single').length, 2)
  const side2 = buildPdfLayoutPageSummary(docs.slice(0, 2), 'side_by_side')
  assert.equal(side2.pageCount, 1)
  assert.equal(side2.pages[0]?.left.employee.id, 'e1')
  assert.equal(side2.pages[0]?.right?.employee.id, 'e2')

  // 3 employees (odd count -> page 2 right slot stays null, never duplicated)
  assert.equal(chunkDocumentsForPdfLayout(docs.slice(0, 3), 'single').length, 3)
  const side3 = buildPdfLayoutPageSummary(docs.slice(0, 3), 'side_by_side')
  assert.equal(side3.pageCount, 2)
  assert.equal(side3.pages[0]?.left.employee.id, 'e1')
  assert.equal(side3.pages[0]?.right?.employee.id, 'e2')
  assert.equal(side3.pages[1]?.left.employee.id, 'e3')
  assert.equal(side3.pages[1]?.right, null)

  // 4 employees
  assert.equal(chunkDocumentsForPdfLayout(docs, 'single').length, 4)
  const side4 = buildPdfLayoutPageSummary(docs, 'side_by_side')
  assert.equal(side4.pageCount, 2)
  assert.equal(side4.pages[1]?.left.employee.id, 'e3')
  assert.equal(side4.pages[1]?.right?.employee.id, 'e4')
})

test('Simple format preserves AM Arrival and PM Departure with blank AM Departure and PM Arrival', () => {
  const emp = makeEmployee('e1', 'Reyes, Ana M.', 'E001')
  const doc = buildCscForm48Document({
    employee: emp,
    year: 2026,
    month: 10,
    sourceRecords: [
      makeSourceRecord('e1', '2026-10-05', {
        normalizedTimeIn: '07:45',
        normalizedTimeOut: '16:30',
        calculatedHours: 8.75,
      }),
    ],
    transformationConfig: { mode: 'simple', lunchStart: '12:00', lunchEnd: '13:00' },
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })
  assert.deepEqual(
    getDtrColumnGroups(doc.format).map((g) => g.columns.map((c) => c.key)),
    [
      ['amArrival', 'amDeparture'],
      ['pmArrival', 'pmDeparture'],
    ],
  )
  const row = getPopulatedDtrRows(doc.rows)[0]
  assert.equal(row?.amArrival, '7:45')
  assert.equal(row?.amDeparture, '')
  assert.equal(row?.pmArrival, '')
  assert.equal(row?.pmDeparture, '4:30')

  // Both layouts reference the exact same underlying document object
  const singleSummary = buildPdfLayoutPageSummary([doc], 'single')
  const sideSummary = buildPdfLayoutPageSummary([doc], 'side_by_side')
  assert.deepEqual(singleSummary.pages[0]?.left, sideSummary.pages[0]?.left)
})

test('handles long employee names, missing attendance values, and different months/years across layouts', () => {
  const longNameEmployee = makeEmployee(
    'e1',
    'Dela Cruz-Santos, Maria Christina Alexandra Villanueva',
    'LONG-01',
  )
  const missingDataEmployee = makeEmployee('e2', 'Balolong, Dorkwil', 'BAL-02')
  const fullMonthEmployee = makeEmployee('e3', 'Gelbolingo, Joshua Rey M.', 'GEL-03')

  const thirtyOneDayRecords: AttendanceSourceRecord[] = Array.from({ length: 31 }, (_, idx) => {
    const day = String(idx + 1).padStart(2, '0')
    return makeSourceRecord('e3', `2026-01-${day}`, {
      normalizedTimeIn: '08:00',
      normalizedTimeOut: '17:00',
      calculatedHours: 9,
    })
  })

  const missingPunchRecord = makeSourceRecord('e2', '2024-02-29', {
    normalizedTimeIn: '08:15',
    normalizedTimeOut: undefined,
    calculatedHours: null,
    status: 'incomplete',
    flags: ['missing_time_out'],
    flagMessages: ['Missing Time Out entry.'],
  })

  const doc1 = buildCscForm48Document({
    employee: longNameEmployee,
    year: 2026,
    month: 9,
    sourceRecords: [makeSourceRecord('e1', '2026-09-07')],
    transformationConfig: { mode: 'simple', lunchStart: '', lunchEnd: '' },
    scheduleConfig: { ...DEFAULT_SCHEDULE_CONFIG, defaultInChargeName: 'Hon. Maria Clara Reyes' },
  })
  const doc2 = buildCscForm48Document({
    employee: missingDataEmployee,
    year: 2024,
    month: 2,
    sourceRecords: [missingPunchRecord],
    transformationConfig: { mode: 'full_day', lunchStart: '12:00', lunchEnd: '13:00' },
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })
  const doc3 = buildCscForm48Document({
    employee: fullMonthEmployee,
    year: 2026,
    month: 1,
    sourceRecords: thirtyOneDayRecords,
    transformationConfig: { mode: 'full_day', lunchStart: '12:00', lunchEnd: '13:00' },
    scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
  })

  assert.equal(doc2.daysInMonth, 29)
  assert.equal(doc2.unresolvedDaysCount, 1)
  assert.equal(doc2.rows.length, 31)
  assert.equal(doc2.rows[0]?.day, 1)
  assert.equal(doc2.rows[0]?.status, 'empty')
  assert.equal(doc2.rows[0]?.amArrival, '')
  assert.equal(doc2.rows[0]?.pmDeparture, '')
  assert.equal(doc2.rows[0]?.workedHours, null)
  assert.equal(doc2.rows[0]?.undertimeHours, null)
  assert.equal(doc2.rows[30]?.day, 31)
  assert.equal(doc2.rows[30]?.status, 'out_of_month')
  assert.equal(doc2.rows[30]?.workedHours, null)
  assert.equal(getPopulatedDtrRows(doc3.rows).length, 31)

  const sideSummary = buildPdfLayoutPageSummary([doc1, doc2, doc3], 'side_by_side')
  assert.equal(sideSummary.pageCount, 2)
  assert.equal(sideSummary.pages[0]?.left.employee.name, longNameEmployee.name)
  assert.equal(sideSummary.pages[0]?.right?.monthLabel, 'February 2024')
  assert.equal(sideSummary.pages[1]?.left.monthLabel, 'January 2026')
  assert.equal(sideSummary.pages[1]?.right, null)
})

test('SET_PDF_LAYOUT updates and retains pdfLayout in AppState', () => {
  const initial = createInitialAppState()
  assert.equal(initial.pdfLayout, 'single')

  const updated = appStateReducer(initial, {
    type: 'SET_PDF_LAYOUT',
    payload: 'side_by_side',
  })
  assert.equal(updated.pdfLayout, 'side_by_side')

  const cleared = appStateReducer(updated, { type: 'CLEAR_SESSION' })
  assert.equal(cleared.pdfLayout, 'side_by_side')
})

test('SET_PAPER_SIZE updates and retains paperSize in AppState', () => {
  const initial = createInitialAppState()
  assert.equal(initial.paperSize, 'a4')

  const shortState = appStateReducer(initial, { type: 'SET_PAPER_SIZE', payload: 'short' })
  assert.equal(shortState.paperSize, 'short')

  const longState = appStateReducer(shortState, { type: 'SET_PAPER_SIZE', payload: 'long' })
  assert.equal(longState.paperSize, 'long')

  const cleared = appStateReducer(longState, { type: 'CLEAR_SESSION' })
  assert.equal(cleared.paperSize, 'long')
})

test('multi-month employee records pair Month 1 + Month 2 on page 1 and Month 3 + Month 4 (or blank) on page 2', () => {
  const emp = makeEmployee('e1', 'Balolong, Dorkwil', 'BAL')
  const months = [9, 10, 11, 12]
  const fourMonthDocs = months.map((month) =>
    buildCscForm48Document({
      employee: emp,
      year: 2026,
      month,
      sourceRecords: [makeSourceRecord('e1', `2026-${String(month).padStart(2, '0')}-05`)],
      transformationConfig: { mode: 'full_day', lunchStart: '12:00', lunchEnd: '13:00' },
      scheduleConfig: DEFAULT_SCHEDULE_CONFIG,
    }),
  )

  const threeMonthSummary = buildPdfLayoutPageSummary(fourMonthDocs.slice(0, 3), 'side_by_side')
  assert.equal(threeMonthSummary.pageCount, 2)
  assert.equal(threeMonthSummary.pages[0]?.left.month, 9)
  assert.equal(threeMonthSummary.pages[0]?.right?.month, 10)
  assert.equal(threeMonthSummary.pages[1]?.left.month, 11)
  assert.equal(threeMonthSummary.pages[1]?.right, null)

  const fourMonthSummary = buildPdfLayoutPageSummary(fourMonthDocs, 'side_by_side')
  assert.equal(fourMonthSummary.pageCount, 2)
  assert.equal(fourMonthSummary.pages[0]?.left.month, 9)
  assert.equal(fourMonthSummary.pages[0]?.right?.month, 10)
  assert.equal(fourMonthSummary.pages[1]?.left.month, 11)
  assert.equal(fourMonthSummary.pages[1]?.right?.month, 12)
})
