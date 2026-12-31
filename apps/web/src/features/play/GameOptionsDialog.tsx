import type { ClockSnapshot, TimeControl } from '@chezz/core';
import { useState } from 'preact/hooks';
import { t } from '../../i18n';
import { Dialog } from '../../ui/Dialog';
import { Segmented } from '../../ui/Segmented';
import { LevelPicker } from './LevelPicker';
import { sameControl, type PlayMode } from './setup';
import type { PlaySession } from './session';
import { resumeGame } from './store';
import { TimeField } from './TimeField';

/** Changes the engine strength, the side played or the game type while a game is running. Moves and clocks are kept. */
export function GameOptionsDialog({
  session,
  onClose,
}: {
  session: PlaySession;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<PlayMode>(session.setup.mode);
  const [color, setColor] = useState<'white' | 'black'>(session.playerColor);
  const [{ level, scale }, setStrength] = useState({
    level: session.setup.level,
    scale: session.setup.scale,
  });
  const [time, setTime] = useState<TimeControl | undefined>(session.setup.time);

  const apply = (): void => {
    const saved = session.toSaved();
    // A new time control starts both clocks afresh from the current position (the moves are kept); the running side stays running.
    const retimed = !sameControl(time, session.setup.time);
    const last = saved.clocks[saved.clocks.length - 1];
    const fresh: ClockSnapshot[] =
      retimed && time
        ? saved.moves
            .map((): ClockSnapshot => ({
              white: time.initialMs,
              black: time.initialMs,
              active: undefined,
            }))
            .concat([{ white: time.initialMs, black: time.initialMs, active: undefined }])
            .map((snapshot, ply, all) =>
              ply === all.length - 1 ? { ...snapshot, active: last?.active } : snapshot,
            )
        : [];
    resumeGame({
      ...saved,
      clocks: retimed ? fresh : saved.clocks,
      setup: { ...saved.setup, mode, color, level, scale, time },
      playerColor: color,
      flipped: mode === 'engine' ? color === 'black' : saved.flipped,
    });
    onClose();
  };

  return (
    <Dialog
      title={t('options.title')}
      subtitle={t('options.subtitle')}
      onClose={onClose}
      actions={
        <>
          <button type="button" class="btn primary" onClick={apply}>
            {t('options.apply')}
          </button>
        </>
      }
    >
      <Segmented<PlayMode>
        label={t('setup.mode')}
        value={mode}
        onChange={setMode}
        options={[
          { value: 'engine', label: t('setup.mode.engine'), tip: t('setup.mode.engine.tip') },
          { value: 'local', label: t('setup.mode.local'), tip: t('setup.mode.local.tip') },
        ]}
      />
      <div class={`collapse${mode === 'engine' ? ' open' : ''}`}>
        <div>
          <Segmented<'white' | 'black'>
            label={t('setup.color')}
            value={color}
            onChange={setColor}
            options={[
              { value: 'white', label: t('setup.color.white') },
              { value: 'black', label: t('setup.color.black') },
            ]}
          />
          <LevelPicker
            value={level}
            scale={scale}
            onChange={(nextLevel, nextScale) => {
              setStrength({ level: nextLevel, scale: nextScale });
            }}
          />
        </div>
      </div>
      <TimeField value={time} onChange={setTime} />
    </Dialog>
  );
}
