import type { ComponentChildren } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { pushLayer } from '../app/nav';
import { t } from '../i18n';
import { Icon } from './Icon';
import { Morph } from './Morph';

interface DialogProps {
  title: ComponentChildren;
  /** No close button in the corner: the dialog has its own button that does it. */
  plain?: boolean;
  /** One line under the title. */
  subtitle?: string;
  onClose: () => void;
  children: ComponentChildren;
  /** Buttons shown at the bottom. */
  actions?: ComponentChildren;
  wide?: boolean;
  /** Extra class on the dialog (for a screen's own layout). */
  class?: string;
  /** Centre the content (result dialogs). */
  centered?: boolean;
  /** Content shown above the title (the result mark). */
  mark?: ComponentChildren;
}

/** Time the closing animation takes; keep equal to `--dur-exit`. */
const EXIT_MS = 160;

/** A modal dialog on the native `<dialog>` element: focus stays inside, Escape closes it, it fades in and out. */
export function Dialog({
  title,
  subtitle,
  onClose,
  children,
  actions,
  wide = false,
  class: extra,
  centered = false,
  mark,
  plain = false,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);
  const titleId = useId();
  useEffect(() => {
    const el = ref.current;
    // Where the focus was when the dialog opened (the control that opened it): it goes back there when the dialog closes.
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (el && !el.open) {
      el.showModal();
      // Start on the dialog itself, not on its first control, which would show a focus ring nobody asked for.
      if (!el.querySelector('[autofocus]')) el.focus({ preventScroll: true });
    }
    return () => {
      if (el?.open) el.close();
      if (opener?.isConnected && opener !== document.body) opener.focus({ preventScroll: true });
    };
  }, []);
  // The button bar is sticky and covers the bottom of the scroll area. Its height goes to the CSS (`scroll-padding-bottom` of
  // `.dialog-body`), so Tab and scrolling to a control keep it clear of the bar instead of leaving it underneath.
  const hasActions = Boolean(actions);
  useEffect(() => {
    const body = bodyRef.current;
    const bar = body?.querySelector<HTMLElement>('.dialog-actions');
    if (!body || !bar) return undefined;
    const measure = (): void => {
      // The bar sticks at `bottom: -20px`: its last 20 px lie below the edge of the scroll area.
      body.style.setProperty('--actions-h', `${String(bar.offsetHeight - 20)}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => {
      observer.disconnect();
    };
  }, [hasActions]);
  const requestClose = (): void => {
    if (closing) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      onClose();
      return;
    }
    setClosing(true);
    setTimeout(onClose, EXIT_MS);
  };
  // The Back button closes the dialog like its own close button does.
  const closeRef = useRef(requestClose);
  closeRef.current = requestClose;
  // A layout effect: the history entry exists as soon as the dialog can be seen.
  useLayoutEffect(
    () =>
      pushLayer(() => {
        closeRef.current();
      }),
    [],
  );
  return (
    <dialog
      ref={ref}
      class={`dialog${wide ? ' wide' : ''}${closing ? ' closing' : ''}${extra ? ` ${extra}` : ''}`}
      aria-labelledby={titleId}
      tabIndex={-1}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) requestClose();
      }}
    >
      <div ref={bodyRef} class={`dialog-body${centered ? ' result' : ''}`}>
        {mark}
        <div class="dialog-head">
          <h2 id={titleId}>{title}</h2>
          {plain ? null : (
            <button
              type="button"
              class="icon-btn small close-x"
              title={t('action.close')}
              aria-label={t('action.close')}
              onClick={requestClose}
            >
              <Icon name="close" />
            </button>
          )}
        </div>
        {/* Anything inside that changes size (tabs, options that appear) animates the dialog's height. */}
        <Morph>
          {subtitle ? <p class="dialog-sub">{subtitle}</p> : null}
          {children}
        </Morph>
        {actions ? <div class="dialog-actions">{actions}</div> : null}
      </div>
    </dialog>
  );
}

interface ConfirmProps {
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ title, body, confirmLabel, onConfirm, onCancel }: ConfirmProps) {
  return (
    <Dialog
      title={title}
      onClose={onCancel}
      actions={
        <>
          <button type="button" class="btn" onClick={onCancel}>
            {t('action.cancel')}
          </button>
          <button type="button" class="btn primary" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <p>{body}</p>
    </Dialog>
  );
}
