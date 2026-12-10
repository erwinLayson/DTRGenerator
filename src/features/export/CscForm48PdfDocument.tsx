import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import type { CscForm48Document } from '../dtr/cscForm48.ts'
import {
  DTR_FORMAT_LABELS,
  formatDtrWorkedHours,
  getDtrColumnGroups,
  getDtrExpectedHoursText,
} from '../dtr/cscForm48.ts'
import {
  chunkDocumentsForPdfLayout,
  DEFAULT_PDF_LAYOUT,
  DTR_PDF_LAYOUT_PRESETS,
  type DtrPdfLayout,
  type DtrPdfLayoutPreset,
} from './pdfLayoutConfig.ts'

function createLayoutStyles(preset: DtrPdfLayoutPreset) {
  const { typography: t, spacing: s, columnWidths: w } = preset
  const isSideBySide = preset.id === 'side_by_side'

  return StyleSheet.create({
    page: {
      paddingTop: preset.pagePaddingTop,
      paddingBottom: preset.pagePaddingBottom,
      paddingHorizontal: preset.pagePaddingHorizontal,
      fontFamily: 'Helvetica',
      fontSize: t.cell,
      color: '#0f172a',
      backgroundColor: '#ffffff',
    },
    twoColumnContainer: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: preset.columnGap,
      width: '100%',
    },
    columnSlot: {
      flex: 1,
      minWidth: 0,
    },
    sheetContainer: {
      width: '100%',
    },
    formId: {
      fontSize: t.formId,
      fontStyle: 'italic',
      color: '#334155',
    },
    titleBlock: {
      marginTop: s.titleMarginTop,
      alignItems: 'center',
    },
    title: {
      fontSize: t.title,
      fontWeight: 'bold',
      letterSpacing: isSideBySide ? 1.1 : 1.5,
    },
    subtitle: {
      fontSize: t.subtitle,
      color: '#475569',
      marginTop: 1,
    },
    nameBlock: {
      marginTop: s.nameMarginTop,
      alignItems: 'center',
    },
    nameLine: {
      width: s.nameWidth,
      borderBottomWidth: 1,
      borderBottomColor: '#0f172a',
      paddingBottom: isSideBySide ? 1.5 : 2,
      textAlign: 'center',
      fontSize: t.name,
      fontWeight: 'bold',
    },
    nameCaption: {
      fontSize: t.nameCaption,
      color: '#475569',
      marginTop: 1.5,
    },
    metaRow: {
      marginTop: s.metaMarginTop,
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 5,
    },
    metaLabelItalic: {
      fontSize: t.meta,
      fontStyle: 'italic',
      color: '#334155',
    },
    monthLine: {
      flex: 1,
      borderBottomWidth: 1,
      borderBottomColor: '#0f172a',
      paddingHorizontal: 4,
      paddingBottom: 1,
      fontSize: t.meta,
      fontWeight: 'bold',
    },
    formatLabel: {
      marginTop: 1.5,
      fontSize: t.formatLabel,
      fontStyle: 'italic',
      color: '#475569',
    },
    scheduleRow: {
      marginTop: s.scheduleMarginTop,
      flexDirection: isSideBySide ? 'column' : 'row',
      justifyContent: 'space-between',
      alignItems: isSideBySide ? 'flex-start' : 'flex-end',
      gap: isSideBySide ? 1.5 : 8,
    },
    scheduleText: {
      fontSize: t.schedule,
      color: '#1e293b',
    },
    table: {
      marginTop: s.tableMarginTop,
      borderWidth: 1,
      borderColor: '#0f172a',
    },
    headerRow: {
      flexDirection: 'row',
      borderBottomWidth: 1,
      borderBottomColor: '#0f172a',
      backgroundColor: '#f8fafc',
    },
    tableRow: {
      flexDirection: 'row',
      borderBottomWidth: 0.75,
      borderBottomColor: '#0f172a',
      minHeight: s.rowMinHeight,
      alignItems: 'stretch',
    },
    tableRowLast: {
      flexDirection: 'row',
      minHeight: s.totalRowMinHeight,
      alignItems: 'stretch',
    },
    colDay: {
      width: w.day,
      borderRightWidth: 0.75,
      borderRightColor: '#0f172a',
      justifyContent: 'center',
      alignItems: 'center',
      paddingVertical: s.rowPaddingVertical,
    },
    colGroup: {
      flex: 1,
      borderRightWidth: 0.75,
      borderRightColor: '#0f172a',
    },
    colUndertimeGroup: {
      width: w.undertimeGroup,
      borderRightWidth: 0.75,
      borderRightColor: '#0f172a',
    },
    colTotalHours: {
      width: w.totalHours,
      justifyContent: 'center',
      alignItems: 'center',
      paddingVertical: s.rowPaddingVertical,
      paddingHorizontal: 1,
    },
    dayHeaderText: {
      fontSize: t.cell,
      fontWeight: 'bold',
    },
    totalHoursHeaderText: {
      fontSize: t.subHeader,
      fontWeight: 'bold',
      textAlign: 'center',
    },
    groupTopHeader: {
      borderBottomWidth: 0.75,
      borderBottomColor: '#0f172a',
      paddingVertical: isSideBySide ? 1 : 2,
      textAlign: 'center',
      fontSize: t.groupHeader,
      fontWeight: 'bold',
    },
    subHeaderRow: {
      flexDirection: 'row',
    },
    subHeaderCellLeft: {
      flex: 1,
      borderRightWidth: 0.75,
      borderRightColor: '#0f172a',
      paddingVertical: isSideBySide ? 1 : 1.5,
      textAlign: 'center',
      fontSize: t.subHeader,
      fontWeight: 'bold',
    },
    subHeaderCellRight: {
      flex: 1,
      paddingVertical: isSideBySide ? 1 : 1.5,
      textAlign: 'center',
      fontSize: t.subHeader,
      fontWeight: 'bold',
    },
    cellTime: {
      flex: 1,
      borderRightWidth: 0.75,
      borderRightColor: '#0f172a',
      justifyContent: 'center',
      alignItems: 'center',
      paddingVertical: s.rowPaddingVertical,
    },
    cellUndertimeHours: {
      width: w.undertimeCell,
      borderRightWidth: 0.75,
      borderRightColor: '#0f172a',
      justifyContent: 'center',
      alignItems: 'center',
      paddingVertical: s.rowPaddingVertical,
    },
    cellUndertimeMinutes: {
      width: w.undertimeCell,
      borderRightWidth: 0.75,
      borderRightColor: '#0f172a',
      justifyContent: 'center',
      alignItems: 'center',
      paddingVertical: s.rowPaddingVertical,
    },
    cellTotalHours: {
      width: w.totalHours,
      justifyContent: 'center',
      alignItems: 'center',
      paddingVertical: s.rowPaddingVertical,
    },
    cellText: {
      fontSize: t.cell,
    },
    cellTextMuted: {
      fontSize: t.cell,
      color: '#94a3b8',
    },
    totalLabelCell: {
      width: w.totalLabel,
      borderRightWidth: 0.75,
      borderRightColor: '#0f172a',
      justifyContent: 'center',
      alignItems: 'flex-end',
      paddingRight: isSideBySide ? 5 : 8,
      paddingVertical: isSideBySide ? 1 : 2,
    },
    totalLabelText: {
      fontSize: t.total,
      fontWeight: 'bold',
    },
    totalValueText: {
      fontSize: t.total,
      fontWeight: 'bold',
    },
    inferredNote: {
      marginTop: isSideBySide ? 2.5 : 4,
      fontSize: t.note,
      color: '#475569',
    },
    certText: {
      marginTop: s.certMarginTop,
      fontSize: t.cert,
      lineHeight: s.certLineHeight,
      color: '#1e293b',
    },
    sigContainer: {
      marginTop: s.sigMarginTop,
      alignItems: 'flex-end',
    },
    sigBox: {
      width: s.sigBoxWidth,
      alignItems: 'center',
    },
    sigLine: {
      width: '100%',
      borderBottomWidth: 0.85,
      borderBottomColor: '#0f172a',
      paddingBottom: 1.5,
      textAlign: 'center',
      fontSize: t.sig,
      fontWeight: 'bold',
    },
    sigCaption: {
      marginTop: 1.5,
      fontSize: t.sigCaption,
      color: '#475569',
    },
    verifiedBlock: {
      marginTop: s.verifiedMarginTop,
      borderTopWidth: 0.6,
      borderTopColor: '#94a3b8',
      paddingTop: s.verifiedPaddingTop,
    },
    verifiedLabel: {
      fontSize: t.cert,
      fontStyle: 'italic',
      color: '#334155',
    },
  })
}

