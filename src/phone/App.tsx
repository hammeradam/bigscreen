import { Dpad } from "./components/Dpad";
import { LayoutSwitch } from "./components/LayoutSwitch";
import { Pairing } from "./components/Pairing";
import { Playback } from "./components/Playback";
import { TextEntry } from "./components/TextEntry";
import { TouchSurface } from "./components/TouchSurface";
import { formatTime } from "./core/playback";
import { useRemote } from "./useRemote";

export default function App() {
  const remote = useRemote();
  const provider = remote.status?.mode === "provider";
  const playback = remote.status?.playback ?? null;
  const playbackStatus = playback
    ? `${playback.playing ? "Playing" : "Paused"} · ${formatTime(playback.time)} / ${formatTime(playback.duration)}${playback.muted ? " · Muted" : ""}`
    : provider
      ? "Native provider · cursor controls available"
      : "TV navigation";
  return (
    <main>
      <header>
        <span className="eyebrow">CINESPHERE DIRECT</span>
        <h1>Your cinema remote.</h1>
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
              : `${remote.link.ms} ms`
            : ""}
        </p>
      </header>
      <p className="notice">
        Use only on trusted Wi-Fi. This local HTTP connection is unencrypted,
        including text and tokens you send.
      </p>
      <Pairing
        visible={remote.pairingVisible}
        disabled={remote.pairDisabled}
        confirmation={remote.confirmation}
        onPair={remote.actions.pair}
      />
      <section id="controls" hidden={!remote.controlsVisible}>
        <div className="screen">
          <span>ON YOUR TV</span>
          <h2 id="title">{remote.status?.title || "CineSphere"}</h2>
          <p id="playback-status">{playbackStatus}</p>
        </div>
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
          Back
        </button>
        <TextEntry
          status={remote.status}
          disabled={!remote.connected}
          command={remote.actions.command}
        />
        <Playback
          playback={playback}
          seekValue={remote.seekValue}
          seekMax={remote.seekMax}
          seekTime={remote.seekTime}
          disabled={!remote.connected}
          actions={remote.actions}
        />
        <button
          id="disconnect"
          className="subtle wide"
          disabled={!remote.connected}
          onClick={() => void remote.actions.disconnect()}
        >
          Disconnect phone
        </button>
      </section>
      <button
        id="reconnect"
        hidden={!remote.reconnectVisible}
        onClick={remote.actions.reconnect}
      >
        Reconnect
      </button>
      <p id="error" role="alert">
        {remote.error}
      </p>
    </main>
  );
}
