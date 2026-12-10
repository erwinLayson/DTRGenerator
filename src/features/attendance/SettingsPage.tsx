import { RotateCcw, Save } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  ErrorState,
  PageHeader,
  PageLayout,
} from '../../components/ui/index.ts'
import { useAppState } from '../../hooks/useAppState.ts'
import { useToast } from '../../hooks/useToast.ts'
import { DTR_FORMAT_LABELS } from '../dtr/cscForm48.ts'
import type {
  AttendanceTransformationConfig,
  DtrDisplayFormat,
  ScheduleConfig,
} from '../../types/index.ts'
import {
  DEFAULT_SCHEDULE_CONFIG,
  DEFAULT_TRANSFORMATION_CONFIG,
  scheduleConfigSchema,
  transformationConfigSchema,
} from '../../utils/scheduleValidation.ts'

type FieldErrors = Partial<
  Record<keyof ScheduleConfig | keyof AttendanceTransformationConfig, string>
>

export function SettingsPage() {
  const { state, dispatch } = useAppState()
  const { showToast } = useToast()

  const [formValues, setFormValues] = useState<ScheduleConfig>(state.scheduleConfig)
  const [formatValues, setFormatValues] = useState<AttendanceTransformationConfig>(
    state.transformationConfig,
  )
  const lastLunchRef = useRef({
    lunchStart:
      state.transformationConfig.lunchStart || DEFAULT_TRANSFORMATION_CONFIG.lunchStart,
    lunchEnd: state.transformationConfig.lunchEnd || DEFAULT_TRANSFORMATION_CONFIG.lunchEnd,
  })
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formErrorSummary, setFormErrorSummary] = useState<string | null>(null)
  const [resetDialogOpen, setResetDialogOpen] = useState(false)

  const hasLunchBreak = Boolean(formatValues.lunchStart || formatValues.lunchEnd)

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const parsedSchedule = scheduleConfigSchema.safeParse(formValues)
    const parsedFormat = transformationConfigSchema.safeParse(formatValues)
    if (!parsedSchedule.success || !parsedFormat.success) {
      const nextErrors: FieldErrors = {}
      const issues = [
        ...(!parsedSchedule.success ? parsedSchedule.error.issues : []),
        ...(!parsedFormat.success ? parsedFormat.error.issues : []),
      ]
      for (const issue of issues) {
        const key = issue.path[0] as keyof FieldErrors | undefined
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message
        }
      }
      setFieldErrors(nextErrors)
      setFormErrorSummary('Please fix the highlighted schedule and DTR format fields before saving.')
      return
    }

    setFieldErrors({})
    setFormErrorSummary(null)
    dispatch({ type: 'UPDATE_SCHEDULE_CONFIG', payload: parsedSchedule.data })
    dispatch({ type: 'SET_TRANSFORMATION_CONFIG', payload: parsedFormat.data })
    showToast({
      title: 'Schedule and DTR format updated',
      description: 'Updated rules will apply in memory for the current session.',
      variant: 'success',
    })
  }

  const handleConfirmReset = () => {
    dispatch({ type: 'RESET_SCHEDULE_CONFIG' })
    dispatch({ type: 'SET_TRANSFORMATION_CONFIG', payload: { ...DEFAULT_TRANSFORMATION_CONFIG } })
    setFormValues({ ...DEFAULT_SCHEDULE_CONFIG })
    setFormatValues({ ...DEFAULT_TRANSFORMATION_CONFIG })
    lastLunchRef.current = {
      lunchStart: DEFAULT_TRANSFORMATION_CONFIG.lunchStart,
      lunchEnd: DEFAULT_TRANSFORMATION_CONFIG.lunchEnd,
    }
    setFieldErrors({})
    setFormErrorSummary(null)
    setResetDialogOpen(false)
    showToast({
      title: 'Settings restored to defaults',
      description: 'Standard 8:00 AM – 5:00 PM government schedule rules applied.',
      variant: 'info',
    })
  }

  return (
    <PageLayout>
      <PageHeader
        title="Application Settings"
        description="Configure default working hours, undertime calculation rules, and CSC Form No. 48 signatory defaults for this browser session."
        actions={
          <Button variant="outline" onClick={() => setResetDialogOpen(true)}>
            <RotateCcw className="h-4 w-4" aria-hidden={true} />
            Reset Defaults
          </Button>
        }
      />

      {formErrorSummary ? (
        <ErrorState
          title="Invalid schedule settings"
          message={formErrorSummary}
          details={Object.values(fieldErrors).filter((msg): msg is string => Boolean(msg))}
        />
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Default Working Schedule</CardTitle>
              <CardDescription>
                Baseline shift times used when employees do not have custom schedules.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="amArrival"
                  className="block text-xs font-medium text-slate-700"
                >
                  Expected Time In (AM Arrival)
                </label>
                <input
                  id="amArrival"
                  type="time"
                  value={formValues.amArrival}
                  onChange={(e) =>
                    setFormValues((prev) => ({ ...prev, amArrival: e.target.value }))
                  }
                  aria-invalid={Boolean(fieldErrors.amArrival)}
                  className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
                {fieldErrors.amArrival ? (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.amArrival}</p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="amDeparture"
                  className="block text-xs font-medium text-slate-700"
                >
                  AM Departure
                </label>
                <input
                  id="amDeparture"
                  type="time"
                  value={formValues.amDeparture}
                  onChange={(e) =>
                    setFormValues((prev) => ({ ...prev, amDeparture: e.target.value }))
                  }
                  aria-invalid={Boolean(fieldErrors.amDeparture)}
                  className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
                {fieldErrors.amDeparture ? (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.amDeparture}</p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="pmArrival"
                  className="block text-xs font-medium text-slate-700"
                >
                  PM Arrival
                </label>
                <input
                  id="pmArrival"
                  type="time"
                  value={formValues.pmArrival}
                  onChange={(e) =>
                    setFormValues((prev) => ({ ...prev, pmArrival: e.target.value }))
                  }
                  aria-invalid={Boolean(fieldErrors.pmArrival)}
                  className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
                {fieldErrors.pmArrival ? (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.pmArrival}</p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="pmDeparture"
                  className="block text-xs font-medium text-slate-700"
                >
                  Expected Time Out (PM Departure)
                </label>
                <input
                  id="pmDeparture"
                  type="time"
                  value={formValues.pmDeparture}
                  onChange={(e) =>
                    setFormValues((prev) => ({ ...prev, pmDeparture: e.target.value }))
                  }
                  aria-invalid={Boolean(fieldErrors.pmDeparture)}
                  className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
                {fieldErrors.pmDeparture ? (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.pmDeparture}</p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="gracePeriodMinutes"
                  className="block text-xs font-medium text-slate-700"
                >
                  Grace Period (minutes)
                </label>
                <input
                  id="gracePeriodMinutes"
                  type="number"
                  min={0}
                  max={120}
                  value={formValues.gracePeriodMinutes}
                  onChange={(e) =>
                    setFormValues((prev) => ({
                      ...prev,
                      gracePeriodMinutes: Number(e.target.value) || 0,
                    }))
                  }
                  aria-invalid={Boolean(fieldErrors.gracePeriodMinutes)}
                  className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
                {fieldErrors.gracePeriodMinutes ? (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.gracePeriodMinutes}</p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="lunchBreakMinutes"
                  className="block text-xs font-medium text-slate-700"
                >
                  Midday Break (minutes)
                </label>
                <input
                  id="lunchBreakMinutes"
                  type="number"
                  min={0}
                  max={180}
                  value={formValues.lunchBreakMinutes}
                  onChange={(e) =>
                    setFormValues((prev) => ({
                      ...prev,
                      lunchBreakMinutes: Number(e.target.value) || 0,
                    }))
                  }
                  aria-invalid={Boolean(fieldErrors.lunchBreakMinutes)}
                  className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
                {fieldErrors.lunchBreakMinutes ? (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.lunchBreakMinutes}</p>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>DTR Display Format</CardTitle>
              <CardDescription>
                Choose how a single Time In / Time Out is shown in the DTR preview and PDF.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="dtr-display-format" className="block text-xs font-medium text-slate-700">
                  Format
                </label>
                <select
                  id="dtr-display-format"
                  value={formatValues.mode}
                  onChange={(e) =>
                    setFormatValues((prev) => ({
                      ...prev,
                      mode: e.target.value as DtrDisplayFormat,
                    }))
                  }
                  aria-invalid={Boolean(fieldErrors.mode)}
                  className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {Object.entries(DTR_FORMAT_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                {fieldErrors.mode ? (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.mode}</p>
                ) : null}
              </div>

              <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer sm:col-span-2">
                <input
                  type="checkbox"
                  checked={hasLunchBreak}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setFormatValues((prev) => ({
                        ...prev,
                        lunchStart: lastLunchRef.current.lunchStart,
                        lunchEnd: lastLunchRef.current.lunchEnd,
                      }))
                    } else {
                      if (formatValues.lunchStart || formatValues.lunchEnd) {
                        lastLunchRef.current = {
                          lunchStart:
                            formatValues.lunchStart || DEFAULT_TRANSFORMATION_CONFIG.lunchStart,
                          lunchEnd:
                            formatValues.lunchEnd || DEFAULT_TRANSFORMATION_CONFIG.lunchEnd,
                        }
                      }
                      setFormatValues((prev) => ({
                        ...prev,
                        lunchStart: '',
                        lunchEnd: '',
                      }))
                    }
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-slate-900"
                />
                <span>
                  <span className="block font-medium text-slate-900">
                    Include lunch break (optional)
                  </span>
                  <span className="block text-xs text-slate-500">
                    When unchecked, no lunch break is deducted from worked hours or undertime.
                  </span>
                </span>
              </label>

              <div>
                <label htmlFor="lunch-start" className="block text-xs font-medium text-slate-700">
                  Lunch Out (optional)
                </label>
                <input
                  id="lunch-start"
                  type="time"
                  disabled={!hasLunchBreak}
                  value={formatValues.lunchStart}
                  onChange={(e) => {
                    const nextStart = e.target.value
                    if (nextStart) lastLunchRef.current.lunchStart = nextStart
                    setFormatValues((prev) => ({ ...prev, lunchStart: nextStart }))
                  }}
                  aria-invalid={Boolean(fieldErrors.lunchStart)}
                  className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
                />
                {fieldErrors.lunchStart ? (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.lunchStart}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="lunch-end" className="block text-xs font-medium text-slate-700">
                  Lunch In (optional)
                </label>
                <input
                  id="lunch-end"
                  type="time"
                  disabled={!hasLunchBreak}
                  value={formatValues.lunchEnd}
                  onChange={(e) => {
                    const nextEnd = e.target.value
                    if (nextEnd) lastLunchRef.current.lunchEnd = nextEnd
                    setFormatValues((prev) => ({ ...prev, lunchEnd: nextEnd }))
                  }}
                  aria-invalid={Boolean(fieldErrors.lunchEnd)}
                  className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
                />
                {fieldErrors.lunchEnd ? (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.lunchEnd}</p>
                ) : null}
              </div>

              <p className="self-end text-xs leading-relaxed text-slate-600 sm:col-span-2">
                Lunch Out / In are optional boundaries used to split a single Time In / Time Out in
                Full Day mode and deduct the lunch break from total worked hours and undertime.
                When removed, the full shift duration counts toward total hours and undertime.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Undertime & Signatory Defaults</CardTitle>
              <CardDescription>
                Control how late arrivals, early departures, and verification labels behave.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formValues.countLateAsUndertime}
                    onChange={(e) =>
                      setFormValues((prev) => ({
                        ...prev,
                        countLateAsUndertime: e.target.checked,
                      }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-slate-900"
                  />
                  <span>
                    <span className="block font-medium text-slate-900">
                      Count late arrivals toward undertime
                    </span>
                    <span className="block text-xs text-slate-500">
                      Includes minutes past AM/PM arrival (after grace period) in daily undertime.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formValues.countEarlyOutAsUndertime}
                    onChange={(e) =>
                      setFormValues((prev) => ({
                        ...prev,
                        countEarlyOutAsUndertime: e.target.checked,
                      }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-slate-900"
                  />
                  <span>
                    <span className="block font-medium text-slate-900">
                      Count early departures toward undertime
                    </span>
                    <span className="block text-xs text-slate-500">
                      Includes minutes left before scheduled AM/PM departure.
                    </span>
                  </span>
                </label>
              </div>

              <div className="border-t border-slate-200 pt-4 space-y-4">
                <div>
                  <label
                    htmlFor="defaultInChargeName"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Default Verifying Officer Name (Optional)
                  </label>
                  <input
                    id="defaultInChargeName"
                    type="text"
                    placeholder="e.g., Hon. Maria Clara Reyes"
                    value={formValues.defaultInChargeName}
                    onChange={(e) =>
                      setFormValues((prev) => ({
                        ...prev,
                        defaultInChargeName: e.target.value,
                      }))
                    }
                    aria-invalid={Boolean(fieldErrors.defaultInChargeName)}
                    className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                  {fieldErrors.defaultInChargeName ? (
                    <p className="mt-1 text-xs text-red-700">{fieldErrors.defaultInChargeName}</p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="defaultInChargeTitle"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Signatory Label
                  </label>
                  <input
                    id="defaultInChargeTitle"
                    type="text"
                    value={formValues.defaultInChargeTitle}
                    onChange={(e) =>
                      setFormValues((prev) => ({
                        ...prev,
                        defaultInChargeTitle: e.target.value,
                      }))
                    }
                    aria-invalid={Boolean(fieldErrors.defaultInChargeTitle)}
                    className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                  {fieldErrors.defaultInChargeTitle ? (
                    <p className="mt-1 text-xs text-red-700">
                      {fieldErrors.defaultInChargeTitle}
                    </p>
                  ) : null}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
          <Button type="submit" variant="primary">
            <Save className="h-4 w-4" aria-hidden={true} />
            Save Session Settings
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={resetDialogOpen}
        title="Reset schedule settings to defaults?"
        description="This restores the default 8:00 AM – 12:00 PM / 1:00 PM – 5:00 PM shift schedule, 0-minute grace period, and standard CSC Form No. 48 signatory label."
        confirmLabel="Reset Settings"
        cancelLabel="Cancel"
        onConfirm={handleConfirmReset}
        onCancel={() => setResetDialogOpen(false)}
      />
    </PageLayout>
  )
}
