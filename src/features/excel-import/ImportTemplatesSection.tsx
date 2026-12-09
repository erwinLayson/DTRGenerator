import { Calendar, Clock, Download, FileSpreadsheet, Info } from 'lucide-react'
import { useState } from 'react'
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/index.ts'
import { useAppState } from '../../hooks/useAppState.ts'
import { useToast } from '../../hooks/useToast.ts'
import { createTrackedPdfObjectUrl, triggerBlobDownload } from '../export/index.ts'
import {
  buildExcelTemplateBlob,
  EXCEL_TEMPLATE_SPECS,
  type ExcelTemplateKind,
} from './excelTemplates.ts'

export function ImportTemplatesSection() {
  const { dispatch } = useAppState()
  const { showToast } = useToast()
  const [activeTemplateId, setActiveTemplateId] = useState<ExcelTemplateKind>('four_slot_csc')

  const activeTemplate =
    EXCEL_TEMPLATE_SPECS.find((item) => item.id === activeTemplateId) ?? EXCEL_TEMPLATE_SPECS[0]

  const handleDownloadTemplate = (kind: ExcelTemplateKind) => {
    const { blob, fileName } = buildExcelTemplateBlob(kind)
    const url = createTrackedPdfObjectUrl(blob, (createdUrl) =>
      dispatch({ type: 'REGISTER_OBJECT_URL', payload: createdUrl }),
    )
    triggerBlobDownload(url, fileName)
    showToast({
      title: 'Sample template downloaded',
      description: `Saved ${fileName}. You can fill it in and upload it above.`,
      variant: 'success',
    })
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-slate-700" aria-hidden={true} />
                <CardTitle>Acceptable Excel Templates &amp; Formats</CardTitle>
              </div>
              <CardDescription className="mt-1">
                Preview the accepted column layouts below or download a ready-to-fill{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">.xlsx</code> template.
              </CardDescription>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => handleDownloadTemplate(activeTemplate.id)}
            >
              <Download className="h-4 w-4" aria-hidden={true} />
              Download {activeTemplate.title} (.xlsx)
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Template Tabs */}
          <div
            role="tablist"
            aria-label="Excel import templates"
            className="flex flex-wrap gap-2 border-b border-slate-200 pb-3"
          >
            {EXCEL_TEMPLATE_SPECS.map((spec) => {
              const isSelected = spec.id === activeTemplate.id
              return (
                <button
                  key={spec.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveTemplateId(spec.id)}
                  className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{spec.title}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] ${
                      isSelected ? 'bg-slate-700 text-slate-100' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {spec.badge}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Active Template Description & Preview Table */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-slate-700">{activeTemplate.description}</p>
              <Badge variant="info">{activeTemplate.fileName}</Badge>
            </div>

            <div className="overflow-x-auto rounded-md border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                    {activeTemplate.headers.map((header) => (
                      <th key={header} className="whitespace-nowrap px-3 py-2 font-semibold">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white text-slate-800">
                  {activeTemplate.sampleRows.map((row, rowIdx) => (
                    <tr key={rowIdx}>
                      {row.map((cell, cellIdx) => (
                        <td key={cellIdx} className="whitespace-nowrap px-3 py-2 tabular-nums">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="space-y-1 text-xs text-slate-600">
              {activeTemplate.notes.map((note) => (
                <li key={note}>• {note}</li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>

      {/* Accepted Date, Time & Workbook Format Reference */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-slate-600" aria-hidden={true} />
              <CardTitle className="text-sm">Accepted Date Formats</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs text-slate-600">
            <p>
              • ISO date: <code className="rounded bg-slate-100 px-1">2026-12-09</code>
            </p>
            <p>
              • Slash date: <code className="rounded bg-slate-100 px-1">12/09/2026</code> or{' '}
              <code className="rounded bg-slate-100 px-1">25/12/2026</code>
            </p>
            <p>
              • Text month: <code className="rounded bg-slate-100 px-1">09-Dec-2026</code> or{' '}
              <code className="rounded bg-slate-100 px-1">Dec 9, 2026</code>
            </p>
            <p>• Native Excel date cells (1900 &amp; 1904 date systems)</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-slate-600" aria-hidden={true} />
              <CardTitle className="text-sm">Accepted Time Formats</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs text-slate-600">
            <p>
              • 24-hour: <code className="rounded bg-slate-100 px-1">08:00</code>,{' '}
              <code className="rounded bg-slate-100 px-1">17:30</code>
            </p>
            <p>
              • 12-hour: <code className="rounded bg-slate-100 px-1">8:00 AM</code>,{' '}
              <code className="rounded bg-slate-100 px-1">5:30 PM</code>
            </p>
            <p>
              • Combined timestamp: <code className="rounded bg-slate-100 px-1">2026-12-09 08:05</code>
            </p>
            <p>• Native Excel fractional time cells</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 text-slate-600" aria-hidden={true} />
              <CardTitle className="text-sm">Supported Workbooks</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs text-slate-600">
            <p>
              • File types: <code className="rounded bg-slate-100 px-1">.xlsx</code> and{' '}
              <code className="rounded bg-slate-100 px-1">.xls</code>
            </p>
            <p>• Auto-detects header rows even with title banners above</p>
            <p>• Auto-detects SKSU Internship workbooks (`Work`, `TimeSheet`, `Schedule`)</p>
            <p>• Invalid or incomplete rows are flagged, never silently dropped</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
