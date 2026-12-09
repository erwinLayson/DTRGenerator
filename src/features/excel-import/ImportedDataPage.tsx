import { Table2, Upload } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Button, EmptyState, PageHeader } from '../../components/ui/index.ts'

export function ImportedDataPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Imported Data"
        description="Inspect parsed worksheets, adjust column mappings, and review rows flagged during import."
        actions={
          <Link to="/upload">
            <Button variant="primary">
              <Upload className="h-4 w-4" aria-hidden={true} />
              Upload Workbook
            </Button>
          </Link>
        }
      />

      <EmptyState
        icon={Table2}
        badge={<Badge variant="neutral">No Workbook Loaded</Badge>}
        title="No imported spreadsheet data yet"
        description="Upload an Excel attendance workbook to preview its worksheets, verify column mappings, and inspect any row-level validation warnings."
        action={
          <Link to="/upload">
            <Button variant="primary">Go to Upload Excel</Button>
          </Link>
        }
      />
    </div>
  )
}
