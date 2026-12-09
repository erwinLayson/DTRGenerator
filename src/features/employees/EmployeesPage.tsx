import { Upload, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Button, EmptyState, PageHeader } from '../../components/ui/index.ts'

export function EmployeesPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Employees"
        description="Review automatically grouped employees, update names or identifiers, and select personnel for DTR generation."
        actions={
          <Link to="/upload">
            <Button variant="outline">
              <Upload className="h-4 w-4" aria-hidden={true} />
              Upload Excel
            </Button>
          </Link>
        }
      />

      <EmptyState
        icon={Users}
        badge={<Badge variant="neutral">0 Employees</Badge>}
        title="No employees extracted in this session"
        description="Once an attendance workbook is imported and mapped, employees will be grouped automatically here for search, review, and individual DTR selection."
        action={
          <Link to="/upload">
            <Button variant="primary">Upload Attendance File</Button>
          </Link>
        }
      />
    </div>
  )
}
