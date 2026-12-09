import {
  extractWorkbookAttendanceRows,
  reparseSheetAtHeaderRow,
} from '../../features/excel-import/excelParser.ts'
import type {
  AppState,
  AttendanceDayRecord,
  ColumnMapping,
  DtrPeriodSelection,
  Employee,
  ImportIssue,
  ImportStrategy,
  RawAttendanceRow,
  ScheduleConfig,
  UploadedWorkbook,
} from '../../types/index.ts'
import { revokeObjectUrls } from '../../utils/format.ts'
import { DEFAULT_SCHEDULE_CONFIG } from '../../utils/scheduleValidation.ts'

export type AppAction =
  | { type: 'ADD_WORKBOOK'; payload: UploadedWorkbook }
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
    attendanceRecords: [],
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

function syncWorkbooksAndExtract(
  state: AppState,
  nextWorkbooks: UploadedWorkbook[],
  nextActiveId: string | null,
): AppState {
  const { rawRows, importIssues } = extractWorkbookAttendanceRows(nextWorkbooks)
  return {
    ...state,
    workbooks: nextWorkbooks,
    activeWorkbookId: nextActiveId,
    rawRows,
    importIssues,
    employees: [],
    selectedEmployeeId: null,
    attendanceRecords: [],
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
      return syncWorkbooksAndExtract(state, nextWorkbooks, action.payload.id)
    }

    case 'REMOVE_WORKBOOK': {
      const nextWorkbooks = state.workbooks.filter((wb) => wb.id !== action.payload)
      const nextActiveId =
        state.activeWorkbookId === action.payload
          ? (nextWorkbooks[0]?.id ?? null)
          : state.activeWorkbookId
      return syncWorkbooksAndExtract(state, nextWorkbooks, nextActiveId)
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
      return syncWorkbooksAndExtract(state, nextWorkbooks, state.activeWorkbookId)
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
      return syncWorkbooksAndExtract(state, nextWorkbooks, state.activeWorkbookId)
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
      return syncWorkbooksAndExtract(state, nextWorkbooks, state.activeWorkbookId)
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
      return syncWorkbooksAndExtract(state, nextWorkbooks, state.activeWorkbookId)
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
      }
    }

    default:
      return state
  }
}
