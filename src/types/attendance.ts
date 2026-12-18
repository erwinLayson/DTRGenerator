export type AttendancePeriod = 'AM' | 'PM'

export type AttendanceFlag =
  | 'missing_time_in'
  | 'missing_time_out'
  | 'duplicate_timestamp'
  | 'invalid_time'
  | 'invalid_date'
  | 'negative_duration'
  | 'ambiguous_period'
  | 'incomplete_entry'
  | 'hours_mismatch'
  | 'cannot_split_reliably'

export type ImportStrategy = 'single_sheet' | 'all_sheets'

export type WorkbookKind = 'sksu_timesheet' | 'generic'

export type MatchConfidence = 'exact' | 'partial' | 'manual' | 'unmatched'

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

export interface WorkEmployeeMetadata {
  id: string
  rowIndex: number
  fullName: string
  tbiProject?: string
  capstoneTitle?: string
}

export interface ScheduleSheetEntry {
  rowIndex: number
  date?: string
  rawDate: string
  weekday?: string
}

export interface TimeSheetEmployeeGroup {
  id: string
  groupLabel: string
  startCol: number
  timeInCol: number
  timeOutCol: number
  hoursCol?: number
  matchedEmployeeId?: string
  matchedWorkMetadataId?: string
  matchConfidence: MatchConfidence
}

export interface TimeSheetSummaryRow {
  label: string
  requiredHours?: number
  totalHours?: number
  remainingHours?: number
  remainingDays?: number
  rawRow: Record<string, unknown>
}

export interface SksuWorkbookData {
  workMetadata: WorkEmployeeMetadata[]
  employeeGroups: TimeSheetEmployeeGroup[]
  scheduleEntries: ScheduleSheetEntry[]
  summaryReferenceDate?: string
  summaryRows: TimeSheetSummaryRow[]
  referenceYear: number
}

export interface UploadedWorkbook {
  id: string
  fileName: string
  fileSize: number
  uploadedAt: number
  date1904: boolean
  kind: WorkbookKind
  sheetNames: string[]
  selectedSheet: string
  importStrategy: ImportStrategy
  useSheetNameAsEmployee: boolean
  sheets: Record<string, SheetData>
  sksuData?: SksuWorkbookData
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

export type SourceAttendanceStatus = 'complete' | 'incomplete' | 'empty' | 'invalid'

export type DtrDisplayFormat =
  | 'full_day'
  | 'morning_only'
  | 'afternoon_only'
  | 'simple'

export type AttendanceTransformationMode = DtrDisplayFormat

export interface AttendanceTransformationConfig {
  mode: DtrDisplayFormat
  lunchStart: string
  lunchEnd: string
}

export interface CscSlotOverrides {
  amArrival?: string
  amDeparture?: string
  pmArrival?: string
  pmDeparture?: string
}

export interface AttendanceSourceRecord {
  id: string
  fileId: string
  fileName: string
  sheetName: string
  rowIndex: number
  employeeId: string
  employeeGroupLabel: string
  date?: string
  year?: number
  month?: number
  weekday?: string
  sourceDateRaw: string
  sourceTimeIn?: string
  sourceTimeOut?: string
  sourceHoursCached?: number
  normalizedTimeIn?: string
  normalizedTimeInDisplay?: string
  normalizedTimeOut?: string
  normalizedTimeOutDisplay?: string
  calculatedHours: number | null
  correctedTimeIn?: string
  correctedTimeOut?: string
  cscSlotOverrides?: CscSlotOverrides
  isManuallyEdited: boolean
  correctionNote?: string
  status: SourceAttendanceStatus
  flags: AttendanceFlag[]
  flagMessages: string[]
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

export interface MonthOption {
  year: number
  month: number
  key: string
  label: string
}

export interface Employee {
  id: string
  code: string
  name: string
  groupLabel?: string
  department?: string
  position?: string
  tbiProject?: string
  capstoneTitle?: string
  matchConfidence?: MatchConfidence
  workMetadataId?: string
  customSchedule?: Partial<ScheduleConfig>
  availableMonths?: MonthOption[]
  recordCount: number
  completeCount: number
  incompleteCount: number
  emptyCount: number
  flaggedCount: number
  totalWorkedHours: number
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

export type DtrPdfLayout = 'single' | 'side_by_side'

export type DtrPaperSize = 'a4' | 'short' | 'long'

export type CustomDtrRowStatus = 'empty' | 'complete' | 'incomplete' | 'invalid'

export type CustomDtrGenerationMode = 'manual' | 'automatic'

export type CustomDtrEntrySource = 'blank' | 'manual' | 'auto'

export interface CustomDtrTimeRandomization {
  enabled: boolean
  defaultArrival: string
  arrivalVarianceMinutes: number
  defaultDeparture: string
  departureVarianceMinutes: number
  minWorkingHours: number
  maxWorkingHours: number
}

export interface CustomDtrAutoSchedule {
  simpleTimeIn: string
  simpleTimeOut: string
  amArrival: string
  amDeparture: string
  pmArrival: string
  pmDeparture: string
  /** Calendar days of week where 0 = Sun, 1 = Mon ... 6 = Sat */
  workingDays: number[]
  /** ISO YYYY-MM-DD holiday/non-working dates excluded from auto-population */
  excludedDates: string[]
  /** Optional randomized Time-In / Time-Out settings for automatic generation */
  randomization?: CustomDtrTimeRandomization
}

export interface CustomDtrDayEntry {
  date: string // ISO YYYY-MM-DD
  year: number
  month: number
  day: number
  weekday: string
  isWeekend: boolean
  amArrival: string
  amDeparture: string
  pmArrival: string
  pmDeparture: string
  remarks: string
  workedHours: number | null
  status: CustomDtrRowStatus
  issues: string[]
  entrySource?: CustomDtrEntrySource
  isManuallyEdited?: boolean
}

export interface CustomDtrRecord {
  id: string
  linkedEmployeeId?: string
  employeeName: string
  employeeCode?: string
  position?: string
  department?: string
  startDate: string
  endDate: string
  generationMode?: CustomDtrGenerationMode
  autoSchedule?: CustomDtrAutoSchedule
  format: DtrDisplayFormat
  lunchBreakEnabled: boolean
  lunchStart: string
  lunchEnd: string
  rows: CustomDtrDayEntry[]
  createdAt: number
  updatedAt: number
}

export interface AppState {
  workbooks: UploadedWorkbook[]
  activeWorkbookId: string | null
  rawRows: RawAttendanceRow[]
  importIssues: ImportIssue[]
  employees: Employee[]
  selectedEmployeeId: string | null
  sourceAttendanceRecords: AttendanceSourceRecord[]
  attendanceRecords: AttendanceDayRecord[]
  customDtrRecords: CustomDtrRecord[]
  activeCustomDtrId: string | null
  transformationConfig: AttendanceTransformationConfig
  pdfLayout: DtrPdfLayout
  paperSize: DtrPaperSize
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
