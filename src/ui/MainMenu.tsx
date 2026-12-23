import { HAS_SERVER } from '../account/enabled'
import type { Account } from '../account/useAccount'
import type { Theme } from '../render/palette'
import { ConfirmButton } from './ConfirmButton'
import { Icon } from './icons'
import { Popover } from './Popover'
import { SignIn } from './SignIn'

interface Props {
  account: Account
  theme: Theme
  onTheme(): void
  onDaily(): void
  onLibrary(): void
}

export function MainMenu({ account, theme, onTheme, onDaily, onLibrary }: Props) {
  return (
    <Popover className="menu" label="Menu" trigger={<Icon name="menu" />}>
      {(close) => {
        const pick = (action: () => void) => () => {
          close()
          action()
        }
        return (
          <div className="menu-body">
            {HAS_SERVER && (
              <button type="button" className="algo" onClick={pick(onDaily)}>
                <strong>Daily map</strong>
                <span>Draw your own route and see how close you get</span>
              </button>
            )}
            <button type="button" className="algo" onClick={pick(onLibrary)}>
              <strong>{HAS_SERVER ? 'My maps and history' : 'Run history'}</strong>
              <span>{HAS_SERVER ? 'Open anything you saved or ran' : 'Replay your last 50 runs'}</span>
            </button>
            <a className="algo" href="#/lessons">
              <strong>Lessons</strong>
              <span>Five short, hands-on explanations</span>
            </a>
            <a className="algo" href="#/benchmark">
              <strong>Benchmark</strong>
              <span>Compare the algorithms on 100 maps</span>
            </a>
            <button type="button" className="algo" onClick={onTheme}>
              <strong>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</strong>
            </button>
            {HAS_SERVER && (
              <>
                <h2>Account</h2>
                {account.user ? (
                  <>
                    <p>Signed in as <strong>{account.user.name}</strong></p>
                    <button type="button" className="btn wide" onClick={() => void account.signOut()}>Sign out</button>
                    <ConfirmButton className="btn wide" label="Delete my account" confirm="Delete everything for good" onConfirm={() => void account.deleteAccount()} />
                  </>
                ) : (
                  <>
                    <p className="quiet">Optional. Keeps your maps and history on every device, and enters you in the daily map.</p>
                    <SignIn account={account} />
                  </>
                )}
              </>
            )}
          </div>
        )
      }}
    </Popover>
  )
}
