import type { HTMLAttributes, ReactNode } from 'react'

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode
}

export function Card({ className = '', children, ...props }: CardProps) {
  return (
    <div
      className={`rounded border border-slate-200 bg-white shadow-2xs ${className}`}
      {...props}
    >
      {children}
    </div>
  )
}

export const ContentCard = Card

export function CardHeader({ className = '', children, ...props }: CardProps) {
  return (
    <div
      className={`border-b border-slate-200 px-5 py-3.5 ${className}`}
      {...props}
    >
      {children}
    </div>
  )
}

export function CardTitle({
  className = '',
  children,
  ...props
}: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      className={`text-sm font-semibold tracking-tight text-slate-900 ${className}`}
      {...props}
    >
      {children}
    </h2>
  )
}

export function CardDescription({
  className = '',
  children,
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={`mt-0.5 text-xs leading-relaxed text-slate-600 ${className}`} {...props}>
      {children}
    </p>
  )
}

export function CardContent({ className = '', children, ...props }: CardProps) {
  return (
    <div className={`px-5 py-4 ${className}`} {...props}>
      {children}
    </div>
  )
}
