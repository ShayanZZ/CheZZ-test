import { useMemo, useState } from 'preact/hooks';
import { Topbar } from '../../app/Topbar';
import { LibraryAction } from '../library/LibraryAction';
import { t } from '../../i18n';
import { resumable } from '../../storage/saved-game';
import { Icon } from '../../ui/Icon';
import { transitioning } from '../../ui/transition';
import { openAnalysisBoard } from '../analysis/store';
import { Board } from '../board/Board';
import { BoardFrame } from '../board/BoardFrame';
import { EditorAction } from '../editor/EditorAction';
import { ImportAction } from './ImportAction';
import { NewGameDialog } from './NewGameDialog';
import { Plate } from './Plate';
import { createPreviewBoard } from './preview';
import { ResumeDialog } from './ResumeDialog';

/** Shown when no game is running: the board in its starting position with the new-game dialog on top. */
export function HomeScreen({ onSettings }: { onSettings: () => void }) {
  const saved = resumable.value;
  const preview = useMemo(() => createPreviewBoard(saved), [saved]);
  // An unfinished game is offered first; the new-game dialog follows when the person lets it go.
  const [choosing, setChoosing] = useState(saved === undefined);
  // While the board is gliding in from the game screen the dialogs wait: opened earlier they would sit behind it.
  const settled = !transitioning.value;
  return (
    <div class="app">
      <Topbar
        onSettings={() => {
          onSettings();
        }}
      />
      <main class="layout">
        <section class="arena">
          <Plate name={t('play.black')} active={false} />
          <BoardFrame>
            <Board session={preview} />
          </BoardFrame>
          <Plate name={t('play.white')} active={false} />
        </section>
        <aside class="panel" aria-label={t('panel.actions')}>
          <div class="card status-card" role="status">
            <div class="status-main">{t('home.status')}</div>
            <div class="status-sub">{t('home.sub')}</div>
          </div>
          <div class="card">
            <button
              type="button"
              class="btn primary"
              onClick={() => {
                setChoosing(true);
              }}
            >
              <Icon name="plus" />
              <span>{t('action.newGame')}</span>
            </button>
          </div>
          <div class="card moves-card">
            <h2 class="card-title">{t('play.moves')}</h2>
            <div class="movelist">
              <span class="moves-empty">{t('play.noMoves')}</span>
            </div>
          </div>
          <div class="btn-row foot">
            <LibraryAction />
            <ImportAction />
            <EditorAction />
            <button
              type="button"
              class="btn stacked"
              title={t('analysis.board.tip')}
              onClick={openAnalysisBoard}
            >
              <Icon name="chart" />
              <span>{t('analysis.board')}</span>
            </button>
          </div>
        </aside>
      </main>
      {settled && saved && !choosing ? (
        <ResumeDialog
          saved={saved}
          onNew={() => {
            setChoosing(true);
          }}
        />
      ) : null}
      {settled && choosing ? (
        <NewGameDialog
          onClose={() => {
            setChoosing(false);
          }}
        />
      ) : null}
    </div>
  );
}
