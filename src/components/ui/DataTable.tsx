import type { ReactNode } from 'react'

export interface DataTableProps {
  ariaLabel: string
  children: ReactNode
  maxHeightClassName?: string
  bordered?: boolean
  footer?: ReactNode
  className?: string
}

export function DataTable({
  ariaLabel,
  children,
  maxHeightClassName = 'max-h-[30rem]',
  bordered = false,
  footer,
  className = '',
}: DataTableProps) {
  return (
    <div
      className={`${
        bordered ? 'overflow-hidden rounded-md border border-slate-200 bg-white' : ''
      } ${className}`}
    >
      <div
        tabIndex={0}
        role="region"
        aria-label={ariaLabel}
        className={`${maxHeightClassName} overflow-auto`}
      >
        <table className="w-full border-collapse text-left text-xs">{children}</table>
      </div>
      {footer ?? null}
    </div>
  )
}
