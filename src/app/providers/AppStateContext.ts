import { createContext, type Dispatch } from 'react'
import type { AppState } from '../../types/index.ts'
import type { AppAction } from './appStateReducer.ts'

export interface AppStateContextValue {
  state: AppState
  dispatch: Dispatch<AppAction>
  hasSessionData: boolean
  clearSession: () => void
  registerObjectUrl: (url: string) => void
  revokeObjectUrl: (url: string) => void
}

export const AppStateContext = createContext<AppStateContextValue | null>(null)
