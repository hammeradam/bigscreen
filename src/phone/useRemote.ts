import {
  decodeDirectStatus,
  pairingRequestSchema,
  pairingStatusSchema,
} from "../platform/directSchemas";
import { phoneLog } from "./core/diagnostics";
import { useEffect, useRef, useState } from "react";
import type { DirectStatus } from "../platform/directProtocol";
import {
  createCommandQueue,
  type RequestFailure,
  type OutgoingCommand,
} from "./core/commands";
import { createGestures, type GestureAction } from "./core/gestures";
import { createPolling, type LinkState } from "./core/polling";
import { createStream } from "./core/stream";
import { formatTime, seekDisplay, type PendingSeek } from "./core/playback";
import { readChallenge, type PairingRequest } from "./core/pairing";
import {
  loadLayout,
  loadToken,
  openEventStream,
  request,
  saveLayout,
  saveToken,
  type Layout,
} from "./core/transport";

export type RemoteSnapshot = {
  status: DirectStatus | null;
  connected: boolean;
  connection: string;
  error: string;
  link: LinkState | null;
  notice: string;
  confirmation: string;
  controlsVisible: boolean;
  pairingVisible: boolean;
  reconnectVisible: boolean;
  pairDisabled: boolean;
  layout: Layout;
  seekValue: number;
  seekMax: number;
  seekTime: string;
};

export type RemoteActions = {
  pair(name: string): Promise<void>;
  acceptCode(code: string): void;
  disconnect(): Promise<void>;
  reconnect(): void;
  setLayout(value: Layout): void;
  command(value: OutgoingCommand, haptic?: boolean): Promise<boolean>;
  key(key: string, haptic?: boolean): Promise<boolean>;
  touchDown(event: { id: number; x: number; y: number }): void;
  touchMove(event: { id: number; x: number; y: number }): void;
  touchUp(event: { id: number; x: number; y: number }): void;
  touchCancel(id: number): void;
  seekInput(position: number): void;
  seekRelease(position: number): void;
};

function initialSnapshot(): RemoteSnapshot {
  return {
    status: null,
    connected: false,
    connection: "Connecting…",
    error: "",
    link: null,
    notice: "",
    confirmation: "",
    controlsVisible: false,
    pairingVisible: true,
    reconnectVisible: false,
    pairDisabled: false,
    layout: loadLayout(),
    seekValue: 0,
    seekMax: 0,
    seekTime: "0:00 / 0:00",
  };
}

function feedback() {
  if (typeof navigator.vibrate === "function") navigator.vibrate(8);
}

