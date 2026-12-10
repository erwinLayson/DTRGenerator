import { useCallback, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react'
import { revokeObjectUrls } from '../../utils/format.ts'
import { AppStateContext } from './AppStateContext.ts'
import { appStateReducer, createInitialAppState } from './appStateReducer.ts'

interface AppStateProviderProps {
  children: ReactNode
}

export function AppStateProvider({ children }: AppStateProviderProps) {
  const [state, dispatch] = useReducer(appStateReducer, undefined, createInitialAppState)
  const urlsRef = useRef<string[]>(state.objectUrls)

  useEffect(() => {
    urlsRef.current = state.objectUrls
  }, [state.objectUrls])

  // Revoke any remaining object URLs on unmount
  useEffect(() => {
    return () => {
      revokeObjectUrls(urlsRef.current)
    }
  }, [])

  const clearSession = useCallback(() => {
    dispatch({ type: 'CLEAR_SESSION' })
  }, [])

  const registerObjectUrl = useCallback((url: string) => {
    dispatch({ type: 'REGISTER_OBJECT_URL', payload: url })
  }, [])

  const revokeObjectUrl = useCallback((url: string) => {
    dispatch({ type: 'REVOKE_OBJECT_URL', payload: url })
  }, [])

  const hasSessionData = useMemo(
    () =>
      state.workbooks.length > 0 ||
      state.rawRows.length > 0 ||
      state.sourceAttendanceRecords.length > 0 ||
      state.employees.length > 0 ||
      state.attendanceRecords.length > 0 ||
      state.customDtrRecords.length > 0 ||
      state.importIssues.length > 0,
    [
      state.workbooks.length,
      state.rawRows.length,
      state.sourceAttendanceRecords.length,
      state.employees.length,
      state.attendanceRecords.length,
      state.customDtrRecords.length,
      state.importIssues.length,
    ],
  )

  const value = useMemo(
    () => ({
      state,
      dispatch,
      hasSessionData,
      clearSession,
      registerObjectUrl,
      revokeObjectUrl,
    }),
    [state, hasSessionData, clearSession, registerObjectUrl, revokeObjectUrl],
  )

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
}
