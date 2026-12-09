import assert from 'node:assert/strict'
import test from 'node:test'
import * as XLSX from 'xlsx'
import {
  buildSheetTable,
  detectColumnMapping,
  detectHeaderRowIndex,
  validateColumnMapping,
} from '../src/features/excel-import/columnDetection.ts'
import {
  classifyLogDirection,
  normalizeExcelDate,
  normalizeExcelTime,
} from '../src/features/excel-import/excelDateTime.ts'
import {
  extractWorkbookAttendanceRows,
  parseExcelWorkbook,
  validateExcelFile,
} from '../src/features/excel-import/excelParser.ts'
import {
  buildExcelTemplateBlob,
  EXCEL_TEMPLATE_SPECS,
} from '../src/features/excel-import/excelTemplates.ts'

test('normalizeExcelDate handles Excel serials, 1904 dates, and string formats', () => {
  const serial = normalizeExcelDate(46365)
  assert.equal(serial.ok, true)
  if (serial.ok) {
    assert.equal(serial.date, '2026-12-09')
  }

  const serialWithTime = normalizeExcelDate(46365 + 8 / 24)
  assert.equal(serialWithTime.ok, true)
  if (serialWithTime.ok) {
    assert.equal(serialWithTime.date, '2026-12-09')
    assert.equal(serialWithTime.embeddedTime, '08:00')
  }

  const date1904 = normalizeExcelDate(44903, true)
  assert.equal(date1904.ok, true)
  if (date1904.ok) {
    assert.equal(date1904.date, '2026-12-09')
  }

  assert.deepEqual(normalizeExcelDate('2026-12-09'), { ok: true, date: '2026-12-09' })
  assert.deepEqual(normalizeExcelDate('12/09/2026'), { ok: true, date: '2026-12-09' })
  assert.deepEqual(normalizeExcelDate('25/12/2026'), { ok: true, date: '2026-12-25' })
  assert.deepEqual(normalizeExcelDate('09-Dec-2026'), { ok: true, date: '2026-12-09' })
  assert.deepEqual(normalizeExcelDate('Dec 9, 2026'), { ok: true, date: '2026-12-09' })

  const invalid = normalizeExcelDate('2026-02-30')
  assert.equal(invalid.ok, false)
})

test('normalizeExcelTime handles fractions, 12h/24h strings, and combined timestamps', () => {
  const eightAm = normalizeExcelTime(8 / 24)
  assert.equal(eightAm.ok, true)
  if (eightAm.ok) {
    assert.equal(eightAm.time, '08:00')
    assert.equal(eightAm.period, 'AM')
  }

  const fiveThirtyPm = normalizeExcelTime(17.5 / 24)
  assert.equal(fiveThirtyPm.ok, true)
  if (fiveThirtyPm.ok) {
    assert.equal(fiveThirtyPm.time, '17:30')
    assert.equal(fiveThirtyPm.period, 'PM')
  }

  const twelveAm = normalizeExcelTime('12:05 AM')
  assert.equal(twelveAm.ok, true)
  if (twelveAm.ok) {
    assert.equal(twelveAm.time, '00:05')
  }

  const twelvePm = normalizeExcelTime('12:30 PM')
  assert.equal(twelvePm.ok, true)
  if (twelvePm.ok) {
    assert.equal(twelvePm.time, '12:30')
  }

  const combined = normalizeExcelTime('2026-12-09 05:15 PM')
  assert.equal(combined.ok, true)
  if (combined.ok) {
    assert.equal(combined.time, '17:15')
  }

  assert.equal(normalizeExcelTime('25:99').ok, false)
  assert.equal(classifyLogDirection('C/In'), 'IN')
  assert.equal(classifyLogDirection('Check Out'), 'OUT')
})