function createController(
  initialChallenge: string | null,
  update: (value: RemoteSnapshot) => void,
) {
  let snapshot = initialSnapshot();
  let challenge = initialChallenge;
  const commit = (patch: Partial<RemoteSnapshot>) => {
    if (patch.connected !== undefined && patch.connected !== snapshot.connected)
      phoneLog.record(
        patch.connected ? "connected" : "disconnected",
        patch.connected ? "info" : "error",
      );
    if (patch.error && patch.error !== snapshot.error)
      phoneLog.record("control-error", "error");
    snapshot = { ...snapshot, ...patch };
    update(snapshot);
  };
  let token = loadToken();
  let connected = false;
  let layout: Layout = snapshot.layout;
  let status: DirectStatus | null = null;
  let pendingSeek: PendingSeek | null = null;
  let seekDragging = false;
  let seekTimer: number | undefined;
  let pairing: PairingRequest | null = null;
  let pairTimer: number | undefined;
  let noticeTimer: number | undefined;
  let generation = 0;
  let mode: "stream" | "polling" | null = null;

  const queue = createCommandQueue({
    send: async (body) => {
      const started = performance.now();
      await request("/api/command", body, token);
      const elapsed = Math.round(performance.now() - started);
      commit({
        link: {
          quality: elapsed < 400 ? "good" : "slow",
          ms: elapsed,
        },
      });
    },
    onError: (message) => commit({ error: message }),
    onBusy: () =>
      commit({ error: "Controls are busy. Wait a moment, then try again." }),
    onDisconnect: (failure) => disconnected(failure),
  });
  const polling = createPolling({
    request: async () =>
      decodeDirectStatus(await request("/api/state", undefined, token)),
    onState: (next) => render(next),
    onFailure: (failure) => disconnected(failure),
    onLink: (link) => commit({ link }),
    isConnected: () => connected,
    isHidden: () => document.hidden,
    isActive: () => Boolean(token),
  });
  const stream = createStream({
    open: (signal) => openEventStream(token, signal),
    onState: (next) => render(next),
    onFailure: (failure) => disconnected(failure),
    onLink: (link) => commit({ link }),
    onUnavailable: () => {
      if (mode !== "stream") return;
      mode = "polling";
      polling.start();
    },
    isActive: () => Boolean(token),
    isHidden: () => document.hidden,
  });
  const gestures = createGestures({
    onAction: (action, haptic) => gestureAction(action, haptic),
  });

  function command(value: OutgoingCommand, haptic = true): Promise<boolean> {
    if (!connected || !token) return Promise.resolve(false);
    if (haptic) feedback();
    return queue.enqueue(value);
  }

  function gestureAction(action: GestureAction, haptic: boolean) {
    if (action.type === "pointer") {
      queue.pointer(action.dx, action.dy);
      return;
    }
    if (action.type === "playbackToggle") {
      const playback = status?.playback;
      if (playback)
        void command({ type: playback.playing ? "pause" : "play" }, haptic);
      return;
    }
    void command(action, haptic);
  }

  function render(next: DirectStatus) {
    if (status && status.mode !== next.mode) {
      queue.clear();
      gestures.reset();
      resetSeek();
    }
    status = next;
    connected = true;
    queue.setConnected(true);
    queue.update(next);
    const playback = next.playback;
    const patch: Partial<RemoteSnapshot> = {
      status: next,
      connected: true,
      connection: "Connected to your TV",
      error: "",
      controlsVisible: true,
      pairingVisible: false,
      reconnectVisible: false,
    };
    if (next.notice) {
      patch.notice = next.notice;
      if (noticeTimer !== undefined) clearTimeout(noticeTimer);
      noticeTimer = window.setTimeout(() => commit({ notice: "" }), 6000);
    }
    if (!seekDragging) {
      const display = seekDisplay({
        time: playback?.time ?? 0,
        duration: playback?.duration ?? 0,
        dragging: false,
        pending: pendingSeek,
        now: performance.now(),
      });
      pendingSeek = display.pending;
      patch.seekValue = display.value;
      patch.seekMax = Math.max(0, Math.floor(playback?.duration || 0));
    }
    patch.seekTime = playback
      ? `${formatTime(playback.time)} / ${formatTime(playback.duration)}`
      : "0:00 / 0:00";
    commit(patch);
  }

  function resetSeek() {
    seekDragging = false;
    pendingSeek = null;
    if (seekTimer !== undefined) {
      clearTimeout(seekTimer);
      seekTimer = undefined;
    }
  }

  function disconnected(failure: RequestFailure) {
    connected = false;
    queue.setConnected(false);
    queue.clear();
    gestures.reset();
    resetSeek();
    const auth =
      failure.status === 401 ||
      failure.status === 403 ||
      Boolean(failure.reconnect);
    if (auth) {
      saveToken("");
      token = "";
    }
    const held = Boolean(token);
    commit({
      connected: false,
      connection: "Disconnected — no actions will be replayed",
      error: failure.message,
      link: auth ? null : { quality: "lost" },
      reconnectVisible: auth ? false : held,
      controlsVisible: auth ? false : snapshot.controlsVisible,
      pairingVisible: auth ? true : !held,
      pairDisabled: auth ? true : snapshot.pairDisabled,
    });
  }

  function startRealtime() {
    if (!token) return;
    polling.stop();
    mode = "stream";
    stream.start();
  }

  function startSession(value: string) {
    clearTimeout(pairTimer);
    saveToken(value);
    token = value;
    pairing = null;
    generation++;
    connected = false;
    queue.setConnected(false);
    commit({ connected: false });
    startRealtime();
  }

  async function pollPair(epoch: number) {
    if (!pairing || epoch !== generation) return;
    try {
      const result = pairingStatusSchema.parse(
        await request(
          `/api/pair/${encodeURIComponent(pairing.requestId)}`,
          undefined,
          pairing.requestToken,
        ),
      );
      if (epoch !== generation) return;
      if (result.status === "approved" && result.token) {
        startSession(result.token);
        return;
      }
      if (result.status !== "pending") {
        pairing = null;
        commit({
          connection: "Pairing ended",
          error:
            "The request was rejected or expired. Scan a new QR code on the TV.",
          pairDisabled: true,
        });
        return;
      }
    } catch (failure) {
      if (epoch === generation)
        commit({
          error: (failure as Error).message,
          connection: "Waiting for the TV…",
        });
    }
    if (epoch === generation)
      pairTimer = window.setTimeout(() => pollPair(epoch), 1000);
  }

  function acceptCode(value: string) {
    if (!value || pairing) return;
    challenge = value;
    generation++;
    stream.stop();
    polling.stop();
    mode = null;
    connected = false;
    queue.setConnected(false);
    queue.clear();
    gestures.reset();
    resetSeek();
    saveToken("");
    token = "";
    commit({
      connected: false,
      connection: "Ready to request connection",
      error: "",
      confirmation: "",
      link: null,
      controlsVisible: false,
      pairingVisible: true,
      reconnectVisible: false,
      pairDisabled: false,
    });
  }

  async function pair(name: string) {
    if (!challenge || pairing) return;
    commit({ pairDisabled: true, error: "" });
    try {
      const result = pairingRequestSchema.parse(
        await request(
          "/api/pair",
          { code: challenge, name: name.trim().slice(0, 80) || "My phone" },
          "",
        ),
      );
      pairing = {
        requestId: result.requestId,
        requestToken: result.requestToken,
      };
      commit({
        confirmation: `Confirmation code: ${result.confirmationCode}. Approve this matching code on the TV.`,
        connection: "Waiting for TV approval",
      });
      void pollPair(++generation);
    } catch (failure) {
      commit({
        error: (failure as Error).message,
        pairDisabled: false,
      });
    }
  }

  async function disconnect() {
    const bearer = token;
    generation++;
    stream.stop();
    polling.stop();
    mode = null;
    connected = false;
    queue.setConnected(false);
    queue.clear();
    gestures.reset();
    resetSeek();
    saveToken("");
    token = "";
    commit({
      connected: false,
      controlsVisible: false,
      reconnectVisible: false,
      link: null,
      connection: "Disconnected. Scan a new QR code to pair again.",
    });
    try {
      await request("/api/disconnect", {}, bearer);
    } catch (failure) {
      commit({ error: (failure as Error).message });
    }
  }

  function reconnect() {
    if (token) startSession(token);
  }

  function setLayout(value: Layout) {
    layout = value;
    saveLayout(value);
    gestures.reset();
    commit({ layout: value });
  }

  function sendSeek(position: number) {
    if (seekTimer !== undefined) {
      clearTimeout(seekTimer);
      seekTimer = undefined;
    }
    if (!Number.isFinite(position)) return;
    pendingSeek = { position, at: performance.now() };
    void command({ type: "position", position }, false);
  }

  function seekRelease(position: number) {
    sendSeek(position);
    seekDragging = false;
  }

  function seekInput(position: number) {
    seekDragging = true;
    commit({
      seekValue: position,
      seekTime: `${formatTime(position)} / ${formatTime(snapshot.seekMax)}`,
    });
    if (seekTimer !== undefined) clearTimeout(seekTimer);
    seekTimer = window.setTimeout(() => sendSeek(position), 150);
  }

  function onVisibility() {
    if (document.hidden) {
      stream.stop();
      polling.stop();
    } else if (token && generation) {
      if (mode === "polling") polling.start();
      else {
        mode = "stream";
        stream.start();
      }
    }
  }

  function start() {
    document.addEventListener("visibilitychange", onVisibility);
    if (challenge) {
      saveToken("");
      token = "";
      commit({
        connection: "Ready to request connection",
        pairDisabled: false,
      });
    } else if (token) startSession(token);
    else
      commit({
        connection: "Scan the QR code on your TV to connect.",
        pairDisabled: true,
      });
  }

  function dispose() {
    document.removeEventListener("visibilitychange", onVisibility);
    stream.stop();
    polling.stop();
    clearTimeout(pairTimer);
    if (noticeTimer !== undefined) clearTimeout(noticeTimer);
    if (seekTimer !== undefined) clearTimeout(seekTimer);
  }

  const actions: RemoteActions = {
    pair,
    acceptCode,
    disconnect,
    reconnect,
    setLayout,
    command,
    key: (key, haptic = true) => command({ type: "key", key }, haptic),
    touchDown: (event) =>
      gestures.down({
        ...event,
        mode: status?.mode === "provider" ? "provider" : "app",
        layout,
      }),
    touchMove: (event) => gestures.move(event),
    touchUp: (event) => gestures.up(event),
    touchCancel: (id) => gestures.cancel(id),
    seekInput,
    seekRelease,
  };

  return { actions, start, dispose };
}

export function useRemote() {
  const [initialChallenge] = useState(readChallenge);
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const controller = useRef<ReturnType<typeof createController> | null>(null);
  if (!controller.current)
    controller.current = createController(initialChallenge, setSnapshot);
  useEffect(() => {
    controller.current!.start();
    return () => controller.current!.dispose();
  }, []);
  return { ...snapshot, actions: controller.current.actions };
}