const LAYOUT_STYLES: Record<DtrPdfLayout, ReturnType<typeof createLayoutStyles>> = {
  single: createLayoutStyles(DTR_PDF_LAYOUT_PRESETS.single),
  side_by_side: createLayoutStyles(DTR_PDF_LAYOUT_PRESETS.side_by_side),
}

interface CscForm48PdfSheetContentProps {
  doc: CscForm48Document
  styles: ReturnType<typeof createLayoutStyles>
}

export function CscForm48PdfSheetContent({ doc, styles }: CscForm48PdfSheetContentProps) {
  const columnGroups = getDtrColumnGroups(doc.format)
  const timeColumns = columnGroups.flatMap((group) => group.columns)
  const regularScheduleText = getDtrExpectedHoursText(
    doc.format,
    doc.schedule,
    doc.transformationConfig,
  )
  const inferredCount = doc.rows.filter((row) => row.inferredSlots?.length).length

  return (
    <View style={styles.sheetContainer}>
      <Text style={styles.formId}>Civil Service Form No. 48</Text>

      <View style={styles.titleBlock}>
        <Text style={styles.title}>DAILY TIME RECORD</Text>
        <Text style={styles.subtitle}>-----o0o-----</Text>
      </View>

      <View style={styles.nameBlock}>
        <Text style={styles.nameLine}>{doc.employee.name.toUpperCase()}</Text>
        <Text style={styles.nameCaption}>(Name)</Text>
      </View>

      <View style={styles.metaRow}>
        <Text style={styles.metaLabelItalic}>For the month of</Text>
        <Text style={styles.monthLine}>{doc.monthLabel}</Text>
      </View>

      <Text style={styles.formatLabel}>Format: {DTR_FORMAT_LABELS[doc.format]}</Text>

      <View style={styles.scheduleRow}>
        <Text style={styles.metaLabelItalic}>
          Official hours for arrival and departure
        </Text>
        <Text style={styles.scheduleText}>
          Regular days: {regularScheduleText}   Saturdays: ________
        </Text>
      </View>

      <View style={styles.table}>
        <View style={styles.headerRow}>
          <View style={styles.colDay}>
            <Text style={styles.dayHeaderText}>Day</Text>
          </View>

          {columnGroups.map((group) => (
            <View key={group.label} style={styles.colGroup}>
              <Text style={styles.groupTopHeader}>{group.label}</Text>
              <View style={styles.subHeaderRow}>
                {group.columns.map((column, index) => (
                  <Text
                    key={column.key}
                    style={
                      index < group.columns.length - 1
                        ? styles.subHeaderCellLeft
                        : styles.subHeaderCellRight
                    }
                  >
                    {column.label}
                  </Text>
                ))}
              </View>
            </View>
          ))}

          <View style={styles.colUndertimeGroup}>
            <Text style={styles.groupTopHeader}>UNDERTIME</Text>
            <View style={styles.subHeaderRow}>
              <Text style={styles.subHeaderCellLeft}>Hours</Text>
              <Text style={styles.subHeaderCellRight}>Minutes</Text>
            </View>
          </View>

          <View style={styles.colTotalHours}>
            <Text style={styles.totalHoursHeaderText}>Total Hours</Text>
          </View>
        </View>

        {doc.rows.map((row) => (
          <View key={row.day} style={styles.tableRow} wrap={false}>
            <View style={styles.colDay}>
              <Text style={row.isValidDayOfMonth ? styles.cellText : styles.cellTextMuted}>
                {row.day}
              </Text>
            </View>
            {timeColumns.map((column) => {
              const isInferred =
                (column.key === 'amDeparture' && row.inferredSlots?.includes('lunchStart')) ||
                (column.key === 'pmArrival' && row.inferredSlots?.includes('lunchEnd'))
              return (
                <View key={column.key} style={styles.cellTime}>
                  <Text style={styles.cellText}>
                    {row[column.key]}
                    {isInferred ? '*' : ''}
                  </Text>
                </View>
              )
            })}
            <View style={styles.cellUndertimeHours}>
              <Text style={styles.cellText}>
                {row.undertimeHours !== null && row.totalUndertimeMinutes > 0
                  ? String(row.undertimeHours)
                  : ''}
              </Text>
            </View>
            <View style={styles.cellUndertimeMinutes}>
              <Text style={styles.cellText}>
                {row.undertimeMinutes !== null && row.totalUndertimeMinutes > 0
                  ? String(row.undertimeMinutes)
                  : ''}
              </Text>
            </View>
            <View style={styles.cellTotalHours}>
              <Text style={styles.cellText}>{formatDtrWorkedHours(row.workedHours)}</Text>
            </View>
          </View>
        ))}

        <View style={styles.tableRowLast} wrap={false}>
          <View style={styles.totalLabelCell}>
            <Text style={styles.totalLabelText}>TOTAL</Text>
          </View>
          <View style={styles.cellUndertimeHours}>
            <Text style={styles.totalValueText}>
              {doc.totalUndertimeHours > 0 || doc.totalUndertimeMinutes > 0
                ? String(doc.totalUndertimeHours)
                : '0'}
            </Text>
          </View>
          <View style={styles.cellUndertimeMinutes}>
            <Text style={styles.totalValueText}>{String(doc.totalUndertimeMinutes)}</Text>
          </View>
          <View style={styles.cellTotalHours}>
            <Text style={styles.totalValueText}>
              {formatDtrWorkedHours(doc.totalWorkedHours)}
            </Text>
          </View>
        </View>
      </View>

      {inferredCount > 0 && (
        <Text style={styles.inferredNote}>
          * Lunch Out / Lunch In marked with an asterisk are configured boundaries used to split a
          single Time In / Time Out; they are not independently recorded punches.
        </Text>
      )}

      <Text style={styles.certText}>
        I CERTIFY on my honor that the above is a true and correct report of the hours of work
        performed, record of which was made daily at the time of arrival and departure from office.
      </Text>

      <View style={styles.sigContainer}>
        <View style={styles.sigBox}>
          <Text style={styles.sigLine}> </Text>
        </View>
      </View>

      <View style={styles.verifiedBlock}>
        <View style={styles.sigContainer}>
          <View style={styles.sigBox}>
            <Text style={styles.sigLine}>
              {doc.inChargeName ? doc.inChargeName.toUpperCase() : ' '}
            </Text>
            <Text style={styles.sigCaption}>{doc.inChargeTitle}</Text>
          </View>
        </View>
      </View>
    </View>
  )
}

