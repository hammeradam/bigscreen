import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Button, Modal } from "../../components/UI";
import { usePhoneRemote } from "./PhoneRemoteProvider";
import "./PhoneRemote.css";
export function PhonePairingDialog({
  open,
  dismissed,
}: {
  open: boolean;
  dismissed?: string;
}) {
  const {
    status,
    error,
    busy,
    direct,
    enabled,
    closeDialog,
    approve,
    reject,
    renew,
    disconnect,
  } = usePhoneRemote();
  const [qr, setQr] = useState("");
  const pending = status?.pending;
  const visible =
    direct && enabled && (open || Boolean(pending && pending.id !== dismissed));
  useEffect(() => {
    setQr("");
    if (!status?.pairing?.url) return;
    let active = true;
    void QRCode.toDataURL(status.pairing.url, { width: 512, margin: 2 })
      .then((value) => {
        if (active) setQr(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [status?.pairing?.url]);
  useEffect(() => {
    if (!visible) return;
    const back = (event: KeyboardEvent) => {
      if (event.key !== "Escape" && ![10009, 461, 413].includes(event.keyCode))
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) closeDialog();
    };
    document.addEventListener("keydown", back, true);
    return () => document.removeEventListener("keydown", back, true);
  }, [visible, closeDialog]);
  if (!visible) return null;
  return (
    <Modal
      label="Connect your phone"
      initial={pending ? "phone-approve" : "phone-close"}
      onClose={closeDialog}
    >
      <h2>Phone remote</h2>
      <p>
        Use a phone on the same trusted Wi-Fi network. This local connection
        uses unencrypted HTTP, including text you send.
      </p>
      {pending ? (
        <>
          <h3>{pending.name} wants to connect</h3>
          <p>Confirm that this code matches the phone:</p>
          <strong className="phone-code">{pending.code}</strong>
          <div className="actions">
            <Button
              id="phone-approve"
              className="primary"
              disabled={busy}
              onClick={approve}
            >
              Approve phone
            </Button>
            <Button id="phone-reject" disabled={busy} onClick={reject}>
              Reject
            </Button>
          </div>
        </>
      ) : status?.paired ? (
        <>
          <p>Connected to {status.phoneName || "your phone"}.</p>
          <Button id="phone-disconnect" disabled={busy} onClick={disconnect}>
            Disconnect phone
          </Button>
        </>
      ) : (
        <div className="phone-pairing">
          {qr && <img src={qr} alt="Scan with your phone to request pairing" />}
          <div>
            <p>
              Scan the QR code, then compare and approve the code shown on both
              screens.
            </p>
            {status?.pairing && (
              <p className="phone-url">{status.pairing.url.split("#")[0]}</p>
            )}
            <p>Pairing links expire after two minutes.</p>
            <Button id="phone-renew" disabled={busy} onClick={renew}>
              New pairing code
            </Button>
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <Button id="phone-close" onClick={closeDialog}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
