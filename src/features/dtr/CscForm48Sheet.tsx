import { forwardRef } from 'react'
import type { CscForm48Document } from './cscForm48.ts'
import {
  DTR_FORMAT_LABELS,
  formatDtrWorkedHours,
  getDtrColumnGroups,
  getDtrExpectedHoursText,
} from './cscForm48.ts'

interface CscForm48SheetProps {
  document: CscForm48Document
  highlightUnresolved?: boolean
  variant?: 'single' | 'side_by_side'
}

export const CscForm48Sheet = forwardRef<HTMLDivElement, CscForm48SheetProps>(
  function CscForm48Sheet(
    { document: doc, highlightUnresolved = true, variant = 'single' },
    ref,
  ) {
    const columnGroups = getDtrColumnGroups(doc.format)
    const timeColumns = columnGroups.flatMap((group) => group.columns)
    const regularScheduleText = getDtrExpectedHoursText(
      doc.format,
      doc.schedule,
      doc.transformationConfig,
    )
    const inferredCount = doc.rows.filter((row) => row.inferredSlots?.length).length
    const isCompact = variant === 'side_by_side'

    return (
      <div
        ref={ref}
        className={
          isCompact
            ? 'w-full bg-white text-slate-950'
            : 'csc-form-48-sheet mx-auto w-full max-w-[780px] rounded-sm border border-slate-300 bg-white p-6 text-slate-950 shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-4 print:shadow-none'
        }
      >
        {/* Form Identifier */}
        <div className="text-[11px] italic text-slate-700">Civil Service Form No. 48</div>

        {/* Title */}
        <div className="mt-1 text-center">
          <h2 className="text-base font-bold tracking-widest uppercase">
            DAILY TIME RECORD
          </h2>
          <div className="text-xs tracking-widest text-slate-600">-----o0o-----</div>
        </div>

        {/* Employee Name */}
        <div className="mt-3 text-center">
          <div className="mx-auto max-w-md border-b border-slate-900 pb-0.5 text-sm font-bold uppercase tracking-wide">
            {doc.employee.name}
          </div>
          <div className="mt-0.5 text-[10px] text-slate-600">(Name)</div>
        </div>

        {/* Month & Official Hours */}
        <div className="mt-3 space-y-1.5 text-xs">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="italic text-slate-700">For the month of</span>
            <span className="min-w-[180px] flex-1 border-b border-slate-900 px-2 font-semibold">
              {doc.monthLabel}
            </span>
          </div>

          <div className="text-[10px] italic text-slate-600">
            Format: {DTR_FORMAT_LABELS[doc.format]}
          </div>

          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            <div className="flex items-baseline gap-1.5">
              <span className="italic text-slate-700">Official hours for arrival and departure</span>
            </div>
            <div className="grid  items-baseline gap-3">
              <span className="whitespace-nowrap text-[11px]">
                Regular days:{' '}
                <span className="border-b border-slate-700 px-1 font-medium tabular-nums">
                  {regularScheduleText}
                </span>
              </span>
              <span className="whitespace-nowrap text-[11px]">
                Saturdays: <span className="inline-block w-14 border-b border-slate-700" />
              </span>
            </div>
          </div>
        </div>

        {/* Populated Attendance Rows */}
        <table
          className={
            isCompact
              ? 'mt-2 w-full border-collapse border border-slate-900 text-center text-[9.5px] tabular-nums'
              : 'mt-3 w-full border-collapse border border-slate-900 text-center text-[11px] tabular-nums'
          }
        >
          <thead>
            <tr className="bg-slate-50 print:bg-transparent">
              <th
                rowSpan={2}
                className="w-10 border border-slate-900 px-1 py-1 font-semibold"
              >
                Day
              </th>
              {columnGroups.map((group) => (
                <th
                  key={group.label}
                  colSpan={group.columns.length}
                  className="border border-slate-900 px-1 py-0.5 font-semibold"
                >
                  {group.label}
                </th>
              ))}
              <th
                colSpan={2}
                className="border border-slate-900 px-1 py-0.5 font-semibold"
              >
                UNDERTIME
              </th>
              <th
                rowSpan={2}
                className="w-16 border border-slate-900 px-1 py-1 font-semibold"
              >
                Total Hours
              </th>
            </tr>
            <tr className="bg-slate-50 text-[10px] print:bg-transparent">
              {timeColumns.map((column) => (
                <th
                  key={column.key}
                  className="border border-slate-900 px-1 py-0.5 font-medium"
                >
                  {column.label}
                </th>
              ))}
              <th className="w-[10%] border border-slate-900 px-1 py-0.5 font-medium">
                Hours
              </th>
              <th className="w-[10%] border border-slate-900 px-1 py-0.5 font-medium">
                Minutes
              </th>
            </tr>
          </thead>

          <tbody>
            {doc.rows.map((row) => {
              const rowHighlight =
                highlightUnresolved && row.needsReview
                  ? 'bg-amber-50/80 print:bg-transparent'
                  : row.isWeekend
                    ? 'bg-slate-50/60 print:bg-transparent'
                    : ''
              const cellPy = isCompact ? 'py-[1.5px]' : 'py-[2px]'

              return (
                <tr
                  key={row.day}
                  className={rowHighlight}
                  title={row.warningMessage}
                >
                  <td
                    className={`border border-slate-900 px-1 ${cellPy} font-medium ${row.isValidDayOfMonth ? '' : 'text-slate-400 print:text-slate-500'
                      }`}
                  >
                    {row.day}
                  </td>
                  {timeColumns.map((column) => {
                    const isInferred =
                      (column.key === 'amDeparture' &&
                        row.inferredSlots?.includes('lunchStart')) ||
                      (column.key === 'pmArrival' &&
                        row.inferredSlots?.includes('lunchEnd'))
                    return (
                      <td
                        key={column.key}
                        className={`border border-slate-900 px-1 ${cellPy}`}
                      >
                        {row[column.key]}
                        {isInferred ? '*' : ''}
                      </td>
                    )
                  })}
                  <td className={`border border-slate-900 px-1 ${cellPy}`}>
                    {row.undertimeHours !== null && row.totalUndertimeMinutes > 0
                      ? row.undertimeHours
                      : ''}
                  </td>
                  <td className={`border border-slate-900 px-1 ${cellPy}`}>
                    {row.undertimeMinutes !== null && row.totalUndertimeMinutes > 0
                      ? row.undertimeMinutes
                      : ''}
                  </td>
                  <td className={`border border-slate-900 px-1 ${cellPy}`}>
                    {formatDtrWorkedHours(row.workedHours)}
                  </td>
                </tr>
              )
            })}

            {/* Monthly Total Row */}
            <tr className="font-bold">
              <td
                colSpan={timeColumns.length + 1}
                className="border border-slate-900 px-2 py-1 text-right uppercase tracking-wide"
              >
                Total
              </td>
              <td className="border border-slate-900 px-1 py-1">
                {doc.totalUndertimeHours > 0 || doc.totalUndertimeMinutes > 0
                  ? doc.totalUndertimeHours
                  : 0}
              </td>
              <td className="border border-slate-900 px-1 py-1">
                {doc.totalUndertimeMinutes}
              </td>
              <td className="border border-slate-900 px-1 py-1">
                {formatDtrWorkedHours(doc.totalWorkedHours)}
              </td>
            </tr>
          </tbody>
        </table>

        {inferredCount > 0 && (
          <p className="mt-1 text-[9px] leading-snug text-slate-600">
            * Lunch Out / Lunch In marked with an asterisk are configured boundaries used to split
            a single Time In / Time Out; they are not independently recorded punches.
          </p>
        )}

        {/* Certification */}
        <p className="mt-3 text-[10.5px] leading-snug text-slate-800">
          I CERTIFY on my honor that the above is a true and correct report of the hours of
          work performed, record of which was made daily at the time of arrival and departure
          from office.
        </p>

        {/* Employee Signature */}
        <div className={isCompact ? 'mt-3 flex justify-end' : 'mt-5 flex justify-end'}>
          <div className={isCompact ? 'w-44 text-center' : 'w-60 text-center'}>
            <div className="border-b border-slate-900 pb-0.5 text-[11px] font-medium">
              &nbsp;
            </div>
          </div>
        </div>

        {/* In-Charge Signatory */}
        <div
          className={
            isCompact
              ? 'mt-2 border-t border-slate-400 pt-1.5'
              : 'mt-3 border-t border-slate-400 pt-2'
          }
        >
          <div className={isCompact ? 'mt-3 flex justify-end' : 'mt-5 flex justify-end'}>
            <div className={isCompact ? 'w-44 text-center' : 'w-60 text-center'}>
              <div className="border-b border-slate-900 pb-0.5 text-xs font-semibold uppercase">
                {doc.inChargeName || '\u00A0'}
              </div>
              <div className="mt-0.5 text-[10px] font-medium text-slate-700">
                {doc.inChargeTitle}
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  },
)
