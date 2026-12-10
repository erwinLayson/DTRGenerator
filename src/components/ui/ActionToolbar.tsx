import type { ReactNode } from 'react'

export interface ActionToolbarProps {
  children: ReactNode
  className?: string
}

export function ActionToolbar({ children, className = '' }: ActionToolbarProps) {
  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>{children}</div>
  )
}
