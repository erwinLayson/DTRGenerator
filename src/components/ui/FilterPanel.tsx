import type { ReactNode } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './Card.tsx'

export interface FilterPanelProps {
  title?: string
  description?: string
  actions?: ReactNode
  children: ReactNode
  className?: string
  contentClassName?: string
}

export function FilterPanel({
  title,
  description,
  actions,
  children,
  className = '',
  contentClassName = '',
}: FilterPanelProps) {
  return (
    <Card className={className}>
      {title ? (
        <CardHeader className="py-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <CardTitle className="text-sm">{title}</CardTitle>
              {description ? (
                <CardDescription className="mt-0.5 text-xs">{description}</CardDescription>
              ) : null}
            </div>
            {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
          </div>
        </CardHeader>
      ) : null}
      <CardContent className={`px-4 py-3.5 ${contentClassName}`}>{children}</CardContent>
    </Card>
  )
}
