import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import type { CscForm48Document } from '../dtr/cscForm48.ts'
import {
  DTR_FORMAT_LABELS,
  formatDtrWorkedHours,
  getDtrColumnGroups,
  getDtrExpectedHoursText,
  getPopulatedDtrRows,
} from '../dtr/cscForm48.ts'

const styles = StyleSheet.create({
  page: {
    paddingTop: 24,
    paddingBottom: 22,
    paddingHorizontal: 36,
    fontFamily: 'Helvetica',
    fontSize: 9,
    color: '#0f172a',
    backgroundColor: '#ffffff',
  },
  formId: {
    fontSize: 8,
    fontStyle: 'italic',
    color: '#334155',
  },
  titleBlock: {
    marginTop: 2,
    alignItems: 'center',
  },
  title: {
    fontSize: 12,
    fontWeight: 'bold',
    letterSpacing: 1.5,
  },
  subtitle: {
    fontSize: 8,
    color: '#475569',
    marginTop: 1,
  },
  nameBlock: {
    marginTop: 8,
    alignItems: 'center',
  },
  nameLine: {
    width: '72%',
    borderBottomWidth: 1,
    borderBottomColor: '#0f172a',
    paddingBottom: 2,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: 'bold',
  },
  nameCaption: {
    fontSize: 7.5,
    color: '#475569',
    marginTop: 2,
  },
  metaRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
  },
  metaLabelItalic: {
    fontSize: 8.5,
    fontStyle: 'italic',
    color: '#334155',
  },
  monthLine: {
    flex: 1,
    borderBottomWidth: 1,
    borderBottomColor: '#0f172a',
    paddingHorizontal: 4,
    paddingBottom: 1,
    fontSize: 9,
    fontWeight: 'bold',
  },
  scheduleRow: {
    marginTop: 5,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: 8,
  },
  scheduleText: {
    fontSize: 8,
    color: '#1e293b',
  },
  table: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#0f172a',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 0.75,
    borderBottomColor: '#0f172a',
    minHeight: 14.5,
    alignItems: 'stretch',
  },
  tableRowLast: {
    flexDirection: 'row',
    minHeight: 16,
    alignItems: 'stretch',
  },
  headerRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  colDay: {
    width: '8%',
    borderRightWidth: 0.75,
    borderRightColor: '#0f172a',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 1.5,
  },
  colGroup: {
    flex: 1,
    borderRightWidth: 0.75,
    borderRightColor: '#0f172a',
  },
  colUndertimeGroup: {
    width: '24%',
    borderRightWidth: 0.75,
    borderRightColor: '#0f172a',
  },
  colTotalHours: {
    width: '13%',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 1.5,
  },
  groupTopHeader: {
    borderBottomWidth: 0.75,
    borderBottomColor: '#0f172a',
    paddingVertical: 2,
    textAlign: 'center',
    fontSize: 8.5,
    fontWeight: 'bold',
  },
  subHeaderRow: {
    flexDirection: 'row',
  },
  subHeaderCellLeft: {
    flex: 1,
    borderRightWidth: 0.75,
    borderRightColor: '#0f172a',
    paddingVertical: 1.5,
    textAlign: 'center',
    fontSize: 7.5,
    fontWeight: 'bold',
  },
  subHeaderCellRight: {
    flex: 1,
    paddingVertical: 1.5,
    textAlign: 'center',
    fontSize: 7.5,
    fontWeight: 'bold',
  },
  cellTime: {
    flex: 1,
    borderRightWidth: 0.75,
    borderRightColor: '#0f172a',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 1.5,
  },
  cellUndertimeHours: {
    width: '12%',
    borderRightWidth: 0.75,
    borderRightColor: '#0f172a',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 1.5,
  },
  cellUndertimeMinutes: {
    width: '12%',
    borderRightWidth: 0.75,
    borderRightColor: '#0f172a',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 1.5,
  },
  cellTotalHours: {
    width: '13%',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 1.5,
  },
  cellText: {
    fontSize: 8,
  },
  cellTextMuted: {
    fontSize: 8,
    color: '#94a3b8',
  },
  totalLabelCell: {
    width: '63%',
    borderRightWidth: 0.75,
    borderRightColor: '#0f172a',
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingRight: 8,
    paddingVertical: 2,
  },
  totalLabelText: {
    fontSize: 8.5,
    fontWeight: 'bold',
  },
  totalValueText: {
    fontSize: 8.5,
    fontWeight: 'bold',
  },
  certText: {
    marginTop: 8,
    fontSize: 8,
    lineHeight: 1.35,
    color: '#1e293b',
  },
  sigContainer: {
    marginTop: 18,
    alignItems: 'flex-end',
  },
  sigBox: {
    width: 190,
    alignItems: 'center',
  },
  sigLine: {
    width: '100%',
    borderBottomWidth: 0.85,
    borderBottomColor: '#0f172a',
    paddingBottom: 2,
    textAlign: 'center',
    fontSize: 8.5,
    fontWeight: 'bold',
  },
  sigCaption: {
    marginTop: 2,
    fontSize: 7.5,
    color: '#475569',
  },
  verifiedBlock: {
    marginTop: 10,
    borderTopWidth: 0.6,
    borderTopColor: '#94a3b8',
    paddingTop: 5,
  },
  verifiedLabel: {
    fontSize: 8,
    fontStyle: 'italic',
    color: '#334155',
  },
  inferredNote: {
    marginTop: 4,
    fontSize: 7,
    color: '#475569',
  },
  formatLabel: {
    marginTop: 2,
    fontSize: 7.5,
    fontStyle: 'italic',
    color: '#475569',
  },
})

