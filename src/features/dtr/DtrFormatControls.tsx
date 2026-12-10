import { useId, useRef } from 'react'
import { FormFieldError, InfoTooltip } from '../../components/ui/index.ts'
import type { DtrDisplayFormat } from '../../types/index.ts'
import { DEFAULT_TRANSFORMATION_CONFIG } from '../../utils/scheduleValidation.ts'
import { DTR_FORMAT_LABELS } from './cscForm48.ts'

export interface DtrFormatChangePatch {
  mode?: DtrDisplayFormat
  lunchBreakEnabled?: boolean
  lunchStart?: string
  lunchEnd?: string
}

export interface DtrFormatControlsProps {
  mode: DtrDisplayFormat
  lunchBreakEnabled: boolean
  lunchStart: string
  lunchEnd: string
  onChange: (patch: DtrFormatChangePatch) => void
  /** Control label style: 'include_lunch' (checked = deduct) or 'no_lunch' (checked = skip lunch) */
  lunchToggleStyle?: 'include_lunch' | 'no_lunch'
  /** Hide lunch inputs completely unless simple format is selected */
  onlyShowLunchInSimpleMode?: boolean
  /** Disable format dropdown when handled in another row */
  hideFormatSelect?: boolean
  modeError?: string
  lunchStartError?: string
  lunchEndError?: string
}

export function DtrFormatControls({
  mode,
  lunchBreakEnabled,
  lunchStart,
  lunchEnd,
  onChange,
  lunchToggleStyle = 'include_lunch',
  onlyShowLunchInSimpleMode = false,
  hideFormatSelect = false,
  modeError,
  lunchStartError,
  lunchEndError,
}: DtrFormatControlsProps) {
  const formatId = useId()
  const lunchStartId = useId()
  const lunchEndId = useId()

  const lastLunchRef = useRef({
    lunchStart: lunchStart || DEFAULT_TRANSFORMATION_CONFIG.lunchStart,
    lunchEnd: lunchEnd || DEFAULT_TRANSFORMATION_CONFIG.lunchEnd,
  })

  const showLunchControls = !onlyShowLunchInSimpleMode || mode === 'simple'

  const handleToggleLunch = (shouldEnableLunch: boolean) => {
    if (shouldEnableLunch) {
      onChange({
        lunchBreakEnabled: true,
        lunchStart: lastLunchRef.current.lunchStart,
        lunchEnd: lastLunchRef.current.lunchEnd,
      })
    } else {
      if (lunchStart || lunchEnd) {
        lastLunchRef.current = {
          lunchStart: lunchStart || DEFAULT_TRANSFORMATION_CONFIG.lunchStart,
          lunchEnd: lunchEnd || DEFAULT_TRANSFORMATION_CONFIG.lunchEnd,
        }
      }
      onChange({
        lunchBreakEnabled: false,
        lunchStart: '',
        lunchEnd: '',
      })
    }
  }

  return (
    <div className="grid gap-4 sm:grid-cols-12 sm:items-end">
      {!hideFormatSelect ? (
        <div className="sm:col-span-5">
          <div className="flex items-center gap-1.5">
            <label htmlFor={formatId} className="block text-xs font-medium text-slate-700">
              DTR Display Format
            </label>
            <InfoTooltip
              label="About DTR Display Format"
              content="Simple maps Time In to AM Arrival and Time Out to PM Departure with blank lunch columns. Full Day populates AM & PM arrival and departure shifts."
            />
          </div>
          <select
            id={formatId}
            value={mode}
            onChange={(e) => onChange({ mode: e.target.value as DtrDisplayFormat })}
            aria-invalid={Boolean(modeError)}
            className="mt-1.5 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            {Object.entries(DTR_FORMAT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <FormFieldError message={modeError} />
        </div>
      ) : null}

      {showLunchControls ? (
        <>
          <div className={hideFormatSelect ? 'sm:col-span-6' : 'sm:col-span-4'}>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor={lunchStartId}
                  className="block text-xs font-medium text-slate-700"
                >
                  Lunch Out
                </label>
                <input
                  id={lunchStartId}
                  type="time"
                  disabled={!lunchBreakEnabled}
                  value={lunchStart}
                  onChange={(e) => {
                    const nextStart = e.target.value
                    if (nextStart) lastLunchRef.current.lunchStart = nextStart
                    onChange({ lunchStart: nextStart })
                  }}
                  aria-invalid={Boolean(lunchStartError)}
                  className="mt-1.5 block w-full rounded border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
                />
                <FormFieldError message={lunchStartError} />
              </div>

              <div>
                <label
                  htmlFor={lunchEndId}
                  className="block text-xs font-medium text-slate-700"
                >
                  Lunch In
                </label>
                <input
                  id={lunchEndId}
                  type="time"
                  disabled={!lunchBreakEnabled}
                  value={lunchEnd}
                  onChange={(e) => {
                    const nextEnd = e.target.value
                    if (nextEnd) lastLunchRef.current.lunchEnd = nextEnd
                    onChange({ lunchEnd: nextEnd })
                  }}
                  aria-invalid={Boolean(lunchEndError)}
                  className="mt-1.5 block w-full rounded border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
                />
                <FormFieldError message={lunchEndError} />
              </div>
            </div>
          </div>

          <div className={`${hideFormatSelect ? 'sm:col-span-6' : 'sm:col-span-3'} sm:pb-2`}>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={
                  lunchToggleStyle === 'no_lunch' ? !lunchBreakEnabled : lunchBreakEnabled
                }
                onChange={(e) =>
                  handleToggleLunch(
                    lunchToggleStyle === 'no_lunch' ? !e.target.checked : e.target.checked,
                  )
                }
                className="h-4 w-4 rounded border-slate-300 accent-slate-900"
              />
              <span className="inline-flex items-center gap-1.5">
                <span>
                  {lunchToggleStyle === 'no_lunch'
                    ? 'No Lunch Break'
                    : 'Include lunch break'}
                </span>
                <InfoTooltip
                  label="About Lunch Break Deduction"
                  content="When disabled (No Lunch Break), total worked hours and undertime count the full shift duration without subtracting lunch time."
                />
              </span>
            </label>
          </div>
        </>
      ) : (
        <div className={hideFormatSelect ? 'sm:col-span-12' : 'sm:col-span-7 sm:pb-2'}>
          <p className="text-xs text-slate-500">
            {mode === 'full_day'
              ? 'Morning (AM Arrival–Departure) and Afternoon (PM Arrival–Departure) durations are summed automatically.'
              : 'Only the selected shift slots are editable and included in worked hours.'}
          </p>
        </div>
      )}
    </div>
  )
}
