interface SwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Longer explanation, shown as a tooltip. */
  tip?: string;
  disabled?: boolean;
  /** Keep the label for screen readers only (the switch sits beside its own heading). */
  hideLabel?: boolean;
}

/** A labelled on/off switch. It is a real checkbox underneath (`role="switch"`), so keyboard and screen readers work. */
export function Switch({
  label,
  checked,
  onChange,
  tip,
  disabled = false,
  hideLabel = false,
}: SwitchProps) {
  return (
    <label class={`switch${disabled ? ' disabled' : ''}`} title={tip}>
      <span class={hideLabel ? 'visually-hidden' : 'switch-label'}>{label}</span>
      <input
        type="checkbox"
        role="switch"
        class="switch-input"
        checked={checked}
        disabled={disabled}
        onChange={(event) => {
          onChange(event.currentTarget.checked);
        }}
      />
    </label>
  );
}
