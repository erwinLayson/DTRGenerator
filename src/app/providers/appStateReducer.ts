import {
  applyAutomaticAttendance,
  clearCustomDtrRows,
  DEFAULT_CUSTOM_AUTO_SCHEDULE,
  evaluateCustomDtrRow,
  recalculateCustomDtrRecord,
} from '../../features/custom-dtr/customDtrProcessing.ts'
import {
  applyManualRecordCorrection,
  buildEmployeesFromWorkbooks,
  buildSourceRecordsFromGenericRows,
  extractAvailableMonths,
} from '../../features/attendance/attendanceProcessing.ts'
import {
  extractWorkbookAttendanceRows,
  reparseSheetAtHeaderRow,
} from '../../features/excel-import/excelParser.ts'
import type {
  AppState,
  AttendanceDayRecord,
  AttendanceSourceRecord,
  AttendanceTransformationConfig,
  ColumnMapping,
  CscSlotOverrides,
  CustomDtrAutoSchedule,
  CustomDtrDayEntry,
  CustomDtrRecord,
  DtrPaperSize,
  DtrPdfLayout,
  DtrPeriodSelection,
  Employee,
  ImportIssue,
  ImportStrategy,
  RawAttendanceRow,
  ScheduleConfig,
  UploadedWorkbook,
} from '../../types/index.ts'
import { DEFAULT_PAPER_SIZE, DEFAULT_PDF_LAYOUT } from '../../features/export/pdfLayoutConfig.ts'
import { revokeObjectUrls } from '../../utils/format.ts'
import {
  DEFAULT_SCHEDULE_CONFIG,
  DEFAULT_TRANSFORMATION_CONFIG,
} from '../../utils/scheduleValidation.ts'

export type AppAction =
  | { type: 'ADD_WORKBOOK'; payload: UploadedWorkbook }
  | {
      type: 'ADD_WORKBOOK_BUNDLE'
      payload: {
        workbook: UploadedWorkbook
        initialSourceRecords: AttendanceSourceRecord[]
        initialIssues: ImportIssue[]
      }
    }
  | { type: 'REMOVE_WORKBOOK'; payload: string }
  | { type: 'SET_ACTIVE_WORKBOOK'; payload: string | null }
  | {
      type: 'SELECT_WORKBOOK_SHEET'
      payload: { workbookId: string; sheetName: string }
    }
  | {
      type: 'SET_WORKBOOK_IMPORT_OPTIONS'
      payload: {
        workbookId: string
        importStrategy?: ImportStrategy
        useSheetNameAsEmployee?: boolean
      }
    }
  | {
      type: 'UPDATE_SHEET_COLUMN_MAPPING'
      payload: {
        workbookId: string
        sheetName: string
        columnMapping: ColumnMapping
      }
    }
  | {
      type: 'SET_SHEET_HEADER_ROW'
      payload: {
        workbookId: string
        sheetName: string
        headerRowIndex: number
      }
    }
  | {
      type: 'REASSIGN_SKSU_GROUP_EMPLOYEE'
      payload: {
        workbookId: string
        groupId: string
        workMetadataId: string
      }
    }
  | {
      type: 'UPDATE_SOURCE_ATTENDANCE_RECORD'
      payload: {
        recordId: string
        correctedTimeIn?: string
        correctedTimeOut?: string
        cscSlotOverrides?: CscSlotOverrides
        correctionNote?: string
        resetToSource?: boolean
      }
    }
  | {
      type: 'SET_TRANSFORMATION_CONFIG'
      payload: AttendanceTransformationConfig
    }
  | {
      type: 'SET_PDF_LAYOUT'
      payload: DtrPdfLayout
    }
  | {
      type: 'SET_PAPER_SIZE'
      payload: DtrPaperSize
    }
  | {
      type: 'UPSERT_CUSTOM_DTR_RECORD'
      payload: CustomDtrRecord
    }
  | {
      type: 'SELECT_CUSTOM_DTR_RECORD'
      payload: string | null
    }
  | {
      type: 'REMOVE_CUSTOM_DTR_RECORD'
      payload: string
    }
  | {
      type: 'UPDATE_CUSTOM_DTR_ROW'
      payload: {
        recordId: string
        date: string
        updates: Partial<
          Pick<
            CustomDtrDayEntry,
            'amArrival' | 'amDeparture' | 'pmArrival' | 'pmDeparture' | 'remarks'
          >
        >
      }
    }
  | {
      type: 'CLEAR_CUSTOM_DTR_ROW'
      payload: { recordId: string; date: string }
    }
  | {
      type: 'CLEAR_ALL_CUSTOM_DTR_ROWS'
      payload: { recordId: string }
    }
  | {
      type: 'APPLY_AUTOMATIC_CUSTOM_DTR'
      payload: {
        recordId: string
        autoSchedule: CustomDtrAutoSchedule
        preserveManualEdits: boolean
      }
    }
  | {
      type: 'UPDATE_CUSTOM_DTR_OPTIONS'
      payload: {
        recordId: string
        updates: Partial<
          Pick<
            CustomDtrRecord,
            | 'employeeName'
            | 'employeeCode'
            | 'position'
            | 'department'
            | 'linkedEmployeeId'
            | 'generationMode'
            | 'autoSchedule'
            | 'format'
            | 'lunchBreakEnabled'
            | 'lunchStart'
            | 'lunchEnd'
          >
        >
      }
    }
  | {
      type: 'SET_IMPORT_DATA'
      payload: { rawRows: RawAttendanceRow[]; importIssues: ImportIssue[] }
    }
  | { type: 'SET_EMPLOYEES'; payload: Employee[] }
  | { type: 'SELECT_EMPLOYEE'; payload: string | null }
  | {
      type: 'UPDATE_EMPLOYEE'
      payload: { id: string; updates: Partial<Employee> }
    }
  | { type: 'SET_ATTENDANCE_RECORDS'; payload: AttendanceDayRecord[] }
  | { type: 'SET_DTR_PERIOD'; payload: DtrPeriodSelection }
  | { type: 'UPDATE_SCHEDULE_CONFIG'; payload: ScheduleConfig }
  | { type: 'RESET_SCHEDULE_CONFIG' }
  | { type: 'REGISTER_OBJECT_URL'; payload: string }
  | { type: 'REVOKE_OBJECT_URL'; payload: string }
  | {
      type: 'SET_PROCESSING_STATE'
      payload: { isProcessing: boolean; message?: string | null; error?: string | null }
    }
  | { type: 'CLEAR_SESSION' }

