import { useSlidingMark } from './motion';
import { toast } from './toast';

export interface SegmentOption<T> {
  value: T;
  label: string;
  tip?: string;
  /**
   * Shown but unavailable right now (the tip says why); it keeps its tooltip, unlike a disabled button. Pressing or
   * tapping it shows the tip as a message too, because a touch screen has no hover.
   */
  locked?: boolean;
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: readonly SegmentOption<T>[];
  onChange: (value: T) => void;
  grid?: boolean;
  /** Smaller buttons, for controls inside a card. */
  compact?: boolean;
  /** Keep the label for screen readers only (the control sits next to its own heading). */
  hideLabel?: boolean;
  disabled?: boolean;
  /** Tooltip for the whole control. */
  tip?: string;
}

/** One choice out of a few, as pressed buttons in a row. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  grid = false,
  compact = false,
  hideLabel = false,
  disabled = false,
  tip,
}: SegmentedProps<T>) {
  const row = useSlidingMark();
  return (
    <fieldset class={`field${hideLabel ? ' bare' : ''}`} disabled={disabled}>
      {hideLabel ? null : <legend>{label}</legend>}
      <div
        ref={row}
        class={`segmented markable${grid ? ' grid' : ''}${compact ? ' compact' : ''}`}
        role="radiogroup"
        aria-label={label}
        // One tooltip at a time: when the buttons explain themselves, the group adds none.
        title={options.some((option) => option.tip) ? undefined : tip}
      >
        <span class="slide-mark" aria-hidden="true" />
        {options.map((option) => (
          <button
            type="button"
            role="radio"
            key={option.value}
            aria-checked={option.value === value}
            aria-disabled={option.locked ? true : undefined}
            class={`seg${option.value === value ? ' on' : ''}${option.locked ? ' locked' : ''}`}
            title={option.tip}
            onClick={() => {
              if (!option.locked) onChange(option.value);
              else if (option.tip) toast(option.tip, { ms: 5200 });
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
