import type { ReactNode } from 'react'

export interface PageLayoutProps {
  children: ReactNode
  className?: string
}

export function PageLayout({ children, className = '' }: PageLayoutProps) {
  return <div className={`space-y-6 ${className}`}>{children}</div>
}
