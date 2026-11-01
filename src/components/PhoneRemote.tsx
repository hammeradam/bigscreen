import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import { Smartphone } from "lucide-react";
import { Button, Modal } from "./UI";
import {
  applyRemoteCommand,
  directRequest,
  isDirectHost,
  remoteState,
  type RemoteCommand,
} from "../lib/directRemote";
import "./PhoneRemote.css";
type Status = {
  pairing: { url: string; expiresAt: string | number } | null;
  pending: { id: string; name: string; code: string } | null;
  paired: boolean;
  phoneName?: string;
  mode: string;
};
export function PhoneRemote({
  showButton = true,
  enabled = true,
  buttonContainer,
}: {
  showButton?: boolean;
  enabled?: boolean;
  buttonContainer?: HTMLElement | null;
}) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>();
  const [qr, setQr] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const direct = isDirectHost();
  const [dismissedPending, setDismissedPending] = useState<string>();
  const revision = useRef(0);
  const visible =
    direct &&
    enabled &&
    (open ||
      Boolean(status?.pending && status.pending.id !== dismissedPending));
  const pendingId = status?.pending?.id;
  const close = useCallback(() => {
    setOpen(false);
    if (pendingId) {
      const id = pendingId;
      setDismissedPending(id);
      void directRequest("/tv/reject", { id }).catch(() => {});
    }
  }, [pendingId]);
  useEffect(() => {
    if (!visible) return;
    const back = (event: KeyboardEvent) => {
      if (event.key !== "Escape" && ![10009, 461, 413].includes(event.keyCode))
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) close();
    };
    document.addEventListener("keydown", back, true);
    return () => document.removeEventListener("keydown", back, true);
  }, [visible, close]);
  useEffect(() => {
    if (!direct) return;
    const suspend = () => {
      revision.current++;
      setOpen(false);
      setStatus(undefined);
      setQr("");
      setError("");
    };
    window.addEventListener("direct-suspend", suspend);
    return () => window.removeEventListener("direct-suspend", suspend);
  }, [direct]);
  useEffect(() => {
    if (!direct) return;
    let active = true;
    let lastCommand = 0;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const currentRevision = revision.current;
      try {
        const current = await directRequest<Status>(
          "/tv/status",
          undefined,
          controller.signal,
        );
        if (!active) return;
        if (currentRevision !== revision.current) {
          timer = setTimeout(poll, 450);
          return;
        }
        setStatus(current);
        const response = await directRequest<{
          commands: RemoteCommand[];
          paired: boolean;
        }>("/tv/commands", undefined, controller.signal);
        if (!active) return;
        if (currentRevision !== revision.current) {
          timer = setTimeout(poll, 450);
          return;
        }
        for (const command of response.commands) {
          if (!Number.isSafeInteger(command.id) || command.id <= lastCommand)
            continue;
          lastCommand = command.id;
          // The native host revokes and empties its queue when the TV is hidden.
          if (!document.hidden && response.paired) applyRemoteCommand(command);
        }
        await directRequest("/tv/state", remoteState(), controller.signal);
      } catch {
        /* Poll again without replaying actions after a network failure. */
      }
      if (active) timer = setTimeout(poll, 450);
    };
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [direct]);
  useEffect(() => {
    let active = true;
    setQr("");
    if (status?.pairing?.url)
      void QRCode.toDataURL(status.pairing.url, { width: 512, margin: 2 })
        .then((value) => {
          if (active) setQr(value);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [status?.pairing?.url]);
  const action = async (path: string, body: unknown = {}) => {
    const currentRevision = revision.current;
    setBusy(true);
    setError("");
    try {
      await directRequest(path, body);
      const nextStatus = await directRequest<Status>("/tv/status");
      if (currentRevision === revision.current) setStatus(nextStatus);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Connection unavailable.");
    } finally {
      setBusy(false);
    }
  };
  if (!direct) return null;
  const button = (
    <Button
      id="phone-connect"
      onClick={() => {
        setOpen(true);
        if (!status?.paired && !status?.pairing) void action("/tv/pairing");
      }}
    >
      <Smartphone size={20} />
      {status?.paired ? "Phone connected" : "Connect phone"}
    </Button>
  );
  return (
    <>
      {enabled &&
        showButton &&
        (buttonContainer ? createPortal(button, buttonContainer) : button)}
      {visible && (
        <Modal
          label="Connect your phone"
          initial={status?.pending ? "phone-approve" : "phone-close"}
          onClose={close}
        >
          <h2>Phone remote</h2>
          <p>
            Use a phone on the same trusted Wi-Fi network. This local connection
            uses unencrypted HTTP, including text you send.
          </p>
          {status?.pending ? (
            <>
              <h3>{status.pending.name} wants to connect</h3>
              <p>Confirm that this code matches the phone:</p>
              <strong className="phone-code">{status.pending.code}</strong>
              <div className="actions">
                <Button
                  id="phone-approve"
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    action("/tv/approve", { id: status.pending!.id })
                  }
                >
                  Approve phone
                </Button>
                <Button
                  id="phone-reject"
                  disabled={busy}
                  onClick={() =>
                    action("/tv/reject", { id: status.pending!.id })
                  }
                >
                  Reject
                </Button>
              </div>
            </>
          ) : status?.paired ? (
            <>
              <p>Connected to {status.phoneName || "your phone"}.</p>
              <Button
                id="phone-disconnect"
                disabled={busy}
                onClick={() => action("/tv/disconnect")}
              >
                Disconnect phone
              </Button>
            </>
          ) : (
            <div className="phone-pairing">
              {qr && (
                <img src={qr} alt="Scan with your phone to request pairing" />
              )}
              <div>
                <p>
                  Scan the QR code, then compare and approve the code shown on
                  both screens.
                </p>
                {status?.pairing && (
                  <p className="phone-url">
                    {status.pairing.url.split("#")[0]}
                  </p>
                )}
                <p>Pairing links expire after two minutes.</p>
                <Button
                  id="phone-renew"
                  disabled={busy}
                  onClick={() => action("/tv/pairing")}
                >
                  New pairing code
                </Button>
              </div>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            <Button id="phone-close" onClick={close}>
              Close
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
