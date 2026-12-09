import { AlertTriangle } from 'lucide-react'
import type { ReactNode } from 'react'

export interface ErrorStateProps {
  title: string
  message: string
  details?: string[]
  action?: ReactNode
}

export function ErrorState({ title, message, details, action }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="rounded-md border border-red-200 bg-red-50 px-5 py-4 text-red-950"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden={true} />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-red-900">{title}</h2>
          <p className="mt-1 text-sm text-red-800">{message}</p>
          {details && details.length > 0 ? (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-red-800">
              {details.map((detail, index) => (
                <li key={index}>{detail}</li>
              ))}
            </ul>
          ) : null}
          {action ? <div className="mt-3">{action}</div> : null}
        </div>
      </div>
    </div>
  )
}
