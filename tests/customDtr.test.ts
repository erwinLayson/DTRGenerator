import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCustomDtrDocuments,
  clampDateToMonth,
  computeCustomDtrSummary,
  evaluateCustomDtrRow,
  extractMonthsInRange,
  generateCustomDtrRows,
  validateCustomDateRange,
} from '../src/features/custom-dtr/customDtrProcessing.ts';
import {
  appStateReducer,
  createInitialAppState,
} from '../src/app/providers/appStateReducer.ts';
import { DEFAULT_SCHEDULE_CONFIG } from '../src/utils/scheduleValidation.ts';
import type { CustomDtrDayEntry, CustomDtrRecord } from '../src/types/attendance.ts';

test('validateCustomDateRange validates range, calendar dates, and year/month matching', () => {
  const validResult = validateCustomDateRange({
    employeeName: 'Dela Cruz, Juan',
    startDate: '2026-09-07',
    endDate: '2026-12-11',
    startMonth: 9,
    startYear: 2026,
    endMonth: 12,
    endYear: 2026,
  });
  assert.equal(validResult.valid, true);
  assert.equal(validResult.errors.length, 0);
  assert.equal(validResult.dayCount, 96);

  const missingName = validateCustomDateRange({
    employeeName: '   ',
    startDate: '2026-09-07',
    endDate: '2026-09-10',
  });
  assert.equal(missingName.valid, false);
  assert.ok(missingName.errors.length >= 1);

  const reversedRange = validateCustomDateRange({
    employeeName: 'Dela Cruz, Juan',
    startDate: '2026-12-11',
    endDate: '2026-09-07',
  });
  assert.equal(reversedRange.valid, false);
  assert.ok(reversedRange.errors.some((err) => /before or equal|after|later/i.test(err)));

  const mismatchedYearMonth = validateCustomDateRange({
    employeeName: 'Dela Cruz, Juan',
    startDate: '2026-09-07',
    endDate: '2026-12-11',
    startMonth: 10,
    startYear: 2025,
    endMonth: 11,
    endYear: 2027,
  });
  assert.equal(mismatchedYearMonth.valid, false);
  assert.ok(mismatchedYearMonth.errors.length >= 2);

  const invalidCalendarDate = validateCustomDateRange({
    employeeName: 'Dela Cruz, Juan',
    startDate: '2026-02-30',
    endDate: '2026-03-02',
  });
  assert.equal(invalidCalendarDate.valid, false);
});

test('extractMonthsInRange and clampDateToMonth handle multi-month spans and leap years', () => {
  const months = extractMonthsInRange('2026-09-07', '2026-12-11');
  assert.deepEqual(
    months.map((m) => m.key),
    ['2026-09', '2026-10', '2026-11', '2026-12'],
  );

  assert.equal(clampDateToMonth(2026, 2, 31), '2026-02-28');
  assert.equal(clampDateToMonth(2024, 2, 31), '2024-02-29');
  assert.equal(clampDateToMonth(2026, 9, 15), '2026-09-15');
});

test('generateCustomDtrRows builds all calendar days including weekends with blank times and preserves overlaps', () => {
  const rows = generateCustomDtrRows('2026-09-04', '2026-09-07', [], {
    format: 'simple',
    lunchBreakEnabled: true,
    lunchStart: '12:00',
    lunchEnd: '13:00',
  });

  assert.equal(rows.length, 4);
  assert.deepEqual(
    rows.map((row) => ({ date: row.date, weekday: row.weekday, isWeekend: row.isWeekend })),
    [
      { date: '2026-09-04', weekday: 'Friday', isWeekend: false },
      { date: '2026-09-05', weekday: 'Saturday', isWeekend: true },
      { date: '2026-09-06', weekday: 'Sunday', isWeekend: true },
      { date: '2026-09-07', weekday: 'Monday', isWeekend: false },
    ],
  );
  for (const row of rows) {
    assert.equal(row.amArrival, '');
    assert.equal(row.amDeparture, '');
    assert.equal(row.pmArrival, '');
    assert.equal(row.pmDeparture, '');
    assert.equal(row.workedHours, null);
    assert.equal(row.status, 'empty');
  }

  const editedRows = rows.map((row) =>
    row.date === '2026-09-07'
      ? evaluateCustomDtrRow(
          { ...row, amArrival: '08:00', pmDeparture: '17:00', remarks: 'Office' },
          {
            format: 'simple',
            lunchBreakEnabled: true,
            lunchStart: '12:00',
            lunchEnd: '13:00',
          },
        )
      : row,
  );

  const extendedRows = generateCustomDtrRows('2026-09-06', '2026-09-08', editedRows, {
    format: 'simple',
    lunchBreakEnabled: true,
    lunchStart: '12:00',
    lunchEnd: '13:00',
  });

  assert.equal(extendedRows.length, 3);
  const preserved = extendedRows.find((r) => r.date === '2026-09-07');
  assert.ok(preserved);
  assert.equal(preserved.amArrival, '08:00');
  assert.equal(preserved.pmDeparture, '17:00');
  assert.equal(preserved.remarks, 'Office');
  assert.equal(preserved.workedHours, 8);
  assert.equal(preserved.status, 'complete');
});

