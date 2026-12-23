import type { Account } from '../account/useAccount'

/** Whichever ways of signing in this server offers. */
export function SignIn({ account, before }: { account: Account; before?(): void }) {
  const { me } = account
  if (me === 'loading') return <p className="quiet">Checking…</p>
  if (me === 'offline') return <p className="quiet">Accounts are unavailable right now. Everything else still works.</p>
  if (!me.signIn.github && !me.signIn.test) return <p className="quiet">Sign-in isn’t set up yet.</p>
  return (
    <div className="stack">
      {me.signIn.github && (
        <button type="button" className="btn primary wide" onClick={() => { before?.(); account.signInWithGitHub() }}>
          Sign in with GitHub
        </button>
      )}
      {me.signIn.test && (
        <button type="button" className="btn wide" onClick={() => { before?.(); void account.signInAsTest() }}>
          Use the test account
        </button>
      )}
    </div>
  )
}
