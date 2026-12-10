import type { CscForm48Document } from '../dtr/cscForm48.ts'

export type DtrPdfLayout = 'single' | 'side_by_side'
export type DtrPaperSize = 'a4' | 'short' | 'long'

export interface DtrPaperSizePreset {
  id: DtrPaperSize
  label: string
  shortLabel: string
  description: string
  pdfPageSize: 'A4' | 'LETTER' | 'FOLIO'
  cssPageSize: string
  widthPt: number
  heightPt: number
}

export const DEFAULT_PAPER_SIZE: DtrPaperSize = 'a4'

export const DTR_PAPER_SIZE_PRESETS: Record<DtrPaperSize, DtrPaperSizePreset> = {
  a4: {
    id: 'a4',
    label: 'A4 (210 × 297 mm)',
    shortLabel: 'A4',
    description: 'Standard A4 bond paper (8.27" × 11.69").',
    pdfPageSize: 'A4',
    cssPageSize: 'A4 portrait',
    widthPt: 595.28,
    heightPt: 841.89,
  },
  short: {
    id: 'short',
    label: 'Short (8.5" × 11")',
    shortLabel: 'Short',
    description: 'Short bond paper / Letter (8.5" × 11").',
    pdfPageSize: 'LETTER',
    cssPageSize: 'letter portrait',
    widthPt: 612,
    heightPt: 792,
  },
  long: {
    id: 'long',
    label: 'Long (8.5" × 13")',
    shortLabel: 'Long',
    description: 'Long bond paper / Folio (8.5" × 13").',
    pdfPageSize: 'FOLIO',
    cssPageSize: '8.5in 13in',
    widthPt: 612,
    heightPt: 936,
  },
}

export interface DtrPdfLayoutPreset {
  id: DtrPdfLayout
  label: string
  shortLabel: string
  description: string
  orientation: 'portrait' | 'landscape'
  copiesPerPage: 1 | 2
  pagePaddingTop: number
  pagePaddingBottom: number
  pagePaddingHorizontal: number
  columnGap: number
  columnWidths: {
    day: string
    undertimeGroup: string
    undertimeCell: string
    totalHours: string
    totalLabel: string
  }
  typography: {
    formId: number
    title: number
    subtitle: number
    name: number
    nameCaption: number
    meta: number
    formatLabel: number
    schedule: number
    groupHeader: number
    subHeader: number
    cell: number
    total: number
    cert: number
    sig: number
    sigCaption: number
    note: number
  }
  spacing: {
    titleMarginTop: number
    nameMarginTop: number
    nameWidth: string
    metaMarginTop: number
    scheduleMarginTop: number
    tableMarginTop: number
    rowMinHeight: number
    rowPaddingVertical: number
    totalRowMinHeight: number
    certMarginTop: number
    certLineHeight: number
    sigMarginTop: number
    sigBoxWidth: number
    verifiedMarginTop: number
    verifiedPaddingTop: number
  }
}

export const DEFAULT_PDF_LAYOUT: DtrPdfLayout = 'single'