interface CscForm48PdfDocumentProps {
  documents: CscForm48Document[]
  layout?: DtrPdfLayout
}

export function CscForm48PdfDocument({
  documents,
  layout = DEFAULT_PDF_LAYOUT,
}: CscForm48PdfDocumentProps) {
  const preset = DTR_PDF_LAYOUT_PRESETS[layout]
  const styles = LAYOUT_STYLES[layout]
  const pageChunks = chunkDocumentsForPdfLayout(documents, layout)

  return (
    <Document title="CSC Form No. 48 Daily Time Record">
      {pageChunks.map((chunk, pageIndex) => {
        const pageKey = `${layout}-p${pageIndex}-${chunk
          .map((d) => `${d.employee.id}-${d.year}-${d.month}`)
          .join('__')}`

        return (
          <Page
            key={pageKey}
            size={preset.paperSize}
            orientation={preset.orientation}
            style={styles.page}
          >
            {layout === 'single' ? (
              <CscForm48PdfSheetContent doc={chunk[0]} styles={styles} />
            ) : (
              <View style={styles.twoColumnContainer}>
                <View style={styles.columnSlot}>
                  <CscForm48PdfSheetContent doc={chunk[0]} styles={styles} />
                </View>
                <View style={styles.columnSlot}>
                  {chunk[1] ? <CscForm48PdfSheetContent doc={chunk[1]} styles={styles} /> : null}
                </View>
              </View>
            )}
          </Page>
        )
      })}
    </Document>
  )
}
