import type { CscForm48Document } from '../dtr/cscForm48.ts'

export type DtrPdfLayout = 'single' | 'side_by_side'

export interface DtrPdfLayoutPreset {
  id: DtrPdfLayout
  label: string
  shortLabel: string
  description: string
  paperSize: 'A4'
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
    label: 'Single (1 × 1) — A4 Portrait',
    shortLabel: 'Single (1 × 1)',
    description: 'One Daily Time Record centered on an A4 portrait page.',
    paperSize: 'A4',
    orientation: 'portrait',
    copiesPerPage: 1,
    pagePaddingTop: 26,
    pagePaddingBottom: 24,
    pagePaddingHorizontal: 38,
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
      nameMarginTop: 8,
      nameWidth: '76%',
      metaMarginTop: 8,
      scheduleMarginTop: 5,
      tableMarginTop: 8,
      rowMinHeight: 14.5,
      rowPaddingVertical: 1.5,
      totalRowMinHeight: 16,
      certMarginTop: 8,
      certLineHeight: 1.35,
      sigMarginTop: 16,
      sigBoxWidth: 190,
      verifiedMarginTop: 10,
      verifiedPaddingTop: 5,
    },
  },
  side_by_side: {
    id: 'side_by_side',
    label: 'Side-by-Side (1 × 2) — A4 Portrait',
    shortLabel: 'Side-by-Side (1 × 2)',
    description: 'Two Daily Time Records placed side by side on an A4 portrait page.',
    paperSize: 'A4',
    orientation: 'portrait',
    copiesPerPage: 2,
    pagePaddingTop: 22,
    pagePaddingBottom: 20,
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
      nameMarginTop: 6,
      nameWidth: '86%',
      metaMarginTop: 6,
      scheduleMarginTop: 4,
      tableMarginTop: 6,
      rowMinHeight: 13.5,
      rowPaddingVertical: 1.2,
      totalRowMinHeight: 15,
      certMarginTop: 7,
      certLineHeight: 1.25,
      sigMarginTop: 12,
      sigBoxWidth: 140,
      verifiedMarginTop: 7,
      verifiedPaddingTop: 4,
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
  paperSize: 'A4'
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
): PdfLayoutPageSummary {
  const preset = DTR_PDF_LAYOUT_PRESETS[layout]
  const chunks = chunkDocumentsForPdfLayout(documents, layout)
  return {
    layout,
    paperSize: preset.paperSize,
    orientation: preset.orientation,
    copiesPerPage: preset.copiesPerPage,
    pageCount: chunks.length,
    pages: chunks.map((chunk) => ({
      left: chunk[0],
      right: chunk[1] ?? null,
    })),
  }
}
