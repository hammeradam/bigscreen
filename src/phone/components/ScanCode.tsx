import { useRef, useState } from "react";
import { Camera } from "lucide-react";
import { parsePairingCode } from "../core/pairing";
import { readQrCode } from "../core/qr";

type ScanState = "idle" | "reading" | "found" | "not-found" | "error";

const messages: Record<ScanState, string> = {
  idle: "",
  reading: "Reading the code…",
  found: "Code scanned. Select Request connection, then approve on the TV.",
  "not-found":
    "No QR code found. Try again with the TV code filling more of the photo.",
  error: "Could not read that image. Try again.",
};

export function ScanCode({ onCode }: { onCode: (code: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<ScanState>("idle");

  async function scan(file: File | undefined) {
    if (!file) return;
    setState("reading");
    try {
      const payload = await readQrCode(file);
      if (!payload) {
        setState("not-found");
        return;
      }
      const code = parsePairingCode(payload);
      if (!code) {
        setState("not-found");
        return;
      }
      onCode(code);
      setState("found");
    } catch {
      setState("error");
    }
  }

  return (
    <div className="scan-code">
      <input
        ref={input}
        id="scan-code-input"
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void scan(file);
        }}
      />
      <button
        id="scan-code"
        type="button"
        className="wide"
        disabled={state === "reading"}
        onClick={() => input.current?.click()}
      >
        <Camera size={19} aria-hidden="true" />
        {state === "reading" ? "Reading code…" : "Scan TV code"}
      </button>
      <p id="scan-status" role="status" aria-live="polite" data-state={state}>
        {messages[state]}
      </p>
    </div>
  );
}
