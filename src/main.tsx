import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { AppProviders } from "./app/AppProviders";
import { FatalRecovery } from "./app/FatalRecovery";
import { PhoneRemoteProvider } from "./features/phone/PhoneRemoteProvider";
import "./styles.css";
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
