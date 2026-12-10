import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Card, CardContent } from './Card.tsx'

export type StatCardTone = 'default' | 'info' | 'success' | 'warning' | 'danger'

export interface StatCardProps {
  label: string
  value: ReactNode
  meta?: ReactNode
  icon?: LucideIcon
  tone?: StatCardTone
  className?: string
}

const VALUE_TONE_CLASSES: Record<StatCardTone, string> = {
  default: 'text-slate-900',
  info: 'text-sky-800',
  success: 'text-emerald-700',
  warning: 'text-amber-700',
  danger: 'text-red-700',
}

export function StatCard({
  label,
  value,
  meta,
  icon: Icon,
  tone = 'default',
  className = '',
}: StatCardProps) {
  return (
    <Card className={`h-full ${className}`}>
      <CardContent className="flex h-full items-start justify-between gap-3 px-4 py-3.5">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className={`tabular-nums mt-1 text-xl font-semibold ${VALUE_TONE_CLASSES[tone]}`}>
            {value}
          </p>
          {meta ? <p className="mt-1 text-[11px] leading-snug text-slate-500">{meta}</p> : null}
        </div>
        {Icon ? (
          <div className="shrink-0 rounded border border-slate-200 bg-slate-50 p-2 text-slate-600">
            <Icon className="h-4 w-4" aria-hidden={true} />
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
