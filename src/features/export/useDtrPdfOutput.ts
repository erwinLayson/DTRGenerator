import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useReactToPrint } from 'react-to-print'
import { useAppState } from '../../hooks/useAppState.ts'
import { useToast } from '../../hooks/useToast.ts'
import type { DtrPaperSize, DtrPdfLayout } from '../../types/index.ts'
import type { CscForm48Document } from '../dtr/cscForm48.ts'
import { createTrackedPdfObjectUrl, generateCscForm48PdfBlob, triggerBlobDownload } from './pdfExport.ts'
import {
  buildPdfLayoutPageSummary,
  chunkDocumentsForPdfLayout,
  DTR_PAPER_SIZE_PRESETS,
  DTR_PDF_LAYOUT_PRESETS,
} from './pdfLayoutConfig.ts'

export interface PdfDownloadRequest {
  documents: CscForm48Document[]
  fileName: string
  toastTitle?: string
  toastDescription?: string
}

export interface UseDtrPdfOutputOptions {
  previewDocuments: CscForm48Document[]
  printDocumentTitle: string
  onBeforePreviewChange?: () => void
}

export function useDtrPdfOutput({
  previewDocuments,
  printDocumentTitle,
  onBeforePreviewChange,
}: UseDtrPdfOutputOptions) {
  const { state, dispatch } = useAppState()
  const { toast } = useToast()

  const printRef = useRef<HTMLDivElement>(null)
  const pdfPreviewDialogRef = useRef<HTMLDialogElement>(null)
  const pdfPreviewUrlRef = useRef<string | null>(null)
  const previewRequestSeqRef = useRef(0)

  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false)
  const [isPdfPreviewOpen, setIsPdfPreviewOpen] = useState(false)
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null)
  const [pdfErrorDialog, setPdfErrorDialog] = useState<{ title: string; message: string } | null>(
    null,
  )

  const selectedLayoutPreset = DTR_PDF_LAYOUT_PRESETS[state.pdfLayout]
  const selectedPaperPreset = DTR_PAPER_SIZE_PRESETS[state.paperSize]

  const previewSummary = useMemo(
    () => buildPdfLayoutPageSummary(previewDocuments, state.pdfLayout, state.paperSize),
    [previewDocuments, state.pdfLayout, state.paperSize],
  )

  const sideBySidePages = useMemo(
    () => chunkDocumentsForPdfLayout(previewDocuments, 'side_by_side'),
    [previewDocuments],
  )

  useEffect(() => {
    pdfPreviewUrlRef.current = pdfPreviewUrl
  }, [pdfPreviewUrl])

  useEffect(() => {
    const dialog = pdfPreviewDialogRef.current
    if (!dialog) return

    if (isPdfPreviewOpen && !dialog.open) {
      dialog.showModal()
    } else if (!isPdfPreviewOpen && dialog.open) {
      dialog.close()
    }
  }, [isPdfPreviewOpen])

  const closePdfPreview = useCallback(() => {
    setIsPdfPreviewOpen(false)
    if (pdfPreviewUrlRef.current) {
      dispatch({ type: 'REVOKE_OBJECT_URL', payload: pdfPreviewUrlRef.current })
      pdfPreviewUrlRef.current = null
      setPdfPreviewUrl(null)
    }
  }, [dispatch])

  const renderPreviewBlob = useCallback(
    async (
      docs: CscForm48Document[],
      layout: DtrPdfLayout,
      paperSize: DtrPaperSize,
    ) => {
      if (docs.length === 0) return
      const seq = ++previewRequestSeqRef.current
      setIsGeneratingPdf(true)
      try {
        const blob = await generateCscForm48PdfBlob(docs, layout, paperSize)
        if (seq !== previewRequestSeqRef.current) return
        if (pdfPreviewUrlRef.current) {
          dispatch({ type: 'REVOKE_OBJECT_URL', payload: pdfPreviewUrlRef.current })
        }
        const url = createTrackedPdfObjectUrl(blob, (createdUrl) =>
          dispatch({ type: 'REGISTER_OBJECT_URL', payload: createdUrl }),
        )
        pdfPreviewUrlRef.current = url
        setPdfPreviewUrl(url)
      } catch (error) {
        if (seq !== previewRequestSeqRef.current) return
        const msg = error instanceof Error ? error.message : 'Unable to render PDF preview.'
        toast.error('PDF preview failed', msg)
        setPdfErrorDialog({ title: 'PDF preview failed', message: msg })
      } finally {
        if (seq === previewRequestSeqRef.current) {
          setIsGeneratingPdf(false)
        }
      }
    },
    [dispatch, toast],
  )

  const openPdfPreview = useCallback(
    (overrideDocs?: CscForm48Document[]) => {
      const targetDocs = overrideDocs ?? previewDocuments
      if (targetDocs.length === 0) return
      setIsPdfPreviewOpen(true)
      void renderPreviewBlob(targetDocs, state.pdfLayout, state.paperSize)
    },
    [previewDocuments, renderPreviewBlob, state.pdfLayout, state.paperSize],
  )

  const setPdfLayout = useCallback(
    (nextLayout: DtrPdfLayout) => {
      dispatch({ type: 'SET_PDF_LAYOUT', payload: nextLayout })
      if (isPdfPreviewOpen) {
        void renderPreviewBlob(previewDocuments, nextLayout, state.paperSize)
      }
      onBeforePreviewChange?.()
    },
    [dispatch, isPdfPreviewOpen, previewDocuments, renderPreviewBlob, state.paperSize, onBeforePreviewChange],
  )

  const setPaperSize = useCallback(
    (nextPaperSize: DtrPaperSize) => {
      dispatch({ type: 'SET_PAPER_SIZE', payload: nextPaperSize })
      if (isPdfPreviewOpen) {
        void renderPreviewBlob(previewDocuments, state.pdfLayout, nextPaperSize)
      }
      onBeforePreviewChange?.()
    },
    [dispatch, isPdfPreviewOpen, previewDocuments, renderPreviewBlob, state.pdfLayout, onBeforePreviewChange],
  )

  const downloadPdf = useCallback(
    async ({ documents, fileName, toastTitle = 'PDF downloaded', toastDescription }: PdfDownloadRequest) => {
      if (documents.length === 0) return
      setIsGeneratingPdf(true)
      try {
        const blob = await generateCscForm48PdfBlob(
          documents,
          state.pdfLayout,
          state.paperSize,
        )
        const url = createTrackedPdfObjectUrl(blob, (createdUrl) =>
          dispatch({ type: 'REGISTER_OBJECT_URL', payload: createdUrl }),
        )
        triggerBlobDownload(url, fileName)
        const summary = buildPdfLayoutPageSummary(documents, state.pdfLayout, state.paperSize)
        toast.success(
          toastTitle,
          toastDescription ??
            `Saved ${fileName} (${summary.pageCount} page(s) • ${selectedPaperPreset.shortLabel} ${selectedLayoutPreset.shortLabel}).`,
        )
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Unable to generate PDF document.'
        toast.error('PDF export failed', msg)
        setPdfErrorDialog({ title: 'PDF export failed', message: msg })
      } finally {
        setIsGeneratingPdf(false)
      }
    },
    [
      dispatch,
      selectedLayoutPreset.shortLabel,
      selectedPaperPreset.shortLabel,
      state.paperSize,
      state.pdfLayout,
      toast,
    ],
  )

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    pageStyle: `@page { size: ${selectedPaperPreset.cssPageSize}; margin: 10mm; }`,
    documentTitle: printDocumentTitle,
  })

  return {
    printRef,
    pdfPreviewDialogRef,
    isGeneratingPdf,
    isPdfPreviewOpen,
    pdfPreviewUrl,
    pdfErrorDialog,
    clearPdfErrorDialog: () => setPdfErrorDialog(null),
    pdfLayout: state.pdfLayout,
    paperSize: state.paperSize,
    selectedLayoutPreset,
    selectedPaperPreset,
    previewSummary,
    sideBySidePages,
    setPdfLayout,
    setPaperSize,
    renderPreviewBlob,
    openPdfPreview,
    closePdfPreview,
    downloadPdf,
    handlePrint,
  }
}
