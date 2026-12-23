import { useEffect, useState } from 'react'

/** Asks once more in place, and forgets it was asked after a few seconds. */
export function ConfirmButton({ label, confirm, className = 'btn', onConfirm }: { label: string; confirm: string; className?: string; onConfirm(): void }) {
  const [asked, setAsked] = useState(false)
  useEffect(() => {
    if (!asked) return
    const timer = setTimeout(() => setAsked(false), 5000)
    return () => clearTimeout(timer)
  }, [asked])
  return (
    <button
      type="button"
      className={`${className} ${asked ? 'danger' : ''}`}
      onClick={() => {
        if (asked) onConfirm()
        setAsked(!asked)
      }}
    >
      {asked ? confirm : label}
    </button>
  )
}
