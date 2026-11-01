(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const challenge = new URLSearchParams(location.hash.slice(1)).get("pair");
  // Keep the challenge out of subsequent navigation and referrers.
  history.replaceState(null, "", location.pathname);
  let token = "",
    pending = null,
    state = null,
    connected = false,
    generation = 0,
    layout = "buttons",
    navGesture = null;
  let stateTimer,
    pairTimer,
    pointerAt = 0,
    pointer = null,
    commandBusy = false,
    pointerTimer,
    pendingDx = 0,
    pendingDy = 0,
    actionEpoch = 0;
  const commands = [];
  try {
    token = sessionStorage.getItem("cinesphere-session") || "";
    layout = sessionStorage.getItem("cinesphere-layout") || "buttons";
  } catch {}
  if (layout !== "touchpad") layout = "buttons";
  function status(message) {
    $("connection").textContent = message;
  }
  function error(message) {
    $("error").textContent = message;
  }
  function saveToken(value) {
    token = value;
    try {
      if (value) sessionStorage.setItem("cinesphere-session", value);
      else sessionStorage.removeItem("cinesphere-session");
    } catch {}
  }
  async function request(path, body, bearer = token) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(path, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok) {
        let body = null;
        try {
          body = await response.json();
        } catch {}
        const reconnect = Boolean(body && body.reconnect);
        const failure = new Error(
          reconnect
            ? "This phone session is out of date. Scan a new QR code on the TV."
            : response.status === 401 || response.status === 403
              ? "Pairing ended. Scan a new QR code on the TV."
              : response.status === 409
                ? "The TV changed screens. Try again."
                : "Request failed. Check the TV connection.",
        );
        failure.status = response.status;
        failure.reconnect = reconnect;
        throw failure;
      }
      return response.status === 204 ? {} : await response.json();
    } finally {
      clearTimeout(timeout);
    }
  }
  function clearCommands() {
    actionEpoch++;
    clearTimeout(pointerTimer);
    pointerTimer = undefined;
    pointer = null;
    pendingDx = pendingDy = 0;
    for (const queued of commands.splice(0)) {
      clearTimeout(queued.timeout);
      queued.resolve(false);
    }
  }
  function clearNavGesture() {
    navGesture = null;
  }
  function applyLayout() {
    const touchpad = layout === "touchpad";
    const provider = Boolean(state && state.mode === "provider");
    $("dpad").hidden = touchpad;
    $("nav-touchpad").hidden = !touchpad || provider;
    $("layout-buttons").setAttribute("aria-pressed", String(!touchpad));
    $("layout-touchpad").setAttribute("aria-pressed", String(touchpad));
  }
  function setLayout(value) {
    layout = value === "touchpad" ? "touchpad" : "buttons";
    try {
      sessionStorage.setItem("cinesphere-layout", layout);
    } catch {}
    clearNavGesture();
    applyLayout();
  }
  function controlsEnabled(value) {
    if (!value) {
      clearCommands();
      clearNavGesture();
    }
    connected = value;
    $("controls")
      .querySelectorAll("button,input,select")
      .forEach((control) => {
        control.disabled = !value;
      });
  }
  function render(next) {
    if (state && state.mode !== next.mode) {
      clearCommands();
      clearNavGesture();
    }
    state = next;
    applyLayout();
    controlsEnabled(true);
    $("controls").hidden = false;
    $("pairing").hidden = true;
    $("reconnect").hidden = true;
    status("Connected to your TV");
    error("");
    $("title").textContent = next.title || "CineSphere";
    const fields = next.mode === "provider" ? [] : next.fields || [];
    const selected = $("field").value;
    const signature = JSON.stringify(fields);
    if ($("field").dataset.signature !== signature) {
      $("field").replaceChildren(
        ...fields.map((field) => {
          const option = document.createElement("option");
          option.value = field.id;
          option.textContent = field.label;
          option.dataset.type = field.type;
          return option;
        }),
      );
      if (fields.some((field) => field.id === selected))
        $("field").value = selected;
      $("field").dataset.signature = signature;
      $("text").value = "";
    }
    $("text-controls").hidden = fields.length === 0;
    updateTextType();
    $("pointer").hidden = next.mode !== "provider";
    $("playback").hidden = !next.playback;
    const playback = next.playback;
    const format = (seconds) =>
      `${Math.floor((seconds || 0) / 60)}:${String(Math.floor((seconds || 0) % 60)).padStart(2, "0")}`;
    $("playback-status").textContent = playback
      ? `${playback.playing ? "Playing" : "Paused"} · ${format(playback.time)} / ${format(playback.duration)}${playback.muted ? " · Muted" : ""}`
      : next.mode === "provider"
        ? "Native provider · cursor controls available"
        : "TV navigation";
  }
  function updateTextType() {
    const secret = $("field").selectedOptions[0]?.dataset.type === "password";
    $("text").type = secret ? "password" : "text";
  }
  function disconnected(failure) {
    controlsEnabled(false);
    error(failure.message);
    status("Disconnected — no actions will be replayed");
    $("reconnect").hidden = !token;
    if (
      failure.status === 401 ||
      failure.status === 403 ||
      failure.reconnect
    ) {
      saveToken("");
      $("reconnect").hidden = true;
      $("controls").hidden = true;
      $("pairing").hidden = false;
      $("pair").disabled = true;
    }
  }
  async function pollState(epoch) {
    if (epoch !== generation || !token) return;
    try {
      const next = await request("/api/state");
      if (epoch === generation) render(next);
    } catch (failure) {
      if (epoch === generation) disconnected(failure);
    }
    if (epoch === generation && token)
      stateTimer = setTimeout(() => pollState(epoch), connected ? 800 : 2500);
  }
  function startSession(value) {
    clearTimeout(pairTimer);
    clearTimeout(stateTimer);
    saveToken(value);
    pending = null;
    const epoch = ++generation;
    void pollState(epoch);
  }
  async function pollPair(epoch) {
    if (!pending || epoch !== generation) return;
    try {
      const result = await request(
        `/api/pair/${encodeURIComponent(pending.requestId)}`,
        undefined,
        pending.requestToken,
      );
      if (epoch !== generation) return;
      if (result.status === "approved" && result.token) {
        startSession(result.token);
        return;
      }
      if (result.status !== "pending") {
        pending = null;
        status("Pairing ended");
        error(
          "The request was rejected or expired. Scan a new QR code on the TV.",
        );
        $("pair").disabled = true;
        return;
      }
    } catch (failure) {
      if (epoch === generation) {
        error(failure.message);
        status("Waiting for the TV…");
      }
    }
    if (epoch === generation)
      pairTimer = setTimeout(() => pollPair(epoch), 1000);
  }
  $("pair").addEventListener("click", async () => {
    if (!challenge || pending) return;
    $("pair").disabled = true;
    error("");
    try {
      const result = await request(
        "/api/pair",
        {
          code: challenge,
          name: $("phone-name").value.trim().slice(0, 80) || "My phone",
        },
        "",
      );
      pending = result;
      $("confirmation").textContent =
        `Confirmation code: ${result.confirmationCode}. Approve this matching code on the TV.`;
      status("Waiting for TV approval");
      void pollPair(++generation);
    } catch (failure) {
      error(failure.message);
      $("pair").disabled = false;
    }
  });
  // Movement is coalesced until the previous request completes. Discrete
  // controls wait behind the final cursor movement, never behind a retry.
  function pumpCommands() {
    if (commandBusy || !connected || !token) return;
    clearTimeout(pointerTimer);
    pointerTimer = undefined;
    let value, queued;
    if (
      state?.mode === "provider" &&
      (Math.round(pendingDx) || Math.round(pendingDy))
    ) {
      const wait = Math.max(0, 65 - (performance.now() - pointerAt));
      if (wait) {
        pointerTimer = setTimeout(pumpCommands, wait);
        return;
      }
      const dx = Math.max(-200, Math.min(200, Math.round(pendingDx)));
      const dy = Math.max(-200, Math.min(200, Math.round(pendingDy)));
      pendingDx -= dx;
      pendingDy -= dy;
      pointerAt = performance.now();
      value = { type: "pointer", dx, dy };
    } else {
      queued = commands.shift();
      if (!queued) return;
      clearTimeout(queued.timeout);
      value = queued.value;
    }
    const epoch = actionEpoch;
    commandBusy = true;
    const body = { ...value, hostRevision: state?.hostRevision ?? 0 };
    void request("/api/command", body)
      .then(() => {
        queued?.resolve(epoch === actionEpoch && connected);
      })
      .catch((failure) => {
        queued?.resolve(false);
        if (epoch !== actionEpoch) return;
        if (failure.status === 409 && !failure.reconnect) {
          // The host committed a different screen. Never replay the command.
          clearCommands();
          error(failure.message);
          void pollState(generation);
          return;
        }
        disconnected(failure);
      })
      .finally(() => {
        commandBusy = false;
        pumpCommands();
      });
  }
  function command(value) {
    if (!connected || !token) return Promise.resolve(false);
    if (commands.length >= 8) {
      error("Controls are busy. Wait a moment, then try again.");
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      const queued = { value, resolve, timeout: undefined };
      // A short wait preserves Click/Back during an in-flight movement. A
      // stalled connection cannot leave actions waiting to play later.
      queued.timeout = setTimeout(() => {
        const index = commands.indexOf(queued);
        if (index < 0) return;
        commands.splice(index, 1);
        error(
          "Control was not sent because the connection is busy. Try again.",
        );
        resolve(false);
      }, 1500);
      commands.push(queued);
      pumpCommands();
    });
  }
  document
    .querySelectorAll("[data-key]")
    .forEach((button) =>
      button.addEventListener("click", () =>
        command({ type: "key", key: button.dataset.key }),
      ),
    );
  document.querySelectorAll("[data-command]").forEach((button) =>
    button.addEventListener("click", () =>
      command({
        type: button.dataset.command,
        ...(button.dataset.delta
          ? { delta: Number(button.dataset.delta) }
          : {}),
      }),
    ),
  );
  $("layout-buttons").addEventListener("click", () => setLayout("buttons"));
  $("layout-touchpad").addEventListener("click", () => setLayout("touchpad"));
  $("send-text").addEventListener("click", async () => {
    if ($("field").value) {
      const text = $("text").value;
      const sent = await command({
        type: "text",
        fieldId: $("field").value,
        text,
      });
      if (sent && $("text").value === text) $("text").value = "";
    }
  });
  $("field").addEventListener("change", () => {
    $("text").value = "";
    updateTextType();
  });
  $("text").addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      $("send-text").click();
    }
  });
  $("click").addEventListener("click", () => {
    if (state?.mode === "provider") void command({ type: "click" });
  });
  $("touchpad").addEventListener("pointerdown", (event) => {
    if (!connected || state?.mode !== "provider") return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  });
  function accumulatePointer(event) {
    if (
      !pointer ||
      pointer.id !== event.pointerId ||
      !connected ||
      state?.mode !== "provider"
    )
      return;
    // Preserve subpixel movement across events and bound unsent movement so
    // an unresponsive host never accumulates an unbounded gesture.
    pendingDx = Math.max(
      -2000,
      Math.min(2000, pendingDx + event.clientX - pointer.x),
    );
    pendingDy = Math.max(
      -2000,
      Math.min(2000, pendingDy + event.clientY - pointer.y),
    );
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pumpCommands();
  }
  $("touchpad").addEventListener("pointermove", accumulatePointer);
  $("touchpad").addEventListener("pointerup", (event) => {
    accumulatePointer(event);
    pointer = null;
    pumpCommands();
  });
  for (const type of ["pointercancel", "lostpointercapture"])
    $("touchpad").addEventListener(type, () => {
      pointer = null;
      pumpCommands();
    });
  // App-mode touchpad: a swipe sends one arrow per step, a tap sends OK.
  const navStep = 40;
  $("swipepad").addEventListener("pointerdown", (event) => {
    if (
      !connected ||
      layout !== "touchpad" ||
      (state && state.mode === "provider")
    )
      return;
    navGesture = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      moved: 0,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  $("swipepad").addEventListener("pointermove", (event) => {
    if (!navGesture || navGesture.id !== event.pointerId || !connected) return;
    const dx = event.clientX - navGesture.x;
    const dy = event.clientY - navGesture.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < navStep) return;
    const key =
      Math.abs(dx) >= Math.abs(dy)
        ? dx > 0
          ? "ArrowRight"
          : "ArrowLeft"
        : dy > 0
          ? "ArrowDown"
          : "ArrowUp";
    navGesture.x = event.clientX;
    navGesture.y = event.clientY;
    navGesture.moved += Math.max(Math.abs(dx), Math.abs(dy));
    void command({ type: "key", key });
    event.preventDefault();
  });
  $("swipepad").addEventListener("pointerup", (event) => {
    if (!navGesture || navGesture.id !== event.pointerId) return;
    const gesture = navGesture;
    navGesture = null;
    const distance = Math.max(
      Math.abs(event.clientX - gesture.startX),
      Math.abs(event.clientY - gesture.startY),
    );
    if (connected && gesture.moved < navStep && distance < 12)
      void command({ type: "key", key: "Enter" });
    event.preventDefault();
  });
  for (const type of ["pointercancel", "lostpointercapture"])
    $("swipepad").addEventListener(type, (event) => {
      if (navGesture && navGesture.id === event.pointerId) navGesture = null;
    });
  $("disconnect").addEventListener("click", async () => {
    const bearer = token;
    ++generation;
    clearTimeout(stateTimer);
    controlsEnabled(false);
    saveToken("");
    $("controls").hidden = true;
    $("reconnect").hidden = true;
    status("Disconnected. Scan a new QR code to pair again.");
    try {
      await request("/api/disconnect", {}, bearer);
    } catch (failure) {
      error(failure.message);
    }
  });
  $("reconnect").addEventListener("click", () => {
    if (token) startSession(token);
  });
  applyLayout();
  controlsEnabled(false);
  if (challenge) {
    saveToken("");
    status("Ready to request connection");
  } else if (token) startSession(token);
  else {
    status("Scan the QR code on your TV to connect.");
    $("pair").disabled = true;
  }
})();
