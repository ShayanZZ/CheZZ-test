/**
 * The phone's Back button (and the browser's) closes the top layer of the interface (a menu, a dialog, the analysis
 * board) instead of leaving the page. Every layer that opens adds one history entry and every layer that closes takes
 * it away again, so the entries always match the layers that are open; on the page underneath, Back does what the
 * browser does.
 */
interface Layer {
  close: () => void;
}

const stack: Layer[] = [];
/** Layers waiting to add their entry until a `history.back()` we started has finished (it is asynchronous). */
const waiting: Layer[] = [];
/** `popstate` events still to come that we caused ourselves and must not treat as the person pressing Back. */
let ours = 0;

function add(layer: Layer): void {
  stack.push(layer);
  history.pushState({ chezzLayer: stack.length }, '');
}

/**
 * Registers an open layer. `close` runs when the person presses Back. Returns the function to call when the layer is
 * closed by the interface itself (its own close button, Escape, a choice); it removes the history entry.
 */
export function pushLayer(close: () => void): () => void {
  const layer: Layer = { close };
  if (ours > 0) waiting.push(layer);
  else add(layer);
  return () => {
    const waited = waiting.indexOf(layer);
    if (waited >= 0) {
      waiting.splice(waited, 1);
      return;
    }
    const at = stack.indexOf(layer);
    if (at < 0) return; // already closed by Back
    stack.splice(at, 1);
    // Only the top layer's entry can be taken off the end of the history.
    if (at === stack.length) {
      ours++;
      history.back();
    }
  };
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (ours > 0) {
      ours--;
      if (ours === 0) for (const layer of waiting.splice(0)) add(layer);
      return;
    }
    stack.pop()?.close();
  });
}
