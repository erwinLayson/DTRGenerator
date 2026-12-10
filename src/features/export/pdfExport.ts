import { pdf } from '@react-pdf/renderer'
import { createElement } from 'react'
import { formatMonthLabel } from '../attendance/attendanceProcessing.ts'
import type { CscForm48Document } from '../dtr/cscForm48.ts'
import { CscForm48PdfDocument } from './CscForm48PdfDocument.tsx'
import {
  DEFAULT_PAPER_SIZE,
  DEFAULT_PDF_LAYOUT,
  type DtrPaperSize,
  type DtrPdfLayout,
} from './pdfLayoutConfig.ts'

export async function generateCscForm48PdfBlob(
  documents: CscForm48Document[],
  layout: DtrPdfLayout = DEFAULT_PDF_LAYOUT,
  paperSize: DtrPaperSize = DEFAULT_PAPER_SIZE,
): Promise<Blob> {
  const element = createElement(CscForm48PdfDocument, { documents, layout, paperSize })
  // @react-pdf/renderer pdf() accepts a ReactElement<DocumentProps>
  return pdf(element as Parameters<typeof pdf>[0]).toBlob()
}

export function createTrackedPdfObjectUrl(
  blob: Blob,
  registerUrl: (url: string) => void,
): string {
  const url = URL.createObjectURL(blob)
  registerUrl(url)
  return url
}

export function triggerBlobDownload(blobUrl: string, fileName: string): void {
  const link = document.createElement('a')
  link.href = blobUrl
  link.download = fileName
  link.rel = 'noopener noreferrer'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

export function buildBatchDtrPdfFileName(year: number, month: number): string {
  const monthName = formatMonthLabel(year, month).split(' ')[0] ?? String(month)
  return `DTR_All_Employees_${monthName}_${year}.pdf`
}
