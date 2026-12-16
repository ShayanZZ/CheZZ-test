import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';

export interface ToastAction {
  label: string;
  run: () => void;
}

interface ToastState {
  id: number;
  text: string;
  leaving: boolean;
  actions: ToastAction[];
}

const current = signal<ToastState | undefined>(undefined);
let counter = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let pinned: { text: string; actions: ToastAction[] } | undefined;

function show(text: string, actions: ToastAction[], ms?: number): void {
  clearTimeout(timer);
  counter += 1;
  const id = counter;
  current.value = { id, text, actions, leaving: false };
  if (ms === undefined) return;
  timer = setTimeout(() => {
    leave(id);
  }, ms);
}

// `peek` throughout: these run inside effects, which must not subscribe to the toast itself.
function leave(id: number): void {
  const state = current.peek();
  if (state?.id !== id) return;
  clearTimeout(timer);
  current.value = { ...state, leaving: true };
  timer = setTimeout(() => {
    if (current.peek()?.id !== id) return;
    current.value = undefined;
    if (pinned) show(pinned.text, pinned.actions);
  }, 260);
}

/** A short message at the bottom of the screen, with an optional action. Replaces the one being shown. */
export function toast(text: string, options: { ms?: number; action?: ToastAction } = {}): void {
  const { ms = 2600, action } = options;
  show(text, action ? [action] : [], ms);
}

/** A message that stays until dismissed. Shorter messages show over it, then it returns. */
export function pinToast(text: string, actions: ToastAction[]): void {
  if (pinned?.text === text) return;
  pinned = { text, actions };
  show(text, actions);
}

export function unpinToast(): void {
  const was = pinned;
  pinned = undefined;
  const state = current.peek();
  if (was && state?.text === was.text) leave(state.id);
}

export function ToastHost() {
  const state = current.value;
  const ref = useRef<HTMLParagraphElement>(null);
  const id = state?.id;
  useEffect(() => {
    // A modal dialog lives in the browser's top layer, where no z-index can rise above it: a toast shown while one is
    // open (a deleted game with its Undo, an import result) would be hidden behind it. A popover joins the top layer.
    const el = ref.current;
    if (el && id !== undefined && !el.matches(':popover-open')) el.showPopover();
  }, [id]);
  if (!state) return null;
  return (
    <p
      ref={ref}
      popover="manual"
      class={`toast${state.leaving ? ' leaving' : ''}`}
      role="status"
      key={state.id}
    >
      {state.text}
      {state.actions.map((action) => (
        <button key={action.label} type="button" class="link" onClick={action.run}>
          {action.label}
        </button>
      ))}
    </p>
  );
}

/** The message on screen, for tests. */
export function shownToast(): string | undefined {
  return current.peek()?.text;
}