interface CscForm48PdfDocumentProps {
  documents: CscForm48Document[]
}

export function CscForm48PdfDocument({ documents }: CscForm48PdfDocumentProps) {
  return (
    <Document title="CSC Form No. 48 Daily Time Record">
      {documents.map((doc) => {
        const columnGroups = getDtrColumnGroups(doc.format)
        const timeColumns = columnGroups.flatMap((group) => group.columns)
        const regularScheduleText = getDtrExpectedHoursText(
          doc.format,
          doc.schedule,
          doc.transformationConfig,
        )
        const populatedRows = getPopulatedDtrRows(doc.rows)
        const inferredCount = populatedRows.filter((row) => row.inferredSlots?.length).length

        return (
          <Page
            key={`${doc.employee.id}-${doc.year}-${doc.month}`}
            size="LETTER"
            style={styles.page}
          >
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
              {/* Header */}
              <View style={styles.headerRow}>
                <View style={styles.colDay}>
                  <Text style={{ fontSize: 8, fontWeight: 'bold' }}>Day</Text>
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
                  <Text style={{ fontSize: 7.5, fontWeight: 'bold', textAlign: 'center' }}>
                    Total Hours
                  </Text>
                </View>
              </View>

              {/* Populated Rows */}
              {populatedRows.map((row) => (
                <View
                  key={row.day}
                  style={styles.tableRow}
                >
                  <View style={styles.colDay}>
                    <Text style={row.isValidDayOfMonth ? styles.cellText : styles.cellTextMuted}>
                      {row.day}
                    </Text>
                  </View>
                  {timeColumns.map((column) => {
                    const isInferred =
                      (column.key === 'amDeparture' &&
                        row.inferredSlots?.includes('lunchStart')) ||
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
                    <Text style={styles.cellText}>
                      {formatDtrWorkedHours(row.workedHours)}
                    </Text>
                  </View>
                </View>
              ))}

              {/* Total Row */}
              <View style={styles.tableRowLast}>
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
                  <Text style={styles.totalValueText}>
                    {String(doc.totalUndertimeMinutes)}
                  </Text>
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
                * Lunch Out / Lunch In marked with an asterisk are configured boundaries used to
                split a single Time In / Time Out; they are not independently recorded punches.
              </Text>
            )}

            <Text style={styles.certText}>
              I CERTIFY on my honor that the above is a true and correct report of the hours
              of work performed, record of which was made daily at the time of arrival and
              departure from office.
            </Text>

            <View style={styles.sigContainer}>
              <View style={styles.sigBox}>
                <Text style={styles.sigLine}> </Text>
                <Text style={styles.sigCaption}>Employee Signature</Text>
              </View>
            </View>

            <View style={styles.verifiedBlock}>
              <Text style={styles.verifiedLabel}>
                VERIFIED as to the prescribed office hours:
              </Text>
              <View style={styles.sigContainer}>
                <View style={styles.sigBox}>
                  <Text style={styles.sigLine}>
                    {doc.inChargeName ? doc.inChargeName.toUpperCase() : ' '}
                  </Text>
                  <Text style={styles.sigCaption}>{doc.inChargeTitle}</Text>
                </View>
              </View>
            </View>
          </Page>
        )
      })}
    </Document>
  )
}
