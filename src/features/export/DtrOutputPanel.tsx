import { Download, Eye, Printer, X } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import {
  AlertDialog,
  Badge,
  Button,
  FilterPanel,
  InfoTooltip,
  SectionHeader,
} from '../../components/ui/index.ts'
import type { DtrPaperSize, DtrPdfLayout } from '../../types/index.ts'
import { CscForm48Sheet } from '../dtr/CscForm48Sheet.tsx'
import type { CscForm48Document } from '../dtr/cscForm48.ts'
import {
  chunkDocumentsForPdfLayout,
  DTR_PAPER_SIZE_PRESETS,
  DTR_PDF_LAYOUT_PRESETS,
} from './pdfLayoutConfig.ts'
import { triggerBlobDownload } from './pdfExport.ts'
import type { useDtrPdfOutput } from './useDtrPdfOutput.ts'

export type DtrPdfOutputController = ReturnType<typeof useDtrPdfOutput>

export interface DtrOutputPanelProps {
  controller: DtrPdfOutputController
  /** Documents displayed in Single (1 × 1) HTML sheet mode */
  singleViewDocuments: CscForm48Document[]
  /** Documents paired in Side-by-Side (1 × 2) HTML sheet mode */
  sideBySideDocuments: CscForm48Document[]
  previewModalTitle?: string
  previewModalSubtitle?: string
  previewDialogAriaLabel?: string
  sectionTitle?: string
  sectionDescription?: string
  showLayoutControlsCard?: boolean
  layoutControlsTitle?: string
  layoutControlsDescription?: string
  onDownloadCurrent: () => void
  onDownloadFromPreviewModal?: () => void
  previewModalExtraControls?: ReactNode
}

