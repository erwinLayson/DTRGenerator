import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { Button, EmptyState } from '../../components/ui/index.ts'
import { SettingsPage } from '../../features/attendance/SettingsPage.tsx'
import { DashboardPage } from '../../features/dashboard/DashboardPage.tsx'
import { DtrWorkspacePage } from '../../features/dtr/DtrWorkspacePage.tsx'
import { EmployeesAttendancePage } from '../../features/employees/EmployeesAttendancePage.tsx'
import { ImportWorkspacePage } from '../../features/excel-import/ImportWorkspacePage.tsx'
import { FileQuestion } from 'lucide-react'

function NotFoundPage() {
  return (
    <EmptyState
      icon={FileQuestion}
      title="Page not found"
      description="The requested route does not exist in this DTR Generator application."
      action={
        <Link to="/">
          <Button variant="primary">Return to Dashboard</Button>
        </Link>
      }
    />
  )
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<DashboardPage />} />
      <Route path="/import" element={<ImportWorkspacePage />} />
      <Route path="/attendance" element={<EmployeesAttendancePage />} />
      <Route path="/dtr" element={<DtrWorkspacePage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/upload" element={<Navigate to="/import?upload=1" replace />} />
      <Route path="/imported-data" element={<Navigate to="/import" replace />} />
      <Route path="/employees" element={<Navigate to="/attendance" replace />} />
      <Route path="/custom-dtr" element={<Navigate to="/dtr?mode=custom" replace />} />
      <Route path="/dtr-preview" element={<Navigate to="/dtr?mode=imported" replace />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