export function createInitialAppState(): AppState {
  const now = new Date()
  const timestamp = now.getTime()
  return {
    workbooks: [],
    activeWorkbookId: null,
    rawRows: [],
    importIssues: [],
    employees: [],
    selectedEmployeeId: null,
    sourceAttendanceRecords: [],
    attendanceRecords: [],
    customDtrRecords: [],
    activeCustomDtrId: null,
    transformationConfig: { ...DEFAULT_TRANSFORMATION_CONFIG },
    pdfLayout: DEFAULT_PDF_LAYOUT,
    paperSize: DEFAULT_PAPER_SIZE,
    dtrPeriod: {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
    },
    scheduleConfig: { ...DEFAULT_SCHEDULE_CONFIG },
    objectUrls: [],
    sessionMeta: {
      startedAt: timestamp,
      lastUpdatedAt: timestamp,
      isProcessing: false,
      processingMessage: null,
      lastError: null,
    },
  }
}

function rebuildDerivedState(
  state: AppState,
  nextWorkbooks: UploadedWorkbook[],
  nextActiveId: string | null,
  nextSourceRecords: AttendanceSourceRecord[],
  sksuIssues: ImportIssue[],
): AppState {
  const { rawRows, importIssues: genericIssues } = extractWorkbookAttendanceRows(nextWorkbooks)
  const combinedIssues = [...sksuIssues, ...genericIssues]
  const sksuOnlySourceRecords = nextSourceRecords.filter(
    (rec) => !rec.id.startsWith('generic-src-'),
  )
  const genericSourceRecords = buildSourceRecordsFromGenericRows(rawRows, nextSourceRecords)
  const mergedSourceRecords = [...sksuOnlySourceRecords, ...genericSourceRecords]

  const nextEmployees = buildEmployeesFromWorkbooks(
    nextWorkbooks,
    mergedSourceRecords,
    rawRows,
    state.employees,
    state.transformationConfig,
  )

  const selectedEmployeeId = nextEmployees.some((e) => e.id === state.selectedEmployeeId)
    ? state.selectedEmployeeId
    : (nextEmployees[0]?.id ?? null)

  const loggedRecordsForSelected = mergedSourceRecords.filter(
    (rec) => rec.employeeId === selectedEmployeeId && rec.status !== 'empty',
  )
  const months = extractAvailableMonths(
    loggedRecordsForSelected.length > 0 ? loggedRecordsForSelected : mergedSourceRecords,
  )
  const hasLogsInCurrentMonth = loggedRecordsForSelected.some(
    (rec) => rec.year === state.dtrPeriod.year && rec.month === state.dtrPeriod.month,
  )
  const nextDtrPeriod =
    hasLogsInCurrentMonth || months.length === 0
      ? state.dtrPeriod
      : { year: months[months.length - 1].year, month: months[months.length - 1].month }

  return {
    ...state,
    workbooks: nextWorkbooks,
    activeWorkbookId: nextActiveId,
    rawRows,
    importIssues: combinedIssues,
    sourceAttendanceRecords: mergedSourceRecords,
    employees: nextEmployees,
    selectedEmployeeId,
    dtrPeriod: nextDtrPeriod,
    sessionMeta: {
      ...state.sessionMeta,
      isProcessing: false,
      processingMessage: null,
      lastError: null,
      lastUpdatedAt: Date.now(),
    },
  }
}

