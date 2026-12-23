import { useEffect, useRef, useState } from 'react'
import { HAS_SERVER } from '../account/enabled'
import type { Account } from '../account/useAccount'
import { linkTo } from '../share/code'
import { saveImage, saveVideo, videoFormat, type Picture } from '../share/export'
import { Icon } from './icons'
import { Popover } from './Popover'
import { SignIn } from './SignIn'

interface Props {
  account: Account
  getCode(): Promise<string>
  picture: Picture | null
  position: number
  say(note: string): void
}

export function ShareMenu({ account, getCode, picture, position, say }: Props) {
  const [link, setLink] = useState('')
  const [name, setName] = useState('')
  const [asking, setAsking] = useState(false)
  const [recording, setRecording] = useState<number | null>(null)

  const copy = async () => {
    const made = linkTo(await getCode())
    try {
      await navigator.clipboard.writeText(made)
      say('Link copied. Anyone who opens it gets this map and setup.')
    } catch {
      // Some browsers refuse; offer it to copy by hand.
      setLink(made)
    }
  }

  const record = async () => {
    if (!picture) return
    setRecording(0)
    try {
      await saveVideo(picture, setRecording)
      say('Video saved.')
    } catch {
      say('This browser could not record the video.')
    }
    setRecording(null)
  }

  return (
    <Popover className="menu" label={HAS_SERVER ? 'Share and save' : 'Share'} trigger={<Icon name="share" />}>
      {(close) => (
        <div className="menu-body">
          <button type="button" className="btn primary wide" onClick={() => void copy()}>Copy link</button>
          {link && <input id="share-link" className="field" readOnly value={link} aria-label="Link to this map" onFocus={(e) => e.target.select()} autoFocus />}
          {HAS_SERVER && (
            <form
              onSubmit={async (event) => {
                event.preventDefault()
                if (!account.user) return setAsking(true)
                await account.saveMap(name.trim(), await getCode())
                setName('')
                close()
              }}
            >
              <label htmlFor="map-name">Save to my maps</label>
              <div className="field-row">
                <input id="map-name" className="field" required pattern=".*\S.*" maxLength={60} placeholder="Name this map" value={name} onChange={(e) => setName(e.target.value)} />
                <button type="submit" className="btn">Save</button>
              </div>
            </form>
          )}
          {asking && !account.user && (
            <>
              <p className="quiet">Sign in to keep named maps. This one will be saved as soon as you’re back.</p>
              <SignInToSave account={account} name={name} getCode={getCode} />
            </>
          )}
          <h2>Download</h2>
          <div className="pair">
            <button type="button" className="btn" disabled={!picture} onClick={() => picture && saveImage(picture, position).catch(() => say('The image could not be made.'))}>
              Image
            </button>
            <button type="button" className="btn" disabled={!picture || recording !== null || !videoFormat()} onClick={() => void record()}>
              {recording === null ? 'Video' : `Recording ${Math.round(recording * 100)}%`}
            </button>
          </div>
          {recording !== null && <p className="quiet">Keep this tab in front until it finishes.</p>}
        </div>
      )}
    </Popover>
  )
}

function SignInToSave({ account, name, getCode }: { account: Account; name: string; getCode(): Promise<string> }) {
  const [code, setCode] = useState('')
  const make = useRef(getCode)
  // Prepared ahead, because signing in leaves the page at once.
  useEffect(() => void make.current().then(setCode), [])
  return code ? <SignIn account={account} before={() => account.saveAfterSignIn(name.trim(), code)} /> : null
}
