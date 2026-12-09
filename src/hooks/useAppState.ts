import { useContext } from 'react'
import { AppStateContext, type AppStateContextValue } from '../app/providers/AppStateContext.ts'

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext)
  if (!ctx) {
    throw new Error('useAppState must be used within an AppStateProvider')
  }
  return ctx
}
