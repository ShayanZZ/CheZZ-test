import type { Game } from '@chezz/core';
import { useState } from 'preact/hooks';
import { t } from '../../i18n';
import { settings } from '../../storage/settings';
import { Dialog } from '../../ui/Dialog';
import { Segmented } from '../../ui/Segmented';
import { LevelPicker } from './LevelPicker';
import { type ColorChoice, type GameSetup, type PlayMode } from './setup';
import { session, startGame } from './store';
import { TimeField } from './TimeField';

function Toggle({
  label,
  tip,
  checked,
  onChange,
}: {
  label: string;
  tip?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label class="toggle" title={tip}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => {
          onChange(event.currentTarget.checked);
        }}
      />
      <span>{label}</span>
    </label>
  );
}

/** The new-game form: opponent, side, strength and clock. Opens over the board, as in the original design. */
export function NewGameDialog({ onClose, game }: { onClose: () => void; game?: Game }) {
  const [setup, setSetup] = useState<GameSetup>(settings.value.setup);
  const patch = (change: Partial<GameSetup>): void => {
    setSetup((current) => ({ ...current, ...change }));
  };
  return (
    <Dialog
      title={game ? t('setup.title.import') : t('setup.title')}
      subtitle={game ? t('setup.subtitle.import') : t('setup.subtitle')}
      onClose={onClose}
      actions={
        <>
          <button type="submit" form="new-game" class="btn primary">
            {t('setup.start')}
          </button>
        </>
      }
    >
      <form
        id="new-game"
        onSubmit={(event) => {
          event.preventDefault();
          startGame(setup, undefined, game);
        }}
      >
        {game && session.value && !session.value.over && session.value.game.cursor.ply > 0 ? (
          <p class="note">{t('setup.replaces')}</p>
        ) : null}
        <Segmented<PlayMode>
          label={t('setup.mode')}
          value={setup.mode}
          onChange={(mode) => {
            patch({ mode });
          }}
          options={[
            { value: 'engine', label: t('setup.mode.engine'), tip: t('setup.mode.engine.tip') },
            { value: 'local', label: t('setup.mode.local'), tip: t('setup.mode.local.tip') },
          ]}
        />

        <div class={`collapse${setup.mode === 'engine' ? ' open' : ''}`}>
          <div>
            <Segmented<ColorChoice>
              label={t('setup.color')}
              value={setup.color}
              onChange={(color) => {
                patch({ color });
              }}
              options={[
                { value: 'white', label: t('setup.color.white') },
                { value: 'random', label: t('setup.color.random') },
                { value: 'black', label: t('setup.color.black') },
              ]}
            />
            <LevelPicker
              value={setup.level}
              scale={setup.scale}
              onChange={(level, scale) => {
                patch({ level, scale });
              }}
            />
          </div>
        </div>

        <div class={`collapse${setup.mode === 'local' ? ' open' : ''}`}>
          <div>
            <Toggle
              label={t('setup.faceToFace')}
              tip={t('setup.faceToFace.tip')}
              checked={setup.faceToFace}
              onChange={(faceToFace) => {
                patch({ faceToFace });
              }}
            />
          </div>
        </div>

        <TimeField
          value={setup.time}
          onChange={(time) => {
            patch({ time });
          }}
        />
      </form>
    </Dialog>
  );
}