export function appStateReducer(state: AppState, action: AppAction): AppState {
  const now = Date.now()

  switch (action.type) {
    case 'ADD_WORKBOOK': {
      const nextWorkbooks = [...state.workbooks, action.payload]
      const existingSksuIssues = state.importIssues.filter((i) =>
        state.sourceAttendanceRecords.some((r) => r.fileId === i.fileId),
      )
      return rebuildDerivedState(
        state,
        nextWorkbooks,
        action.payload.id,
        state.sourceAttendanceRecords,
        existingSksuIssues,
      )
    }

    case 'ADD_WORKBOOK_BUNDLE': {
      const { workbook, initialSourceRecords, initialIssues } = action.payload
      const nextWorkbooks = [...state.workbooks, workbook]
      const nextSourceRecords = [...state.sourceAttendanceRecords, ...initialSourceRecords]
      const existingSksuIssues = state.importIssues.filter((i) =>
        state.sourceAttendanceRecords.some((r) => r.fileId === i.fileId),
      )
      return rebuildDerivedState(
        state,
        nextWorkbooks,
        workbook.id,
        nextSourceRecords,
        [...existingSksuIssues, ...initialIssues],
      )
    }

    case 'REMOVE_WORKBOOK': {
      const nextWorkbooks = state.workbooks.filter((wb) => wb.id !== action.payload)
      const nextActiveId =
        state.activeWorkbookId === action.payload
          ? (nextWorkbooks[0]?.id ?? null)
          : state.activeWorkbookId
      const nextSourceRecords = state.sourceAttendanceRecords.filter(
        (rec) => rec.fileId !== action.payload,
      )
      const nextSksuIssues = state.importIssues.filter(
        (issue) =>
          issue.fileId !== action.payload &&
          nextSourceRecords.some((rec) => rec.fileId === issue.fileId),
      )
      return rebuildDerivedState(
        state,
        nextWorkbooks,
        nextActiveId,
        nextSourceRecords,
        nextSksuIssues,
      )
    }

    case 'SET_ACTIVE_WORKBOOK':
      return {
        ...state,
        activeWorkbookId: action.payload,
      }

    case 'SELECT_WORKBOOK_SHEET': {
      const nextWorkbooks = state.workbooks.map((workbook) =>
        workbook.id === action.payload.workbookId
          ? { ...workbook, selectedSheet: action.payload.sheetName }
          : workbook,
      )
      const existingSksuIssues = state.importIssues.filter((i) =>
        state.sourceAttendanceRecords.some((r) => r.fileId === i.fileId),
      )
      return rebuildDerivedState(
        state,
        nextWorkbooks,
        state.activeWorkbookId,
        state.sourceAttendanceRecords,
        existingSksuIssues,
      )
    }

    case 'SET_WORKBOOK_IMPORT_OPTIONS': {
      const nextWorkbooks = state.workbooks.map((workbook) =>
        workbook.id === action.payload.workbookId
          ? {
              ...workbook,
              importStrategy: action.payload.importStrategy ?? workbook.importStrategy,
              useSheetNameAsEmployee:
                action.payload.useSheetNameAsEmployee ?? workbook.useSheetNameAsEmployee,
            }
          : workbook,
      )
      const existingSksuIssues = state.importIssues.filter((i) =>
        state.sourceAttendanceRecords.some((r) => r.fileId === i.fileId),
      )
      return rebuildDerivedState(
        state,
        nextWorkbooks,
        state.activeWorkbookId,
        state.sourceAttendanceRecords,
        existingSksuIssues,
      )
    }

    case 'UPDATE_SHEET_COLUMN_MAPPING': {
      const { workbookId, sheetName, columnMapping } = action.payload
      const nextWorkbooks = state.workbooks.map((workbook) => {
        if (workbook.id !== workbookId) return workbook
        const targetSheet = workbook.sheets[sheetName]
        if (!targetSheet) return workbook
        return {
          ...workbook,
          sheets: {
            ...workbook.sheets,
            [sheetName]: {
              ...targetSheet,
              columnMapping,
            },
          },
        }
      })
      const existingSksuIssues = state.importIssues.filter((i) =>
        state.sourceAttendanceRecords.some((r) => r.fileId === i.fileId),
      )
      return rebuildDerivedState(
        state,
        nextWorkbooks,
        state.activeWorkbookId,
        state.sourceAttendanceRecords,
        existingSksuIssues,
      )
    }

    case 'SET_SHEET_HEADER_ROW': {
      const { workbookId, sheetName, headerRowIndex } = action.payload
      const nextWorkbooks = state.workbooks.map((workbook) => {
        if (workbook.id !== workbookId) return workbook
        const targetSheet = workbook.sheets[sheetName]
        if (!targetSheet) return workbook
        return {
          ...workbook,
          sheets: {
            ...workbook.sheets,
            [sheetName]: reparseSheetAtHeaderRow(targetSheet, headerRowIndex),
          },
        }
      })
      const existingSksuIssues = state.importIssues.filter((i) =>
        state.sourceAttendanceRecords.some((r) => r.fileId === i.fileId),
      )
      return rebuildDerivedState(
        state,
        nextWorkbooks,
        state.activeWorkbookId,
        state.sourceAttendanceRecords,
        existingSksuIssues,
      )
    }

    case 'REASSIGN_SKSU_GROUP_EMPLOYEE': {
      const { workbookId, groupId, workMetadataId } = action.payload
      let previousEmpId: string | undefined
      const nextEmpId = workMetadataId || groupId

      const nextWorkbooks = state.workbooks.map((workbook) => {
        if (workbook.id !== workbookId || !workbook.sksuData) return workbook
        const nextGroups = workbook.sksuData.employeeGroups.map((group) => {
          if (group.id !== groupId) return group
          previousEmpId = group.matchedEmployeeId ?? group.id
          return {
            ...group,
            matchedWorkMetadataId: workMetadataId || undefined,
            matchedEmployeeId: nextEmpId,
            matchConfidence: workMetadataId ? ('manual' as const) : ('unmatched' as const),
          }
        })
        return {
          ...workbook,
          sksuData: {
            ...workbook.sksuData,
            employeeGroups: nextGroups,
          },
        }
      })

      const nextSourceRecords = state.sourceAttendanceRecords.map((rec) =>
        rec.fileId === workbookId &&
        (rec.employeeId === previousEmpId || rec.id.includes(`-${groupId}-`))
          ? { ...rec, employeeId: nextEmpId }
          : rec,
      )

      const existingSksuIssues = state.importIssues.filter(
        (i) =>
          i.code !== 'unmatched_employee_group' &&
          i.code !== 'partial_employee_match' &&
          nextSourceRecords.some((r) => r.fileId === i.fileId),
      )

      return rebuildDerivedState(
        state,
        nextWorkbooks,
        state.activeWorkbookId,
        nextSourceRecords,
        existingSksuIssues,
      )
    }

    case 'UPDATE_SOURCE_ATTENDANCE_RECORD': {
      const nextSourceRecords = state.sourceAttendanceRecords.map((rec) =>
        rec.id === action.payload.recordId
          ? applyManualRecordCorrection(rec, action.payload)
          : rec,
      )
      const nextEmployees = buildEmployeesFromWorkbooks(
        state.workbooks,
        nextSourceRecords,
        state.rawRows,
        state.employees,
        state.transformationConfig,
      )
      return {
        ...state,
        sourceAttendanceRecords: nextSourceRecords,
        employees: nextEmployees,
        sessionMeta: {
          ...state.sessionMeta,
          lastUpdatedAt: now,
        },
      }
    }

    case 'SET_TRANSFORMATION_CONFIG': {
      const nextEmployees = buildEmployeesFromWorkbooks(
        state.workbooks,
        state.sourceAttendanceRecords,
        state.rawRows,
        state.employees,
        action.payload,
      )
      return {
        ...state,
        transformationConfig: action.payload,
        employees: nextEmployees,
        sessionMeta: {
          ...state.sessionMeta,
          lastUpdatedAt: now,
        },
      }
    }

    case 'SET_PDF_LAYOUT':
      return {
        ...state,
        pdfLayout: action.payload,
        sessionMeta: {
          ...state.sessionMeta,
          lastUpdatedAt: now,
        },
      }

    case 'SET_PAPER_SIZE':
      return {
        ...state,
        paperSize: action.payload,
        sessionMeta: {
          ...state.sessionMeta,
          lastUpdatedAt: now,
        },
      }

    case 'UPSERT_CUSTOM_DTR_RECORD': {
      const exists = state.customDtrRecords.some((r) => r.id === action.payload.id)
      const nextRecords = exists
        ? state.customDtrRecords.map((r) =>
            r.id === action.payload.id ? { ...action.payload, updatedAt: now } : r,
          )
        : [...state.customDtrRecords, { ...action.payload, updatedAt: now }]
      return {
        ...state,
        customDtrRecords: nextRecords,
        activeCustomDtrId: action.payload.id,
        sessionMeta: {
          ...state.sessionMeta,
          lastUpdatedAt: now,
        },
      }
    }

    case 'SELECT_CUSTOM_DTR_RECORD':
      return {
        ...state,
        activeCustomDtrId: action.payload,
      }

    case 'REMOVE_CUSTOM_DTR_RECORD': {
      const nextRecords = state.customDtrRecords.filter((r) => r.id !== action.payload)
      const nextActive =
        state.activeCustomDtrId === action.payload
          ? (nextRecords[0]?.id ?? null)
          : state.activeCustomDtrId
      return {
        ...state,
        customDtrRecords: nextRecords,
        activeCustomDtrId: nextActive,
        sessionMeta: {
          ...state.sessionMeta,
          lastUpdatedAt: now,
        },
      }
    }

    case 'UPDATE_CUSTOM_DTR_ROW': {
      const { recordId, date, updates } = action.payload
      const nextRecords = state.customDtrRecords.map((record) => {
        if (record.id !== recordId) return record
        const options = {
          format: record.format,
          lunchBreakEnabled: record.lunchBreakEnabled,
          lunchStart: record.lunchStart,
          lunchEnd: record.lunchEnd,
        }
        return {
          ...record,
          updatedAt: now,
          rows: record.rows.map((row) =>
            row.date === date
              ? evaluateCustomDtrRow(
                  {
                    ...row,
                    ...updates,
                    entrySource: 'manual',
                    isManuallyEdited: true,
                  },
                  options,
                )
              : row,
          ),
        }
      })
      return {
        ...state,
        customDtrRecords: nextRecords,
        sessionMeta: {
          ...state.sessionMeta,
          lastUpdatedAt: now,
        },
      }
    }

    case 'CLEAR_CUSTOM_DTR_ROW': {
      const { recordId, date } = action.payload
      const nextRecords = state.customDtrRecords.map((record) => {
        if (record.id !== recordId) return record
        const options = {
          format: record.format,
          lunchBreakEnabled: record.lunchBreakEnabled,
          lunchStart: record.lunchStart,
          lunchEnd: record.lunchEnd,
        }
        return {
          ...record,
          updatedAt: now,
          rows: record.rows.map((row) =>
            row.date === date
              ? evaluateCustomDtrRow(
                  {
                    ...row,
                    amArrival: '',
                    amDeparture: '',
                    pmArrival: '',
                    pmDeparture: '',
                    remarks: '',
                    entrySource: 'blank',
                    isManuallyEdited: false,
                  },
                  options,
                )
              : row,
          ),
        }
      })
      return {
        ...state,
        customDtrRecords: nextRecords,
        sessionMeta: {
          ...state.sessionMeta,
          lastUpdatedAt: now,
        },
      }
    }

    case 'CLEAR_ALL_CUSTOM_DTR_ROWS': {
      const { recordId } = action.payload
      const nextRecords = state.customDtrRecords.map((record) =>
        record.id === recordId
          ? {
              ...record,
              updatedAt: now,
              rows: clearCustomDtrRows(record.rows),
            }
          : record,
      )
      return {
        ...state,
        customDtrRecords: nextRecords,
        sessionMeta: {
          ...state.sessionMeta,
          lastUpdatedAt: now,
        },
      }
    }

    case 'APPLY_AUTOMATIC_CUSTOM_DTR': {
      const { recordId, autoSchedule, preserveManualEdits } = action.payload
      const nextRecords = state.customDtrRecords.map((record) => {
        if (record.id !== recordId) return record
        return {
          ...record,
          generationMode: 'automatic' as const,
          autoSchedule: {
            ...DEFAULT_CUSTOM_AUTO_SCHEDULE,
            ...autoSchedule,
          },
          updatedAt: now,
          rows: applyAutomaticAttendance(record.rows, {
            format: record.format,
            lunchBreakEnabled: record.lunchBreakEnabled,
            lunchStart: record.lunchStart,
            lunchEnd: record.lunchEnd,
            autoSchedule,
            preserveManualEdits,
          }),
        }
      })
      return {
        ...state,
        customDtrRecords: nextRecords,
        sessionMeta: {
          ...state.sessionMeta,
          lastUpdatedAt: now,
        },
      }
    }

    case 'UPDATE_CUSTOM_DTR_OPTIONS': {
      const { recordId, updates } = action.payload
      const nextRecords = state.customDtrRecords.map((record) => {
        if (record.id !== recordId) return record
        return recalculateCustomDtrRecord({
          ...record,
          ...updates,
          updatedAt: now,
        })
      })
      return {
        ...state,
        customDtrRecords: nextRecords,
        sessionMeta: {
          ...state.sessionMeta,
          lastUpdatedAt: now,
        },
      }
    }

    case 'SET_IMPORT_DATA':
      return {
        ...state,
        rawRows: action.payload.rawRows,
        importIssues: action.payload.importIssues,
        sessionMeta: {
          ...state.sessionMeta,
          lastUpdatedAt: now,
        },
      }

    case 'SET_EMPLOYEES':
      return {
        ...state,
        employees: action.payload,
        selectedEmployeeId: action.payload.some((e) => e.id === state.selectedEmployeeId)
          ? state.selectedEmployeeId
          : (action.payload[0]?.id ?? null),
        sessionMeta: {
          ...state.sessionMeta,
          lastUpdatedAt: now,
        },
      }

    case 'SELECT_EMPLOYEE':
      return {
        ...state,
        selectedEmployeeId: action.payload,
      }

    case 'UPDATE_EMPLOYEE':
      return {
        ...state,
        employees: state.employees.map((employee) =>
          employee.id === action.payload.id
            ? { ...employee, ...action.payload.updates }
            : employee,
        ),
        sessionMeta: {
          ...state.sessionMeta,
          lastUpdatedAt: now,
        },
      }

    case 'SET_ATTENDANCE_RECORDS':
      return {
        ...state,
        attendanceRecords: action.payload,
        sessionMeta: {
          ...state.sessionMeta,
          lastUpdatedAt: now,
        },
      }

    case 'SET_DTR_PERIOD':
      return {
        ...state,
        dtrPeriod: action.payload,
      }

    case 'UPDATE_SCHEDULE_CONFIG':
      return {
        ...state,
        scheduleConfig: action.payload,
        sessionMeta: {
          ...state.sessionMeta,
          lastUpdatedAt: now,
        },
      }

    case 'RESET_SCHEDULE_CONFIG':
      return {
        ...state,
        scheduleConfig: { ...DEFAULT_SCHEDULE_CONFIG },
        sessionMeta: {
          ...state.sessionMeta,
          lastUpdatedAt: now,
        },
      }

    case 'REGISTER_OBJECT_URL':
      return state.objectUrls.includes(action.payload)
        ? state
        : {
            ...state,
            objectUrls: [...state.objectUrls, action.payload],
          }

    case 'REVOKE_OBJECT_URL':
      revokeObjectUrls([action.payload])
      return {
        ...state,
        objectUrls: state.objectUrls.filter((url) => url !== action.payload),
      }

    case 'SET_PROCESSING_STATE':
      return {
        ...state,
        sessionMeta: {
          ...state.sessionMeta,
          isProcessing: action.payload.isProcessing,
          processingMessage: action.payload.message ?? null,
          lastError: action.payload.error ?? null,
          lastUpdatedAt: now,
        },
      }

    case 'CLEAR_SESSION': {
      revokeObjectUrls(state.objectUrls)
      const fresh = createInitialAppState()
      return {
        ...fresh,
        scheduleConfig: state.scheduleConfig,
        transformationConfig: state.transformationConfig,
        pdfLayout: state.pdfLayout,
        paperSize: state.paperSize,
      }
    }

    default:
      return state
  }
}
