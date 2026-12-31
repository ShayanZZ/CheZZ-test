import { useState } from 'preact/hooks';
import { t } from '../../i18n';
import { NO_TUNE, tuneBoard, type BoardTune as Tune } from '../../storage/board-tune';
import { settings, updateSettings } from '../../storage/settings';

const SLIDERS = [
  ['hue', 180, '°'],
  ['brightness', 50, '%'],
  ['contrast', 50, '%'],
] as const;

/** Sliders that move the two custom board colors together, from where they stood when the first slider was touched. */
export function BoardTune() {
  const board = settings.value.customBoard;
  const [state, setState] = useState({ base: board, tune: NO_TUNE });
  // Colors changed any other way become the new starting point.
  const shown = tuneBoard(state.base, state.tune);
  const current =
    shown.light === board.light && shown.dark === board.dark
      ? state
      : { base: board, tune: NO_TUNE };

  const move = (key: keyof Tune, value: number): void => {
    const next = { base: current.base, tune: { ...current.tune, [key]: value } };
    setState(next);
    const tuned = tuneBoard(next.base, next.tune);
    updateSettings({
      boardTheme: 'custom',
      customBoard: tuned,
      customBoards: settings.value.customBoards.map((saved) =>
        saved.light === board.light && saved.dark === board.dark ? tuned : saved,
      ),
    });
  };

  return (
    <>
      {SLIDERS.map(([key, limit, unit]) => (
        <label class="slider" key={key} title={t(`settings.tune.${key}.tip`)}>
          <span>{t(`settings.tune.${key}`)}</span>
          <input
            type="range"
            min={-limit}
            max={limit}
            step={1}
            value={current.tune[key]}
            onInput={(event) => {
              move(key, Number(event.currentTarget.value));
            }}
          />
          <output class="slider-value">
            {current.tune[key]}
            {unit}
          </output>
        </label>
      ))}
    </>
  );
}
