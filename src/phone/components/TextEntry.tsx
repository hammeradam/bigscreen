import { useEffect, useRef, useState } from "react";
import type { DirectStatus } from "../../platform/directProtocol";
import type { RemoteActions } from "../useRemote";

export function TextEntry({
  status,
  disabled,
  command,
}: {
  status: DirectStatus | null;
  disabled: boolean;
  command: RemoteActions["command"];
}) {
  const fields = status?.mode === "provider" ? [] : (status?.fields ?? []);
  const signature = JSON.stringify(fields);
  const [selected, setSelected] = useState("");
  const [text, setText] = useState("");
  const textRef = useRef(text);
  textRef.current = text;
  const lastSignature = useRef("");
  useEffect(() => {
    if (lastSignature.current === signature) return;
    lastSignature.current = signature;
    setSelected(fields[0]?.id ?? "");
    setText("");
    // fields follows the signature; re-running on every poll would clear typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
  const active = fields.find((field) => field.id === selected) ?? fields[0];
  const secret = active?.type === "password";
  const send = async () => {
    if (!active) return;
    const sent = await command({
      type: "text",
      fieldId: active.id,
      text,
    });
    if (sent && textRef.current === text) setText("");
  };
  return (
    <section id="text-controls" hidden={fields.length === 0}>
      <label htmlFor="field">Type on the TV</label>
      <select
        id="field"
        disabled={disabled}
        value={active?.id ?? ""}
        onChange={(event) => {
          setSelected(event.target.value);
          setText("");
        }}
      >
        {fields.map((field) => (
          <option key={field.id} value={field.id} data-type={field.type}>
            {field.label}
          </option>
        ))}
      </select>
      <label htmlFor="text">Text to send</label>
      <input
        id="text"
        maxLength={8192}
        type={secret ? "password" : "text"}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        value={text}
        disabled={disabled}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            void send();
          }
        }}
      />
      <button id="send-text" disabled={disabled} onClick={() => void send()}>
        Replace field text
      </button>
      <small>
        Replaces the selected field. Use OK on the TV to save or continue.
      </small>
    </section>
  );
}
