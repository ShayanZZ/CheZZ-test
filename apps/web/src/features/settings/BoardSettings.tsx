import { BoardTune } from './BoardTune';
import { ColorsEditor } from './ColorsEditor';
import { useSlidingMark } from '../../ui/motion';
import { PIECE_SETS } from '@chezz/pieces';
import { t, tKey } from '../../i18n';
import {
  BOARD_THEMES,
  DEFAULT_CUSTOM_BOARD,
  settings,
  updateSettings,
} from '../../storage/settings';
import { ColorField } from '../../ui/ColorField';
import { Collapse } from '../../ui/Morph';
import { PiecePreview } from '../../ui/PiecePreview';
import { Switch } from '../../ui/Switch';

const same = (a: { light: string; dark: string }, b: { light: string; dark: string }): boolean =>
  a.light === b.light && a.dark === b.dark;

/** Settings, Board: everything drawn on the board itself. */
export function BoardSettings() {
  const themeMark = useSlidingMark();
  const current = settings.value;
  return (
    <div class="settings-panel colors-editor">
      <section class="settings-card" aria-labelledby="settings-board">
        <h3 class="card-title" id="settings-board">
          {t('settings.card.boardColors')}
        </h3>
        <div
          ref={themeMark}
          class="theme-list markable"
          role="radiogroup"
          aria-label={t('settings.board')}
        >
          <span class="slide-mark" aria-hidden="true" />
          {BOARD_THEMES.map((theme) => (
            <button
              type="button"
              role="radio"
              key={theme}
              aria-checked={theme === current.boardTheme}
              class={`theme-option theme-${theme}${theme === current.boardTheme ? ' on' : ''}`}
              onClick={() => {
                updateSettings({ boardTheme: theme });
              }}
            >
              <span class="theme-swatch" aria-hidden="true" />
              <span>{tKey(`settings.theme.${theme}`)}</span>
            </button>
          ))}
        </div>
        <Collapse open={current.boardTheme === 'custom'}>
          <div class="custom-colors">
            <div class="custom-saved" role="group" aria-label={t('settings.custom.saved')}>
              {current.customBoards.map((board, i) => (
                <button
                  type="button"
                  key={i}
                  class="custom-chip"
                  aria-pressed={same(board, current.customBoard)}
                  aria-label={`${t('settings.custom.saved')} ${i + 1}`}
                  style={{ '--sq-light': board.light, '--sq-dark': board.dark }}
                  onClick={() => {
                    updateSettings({ customBoard: board });
                  }}
                >
                  <span class="swatch-dot" />
                </button>
              ))}
            </div>
            {(['light', 'dark'] as const).map((side) => (
              <ColorField
                key={side}
                label={t(`settings.custom.${side}`)}
                tip={t('settings.custom.tip')}
                value={current.customBoard[side]}
                defaultValue={DEFAULT_CUSTOM_BOARD[side]}
                onChange={(hex) => {
                  updateSettings({
                    boardTheme: 'custom',
                    customBoard: { ...current.customBoard, [side]: hex },
                    customBoards: current.customBoards.map((board) =>
                      same(board, current.customBoard) ? { ...board, [side]: hex } : board,
                    ),
                  });
                }}
              />
            ))}
            <BoardTune />
            <div class="custom-actions">
              <button
                type="button"
                class="btn"
                onClick={() => {
                  updateSettings({
                    customBoard: DEFAULT_CUSTOM_BOARD,
                    customBoards: current.customBoards
                      .map((b) => (same(b, current.customBoard) ? DEFAULT_CUSTOM_BOARD : b))
                      .filter((b, i, all) => all.findIndex((o) => same(o, b)) === i),
                  });
                }}
              >
                {t('settings.custom.reset')}
              </button>
              <button
                type="button"
                class="btn"
                title={t('settings.custom.add.tip')}
                disabled={current.customBoards.some((b) => same(b, DEFAULT_CUSTOM_BOARD))}
                onClick={() => {
                  updateSettings({
                    customBoard: DEFAULT_CUSTOM_BOARD,
                    customBoards: [...current.customBoards, DEFAULT_CUSTOM_BOARD],
                  });
                }}
              >
                {t('settings.custom.add')}
              </button>
              <button
                type="button"
                class="btn"
                title={t('settings.custom.remove.tip')}
                disabled={current.customBoards.length < 2}
                onClick={() => {
                  const rest = current.customBoards.filter((b) => !same(b, current.customBoard));
                  const next = rest[rest.length - 1];
                  if (next) updateSettings({ customBoard: next, customBoards: rest });
                }}
              >
                {t('settings.custom.remove')}
              </button>
            </div>
          </div>
        </Collapse>
      </section>

      <section class="settings-card" aria-labelledby="settings-display">
        <h3 class="card-title" id="settings-display">
          {t('settings.card.display')}
        </h3>
        <div class="switch-list">
          <Switch
            label={t('settings.coordinates')}
            tip={t('settings.coordinates.tip')}
            checked={current.coordinates}
            onChange={(value) => {
              updateSettings({ coordinates: value });
            }}
          />
          <Switch
            label={t('settings.legalMoves')}
            tip={t('settings.legalMoves.tip')}
            checked={current.legalMoves}
            onChange={(value) => {
              updateSettings({ legalMoves: value });
            }}
          />
          <Switch
            label={t('settings.animations')}
            tip={t('settings.animations.tip')}
            checked={current.animations}
            onChange={(value) => {
              updateSettings({ animations: value });
            }}
          />
        </div>
      </section>
      <ColorsEditor part="board" />
    </div>
  );
}

/** Settings, Pieces: the piece set and the piece colors. */
export function PiecesSettings() {
  const setMark = useSlidingMark();
  const current = settings.value;
  return (
    <div class="settings-panel colors-editor">
      <section class="settings-card" aria-labelledby="settings-pieces">
        <h3 class="card-title" id="settings-pieces">
          {t('settings.section.pieces')}
        </h3>
        <div
          ref={setMark}
          class="set-list markable"
          role="radiogroup"
          aria-label={t('settings.pieces')}
        >
          <span class="slide-mark" aria-hidden="true" />
          {PIECE_SETS.map((set) => (
            <button
              type="button"
              role="radio"
              key={set.id}
              aria-checked={set.id === current.pieceSet}
              class={`set-option${set.id === current.pieceSet ? ' on' : ''}`}
              onClick={() => {
                updateSettings({ pieceSet: set.id });
              }}
            >
              <PiecePreview set={set} />
              <span>{set.name}</span>
            </button>
          ))}
        </div>
      </section>
      <ColorsEditor part="pieces" />
    </div>
  );
}
