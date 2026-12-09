import * as XLSX from 'xlsx'

export type ExcelTemplateKind = 'four_slot_csc' | 'daily_pair' | 'biometric_punch'

export interface ExcelTemplateSpec {
  id: ExcelTemplateKind
  title: string
  badge: string
  fileName: string
  description: string
  headers: string[]
  sampleRows: string[][]
  notes: string[]
}

export const EXCEL_TEMPLATE_SPECS: ExcelTemplateSpec[] = [
  {
    id: 'four_slot_csc',
    title: '4-Slot CSC DTR Sheet',
    badge: 'Recommended',
    fileName: 'Template_CSC_4Slot_DTR.xlsx',
    description:
      'Maps directly to CSC Form No. 48 AM/PM Arrival and Departure columns with no lunch-split ambiguity.',
    headers: [
      'Employee ID',
      'Employee Name',
      'Department',
      'Date',
      'AM In',
      'AM Out',
      'PM In',
      'PM Out',
      'Remarks',
    ],
    sampleRows: [
      ['EMP-001', 'Dela Cruz, Juan M.', 'IT Department', '2026-12-01', '08:00', '12:00', '13:00', '17:00', 'Regular'],
      ['EMP-001', 'Dela Cruz, Juan M.', 'IT Department', '2026-12-02', '08:12', '12:00', '13:05', '17:00', 'Late AM/PM'],
      ['EMP-002', 'Santos, Maria R.', 'HR Office', '2026-12-01', '08:00', '12:00', '13:00', '16:30', 'Early Out'],
    ],
    notes: [
      'Best for direct CSC Form No. 48 generation.',
      'Leave unlogged days or half-day slots blank rather than entering placeholder text.',
    ],
  },
  {
    id: 'daily_pair',
    title: 'Daily Time In / Time Out',
    badge: 'Standard',
    fileName: 'Template_Daily_TimeIn_TimeOut.xlsx',
    description:
      'Single Time In and Time Out per day. You can apply an AM/PM split rule in Attendance Records.',
    headers: ['Employee ID', 'Employee Name', 'Department', 'Date', 'Time In', 'Time Out'],
    sampleRows: [
      ['EMP-001', 'Dela Cruz, Juan M.', 'IT Department', '2026-12-01', '08:00 AM', '05:00 PM'],
      ['EMP-001', 'Dela Cruz, Juan M.', 'IT Department', '2026-12-02', '08:15 AM', '05:00 PM'],
      ['EMP-002', 'Santos, Maria R.', 'HR Office', '2026-12-01', '08:00 AM', '12:00 PM'],
    ],
    notes: [
      'Supports both 12-hour ("08:00 AM") and 24-hour ("08:00") time formats.',
      'Multi-tab workbooks can also use each worksheet tab name as the employee name.',
    ],
  },
  {
    id: 'biometric_punch',
    title: 'Biometric Punch Log',
    badge: 'Scanner Export',
    fileName: 'Template_Biometric_Punches.xlsx',
    description:
      'Raw scanner export with combined Date/Time timestamps and IN/OUT punch direction.',
    headers: ['Employee ID', 'Employee Name', 'Timestamp', 'Log Type'],
    sampleRows: [
      ['EMP-001', 'Dela Cruz, Juan M.', '2026-12-01 08:02', 'IN'],
      ['EMP-001', 'Dela Cruz, Juan M.', '2026-12-01 17:01', 'OUT'],
      ['EMP-002', 'Santos, Maria R.', '2026-12-01 08:00', 'IN'],
      ['EMP-002', 'Santos, Maria R.', '2026-12-01 16:45', 'OUT'],
    ],
    notes: [
      'Accepted Log Type values: IN, Time In, Check In, OUT, Time Out, Check Out.',
      'Combined timestamps or separate Date + Time columns are both supported.',
    ],
  },
]

export function buildExcelTemplateBlob(kind: ExcelTemplateKind): {
  blob: Blob
  fileName: string
} {
  const spec = EXCEL_TEMPLATE_SPECS.find((item) => item.id === kind) ?? EXCEL_TEMPLATE_SPECS[0]
  const worksheetData = [spec.headers, ...spec.sampleRows]
  const worksheet = XLSX.utils.aoa_to_sheet(worksheetData)

  // Set readable column widths
  worksheet['!cols'] = spec.headers.map((header) => ({
    wch: Math.max(header.length + 4, 14),
  }))

  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Attendance')

  const buffer = XLSX.write(workbook, {
    bookType: 'xlsx',
    type: 'array',
  }) as ArrayBuffer

  return {
    blob: new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    fileName: spec.fileName,
  }
}
