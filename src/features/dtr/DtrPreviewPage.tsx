import { FileText, Upload } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Button, EmptyState, PageHeader } from '../../components/ui/index.ts'

export function DtrPreviewPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="DTR Preview"
        description="Preview the official Philippine Civil Service Commission (CSC) Form No. 48 document before printing or exporting to PDF."
        actions={
          <Link to="/employees">
            <Button variant="outline">Select Employee</Button>
          </Link>
        }
      />

      <EmptyState
        icon={FileText}
        badge={<Badge variant="neutral">No Document Selected</Badge>}
        title="No employee DTR ready for preview"
        description="Import attendance records and select an employee to render their CSC Form No. 48 Daily Time Record for printing or PDF export."
        action={
          <Link to="/upload">
            <Button variant="primary">
              <Upload className="h-4 w-4" aria-hidden={true} />
              Start by Uploading Excel
            </Button>
          </Link>
        }
      />
    </div>
  )
}
