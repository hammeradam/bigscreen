import { useState } from "react";
import { ScanCode } from "./ScanCode";

export function Pairing({
  visible,
  disabled,
  confirmation,
  onPair,
  onCode,
}: {
  visible: boolean;
  disabled: boolean;
  confirmation: string;
  onPair: (name: string) => Promise<void>;
  onCode: (code: string) => void;
}) {
  const [name, setName] = useState("My phone");
  return (
    <section id="pairing" hidden={!visible}>
      <div className="eyebrow">YOUR PHONE. YOUR CINEMA.</div>
      <h2>Connect to your TV</h2>
      <p className="pairing-help">
        Name this phone, then approve the matching code on your TV.
      </p>
      <ScanCode onCode={onCode} />
      <label htmlFor="phone-name">Phone name</label>
      <input
        id="phone-name"
        maxLength={80}
        value={name}
        autoComplete="off"
        onChange={(event) => setName(event.target.value)}
      />
      <button id="pair" disabled={disabled} onClick={() => void onPair(name)}>
        Request connection
      </button>
      <p id="confirmation" aria-live="polite">
        {confirmation}
      </p>
    </section>
  );
}
