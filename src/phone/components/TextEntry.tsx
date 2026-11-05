import { useEffect, useRef, useState } from "react";
import type { DirectStatus } from "../../platform/directProtocol";
import type { RemoteActions } from "../useRemote";

function editFor(
  previous: string,
  next: string,
):
  | { type: "insert"; text: string }
  | { type: "backspace"; count: number }
  | { type: "text"; text: string } {
  if (next.length > previous.length && next.startsWith(previous))
    return { type: "insert", text: next.slice(previous.length) };
  if (previous.length > next.length && previous.startsWith(next))
    return { type: "backspace", count: previous.length - next.length };
  return { type: "text", text: next };
}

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
  const version = useRef(0);
  const lastSignature = useRef("");
  useEffect(() => {
    if (lastSignature.current === signature) return;
    lastSignature.current = signature;
    setSelected(fields[0]?.id ?? "");
    setText("");
    textRef.current = "";
    version.current++;
    // fields follows the signature; re-running on every poll would clear typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
  const active = fields.find((field) => field.id === selected) ?? fields[0];
  const secret = active?.type === "password";

  const edit = async (next: string) => {
    const previous = textRef.current;
    if (!active || disabled || next === previous) return;
    textRef.current = next;
    setText(next);
    const captured = ++version.current;
    const sent = await command({
      ...editFor(previous, next),
      fieldId: active.id,
    });
    if (!sent && version.current === captured) {
      textRef.current = previous;
      setText(previous);
    }
  };

  const replace = async () => {
    if (!active) return;
    await command({ type: "text", fieldId: active.id, text });
  };

  const focusField = (fieldId: string) => {
    if (fieldId === active?.id) return;
    setSelected(fieldId);
    setText("");
    textRef.current = "";
    version.current++;
    void command({ type: "field", fieldId });
  };

  const moveField = (direction: "next" | "previous") => {
    if (!active) return;
    const index = fields.findIndex((field) => field.id === active.id);
    const target = fields[index + (direction === "next" ? 1 : -1)] ?? active;
    setSelected(target.id);
    setText("");
    textRef.current = "";
    version.current++;
    void command({ type: "field", direction });
  };

  const submit = () => {
    if (active) void command({ type: "submit" });
  };

  return (
    <section id="text-controls" hidden={fields.length === 0}>
      <label htmlFor="field">Type on the TV</label>
      <select
        id="field"
        disabled={disabled}
        value={active?.id ?? ""}
        onChange={(event) => focusField(event.target.value)}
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
        onChange={(event) => void edit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            submit();
          }
        }}
      />
      <div className="text-actions">
        <button
          id="field-previous"
          type="button"
          disabled={disabled || fields.length < 2}
          onClick={() => moveField("previous")}
        >
          Previous field
        </button>
        <button
          id="field-next"
          type="button"
          disabled={disabled || fields.length < 2}
          onClick={() => moveField("next")}
        >
          Next field
        </button>
        <button
          id="submit-text"
          type="button"
          disabled={disabled}
          onClick={submit}
        >
          Submit
        </button>
      </div>
      <button
        id="send-text"
        type="button"
        disabled={disabled}
        onClick={() => void replace()}
      >
        Replace field text
      </button>
      <small>
        Typing is sent as you type. Use Previous/Next to move between fields and
        Submit for Enter. Use Replace only after a connection problem.
      </small>
    </section>
  );
}
