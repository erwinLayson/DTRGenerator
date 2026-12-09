import { forwardRef } from 'react'
import type { CscForm48Document } from './cscForm48.ts'
import { formatCscCellTime } from './cscForm48.ts'

interface CscForm48SheetProps {
  document: CscForm48Document
  highlightUnresolved?: boolean
}

export const CscForm48Sheet = forwardRef<HTMLDivElement, CscForm48SheetProps>(
  function CscForm48Sheet({ document: doc, highlightUnresolved = true }, ref) {
    const regularScheduleText = `${formatCscCellTime(doc.schedule.amArrival)}–${formatCscCellTime(doc.schedule.amDeparture)} / ${formatCscCellTime(doc.schedule.pmArrival)}–${formatCscCellTime(doc.schedule.pmDeparture)}`

    return (
      <div
        ref={ref}
        className="csc-form-48-sheet mx-auto w-full max-w-[780px] rounded-sm border border-slate-300 bg-white p-6 text-slate-950 shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-4 print:shadow-none"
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

          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            <div className="flex items-baseline gap-1.5">
              <span className="italic text-slate-700">Official hours for arrival and departure</span>
            </div>
            <div className="flex items-baseline gap-3">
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

        {/* 1-31 Attendance Grid */}
        <table className="mt-3 w-full border-collapse border border-slate-900 text-center text-[11px] tabular-nums">
          <thead>
            <tr className="bg-slate-50 print:bg-transparent">
              <th
                rowSpan={2}
                className="w-10 border border-slate-900 px-1 py-1 font-semibold"
              >
                Day
              </th>
              <th
                colSpan={2}
                className="border border-slate-900 px-1 py-0.5 font-semibold"
              >
                A.M.
              </th>
              <th
                colSpan={2}
                className="border border-slate-900 px-1 py-0.5 font-semibold"
              >
                P.M.
              </th>
              <th
                colSpan={2}
                className="border border-slate-900 px-1 py-0.5 font-semibold"
              >
                UNDERTIME
              </th>
            </tr>
            <tr className="bg-slate-50 text-[10px] print:bg-transparent">
              <th className="w-[14%] border border-slate-900 px-1 py-0.5 font-medium">
                Arrival
              </th>
              <th className="w-[14%] border border-slate-900 px-1 py-0.5 font-medium">
                Departure
              </th>
              <th className="w-[14%] border border-slate-900 px-1 py-0.5 font-medium">
                Arrival
              </th>
              <th className="w-[14%] border border-slate-900 px-1 py-0.5 font-medium">
                Departure
              </th>
              <th className="w-[12%] border border-slate-900 px-1 py-0.5 font-medium">
                Hours
              </th>
              <th className="w-[12%] border border-slate-900 px-1 py-0.5 font-medium">
                Minutes
              </th>
            </tr>
          </thead>

          <tbody>
            {doc.rows.map((row) => {
              const rowHighlight =
                highlightUnresolved && row.needsReview
                  ? 'bg-amber-50/80 print:bg-transparent'
                  : !row.isValidDayOfMonth
                    ? 'bg-slate-100/70 text-slate-400 print:bg-transparent'
                    : row.isWeekend
                      ? 'bg-slate-50/60 print:bg-transparent'
                      : ''

              return (
                <tr
                  key={row.day}
                  className={rowHighlight}
                  title={row.warningMessage}
                >
                  <td className="border border-slate-900 px-1 py-[3px] font-medium">
                    {row.day}
                  </td>
                  <td className="border border-slate-900 px-1 py-[3px]">
                    {row.amArrival}
                  </td>
                  <td className="border border-slate-900 px-1 py-[3px]">
                    {row.amDeparture}
                  </td>
                  <td className="border border-slate-900 px-1 py-[3px]">
                    {row.pmArrival}
                  </td>
                  <td className="border border-slate-900 px-1 py-[3px]">
                    {row.pmDeparture}
                  </td>
                  <td className="border border-slate-900 px-1 py-[3px]">
                    {row.undertimeHours !== null && row.totalUndertimeMinutes > 0
                      ? row.undertimeHours
                      : ''}
                  </td>
                  <td className="border border-slate-900 px-1 py-[3px]">
                    {row.undertimeMinutes !== null && row.totalUndertimeMinutes > 0
                      ? row.undertimeMinutes
                      : ''}
                  </td>
                </tr>
              )
            })}

            {/* Monthly Total Row */}
            <tr className="font-bold">
              <td
                colSpan={5}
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
        <div className="mt-5 flex justify-end">
          <div className="w-60 text-center">
            <div className="border-b border-slate-900 pb-0.5 text-[11px] font-medium">
              &nbsp;
            </div>
            <div className="mt-0.5 text-[10px] text-slate-600">Employee Signature</div>
          </div>
        </div>

        {/* Verification & In-Charge Signatory */}
        <div className="mt-3 border-t border-slate-400 pt-2">
          <div className="text-[10.5px] italic text-slate-700">
            VERIFIED as to the prescribed office hours:
          </div>
          <div className="mt-5 flex justify-end">
            <div className="w-60 text-center">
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
