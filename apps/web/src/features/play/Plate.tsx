import type { ComponentChildren } from 'preact';

interface PlateProps {
  name: string;
  /** Small pill after the name (the engine's strength). */
  badge?: string | undefined;
  /** A second pill: the engine level that is playing (filled when it is the full neural network), the details in its tooltip. */
  levelBadge?: { label: string; tip: string; full: boolean } | undefined;
  /** The side to move: brass edge, pulsing dot. */
  active: boolean;
  /** The engine is calculating. */
  thinking?: boolean;
  /** Pieces this side has taken, drawn small between the name and the clock. */
  captures?: ComponentChildren;
  /** The clock, when there is one. */
  children?: ComponentChildren;
}

/** A player's strip above or below the board: name, strength, thinking indicator and clock. */
export function Plate({
  name,
  badge,
  levelBadge,
  active,
  thinking = false,
  captures,
  children,
}: PlateProps) {
  return (
    <div class={`plate${active ? ' active' : ''}`}>
      <div class="plate-id">
        <span class="plate-dot" aria-hidden="true" />
        <span class="plate-name">{name}</span>
        {badge ? <span class="plate-badge">{badge}</span> : null}
        {levelBadge ? (
          <span class={`plate-badge${levelBadge.full ? ' strong' : ''}`} title={levelBadge.tip}>
            {levelBadge.label}
          </span>
        ) : null}
        <span class={`plate-think${thinking ? ' on' : ''}`} aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </div>
      {captures ? <div class="plate-caps">{captures}</div> : null}
      {children}
    </div>
  );
}
