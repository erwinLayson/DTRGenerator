import { HelpCircle } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

export interface TooltipProps {
  content: string
  children: ReactNode
  side?: 'top' | 'bottom'
  align?: 'center' | 'start' | 'end'
  className?: string
}

export function Tooltip({
  content,
  children,
  side = 'top',
  align = 'center',
  className = '',
}: TooltipProps) {
  const [open, setOpen] = useState(false)
  const closeTimerRef = useRef<number | null>(null)
  const containerRef = useRef<HTMLSpanElement>(null)
  const tooltipId = useId()

  const cancelClose = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }

  const scheduleClose = () => {
    cancelClose()
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false)
    }, 90)
  }

  useEffect(() => {
    if (!open) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('pointerdown', handlePointerDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [open])

  const verticalClass = side === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
  const alignClass =
    align === 'start'
      ? 'left-0'
      : align === 'end'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2'

  return (
    <span
      ref={containerRef}
      className={`relative inline-flex items-center ${className}`}
      onMouseEnter={() => {
        cancelClose()
        setOpen(true)
      }}
      onMouseLeave={scheduleClose}
      onFocus={() => {
        cancelClose()
        setOpen(true)
      }}
      onBlur={(event) => {
        if (!containerRef.current?.contains(event.relatedTarget as Node | null)) {
          setOpen(false)
        }
      }}
    >
      <span aria-describedby={open ? tooltipId : undefined} className="inline-flex items-center">
        {children}
      </span>
      {open ? (
        <span
          id={tooltipId}
          role="tooltip"
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
          className={`pointer-events-auto absolute z-50 w-max max-w-64 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-left text-[11px] leading-snug font-normal text-white shadow-md ${verticalClass} ${alignClass}`}
        >
          {content}
        </span>
      ) : null}
    </span>
  )
}

export interface InfoTooltipProps {
  content: string
  label?: string
  side?: 'top' | 'bottom'
  align?: 'center' | 'start' | 'end'
}

/**
 * Accessible "?" toggletip trigger that works cleanly with hover, keyboard focus,
 * and click/tap on touch devices.
 */
export function InfoTooltip({
  content,
  label = 'More information',
  side = 'top',
  align = 'center',
}: InfoTooltipProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLSpanElement>(null)
  const closeTimerRef = useRef<number | null>(null)
  const tooltipId = useId()

  const cancelClose = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }

  const scheduleClose = () => {
    cancelClose()
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false)
    }, 100)
  }

  useEffect(() => {
    if (!open) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('pointerdown', handlePointerDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [open])

  const verticalClass = side === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
  const alignClass =
    align === 'start'
      ? 'left-0'
      : align === 'end'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2'

  return (
    <span
      ref={containerRef}
      className="relative inline-flex items-center align-middle"
      onMouseEnter={() => {
        cancelClose()
        setOpen(true)
      }}
      onMouseLeave={scheduleClose}
      onBlur={(event) => {
        if (!containerRef.current?.contains(event.relatedTarget as Node | null)) {
          setOpen(false)
        }
      }}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={tooltipId}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          setOpen((prev) => !prev)
        }}
        onFocus={() => {
          cancelClose()
          setOpen(true)
        }}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 focus-visible:text-slate-900 cursor-pointer"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden={true} />
      </button>
      {open ? (
        <span
          id={tooltipId}
          role="tooltip"
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
          className={`pointer-events-auto absolute z-50 w-max max-w-64 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-left text-[11px] leading-snug font-normal text-white shadow-md ${verticalClass} ${alignClass}`}
        >
          {content}
        </span>
      ) : null}
    </span>
  )
}
