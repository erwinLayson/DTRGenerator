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
    const isCompact = variant === 'side_by_side'
    const colWidths =
      timeColumns.length === 2
        ? {
            day: '9%',
            time: '24%',
            utHours: '13%',
            utMinutes: '14%',
            totalHours: '16%',
          }
        : {
            day: '7%',
            time: '14.5%',
            utHours: '10.5%',
            utMinutes: '11.5%',
            totalHours: '13%',
          }

    return (
      <div
        ref={ref}
        className={
          isCompact
            ? 'box-border w-full bg-white text-slate-950'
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
            <span
              className={
                isCompact
                  ? 'min-w-0 flex-1 border-b border-slate-900 px-1.5 font-semibold'
                  : 'min-w-[180px] flex-1 border-b border-slate-900 px-2 font-semibold'
              }
            >
              {doc.monthLabel}
            </span>
          </div>

          <div className="text-[10px] italic text-slate-600">
            Format: {DTR_FORMAT_LABELS[doc.format]}
          </div>

          <div
            className={
              isCompact
                ? 'flex flex-col gap-0.5'
                : 'flex flex-row flex-wrap items-baseline justify-between gap-2'
            }
          >
            <span className="italic text-slate-700">Official hours for arrival and departure</span>
            <div className="flex flex-row flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <span className={isCompact ? 'whitespace-nowrap text-[10px]' : 'whitespace-nowrap text-[11px]'}>
                Regular days:{' '}
                <span className="border-b border-slate-700 px-1 font-medium tabular-nums">
                  {regularScheduleText}
                </span>
              </span>
              <span className={isCompact ? 'whitespace-nowrap text-[10px]' : 'whitespace-nowrap text-[11px]'}>
                Saturdays:{' '}
                <span
                  className={
                    isCompact
                      ? 'inline-block w-10 border-b border-slate-700'
                      : 'inline-block w-14 border-b border-slate-700'
                  }
                />
              </span>
            </div>
          </div>
        </div>

        {/* Populated Attendance Rows */}
        <table
          className={
            isCompact
              ? 'mt-2 w-full table-fixed border-collapse border border-slate-900 text-center text-[8.5px] tabular-nums'
              : 'mt-3 w-full table-fixed border-collapse border border-slate-900 text-center text-[11px] tabular-nums'
          }
        >
          <colgroup>
            <col style={{ width: colWidths.day }} />
            {timeColumns.map((column) => (
              <col key={column.key} style={{ width: colWidths.time }} />
            ))}
            <col style={{ width: colWidths.utHours }} />
            <col style={{ width: colWidths.utMinutes }} />
            <col style={{ width: colWidths.totalHours }} />
          </colgroup>
          <thead>
            <tr className="bg-slate-50 print:bg-transparent">
              <th
                rowSpan={2}
                className={`border border-slate-900 ${isCompact ? 'px-0.5 py-0.5' : 'px-1 py-1'} font-semibold`}
              >
                Day
              </th>
              {columnGroups.map((group) => (
                <th
                  key={group.label}
                  colSpan={group.columns.length}
                  className={`border border-slate-900 ${isCompact ? 'px-0.5 py-0.5' : 'px-1 py-0.5'} font-semibold`}
                >
                  {group.label}
                </th>
              ))}
              <th
                colSpan={2}
                className={`border border-slate-900 ${isCompact ? 'px-0.5 py-0.5' : 'px-1 py-0.5'} font-semibold`}
              >
                UNDERTIME
              </th>
              <th
                rowSpan={2}
                className={`border border-slate-900 ${isCompact ? 'px-0.5 py-0.5 leading-tight' : 'px-1 py-1'} font-semibold`}
              >
                Total Hours
              </th>
            </tr>
            <tr
              className={
                isCompact
                  ? 'bg-slate-50 text-[7.5px] print:bg-transparent'
                  : 'bg-slate-50 text-[10px] print:bg-transparent'
              }
            >
              {timeColumns.map((column) => (
                <th
                  key={column.key}
                  className={`border border-slate-900 ${isCompact ? 'px-0.5 py-0.5' : 'px-1 py-0.5'} font-medium`}
                >
                  {column.label}
                </th>
              ))}
              <th
                className={`border border-slate-900 ${isCompact ? 'px-0.5 py-0.5' : 'px-1 py-0.5'} font-medium`}
              >
                Hours
              </th>
              <th
                className={`border border-slate-900 ${isCompact ? 'px-0.5 py-0.5' : 'px-1 py-0.5'} font-medium`}
              >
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
              const cellPad = isCompact ? 'px-0.5 py-[1.5px]' : 'px-1 py-[2px]'

              return (
                <tr
                  key={row.day}
                  className={rowHighlight}
                  title={row.warningMessage}
                >
                  <td
                    className={`border border-slate-900 ${cellPad} font-medium ${row.isValidDayOfMonth ? '' : 'text-slate-400 print:text-slate-500'}`}
                  >
                    {row.day}
                  </td>
                  {timeColumns.map((column) => (
                    <td
                      key={column.key}
                      className={`border border-slate-900 ${cellPad}`}
                    >
                      {row[column.key]}
                    </td>
                  ))}
                  <td className={`border border-slate-900 ${cellPad}`}>
                    {row.undertimeHours !== null && row.totalUndertimeMinutes > 0
                      ? row.undertimeHours
                      : ''}
                  </td>
                  <td className={`border border-slate-900 ${cellPad}`}>
                    {row.undertimeMinutes !== null && row.totalUndertimeMinutes > 0
                      ? row.undertimeMinutes
                      : ''}
                  </td>
                  <td className={`border border-slate-900 ${cellPad}`}>
                    {formatDtrWorkedHours(row.workedHours)}
                  </td>
                </tr>
              )
            })}

            {/* Monthly Total Row */}
            <tr className="font-bold">
              <td
                colSpan={timeColumns.length + 1}
                className={`border border-slate-900 ${isCompact ? 'px-1 py-0.5' : 'px-2 py-1'} text-right uppercase tracking-wide`}
              >
                Total
              </td>
              <td className={`border border-slate-900 ${isCompact ? 'px-0.5 py-0.5' : 'px-1 py-1'}`}>
                {doc.totalUndertimeHours > 0 || doc.totalUndertimeMinutes > 0
                  ? doc.totalUndertimeHours
                  : 0}
              </td>
              <td className={`border border-slate-900 ${isCompact ? 'px-0.5 py-0.5' : 'px-1 py-1'}`}>
                {doc.totalUndertimeMinutes}
              </td>
              <td className={`border border-slate-900 ${isCompact ? 'px-0.5 py-0.5' : 'px-1 py-1'}`}>
                {formatDtrWorkedHours(doc.totalWorkedHours)}
              </td>
            </tr>
          </tbody>
        </table>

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
