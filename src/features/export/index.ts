export { CscForm48PdfDocument, CscForm48PdfSheetContent } from './CscForm48PdfDocument.tsx'
export {
  buildBatchDtrPdfFileName,
  createTrackedPdfObjectUrl,
  generateCscForm48PdfBlob,
  triggerBlobDownload,
} from './pdfExport.ts'
export {
  buildPdfLayoutPageSummary,
  chunkDocumentsForPdfLayout,
  DEFAULT_PDF_LAYOUT,
  DTR_PDF_LAYOUT_PRESETS,
  type DtrPdfLayout,
  type DtrPdfLayoutPreset,
  type PdfLayoutPageSummary,
} from './pdfLayoutConfig.ts'

export interface PdfExportOptions {
  fileName: string
  includeBlankDays: boolean
}
