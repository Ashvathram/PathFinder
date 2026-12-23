import { useEffect, useRef, type ReactNode } from 'react'
import { Icon } from './icons'

export function Dialog({ title, wide = false, onClose, children }: { title: string; wide?: boolean; onClose(): void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  return (
    <dialog
      ref={dialog}
      className={wide ? 'wide' : undefined}
      aria-label={title}
      onClose={onClose}
      onPointerDown={(e) => e.target === dialog.current && dialog.current.close()}
    >
      <div className="dialog-body">
        <div className="heading">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
