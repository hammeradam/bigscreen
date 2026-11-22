import { Diagnostics } from "./components/Diagnostics";
import { useState } from "react";
import {
  ArrowLeft,
  Clapperboard,
  Compass,
  Gamepad2,
  ShieldCheck,
} from "lucide-react";
import { Browse } from "./components/Browse";
import { DeviceControls } from "./components/DeviceControls";
import { Dpad } from "./components/Dpad";
import { LayoutSwitch } from "./components/LayoutSwitch";
import { NowPlayingCard } from "./components/NowPlaying";
import { Pairing } from "./components/Pairing";
import { Playback } from "./components/Playback";
import { TextEntry } from "./components/TextEntry";
import { TouchSurface } from "./components/TouchSurface";
import { formatTime } from "./core/playback";
import { useRemote } from "./useRemote";

export default function App() {
  const remote = useRemote();
  const [view, setView] = useState<"remote" | "browse" | "diagnostics">(
    "remote",
  );
  const [browseOpened, setBrowseOpened] = useState(false);
  const provider = remote.status?.mode === "provider";
  const playback = remote.status?.playback ?? null;
  const playbackStatus = playback
    ? `${playback.playing ? "Playing" : "Paused"} · ${formatTime(playback.time)} / ${formatTime(playback.duration)}${playback.muted ? " · Muted" : ""}`
    : provider
      ? "Native provider · cursor controls available"
      : "TV navigation";
  const errorMessage = (
    <p id="error" role="alert">
      {remote.error}
    </p>
  );
  return (
    <main>
      <header className="phone-header">
        <div className="phone-brand">
          <span className="phone-brand-mark" aria-hidden="true">
            <Clapperboard />
          </span>
          <div>
            <span className="eyebrow">CINESPHERE DIRECT</span>
            <h1>Cinema remote</h1>
          </div>
        </div>
        <div
          className={`connection-strip ${remote.connected ? "is-connected" : ""}`}
        >
          <p id="connection" role="status">
            {remote.connection}
          </p>
          <p
            id="link"
            className={remote.link ? `link ${remote.link.quality}` : "link"}
            hidden={!remote.link}
          >
            {remote.link
              ? remote.link.quality === "lost"
                ? "Connection lost"
                : remote.link.quality === "live"
                  ? "Live"
                  : `${remote.link.ms} ms`
              : ""}
          </p>
        </div>
      </header>
      <details className="connection-info" open={!remote.controlsVisible}>
        <summary>
          <ShieldCheck size={16} aria-hidden="true" /> Local connection{" "}
          <span>Privacy details</span>
        </summary>
        <p className="notice">
          Use only on trusted Wi-Fi. This local HTTP connection is unencrypted,
          including text and tokens you send.
        </p>
      </details>
      <section
        className="connection-recovery"
        aria-label="Connection recovery"
        hidden={
          !remote.reconnectVisible && !(!remote.connected && remote.error)
        }
      >
        {remote.reconnectVisible && <h2>Reconnect to your TV</h2>}
        {!remote.connected && errorMessage}
        <button
          id="reconnect"
          hidden={!remote.reconnectVisible}
          onClick={remote.actions.reconnect}
        >
          Reconnect
        </button>
      </section>
      <Pairing
        visible={remote.pairingVisible}
        disabled={remote.pairDisabled}
        confirmation={remote.confirmation}
        onPair={remote.actions.pair}
        onCode={remote.actions.acceptCode}
      />
      {remote.controlsVisible && (
        <div
          className="layout-switch screen-switch"
          role="group"
          aria-label="Phone view"
        >
          <button
            id="view-remote"
            aria-pressed={view === "remote"}
            onClick={() => setView("remote")}
          >
            <Gamepad2 size={19} aria-hidden="true" /> Remote
          </button>
          <button
            id="view-browse"
            aria-pressed={view === "browse"}
            onClick={() => {
              setBrowseOpened(true);
              setView("browse");
            }}
          >
            <Compass size={19} aria-hidden="true" /> Browse
          </button>
        </div>
      )}
      {remote.controlsVisible && browseOpened && (
        <div hidden={view !== "browse"}>
          <Browse
            mode={remote.status?.mode ?? "app"}
            command={remote.actions.command}
          />
        </div>
      )}
      <section
        id="controls"
        hidden={!remote.controlsVisible || view !== "remote"}
      >
        <TextEntry
          status={remote.status}
          disabled={!remote.connected}
          command={remote.actions.command}
        />
        <div className="navigation-controls">
          <div className="screen">
            <span>ON YOUR TV</span>
            <h2 id="title">{remote.status?.title || "CineSphere"}</h2>
            <p id="playback-status">{playbackStatus}</p>
          </div>
          <Playback
            playback={playback}
            seekValue={remote.seekValue}
            seekMax={remote.seekMax}
            seekTime={remote.seekTime}
            disabled={!remote.connected}
            actions={remote.actions}
          />
          <LayoutSwitch
            layout={remote.layout}
            disabled={!remote.connected}
            onChange={remote.actions.setLayout}
          />
          <Dpad
            hidden={remote.layout === "touchpad"}
            disabled={!remote.connected}
            onKey={remote.actions.key}
          />
          <TouchSurface
            provider={provider}
            layout={remote.layout}
            disabled={!remote.connected}
            actions={remote.actions}
          />
          <button
            data-key="Escape"
            className="wide"
            disabled={!remote.connected}
            onClick={() => void remote.actions.key("Escape")}
          >
            <ArrowLeft size={19} aria-hidden="true" /> Back
          </button>
        </div>
        <NowPlayingCard
          nowPlaying={remote.status?.nowPlaying ?? null}
          playback={playback}
          seekValue={remote.seekValue}
          seekMax={remote.seekMax}
          disabled={!remote.connected}
          onNext={() => void remote.actions.command({ type: "next" })}
        />
        <DeviceControls
          error={remote.error}
          device={remote.status?.device ?? null}
          disabled={!remote.connected}
          command={remote.actions.command}
        />
      </section>
      <button
        id="view-diagnostics"
        className="subtle wide"
        aria-pressed={view === "diagnostics"}
        onClick={() =>
          setView(view === "diagnostics" ? "remote" : "diagnostics")
        }
      >
        {view === "diagnostics" ? "Back to remote" : "Diagnostics"}
      </button>
      {view === "diagnostics" && (
        <Diagnostics connected={remote.connected} status={remote.status} />
      )}
      <button
        id="disconnect"
        className="subtle wide"
        hidden={!remote.connected && !remote.reconnectVisible}
        onClick={() => void remote.actions.disconnect()}
      >
        Disconnect phone
      </button>
      <p id="notice" role="status" hidden={!remote.notice}>
        {remote.notice}
      </p>
      {remote.connected && errorMessage}
    </main>
  );
}
