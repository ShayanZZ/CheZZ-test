/**
 * Width of the scrollbar the app's scroll boxes use, published once as `--sbw` on the root element.
 *
 * Dialogs reserve a scrollbar gutter on both edges (`scrollbar-gutter: stable both-edges`), so their content is centred
 * whether or not a scrollbar is showing and never shifts when one appears. The gutter is as wide as the scrollbar, so
 * the side padding is reduced by the same amount (`--pad-x`), which keeps the visible margin the same as in a box that
 * needs no scrollbar. Overlay scrollbars (phones, macOS) take no room and measure 0.
 */
export function publishScrollbarWidth(): void {
  const probe = document.createElement('div');
  probe.className = 'sb-probe';
  document.body.appendChild(probe);
  const width = Math.max(0, probe.offsetWidth - probe.clientWidth);
  probe.remove();
  document.documentElement.style.setProperty('--sbw', `${width}px`);
}
