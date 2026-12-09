import { Loader2 } from 'lucide-react'

export interface LoadingStateProps {
  label?: string
  description?: string
  progress?: number
}

export function LoadingState({
  label = 'Processing data…',
  description,
  progress,
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center rounded-md border border-slate-200 bg-white px-6 py-10 text-center"
    >
      <Loader2 className="h-6 w-6 animate-spin text-slate-700" aria-hidden={true} />
      <p className="mt-3 text-sm font-medium text-slate-900">{label}</p>
      {description ? <p className="mt-1 text-xs text-slate-600">{description}</p> : null}
      {typeof progress === 'number' ? (
        <progress
          value={progress}
          max={100}
          aria-label={label}
          className="mt-4 h-1.5 w-48 overflow-hidden rounded bg-slate-200 accent-slate-900"
        />
      ) : null}
    </div>
  )
}