export function DtrOutputPanel({
  controller,
  singleViewDocuments,
  sideBySideDocuments,
  previewModalTitle = 'CSC Form No. 48 PDF Preview',
  previewModalSubtitle,
  previewDialogAriaLabel = 'CSC Form No. 48 PDF Preview',
  sectionTitle = 'Printable Document Preview',
  sectionDescription,
  showLayoutControlsCard = false,
  layoutControlsTitle = 'CSC Form No. 48 Output Options',
  layoutControlsDescription = 'Choose how your DTR sheets are arranged for print and PDF export.',
  onDownloadCurrent,
  onDownloadFromPreviewModal,
  previewModalExtraControls,
}: DtrOutputPanelProps) {
  const {
    printRef,
    pdfPreviewDialogRef,
    isGeneratingPdf,
    pdfPreviewUrl,
    pdfErrorDialog,
    clearPdfErrorDialog,
    pdfLayout,
    paperSize,
    selectedLayoutPreset,
    selectedPaperPreset,
    previewSummary,
    setPdfLayout,
    setPaperSize,
    openPdfPreview,
    closePdfPreview,
    handlePrint,
  } = controller

  const sideBySideSheetPages = useMemo(
    () => chunkDocumentsForPdfLayout(sideBySideDocuments, 'side_by_side'),
    [sideBySideDocuments],
  )

  return (
    <>
      {showLayoutControlsCard ? (
        <div className="no-print">
          <FilterPanel
            title={layoutControlsTitle}
            description={layoutControlsDescription}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => openPdfPreview()}>
                  <Eye className="h-3.5 w-3.5" aria-hidden={true} />
                  Preview PDF
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePrint()}
                  disabled={isGeneratingPdf}
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden={true} />
                  Print DTR
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={onDownloadCurrent}
                  disabled={isGeneratingPdf}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden={true} />
                  {isGeneratingPdf ? 'Generating...' : 'Download PDF'}
                </Button>
              </div>
            }
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs">
                <span className="mb-1.5 inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <span>PDF Layout</span>
                  <InfoTooltip
                    label="About PDF Layout"
                    content="Single (1 × 1) renders one Form 48 per page. Side-by-Side (1 × 2) pairs two DTR sheets per page."
                  />
                </span>
                <select
                  aria-label="PDF Layout"
                  value={pdfLayout}
                  onChange={(e) => setPdfLayout(e.target.value as DtrPdfLayout)}
                  className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {Object.values(DTR_PDF_LAYOUT_PRESETS).map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="mb-1.5 inline-flex items-center gap-1.5 font-medium text-slate-700">
                  <span>Paper Size</span>
                  <InfoTooltip
                    label="About Paper Size"
                    content="Configures A4, Short (8.5×11), or Long (8.5×13) sheet dimensions for print and PDF export."
                  />
                </span>
                <select
                  aria-label="Paper Size"
                  value={paperSize}
                  onChange={(e) => setPaperSize(e.target.value as DtrPaperSize)}
                  className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {Object.values(DTR_PAPER_SIZE_PRESETS).map((paper) => (
                    <option key={paper.id} value={paper.id}>
                      {paper.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </FilterPanel>
        </div>
      ) : null}

      <AlertDialog
        open={pdfErrorDialog !== null}
        variant="error"
        title={pdfErrorDialog?.title ?? 'PDF generation failed'}
        description={
          pdfErrorDialog?.message ?? 'An unexpected error occurred while creating the PDF.'
        }
        closeLabel="Close"
        onClose={clearPdfErrorDialog}
      />

      <dialog
        ref={pdfPreviewDialogRef}
        aria-label={previewDialogAriaLabel}
        {...({ closedby: 'any' } as Record<string, string>)}
        onClose={closePdfPreview}
        className="no-print m-auto h-[min(90vh,900px)] max-h-[90vh] w-[min(64rem,calc(100vw-2rem))] max-w-none rounded border border-slate-200 bg-white p-0 text-slate-900 shadow-xl"
      >
        <div className="flex h-full flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
            <div>
              <h1 className="text-base font-semibold text-slate-900">{previewModalTitle}</h1>
              <p className="text-xs text-slate-600">
                {previewModalSubtitle ??
                  `${previewSummary.pageCount} ${
                    previewSummary.pageCount === 1 ? 'page' : 'pages'
                  } (${selectedPaperPreset.shortLabel} · ${selectedLayoutPreset.shortLabel})`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {previewModalExtraControls}
              <select
                aria-label="Preview PDF layout"
                value={pdfLayout}
                onChange={(e) => setPdfLayout(e.target.value as DtrPdfLayout)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                {Object.values(DTR_PDF_LAYOUT_PRESETS).map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Preview paper size"
                value={paperSize}
                onChange={(e) => setPaperSize(e.target.value as DtrPaperSize)}
                className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                {Object.values(DTR_PAPER_SIZE_PRESETS).map((paper) => (
                  <option key={paper.id} value={paper.id}>
                    {paper.label}
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                variant="primary"
                disabled={isGeneratingPdf || !pdfPreviewUrl}
                onClick={() => {
                  if (onDownloadFromPreviewModal) {
                    onDownloadFromPreviewModal()
                  } else if (pdfPreviewUrl) {
                    triggerBlobDownload(pdfPreviewUrl, 'CSC_Form_48_DTR.pdf')
                  }
                }}
              >
                <Download className="h-3.5 w-3.5" aria-hidden={true} />
                Download PDF
              </Button>
              <button
                type="button"
                onClick={closePdfPreview}
                autoFocus
                aria-label="Close PDF preview"
                className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden={true} />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 bg-slate-100 p-3">
            {isGeneratingPdf && !pdfPreviewUrl ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-600">
                Generating {selectedLayoutPreset.shortLabel} PDF preview…
              </div>
            ) : pdfPreviewUrl ? (
              <iframe
                key={pdfPreviewUrl}
                title={previewModalTitle}
                src={pdfPreviewUrl}
                className="h-full w-full rounded border border-slate-200 bg-white"
              />
            ) : null}
          </div>
        </div>
      </dialog>

      <section aria-label={sectionTitle} className="space-y-3">
        <div className="no-print">
          <SectionHeader
            title={sectionTitle}
            description={sectionDescription}
            actions={
              <Badge variant="neutral">
                {selectedPaperPreset.shortLabel} • {selectedLayoutPreset.shortLabel}
              </Badge>
            }
          />
        </div>

        <div className="overflow-x-auto rounded border border-slate-200 bg-slate-100/70 p-4 sm:p-6 print:overflow-visible print:border-0 print:bg-transparent print:p-0">
          {pdfLayout === 'side_by_side' ? (
            <div ref={printRef} className="space-y-6 print:space-y-0">
              {sideBySideSheetPages.map((pair, pageIndex) => (
                <div
                  key={`sheet-pair-${pageIndex}-${pair.map((d) => `${d.employee.id}-${d.year}-${d.month}`).join('-')}`}
                  className="csc-form-48-sheet mx-auto w-full max-w-[820px] rounded-sm border border-slate-300 bg-white p-4 shadow-sm print:w-full print:max-w-none print:rounded-none print:border-0 print:px-0.5 print:py-0 print:shadow-none"
                >
                  <div className="mb-2 flex items-center justify-between border-b border-slate-200 pb-1 text-[11px] text-slate-500 print:hidden">
                    <span>
                      Page {pageIndex + 1} of {sideBySideSheetPages.length} (
                      {selectedPaperPreset.shortLabel} Portrait · 1 × 2)
                    </span>
                    <span>
                      {pair.map((d) => d.monthLabel).join('  |  ')}
                      {pair.length === 1 ? '  |  Blank' : ''}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 print:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] print:gap-3">
                    <div className="min-w-0">
                      <CscForm48Sheet document={pair[0]} variant="side_by_side" />
                    </div>
                    <div className="min-w-0">
                      {pair[1] ? (
                        <CscForm48Sheet document={pair[1]} variant="side_by_side" />
                      ) : (
                        <div className="hidden h-full min-h-[200px] rounded border border-dashed border-slate-200 bg-slate-50/50 md:flex md:items-center md:justify-center md:text-xs md:text-slate-400 print:hidden">
                          Unused right-hand slot (blank on print/PDF)
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : singleViewDocuments.length === 1 ? (
            <CscForm48Sheet ref={printRef} document={singleViewDocuments[0]} />
          ) : (
            <div ref={printRef} className="space-y-6 print:space-y-0">
              {singleViewDocuments.map((doc) => (
                <CscForm48Sheet
                  key={`single-${doc.employee.id}-${doc.year}-${doc.month}`}
                  document={doc}
                />
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  )
}
