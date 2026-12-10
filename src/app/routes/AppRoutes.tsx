import { Link, Route, Routes } from 'react-router-dom'
import { Button, EmptyState } from '../../components/ui/index.ts'
import { AttendanceRecordsPage } from '../../features/attendance/AttendanceRecordsPage.tsx'
import { SettingsPage } from '../../features/attendance/SettingsPage.tsx'
import { CustomDtrPage } from '../../features/custom-dtr/CustomDtrPage.tsx'
import { DashboardPage } from '../../features/dashboard/DashboardPage.tsx'
import { DtrPreviewPage } from '../../features/dtr/DtrPreviewPage.tsx'
import { EmployeesPage } from '../../features/employees/EmployeesPage.tsx'
import { ImportedDataPage } from '../../features/excel-import/ImportedDataPage.tsx'
import { UploadExcelPage } from '../../features/excel-import/UploadExcelPage.tsx'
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
      <Route path="/upload" element={<UploadExcelPage />} />
      <Route path="/imported-data" element={<ImportedDataPage />} />
      <Route path="/employees" element={<EmployeesPage />} />
      <Route path="/attendance" element={<AttendanceRecordsPage />} />
      <Route path="/custom-dtr" element={<CustomDtrPage />} />
      <Route path="/dtr-preview" element={<DtrPreviewPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
