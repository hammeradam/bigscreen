(function (nativeX, nativeY, nativeWidth, nativeHeight, action) {
  let doc = document;
  let x = (nativeX * innerWidth) / nativeWidth;
  let y = (nativeY * innerHeight) / nativeHeight;
  let target;
  for (let depth = 0; depth < 8; depth++) {
    target = doc.elementFromPoint(x, y);
    if (!target) return "No control at cursor";
    while (
      target.shadowRoot &&
      typeof target.shadowRoot.elementFromPoint === "function"
    ) {
      const inner = target.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === target) break;
      target = inner;
    }
    if (target.tagName !== "IFRAME") break;
    let child;
    try {
      child = target.contentDocument;
    } catch (_) {}
    if (!child) return "Cross-origin frame: this control cannot be reached";
    const bounds = target.getBoundingClientRect();
    x =
      ((x - bounds.left - target.clientLeft) * child.defaultView.innerWidth) /
      Math.max(1, target.clientWidth);
    y =
      ((y - bounds.top - target.clientTop) * child.defaultView.innerHeight) /
      Math.max(1, target.clientHeight);
    doc = child;
  }
  if (action === "move") {
    const options = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: doc.defaultView,
      clientX: x,
      clientY: y,
      buttons: 0,
    };
    if (typeof doc.defaultView.PointerEvent === "function")
      target.dispatchEvent(
        new doc.defaultView.PointerEvent("pointermove", {
          ...options,
          pointerId: 1,
          pointerType: "mouse",
          isPrimary: true,
        }),
      );
    target.dispatchEvent(new doc.defaultView.MouseEvent("mousemove", options));
    return "Cursor moved";
  }
  const control = target.closest("button,a,input,[role='button']") || target;
  if (control.disabled) return "Control is disabled";
  if (control.tagName === "VIDEO") {
    if (control.paused) control.play().catch(() => {});
    else control.pause();
    return "Video play/pause requested";
  }
  const label = (
    control.getAttribute("aria-label") ||
    control.innerText ||
    control.tagName
  )
    .trim()
    .slice(0, 80);
  if (control.tagName === "INPUT" && control.type === "range") {
    const bounds = control.getBoundingClientRect();
    const min = Number(control.min || 0),
      max = Number(control.max || 100);
    const ratio = Math.max(
      0,
      Math.min(1, (x - bounds.left) / Math.max(1, bounds.width)),
    );
    const step = control.step === "any" ? 0 : Number(control.step || 1);
    let value = min + ratio * (max - min);
    if (step > 0) value = min + Math.round((value - min) / step) * step;
    const setter = Object.getOwnPropertyDescriptor(
      doc.defaultView.HTMLInputElement.prototype,
      "value",
    ).set;
    setter.call(control, String(Math.max(min, Math.min(max, value))));
    control.dispatchEvent(
      new doc.defaultView.Event("input", { bubbles: true }),
    );
    control.dispatchEvent(
      new doc.defaultView.Event("change", { bubbles: true }),
    );
  } else {
    const options = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: doc.defaultView,
      clientX: x,
      clientY: y,
      button: 0,
      detail: 1,
    };
    if (typeof doc.defaultView.PointerEvent === "function")
      control.dispatchEvent(
        new doc.defaultView.PointerEvent("pointerdown", {
          ...options,
          buttons: 1,
          pointerId: 1,
          pointerType: "mouse",
          isPrimary: true,
        }),
      );
    control.dispatchEvent(
      new doc.defaultView.MouseEvent("mousedown", { ...options, buttons: 1 }),
    );
    if (typeof doc.defaultView.PointerEvent === "function")
      control.dispatchEvent(
        new doc.defaultView.PointerEvent("pointerup", {
          ...options,
          buttons: 0,
          pointerId: 1,
          pointerType: "mouse",
          isPrimary: true,
        }),
      );
    control.dispatchEvent(
      new doc.defaultView.MouseEvent("mouseup", { ...options, buttons: 0 }),
    );
    control.dispatchEvent(
      new doc.defaultView.MouseEvent("click", { ...options, buttons: 0 }),
    );
  }
  return "Selected: " + label;
});
