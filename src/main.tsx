import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { AppProviders } from "./app/AppProviders";
import "./styles.css";
// function scale() {
//   const root = document.getElementById("root")!;
//   const ratio = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
//   root.style.transform = `translate(-50%, -50%) scale(${ratio})`;
// }
// scale();
// window.addEventListener("resize", scale);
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
      <main className="boot">
        <h1>CineSphere needs a fresh start.</h1>
        <p>Your saved collection is still on this device.</p>
        <button onClick={() => location.reload()}>Reload app</button>
      </main>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <AppProviders>
      <App />
    </AppProviders>
  </ErrorBoundary>,
);
