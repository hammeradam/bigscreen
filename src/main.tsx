import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { AppProviders } from "./app/AppProviders";
import { FatalRecovery } from "./app/FatalRecovery";
import { PhoneRemoteProvider } from "./features/phone/PhoneRemoteProvider";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/features-shell.css";
import "./styles/features-details.css";
import "./styles/features-search.css";
import "./styles/features-settings.css";
import "./styles/features-overlays.css";
import "./styles/features-playback.css";
import "./styles/features-refinements.css";
import "./styles/features-onboarding.css";
import "./styles/features-recovery.css";
import "./styles/features-player-states.css";
import "./styles/controls.css";
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <FatalRecovery reload={() => location.reload()} />
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <AppProviders>
      <PhoneRemoteProvider>
        <App />
      </PhoneRemoteProvider>
    </AppProviders>
  </ErrorBoundary>,
);
