import { useState } from 'preact/hooks';
import { t } from '../../i18n';
import { Icon } from '../../ui/Icon';
import { openAnalysis } from '../analysis/store';
import { pendingGame } from '../play/store';
import { EditorDialog } from './EditorDialog';
import { stateFromFen, startState, type EditorState } from './model';

interface EditorActionProps {
  /** The position on the board now (the move being looked at); without it the board is the starting position. */
  fen?: string | undefined;
}

/**
 * The Board editor button with its dialog: a position set up by hand goes to the analysis board or into a new game.
 * The editor opens on the position that is on the board now, so a game in progress can be corrected or continued
 * from where it stands; "Load current" in the editor brings that position back after any changes.
 */
export function EditorAction({ fen }: EditorActionProps) {
  const [current, setCurrent] = useState<EditorState | undefined>();
  return (
    <>
      <button
        type="button"
        class="btn stacked"
        title={t('editor.open.tip')}
        onClick={() => {
          setCurrent((fen ? stateFromFen(fen) : undefined) ?? startState());
        }}
      >
        <Icon name="board" />
        <span>{t('editor.open')}</span>
      </button>
      {current ? (
        <EditorDialog
          start={{ state: current }}
          current={fen ? current : undefined}
          onClose={() => {
            setCurrent(undefined);
          }}
          onAnalyse={(game) => {
            setCurrent(undefined);
            openAnalysis(game);
          }}
          onPlay={(game) => {
            setCurrent(undefined);
            pendingGame.value = game;
          }}
        />
      ) : null}
    </>
  );
}