test('evaluateCustomDtrRow handles simple lunch toggle, full_day calculation, missing punches, negative durations, and overlaps', () => {
  const baseRow: CustomDtrDayEntry = {
    date: '2026-09-07',
    year: 2026,
    month: 9,
    day: 7,
    weekday: 'Monday',
    isWeekend: false,
    amArrival: '08:00',
    amDeparture: '',
    pmArrival: '',
    pmDeparture: '17:00',
    workedHours: null,
    remarks: '',
    status: 'empty',
    issues: [],
  };

  const simpleWithLunch = evaluateCustomDtrRow(baseRow, {
    format: 'simple',
    lunchBreakEnabled: true,
    lunchStart: '12:00',
    lunchEnd: '13:00',
  });
  assert.equal(simpleWithLunch.status, 'complete');
  assert.equal(simpleWithLunch.workedHours, 8);

  const simpleNoLunch = evaluateCustomDtrRow(baseRow, {
    format: 'simple',
    lunchBreakEnabled: false,
    lunchStart: '12:00',
    lunchEnd: '13:00',
  });
  assert.equal(simpleNoLunch.status, 'complete');
  assert.equal(simpleNoLunch.workedHours, 9);

  const fullDay = evaluateCustomDtrRow(
    {
      ...baseRow,
      amArrival: '08:00',
      amDeparture: '12:00',
      pmArrival: '13:00',
      pmDeparture: '17:30',
    },
    {
      format: 'full_day',
      lunchBreakEnabled: true,
      lunchStart: '12:00',
      lunchEnd: '13:00',
    },
  );
  assert.equal(fullDay.status, 'complete');
  assert.equal(fullDay.workedHours, 8.5);

  const halfDay = evaluateCustomDtrRow(
    {
      ...baseRow,
      amArrival: '08:00',
      amDeparture: '12:00',
      pmArrival: '',
      pmDeparture: '',
    },
    {
      format: 'full_day',
      lunchBreakEnabled: true,
      lunchStart: '12:00',
      lunchEnd: '13:00',
    },
  );
  assert.equal(halfDay.status, 'complete');
  assert.equal(halfDay.workedHours, 4);

  const missingPunch = evaluateCustomDtrRow(
    {
      ...baseRow,
      amArrival: '08:00',
      amDeparture: '',
      pmArrival: '',
      pmDeparture: '',
    },
    {
      format: 'simple',
      lunchBreakEnabled: true,
      lunchStart: '12:00',
      lunchEnd: '13:00',
    },
  );
  assert.equal(missingPunch.status, 'incomplete');
  assert.equal(missingPunch.workedHours, null);

  const negativeDuration = evaluateCustomDtrRow(
    {
      ...baseRow,
      amArrival: '17:00',
      pmDeparture: '08:00',
    },
    {
      format: 'simple',
      lunchBreakEnabled: true,
      lunchStart: '12:00',
      lunchEnd: '13:00',
    },
  );
  assert.equal(negativeDuration.status, 'invalid');
  assert.equal(negativeDuration.workedHours, null);

  const overlappingFullDay = evaluateCustomDtrRow(
    {
      ...baseRow,
      amArrival: '08:00',
      amDeparture: '13:30',
      pmArrival: '13:00',
      pmDeparture: '17:00',
    },
    {
      format: 'full_day',
      lunchBreakEnabled: true,
      lunchStart: '12:00',
      lunchEnd: '13:00',
    },
  );
  assert.equal(overlappingFullDay.status, 'invalid');
  assert.equal(overlappingFullDay.workedHours, null);
});

