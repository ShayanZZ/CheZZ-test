import { needsPictures, pieceSetById } from '@chezz/pieces';
import { render } from 'preact';
import { App } from './app/App';
import { strongEngine } from './engine/engine-service';
import { initPwa } from './pwa/register';
import { watchScale } from './app/scale';
import { fetchPictures } from './features/board/pictures';
import { settings } from './storage/settings';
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
const show = (): void => {
  render(<App />, root);
};
// A board that uses picture pieces waits for them; otherwise they are fetched while the app is already on screen.
const pictures = fetchPictures();
if (needsPictures(pieceSetById(settings.value.pieceSet))) void pictures.then(show);
else show();
// Finds out what strong-engine files are stored (local, instant) and what the site offers (one small request).
void strongEngine.start();
initPwa();
