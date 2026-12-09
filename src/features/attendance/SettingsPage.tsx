import { RotateCcw, Save } from 'lucide-react'
import { useState, type FormEvent } from 'react'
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
} from '../../components/ui/index.ts'
import { useAppState } from '../../hooks/useAppState.ts'
import { useToast } from '../../hooks/useToast.ts'
import type { ScheduleConfig } from '../../types/index.ts'
import { DEFAULT_SCHEDULE_CONFIG, scheduleConfigSchema } from '../../utils/scheduleValidation.ts'

type FieldErrors = Partial<Record<keyof ScheduleConfig, string>>

export function SettingsPage() {
  const { state, dispatch } = useAppState()
  const { showToast } = useToast()

  const [formValues, setFormValues] = useState<ScheduleConfig>(state.scheduleConfig)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formErrorSummary, setFormErrorSummary] = useState<string | null>(null)
  const [resetDialogOpen, setResetDialogOpen] = useState(false)

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const parsed = scheduleConfigSchema.safeParse(formValues)
    if (!parsed.success) {
      const nextErrors: FieldErrors = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof ScheduleConfig | undefined
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message
        }
      }
      setFieldErrors(nextErrors)
      setFormErrorSummary('Please fix the highlighted schedule configuration fields before saving.')
      return
    }

    setFieldErrors({})
    setFormErrorSummary(null)
    dispatch({ type: 'UPDATE_SCHEDULE_CONFIG', payload: parsed.data })
    showToast({
      title: 'Schedule settings updated',
      description: 'Updated rules will apply in memory for the current session.',
      variant: 'success',
    })
  }

  const handleConfirmReset = () => {
    dispatch({ type: 'RESET_SCHEDULE_CONFIG' })
    setFormValues({ ...DEFAULT_SCHEDULE_CONFIG })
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
    <div className="space-y-6">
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
                  AM Arrival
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
                  PM Departure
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
    </div>
  )
}
