import { useSlidingMark } from '../../ui/motion';
import { PIECE_SETS } from '@chezz/pieces';
import { t, tKey } from '../../i18n';
import {
  BOARD_THEMES,
  DEFAULT_CUSTOM_BOARD,
  settings,
  updateSettings,
} from '../../storage/settings';
import { Collapse } from '../../ui/Morph';
import { PiecePreview } from '../../ui/PiecePreview';
import { Switch } from '../../ui/Switch';

/** Settings, Board: the piece set, the board colours and what the board shows. */
export function BoardSettings() {
  const themeMark = useSlidingMark();
  const setMark = useSlidingMark();
  const current = settings.value;
  return (
    <div class="settings-panel">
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
              {set.symmetric ? <small>{t('settings.symmetric')}</small> : null}
            </button>
          ))}
        </div>
      </section>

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
            {(['light', 'dark'] as const).map((side) => (
              <label class="color-field" key={side} title={t('settings.custom.tip')}>
                <span>{t(`settings.custom.${side}`)}</span>
                <input
                  type="color"
                  value={current.customBoard[side]}
                  onInput={(event) => {
                    updateSettings({
                      boardTheme: 'custom',
                      customBoard: { ...current.customBoard, [side]: event.currentTarget.value },
                    });
                  }}
                />
                <span class="hex">{current.customBoard[side]}</span>
              </label>
            ))}
            <button
              type="button"
              class="btn"
              onClick={() => {
                updateSettings({ customBoard: DEFAULT_CUSTOM_BOARD });
              }}
            >
              {t('settings.custom.reset')}
            </button>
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
    </div>
  );
}
