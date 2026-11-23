import { Component, type ReactNode } from "react";

/** Keep the saved pairing intact when rendering fails; reload rebuilds owners. */
export class PhoneRecovery extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main role="alert">
        <h1>The remote could not be displayed</h1>
        <p>Reload to reconnect. Your saved pairing will be kept.</p>
        <button onClick={() => window.location.reload()}>Reload remote</button>
      </main>
    );
  }
}
