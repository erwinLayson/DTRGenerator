import type { ReactNode } from 'react'
import { ActionToolbar } from './ActionToolbar.tsx'

export interface PageHeaderProps {
  title: string
  description?: string
  actions?: ReactNode
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1
          id="page-heading"
          tabIndex={-1}
          className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl"
        >
          {title}
        </h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600 sm:text-sm">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <ActionToolbar className="shrink-0">{actions}</ActionToolbar> : null}
    </header>
  )
}
