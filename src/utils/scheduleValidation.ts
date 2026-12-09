import { z } from 'zod'
import type { ScheduleConfig } from '../types/index.ts'

const TIME_24H_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export const DEFAULT_SCHEDULE_CONFIG: ScheduleConfig = {
  amArrival: '08:00',
  amDeparture: '12:00',
  pmArrival: '13:00',
  pmDeparture: '17:00',
  gracePeriodMinutes: 0,
  countLateAsUndertime: true,
  countEarlyOutAsUndertime: true,
  roundUndertimeToNearestMinute: true,
  lunchBreakMinutes: 60,
  defaultInChargeName: '',
  defaultInChargeTitle: 'In Charge',
}

export const scheduleConfigSchema = z
  .object({
    amArrival: z.string().regex(TIME_24H_REGEX, 'Use HH:MM 24-hour format (e.g. 08:00).'),
    amDeparture: z.string().regex(TIME_24H_REGEX, 'Use HH:MM 24-hour format (e.g. 12:00).'),
    pmArrival: z.string().regex(TIME_24H_REGEX, 'Use HH:MM 24-hour format (e.g. 13:00).'),
    pmDeparture: z.string().regex(TIME_24H_REGEX, 'Use HH:MM 24-hour format (e.g. 17:00).'),
    gracePeriodMinutes: z
      .number()
      .int('Grace period must be a whole number of minutes.')
      .min(0, 'Grace period cannot be negative.')
      .max(120, 'Grace period cannot exceed 120 minutes.'),
    countLateAsUndertime: z.boolean(),
    countEarlyOutAsUndertime: z.boolean(),
    roundUndertimeToNearestMinute: z.boolean(),
    lunchBreakMinutes: z
      .number()
      .int('Lunch break must be a whole number of minutes.')
      .min(0, 'Lunch break cannot be negative.')
      .max(180, 'Lunch break cannot exceed 180 minutes.'),
    defaultInChargeName: z.string().max(120, 'Name must be 120 characters or fewer.'),
    defaultInChargeTitle: z
      .string()
      .trim()
      .min(1, 'Signatory title is required.')
      .max(80, 'Title must be 80 characters or fewer.'),
  })
  .superRefine((data, ctx) => {
    const amIn = timeToMinutes(data.amArrival)
    const amOut = timeToMinutes(data.amDeparture)
    const pmIn = timeToMinutes(data.pmArrival)
    const pmOut = timeToMinutes(data.pmDeparture)

    if (amOut <= amIn) {
      ctx.addIssue({
        code: 'custom',
        path: ['amDeparture'],
        message: 'AM Departure must be later than AM Arrival.',
      })
    }

    if (pmIn < amOut) {
      ctx.addIssue({
        code: 'custom',
        path: ['pmArrival'],
        message: 'PM Arrival cannot be earlier than AM Departure.',
      })
    }

    if (pmOut <= pmIn) {
      ctx.addIssue({
        code: 'custom',
        path: ['pmDeparture'],
        message: 'PM Departure must be later than PM Arrival.',
      })
    }
  })
