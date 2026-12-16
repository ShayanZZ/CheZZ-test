import { render } from 'preact';
import { App } from './app/App';
import { strongEngine } from './engine/engine-service';
import { initPwa } from './pwa/register';
import { watchScale } from './app/scale';
import { publishScrollbarWidth } from './ui/scrollbar';
import './theme/tokens.css';
import './theme/global.css';
import './theme/components.css';
import './theme/layout.css';
import './features/board/board.css';
import './features/play/play.css';
import './features/analysis/analysis.css';
import './features/editor/editor.css';
import './features/library/library.css';

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app root element');

watchScale();
publishScrollbarWidth();
render(<App />, root);
// Finds out what strong-engine files are stored (local, instant) and what the site offers (one small request).
void strongEngine.start();
initPwa();
