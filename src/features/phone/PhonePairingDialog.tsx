import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Button, Modal } from "../../components/UI";
import { isBackKey } from "../../lib/keys";
import { usePhoneRemote } from "./PhoneRemoteProvider";
import "./PhoneRemote.css";
function lastUsed(at: number) {
  const date = new Date(at);
  const today = new Date();
  return date.toDateString() === today.toDateString()
    ? `today at ${date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
    : date.toLocaleDateString();
}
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
    pairAnother,
    forget,
  } = usePhoneRemote();
  const [qr, setQr] = useState("");
  const [qrError, setQrError] = useState(false);
  const pending = status?.pending;
  const phones = status?.phones ?? [];
  const visible =
    direct && enabled && (open || Boolean(pending && pending.id !== dismissed));
  useEffect(() => {
    setQr("");
    setQrError(false);
    if (!status?.pairing?.url) return;
    let active = true;
    void QRCode.toDataURL(status.pairing.url, { width: 512, margin: 2 })
      .then((value) => {
        if (active) setQr(value);
      })
      .catch(() => {
        if (active) setQrError(true);
      });
    return () => {
      active = false;
    };
  }, [status?.pairing?.url]);
  useEffect(() => {
    if (!visible) return;
    const back = (event: KeyboardEvent) => {
      if (!isBackKey(event)) return;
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
      ) : (
        <>
          {phones.length > 0 && (
            <section className="phone-list" aria-label="Remembered phones">
              <h3>Remembered phones</h3>
              <p>
                Remembered phones keep access until forgotten. This connection
                is unencrypted local HTTP.
              </p>
              <ul>
                {phones.map((phone) => (
                  <li key={phone.id} className="phone-item">
                    <span className="phone-item-name">
                      {phone.name}
                      <small>
                        {phone.connected
                          ? "Connected"
                          : `Last used ${lastUsed(phone.lastUsed)}`}
                      </small>
                    </span>
                    <Button
                      id={`phone-forget-${phone.id}`}
                      aria-label={`Forget ${phone.name}`}
                      disabled={busy}
                      onClick={() => forget(phone.id)}
                    >
                      Forget
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {status?.pairing ? (
            <div className="phone-pairing">
              <div className="phone-qr" aria-busy={!qr && !qrError}>
                {qr ? (
                  <img src={qr} alt="Scan with your phone to request pairing" />
                ) : (
                  <p role="status">
                    {qrError
                      ? "QR code unavailable. Select New pairing code to try again."
                      : "Preparing QR code…"}
                  </p>
                )}
              </div>
              <div>
                <p>
                  Scan the QR code, then compare and approve the code shown on
                  both screens.
                </p>
                <p className="phone-url">{status.pairing.url.split("#")[0]}</p>
                <p>Pairing links expire after two minutes.</p>
                <Button id="phone-renew" disabled={busy} onClick={renew}>
                  New pairing code
                </Button>
              </div>
            </div>
          ) : (
            <div className="actions phone-pair-another">
              <Button
                id="phone-pair-another"
                className="primary"
                disabled={busy}
                onClick={pairAnother}
              >
                Pair another phone
              </Button>
            </div>
          )}
        </>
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
