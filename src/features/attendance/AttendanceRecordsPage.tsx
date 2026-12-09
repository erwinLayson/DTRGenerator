import { Clock, Upload } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Button, EmptyState, PageHeader } from '../../components/ui/index.ts'

export function AttendanceRecordsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance Records"
        description="Inspect normalized daily AM/PM logs, resolve missing or duplicate timestamps, and review calculated undertime."
        actions={
          <Link to="/settings">
            <Button variant="outline">Schedule Rules</Button>
          </Link>
        }
      />

      <EmptyState
        icon={Clock}
        badge={<Badge variant="neutral">0 Records</Badge>}
        title="No processed attendance records"
        description="Import an Excel attendance sheet first. Processed daily logs, duplicate detections, and manual correction controls will appear here."
        action={
          <Link to="/upload">
            <Button variant="primary">
              <Upload className="h-4 w-4" aria-hidden={true} />
              Upload Workbook
            </Button>
          </Link>
        }
      />
    </div>
  )
}
