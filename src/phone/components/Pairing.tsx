import { useState } from "react";

export function Pairing({
  visible,
  disabled,
  confirmation,
  onPair,
}: {
  visible: boolean;
  disabled: boolean;
  confirmation: string;
  onPair: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState("My phone");
  return (
    <section id="pairing" hidden={!visible}>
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