export const DTR_PDF_LAYOUT_PRESETS: Record<DtrPdfLayout, DtrPdfLayoutPreset> = {
  single: {
    id: 'single',
    label: 'Single (1 × 1)',
    shortLabel: 'Single (1 × 1)',
    description: 'One Daily Time Record centered on the selected portrait paper.',
    orientation: 'portrait',
    copiesPerPage: 1,
    pagePaddingTop: 22,
    pagePaddingBottom: 20,
    pagePaddingHorizontal: 36,
    columnGap: 0,
    columnWidths: {
      day: '8%',
      undertimeGroup: '24%',
      undertimeCell: '12%',
      totalHours: '13%',
      totalLabel: '63%',
    },
    typography: {
      formId: 8,
      title: 12,
      subtitle: 8,
      name: 10,
      nameCaption: 7.5,
      meta: 8.5,
      formatLabel: 7.5,
      schedule: 8,
      groupHeader: 8.5,
      subHeader: 7.5,
      cell: 8,
      total: 8.5,
      cert: 8,
      sig: 8.5,
      sigCaption: 7.5,
      note: 7,
    },
    spacing: {
      titleMarginTop: 2,
      nameMarginTop: 7,
      nameWidth: '76%',
      metaMarginTop: 7,
      scheduleMarginTop: 4,
      tableMarginTop: 7,
      rowMinHeight: 13.6,
      rowPaddingVertical: 1.2,
      totalRowMinHeight: 15.5,
      certMarginTop: 7,
      certLineHeight: 1.3,
      sigMarginTop: 14,
      sigBoxWidth: 190,
      verifiedMarginTop: 8,
      verifiedPaddingTop: 4,
    },
  },
  side_by_side: {
    id: 'side_by_side',
    label: 'Side-by-Side (1 × 2)',
    shortLabel: 'Side-by-Side (1 × 2)',
    description: 'Two Daily Time Records side by side on the selected portrait paper.',
    orientation: 'portrait',
    copiesPerPage: 2,
    pagePaddingTop: 20,
    pagePaddingBottom: 18,
    pagePaddingHorizontal: 18,
    columnGap: 16,
    columnWidths: {
      day: '8%',
      undertimeGroup: '21%',
      undertimeCell: '10.5%',
      totalHours: '13%',
      totalLabel: '66%',
    },
    typography: {
      formId: 6.5,
      title: 9.5,
      subtitle: 6.5,
      name: 8,
      nameCaption: 6,
      meta: 7,
      formatLabel: 6,
      schedule: 6,
      groupHeader: 6.5,
      subHeader: 5.5,
      cell: 6.5,
      total: 6.8,
      cert: 6.5,
      sig: 7,
      sigCaption: 6,
      note: 5.5,
    },
    spacing: {
      titleMarginTop: 1,
      nameMarginTop: 5,
      nameWidth: '86%',
      metaMarginTop: 5,
      scheduleMarginTop: 3.5,
      tableMarginTop: 5,
      rowMinHeight: 13,
      rowPaddingVertical: 1,
      totalRowMinHeight: 14.5,
      certMarginTop: 6,
      certLineHeight: 1.22,
      sigMarginTop: 11,
      sigBoxWidth: 140,
      verifiedMarginTop: 6,
      verifiedPaddingTop: 3.5,
    },
  },
}

export function chunkDocumentsForPdfLayout(
  documents: CscForm48Document[],
  layout: DtrPdfLayout,
): CscForm48Document[][] {
  const { copiesPerPage } = DTR_PDF_LAYOUT_PRESETS[layout]
  if (copiesPerPage === 1) {
    return documents.map((doc) => [doc])
  }

  const pages: CscForm48Document[][] = []
  for (let i = 0; i < documents.length; i += copiesPerPage) {
    pages.push(documents.slice(i, i + copiesPerPage))
  }
  return pages
}

export interface PdfLayoutPageSummary {
  layout: DtrPdfLayout
  paperSize: DtrPaperSize
  pdfPageSize: 'A4' | 'LETTER' | 'FOLIO'
  orientation: 'portrait' | 'landscape'
  copiesPerPage: 1 | 2
  pageCount: number
  pages: Array<{
    left: CscForm48Document
    right: CscForm48Document | null
  }>
}

export function buildPdfLayoutPageSummary(
  documents: CscForm48Document[],
  layout: DtrPdfLayout,
  paperSize: DtrPaperSize = DEFAULT_PAPER_SIZE,
): PdfLayoutPageSummary {
  const preset = DTR_PDF_LAYOUT_PRESETS[layout]
  const paperPreset = DTR_PAPER_SIZE_PRESETS[paperSize]
  const chunks = chunkDocumentsForPdfLayout(documents, layout)
  return {
    layout,
    paperSize,
    pdfPageSize: paperPreset.pdfPageSize,
    orientation: preset.orientation,
    copiesPerPage: preset.copiesPerPage,
    pageCount: chunks.length,
    pages: chunks.map((chunk) => ({
      left: chunk[0],
      right: chunk[1] ?? null,
    })),
  }
}
