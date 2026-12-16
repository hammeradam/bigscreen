import { Button } from "./UI";

export function Switch({
  id,
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Button
      id={id}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={description ? `${id}-description` : undefined}
      className="setting-row switch-row"
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span>
        <strong>{label}</strong>
        {description && <small id={`${id}-description`}>{description}</small>}
      </span>
      <span className={`toggle ${checked ? "on" : ""}`} aria-hidden="true" />
    </Button>
  );
}
