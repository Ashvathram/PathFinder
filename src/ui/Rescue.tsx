import { Component, type ReactNode } from 'react'

/** Shown in place of a blank page, most often when a new version replaced files an open tab still wanted. */
export class Rescue extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="rescue" role="alert">
        <h1>This page needs a reload</h1>
        <p>PathFinder may have been updated since you opened it. Your map is saved.</p>
        <button type="button" className="btn primary" onClick={() => location.reload()}>Reload</button>
      </div>
    )
  }
}