test('header row detection and column mapping adapt to title rows and varied names', () => {
  const rawGrid = [
    ['MUNICIPALITY OF SAMPLE'],
    ['ATTENDANCE LOG REPORT - DEC 2026'],
    ['Badge No', 'Full Name', 'Work Date', 'Morning In', 'Lunch Out', 'PM Arrival', 'PM Departure'],
    ['1001', 'Juan Dela Cruz', 46365, 8 / 24, 12 / 24, 13 / 24, 17 / 24],
  ]

  const headerIdx = detectHeaderRowIndex(rawGrid)
  assert.equal(headerIdx, 2)

  const table = buildSheetTable(rawGrid, headerIdx)
  assert.equal(table.rows.length, 1)

  const mapping = detectColumnMapping(table.headers)
  assert.equal(mapping.employeeId, 'Badge No')
  assert.equal(mapping.employeeName, 'Full Name')
  assert.equal(mapping.date, 'Work Date')
  assert.equal(mapping.amIn, 'Morning In')
  assert.equal(mapping.amOut, 'Lunch Out')
  assert.equal(mapping.pmIn, 'PM Arrival')
  assert.equal(mapping.pmOut, 'PM Departure')

  assert.equal(validateColumnMapping(mapping).valid, true)
})

test('parseExcelWorkbook and extractWorkbookAttendanceRows preserve invalid rows and support multi-sheet employees', async () => {
  const wb = XLSX.utils.book_new()
  const sheet1 = XLSX.utils.aoa_to_sheet([
    ['Employee ID', 'Employee Name', 'Date', 'AM In', 'AM Out', 'PM In', 'PM Out'],
    ['E-01', 'Maria Santos', 46365, 8 / 24, 12 / 24, 13 / 24, 17 / 24],
    ['E-02', 'Pedro Reyes', '2026-02-30', '08:05', '', '', 'not-a-time'],
  ])
  const sheet2 = XLSX.utils.aoa_to_sheet([
    ['Date', 'Time In', 'Time Out'],
    ['2026-12-09', '08:00 AM', '05:00 PM'],
  ])

  XLSX.utils.book_append_sheet(wb, sheet1, 'Main Log')
  XLSX.utils.book_append_sheet(wb, sheet2, 'Ana Lim')

  const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
  const file = new File([buffer], 'attendance_dec_2026.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })

  assert.equal(validateExcelFile(file).ok, true)
  assert.equal(
    validateExcelFile(new File(['abc'], 'notes.txt', { type: 'text/plain' })).ok,
    false,
  )

  const parsed = await parseExcelWorkbook(file)
  assert.equal(parsed.sheetNames.length, 2)

  // Single sheet extraction checks valid + invalid rows without dropping invalid rows
  const singleRes = extractWorkbookAttendanceRows([parsed])
  assert.equal(singleRes.rawRows.length, 2)
  assert.equal(singleRes.rawRows[0].status, 'valid')
  assert.equal(singleRes.rawRows[0].normalizedDate, '2026-12-09')
  assert.equal(singleRes.rawRows[0].slots?.amIn, '08:00')
  assert.equal(singleRes.rawRows[1].status, 'invalid')
  assert.ok(singleRes.rawRows[1].issues.length >= 2)

  // Multi-sheet with sheet-name employee fallback
  const multiParsed = {
    ...parsed,
    importStrategy: 'all_sheets' as const,
    useSheetNameAsEmployee: true,
  }
  const multiRes = extractWorkbookAttendanceRows([multiParsed])
  assert.equal(multiRes.rawRows.length, 3)
  assert.equal(multiRes.rawRows[2].employeeName, 'Ana Lim')
  assert.equal(multiRes.rawRows[2].status, 'valid')
  assert.equal(multiRes.rawRows[2].slots?.timeIn, '08:00')
  assert.equal(multiRes.rawRows[2].slots?.timeOut, '17:00')
})

test('buildExcelTemplateBlob generates valid .xlsx templates that parse without errors', async () => {
  for (const spec of EXCEL_TEMPLATE_SPECS) {
    const { blob, fileName } = buildExcelTemplateBlob(spec.id)
    assert.equal(fileName, spec.fileName)
    const buffer = await blob.arrayBuffer()
    const file = new File([buffer], fileName, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    const parsed = await parseExcelWorkbook(file)
    const extracted = extractWorkbookAttendanceRows([parsed])
    assert.equal(extracted.importIssues.length, 0)
    assert.equal(extracted.rawRows.length, spec.sampleRows.length)
    assert.ok(extracted.rawRows.every((row) => row.status === 'valid'))
  }
})
