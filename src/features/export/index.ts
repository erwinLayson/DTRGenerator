export { CscForm48PdfDocument, CscForm48PdfSheetContent } from './CscForm48PdfDocument.tsx'
export { DtrOutputPanel, type DtrOutputPanelProps, type DtrPdfOutputController } from './DtrOutputPanel.tsx'
export { useDtrPdfOutput, type PdfDownloadRequest, type UseDtrPdfOutputOptions } from './useDtrPdfOutput.ts'
export {
  buildBatchDtrPdfFileName,
  createTrackedPdfObjectUrl,
  generateCscForm48PdfBlob,
  triggerBlobDownload,
} from './pdfExport.ts'
export {
  buildPdfLayoutPageSummary,
  chunkDocumentsForPdfLayout,
  DEFAULT_PAPER_SIZE,
  DEFAULT_PDF_LAYOUT,
  DTR_PAPER_SIZE_PRESETS,
  DTR_PDF_LAYOUT_PRESETS,
  type DtrPaperSize,
  type DtrPaperSizePreset,
  type DtrPdfLayout,
  type DtrPdfLayoutPreset,
  type PdfLayoutPageSummary,
} from './pdfLayoutConfig.ts'

export interface PdfExportOptions {
  fileName: string
  includeBlankDays: boolean
}