test('buildCustomDtrDocuments splits multi-month range into separate monthly Form 48 documents without mixing dates', () => {
  const options = {
    format: 'simple' as const,
    lunchBreakEnabled: true,
    lunchStart: '12:00',
    lunchEnd: '13:00',
  };
  const rows = generateCustomDtrRows('2026-09-07', '2026-12-11', [], options).map((row) => {
    if (row.date === '2026-09-07' || row.date === '2026-10-05' || row.date === '2026-12-11') {
      return evaluateCustomDtrRow(
        { ...row, amArrival: '08:00', pmDeparture: '17:00' },
        options,
      );
    }
    return row;
  });

  const record: CustomDtrRecord = {
    id: 'custom-1',
    employeeName: 'Santos, Maria R.',
    employeeCode: 'EMP-404',
    startDate: '2026-09-07',
    endDate: '2026-12-11',
    format: 'simple',
    lunchBreakEnabled: true,
    lunchStart: '12:00',
    lunchEnd: '13:00',
    rows,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  };

  const summary = computeCustomDtrSummary(record);
  assert.equal(summary.calendarDays, 96);
  assert.equal(summary.loggedDays, 3);
  assert.equal(summary.completeDays, 3);
  assert.equal(summary.totalWorkedHours, 24);
  assert.equal(summary.monthsCount, 4);

  const docs = buildCustomDtrDocuments(record, DEFAULT_SCHEDULE_CONFIG);
  assert.equal(docs.length, 4);
  assert.deepEqual(
    docs.map((d) => `${d.year}-${String(d.month).padStart(2, '0')}`),
    ['2026-09', '2026-10', '2026-11', '2026-12'],
  );

  // September doc should only have day 7 populated (day 5 belongs to October)
  const septDoc = docs[0];
  assert.equal(septDoc.rows.length, 31);
  assert.equal(septDoc.rows.find((r) => r.day === 7)?.amArrival, '8:00');
  assert.equal(septDoc.rows.find((r) => r.day === 7)?.pmDeparture, '5:00');
  assert.equal(septDoc.rows.find((r) => r.day === 7)?.amDeparture, '');
  assert.equal(septDoc.rows.find((r) => r.day === 7)?.pmArrival, '');
  assert.equal(septDoc.rows.find((r) => r.day === 7)?.workedHours, 8);
  assert.equal(septDoc.rows.find((r) => r.day === 5)?.amArrival, '');
  assert.equal(septDoc.totalWorkedHours, 8);

  // October doc should have day 5 populated, day 7 blank
  const octDoc = docs[1];
  assert.equal(octDoc.rows.find((r) => r.day === 5)?.workedHours, 8);
  assert.equal(octDoc.rows.find((r) => r.day === 7)?.amArrival, '');

  // November doc should be blank (no logged entries in November)
  const novDoc = docs[2];
  assert.equal(novDoc.totalWorkedHours, 0);

  // December doc should have day 11 populated
  const decDoc = docs[3];
  assert.equal(decDoc.rows.find((r) => r.day === 11)?.workedHours, 8);
});

test('appStateReducer manages custom DTR records in memory independently from Excel workbooks and clears on CLEAR_SESSION', () => {
  const options = {
    format: 'full_day' as const,
    lunchBreakEnabled: true,
    lunchStart: '12:00',
    lunchEnd: '13:00',
  };
  const rows = generateCustomDtrRows('2026-09-07', '2026-09-08', [], options);
  const record: CustomDtrRecord = {
    id: 'custom-test-1',
    employeeName: 'Reyes, Carlo',
    startDate: '2026-09-07',
    endDate: '2026-09-08',
    format: 'full_day',
    lunchBreakEnabled: true,
    lunchStart: '12:00',
    lunchEnd: '13:00',
    rows,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  };

  let state = createInitialAppState();
  state = appStateReducer(state, { type: 'UPSERT_CUSTOM_DTR_RECORD', payload: record });
  assert.equal(state.customDtrRecords.length, 1);
  assert.equal(state.activeCustomDtrId, 'custom-test-1');
  assert.equal(state.workbooks.length, 0);
  assert.equal(state.employees.length, 0);
  assert.equal(state.sourceAttendanceRecords.length, 0);

  state = appStateReducer(state, {
    type: 'UPDATE_CUSTOM_DTR_ROW',
    payload: {
      recordId: 'custom-test-1',
      date: '2026-09-07',
      updates: {
        amArrival: '08:00',
        amDeparture: '12:00',
        pmArrival: '13:00',
        pmDeparture: '17:00',
        remarks: 'Present',
      },
    },
  });
  assert.equal(state.customDtrRecords[0].rows[0].workedHours, 8);
  assert.equal(state.customDtrRecords[0].rows[0].status, 'complete');

  state = appStateReducer(state, {
    type: 'UPDATE_CUSTOM_DTR_OPTIONS',
    payload: {
      recordId: 'custom-test-1',
      updates: {
        format: 'simple',
        lunchBreakEnabled: false,
      },
    },
  });
  assert.equal(state.customDtrRecords[0].format, 'simple');
  assert.equal(state.customDtrRecords[0].lunchBreakEnabled, false);
  // 08:00 to 17:00 without lunch deduction -> 9 hours
  assert.equal(state.customDtrRecords[0].rows[0].workedHours, 9);

  state = appStateReducer(state, {
    type: 'CLEAR_CUSTOM_DTR_ROW',
    payload: {
      recordId: 'custom-test-1',
      date: '2026-09-07',
    },
  });
  assert.equal(state.customDtrRecords[0].rows[0].status, 'empty');
  assert.equal(state.customDtrRecords[0].rows[0].workedHours, null);

  state = appStateReducer(state, { type: 'CLEAR_SESSION' });
  assert.equal(state.customDtrRecords.length, 0);
  assert.equal(state.activeCustomDtrId, null);
});
