import type { ComponentChildren } from 'preact';
import { useSlidingMark } from './motion';
import { Icon, type IconName } from './Icon';

export interface TabItem<T extends string> {
  id: T;
  label: string;
  /** Tooltip: what the tab holds. */
  tip: string;
  icon?: IconName;
}

interface TabsProps<T extends string> {
  tabs: readonly TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  /** Accessible name of the whole strip. */
  label: string;
  /** Prefix of the ids that tie each tab to its panel (`<prefix>-tab-<id>`, `<prefix>-panel`). */
  prefix: string;
}

/** The id of the panel that belongs to the selected tab of `Tabs`. */
export const panelId = (prefix: string): string => `${prefix}-panel`;

/**
 * A strip of equal tabs with an icon above each label. Arrow keys, Home and End move
 * between the tabs; only the selected tab is in the Tab order, as the ARIA tabs pattern asks.
 */
export function Tabs<T extends string>({ tabs, value, onChange, label, prefix }: TabsProps<T>) {
  const strip = useSlidingMark();
  const move = (event: KeyboardEvent): void => {
    const index = tabs.findIndex((tab) => tab.id === value);
    const target: Record<string, number> = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    const next = target[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const tab = tabs[next];
    if (!tab) return;
    onChange(tab.id);
    if (event.currentTarget instanceof HTMLElement)
      event.currentTarget.querySelector<HTMLElement>(`#${prefix}-tab-${tab.id}`)?.focus();
  };
  return (
    <div
      ref={strip}
      class="tabs markable"
      role="tablist"
      aria-label={label}
      style={{ '--tab-count': tabs.length }}
      onKeyDown={move}
    >
      <span class="slide-mark" aria-hidden="true" />
      {tabs.map((tab) => (
        <button
          type="button"
          role="tab"
          key={tab.id}
          id={`${prefix}-tab-${tab.id}`}
          aria-selected={tab.id === value}
          aria-controls={panelId(prefix)}
          tabIndex={tab.id === value ? 0 : -1}
          class={`tab${tab.id === value ? ' on' : ''}`}
          title={tab.tip}
          onClick={() => {
            onChange(tab.id);
          }}
        >
          {tab.icon ? <Icon name={tab.icon} /> : null}
          <span>{tab.label}</span>
        </button>
      ))}
    </div>
  );
}

/** The panel of the selected tab. */
export function TabPanel({
  prefix,
  active,
  children,
}: {
  prefix: string;
  active: string;
  children: ComponentChildren;
}) {
  return (
    <div role="tabpanel" id={panelId(prefix)} aria-labelledby={`${prefix}-tab-${active}`}>
      {children}
    </div>
  );
}
