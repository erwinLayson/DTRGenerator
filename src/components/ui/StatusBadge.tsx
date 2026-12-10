import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { Badge, type BadgeVariant } from './Badge.tsx'

export type StatusKind =
  | 'complete'
  | 'incomplete'
  | 'invalid'
  | 'empty'
  | 'valid'
  | 'flagged'
  | 'exact'
  | 'partial'
  | 'manual'
  | 'unmatched'

const STATUS_META: Record<
  StatusKind,
  { label: string; variant: BadgeVariant; icon?: 'check' | 'alert' }
> = {
  complete: { label: 'Complete', variant: 'success' },
  incomplete: { label: 'Incomplete', variant: 'warning', icon: 'alert' },
  invalid: { label: 'Invalid', variant: 'warning', icon: 'alert' },
  empty: { label: 'Empty', variant: 'neutral' },
  valid: { label: 'Valid', variant: 'success', icon: 'check' },
  flagged: { label: 'Flagged', variant: 'error', icon: 'alert' },
  exact: { label: 'Exact match', variant: 'success' },
  partial: { label: 'Partial match', variant: 'warning' },
  manual: { label: 'Manual match', variant: 'info' },
  unmatched: { label: 'Unmatched', variant: 'warning' },
}

export interface StatusBadgeProps {
  status: StatusKind
  label?: string
  showIcon?: boolean
  className?: string
}

export function StatusBadge({
  status,
  label,
  showIcon = true,
  className = '',
}: StatusBadgeProps) {
  const meta = STATUS_META[status]
  return (
    <Badge variant={meta.variant} className={className}>
      {showIcon && meta.icon === 'check' ? (
        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden={true} />
      ) : null}
      {showIcon && meta.icon === 'alert' ? (
        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden={true} />
      ) : null}
      <span>{label ?? meta.label}</span>
    </Badge>
  )
}
