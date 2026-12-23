import { useState } from 'react'
import { HAS_SERVER } from '../account/enabled'
import type { NamedMap } from '../account/api'
import type { Account } from '../account/useAccount'
import type { Theme } from '../render/palette'
import { linkTo } from '../share/code'
import { ConfirmButton } from './ConfirmButton'
import { Dialog } from './Dialog'
import { SignIn } from './SignIn'
import { Thumb } from './Thumb'

interface Props {
  account: Account
  theme: Theme
  onOpen(code: string): void
  onClose(): void
  say(note: string): void
}

const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function Library({ account, theme, onOpen, onClose, say }: Props) {
  const [tab, setTab] = useState<'maps' | 'runs'>(account.maps.length ? 'maps' : 'runs')
  const [renaming, setRenaming] = useState<NamedMap | null>(null)
  const { runs, maps, user } = account
  const copy = (code: string) =>
    navigator.clipboard.writeText(linkTo(code)).then(() => say('Link copied.'), () => say('This browser didn’t allow copying. Open the map and use Share.'))

  return (
    <Dialog title={HAS_SERVER ? 'My maps and history' : 'Run history'} wide onClose={onClose}>
      {HAS_SERVER && (
        <div className="segments">
          <button type="button" aria-pressed={tab === 'maps'} onClick={() => setTab('maps')}>Saved maps</button>
          <button type="button" aria-pressed={tab === 'runs'} onClick={() => setTab('runs')}>History</button>
        </div>
      )}

      {tab === 'maps' && !user && (
        <div className="empty">
          <p>Sign in to save maps by name and open them on any device.</p>
          <SignIn account={account} />
        </div>
      )}
      {tab === 'maps' && user && !maps.length && <p className="empty">Nothing saved yet. Use Share and save, at the top of the page, to keep a map here.</p>}
      {tab === 'maps' && user && (
        <ul className="shelf">
          {maps.map((m) => (
            <li key={m.id}>
              <Thumb code={m.code} theme={theme} />
              {renaming?.id === m.id ? (
                <form
                  className="field-row"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void account.renameMap(m.id, renaming.name.trim())
                    setRenaming(null)
                  }}
                >
                  <input id="rename" className="field" aria-label="New name" required pattern=".*\S.*" maxLength={60} autoFocus value={renaming.name} onChange={(e) => setRenaming({ ...m, name: e.target.value })} />
                  <button type="submit" className="btn">Save</button>
                </form>
              ) : (
                <div className="shelf-text">
                  <strong>{m.name}</strong>
                  <small>{when.format(new Date(m.updated))}</small>
                </div>
              )}
              <div className="shelf-actions">
                <button type="button" className="btn primary" onClick={() => onOpen(m.code)}>Open</button>
                <button type="button" className="btn" onClick={() => void copy(m.code)}>Copy link</button>
                <button type="button" className="btn" onClick={() => setRenaming(renaming?.id === m.id ? null : m)}>Rename</button>
                <ConfirmButton label="Delete" confirm="Delete for good" onConfirm={() => void account.removeMap(m.id)} />
              </div>
            </li>
          ))}
        </ul>
      )}

      {tab === 'runs' && !runs.length && <p className="empty">No runs yet. Press Run and it will show up here.</p>}
      {tab === 'runs' && runs.length > 0 && (
        <>
          <p className="quiet shelf-note">
            {user ? 'Your last 50 runs.' : `Your last 50 runs, kept only in this browser.${HAS_SERVER ? ' They move into your account if you sign in.' : ''}`}
          </p>
          <ul className="shelf">
            {runs.map((r) => (
              <li key={r.id}>
                <Thumb code={r.code} theme={theme} />
                <div className="shelf-text">
                  <strong>{r.title}</strong>
                  <span>{r.detail}</span>
                  <small>{when.format(new Date(r.at))}</small>
                </div>
                <div className="shelf-actions">
                  <button type="button" className="btn primary" onClick={() => onOpen(r.code)}>Replay</button>
                  <button type="button" className="btn" onClick={() => void copy(r.code)}>Copy link</button>
                  <button type="button" className="btn" onClick={() => void account.removeRun(r.id)}>Remove</button>
                </div>
              </li>
            ))}
          </ul>
          <ConfirmButton label="Clear history" confirm="Clear it for good" onConfirm={() => void account.clearRuns()} />
        </>
      )}
    </Dialog>
  )
}
