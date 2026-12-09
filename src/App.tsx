import { BrowserRouter } from 'react-router-dom'
import { AppStateProvider } from './app/providers/AppStateProvider.tsx'
import { ToastProvider } from './app/providers/ToastProvider.tsx'
import { AppRoutes } from './app/routes/AppRoutes.tsx'
import { AppShell } from './components/layout/index.ts'

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AppStateProvider>
          <AppShell>
            <AppRoutes />
          </AppShell>
        </AppStateProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}

export default App
