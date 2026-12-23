import { useEffect, useRef, useState, type ReactNode } from 'react'

interface Props {
  className?: string
  label: string
  tour?: string
  trigger: ReactNode
  children: (close: () => void) => ReactNode
}

export function Popover({ className = '', label, tour, trigger, children }: Props) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return (
    <div className={`popover ${className}`} ref={root}>
      <button ref={button} type="button" className="btn" data-tour={tour} aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)}>
        {trigger}
      </button>
      {open && <div className="popover-body">{children(() => setOpen(false))}</div>}
    </div>
  )
}
