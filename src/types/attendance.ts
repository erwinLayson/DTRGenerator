export type AttendancePeriod = 'AM' | 'PM'

export type AttendanceFlag =
  | 'missing_time_in'
  | 'missing_time_out'
  | 'duplicate_timestamp'
  | 'invalid_time'
  | 'ambiguous_period'
  | 'incomplete_entry'

export type ImportStrategy = 'single_sheet' | 'all_sheets'

export interface ColumnMapping {
  employeeId: string | null
  employeeName: string | null
  department: string | null
  date: string | null
  timestamp: string | null
  timeIn: string | null
  timeOut: string | null
  amIn: string | null
  amOut: string | null
  pmIn: string | null
  pmOut: string | null
  logType: string | null
  remarks: string | null
}

export interface SheetData {
  name: string
  rawGrid: unknown[][]
  headerRowIndex: number
  rowCount: number
  headers: string[]
  rows: Record<string, unknown>[]
  sampleRows: Record<string, unknown>[]
  columnMapping: ColumnMapping
  isEmpty: boolean
}

export interface UploadedWorkbook {
  id: string
  fileName: string
  fileSize: number
  uploadedAt: number
  date1904: boolean
  sheetNames: string[]
  selectedSheet: string
  importStrategy: ImportStrategy
  useSheetNameAsEmployee: boolean
  sheets: Record<string, SheetData>
}

export interface ImportIssue {
  id: string
  fileId: string
  fileName: string
  sheetName: string
  rowIndex: number
  severity: 'error' | 'warning'
  code: string
  message: string
  rawRow?: Record<string, unknown>
}

export interface NormalizedTimeSlots {
  timeIn?: string
  timeOut?: string
  amIn?: string
  amOut?: string
  pmIn?: string
  pmOut?: string
}

export interface RawAttendanceRow {
  id: string
  fileId: string
  fileName: string
  sheetName: string
  rowIndex: number
  employeeCode?: string
  employeeName?: string
  department?: string
  normalizedDate?: string
  normalizedTime?: string
  logDirection?: 'IN' | 'OUT' | 'UNKNOWN'
  period?: AttendancePeriod
  slots?: NormalizedTimeSlots
  remarks?: string
  rawValues: Record<string, unknown>
  status: 'valid' | 'invalid'
  issues: string[]
}

export interface AttendanceTimeSlot {
  original?: string
  corrected?: string
  isManuallyEdited: boolean
}

export interface AttendanceDayRecord {
  id: string
  employeeId: string
  date: string
  amArrival?: AttendanceTimeSlot
  amDeparture?: AttendanceTimeSlot
  pmArrival?: AttendanceTimeSlot
  pmDeparture?: AttendanceTimeSlot
  undertimeHours: number
  undertimeMinutes: number
  status: 'complete' | 'incomplete' | 'flagged' | 'empty'
  flags: AttendanceFlag[]
  notes?: string
}

export interface ScheduleConfig {
  amArrival: string
  amDeparture: string
  pmArrival: string
  pmDeparture: string
  gracePeriodMinutes: number
  countLateAsUndertime: boolean
  countEarlyOutAsUndertime: boolean
  roundUndertimeToNearestMinute: boolean
  lunchBreakMinutes: number
  defaultInChargeName: string
  defaultInChargeTitle: string
}

export interface Employee {
  id: string
  code: string
  name: string
  department?: string
  position?: string
  customSchedule?: Partial<ScheduleConfig>
  recordCount: number
  flaggedCount: number
}

export interface DtrPeriodSelection {
  year: number
  month: number // 1-12
}

export interface SessionMeta {
  startedAt: number
  lastUpdatedAt: number
  isProcessing: boolean
  processingMessage: string | null
  lastError: string | null
}

export interface AppState {
  workbooks: UploadedWorkbook[]
  activeWorkbookId: string | null
  rawRows: RawAttendanceRow[]
  importIssues: ImportIssue[]
  employees: Employee[]
  selectedEmployeeId: string | null
  attendanceRecords: AttendanceDayRecord[]
  dtrPeriod: DtrPeriodSelection
  scheduleConfig: ScheduleConfig
  objectUrls: string[]
  sessionMeta: SessionMeta
}

export type ToastVariant = 'info' | 'success' | 'warning' | 'error'

export interface ToastItem {
  id: string
  title: string
  description?: string
  variant: ToastVariant
  durationMs?: number
}
