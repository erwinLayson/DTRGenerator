import { AlertCircle } from 'lucide-react'

export interface FormFieldErrorProps {
  id?: string
  message?: string | null
  className?: string
}

export function FormFieldError({ id, message, className = '' }: FormFieldErrorProps) {
  if (!message) return null
  return (
    <p
      id={id}
      role="alert"
      className={`mt-1 flex items-center gap-1 text-xs text-red-700 ${className}`}
    >
      <AlertCircle className="h-3 w-3 shrink-0" aria-hidden={true} />
      <span>{message}</span>
    </p>
  )
}
