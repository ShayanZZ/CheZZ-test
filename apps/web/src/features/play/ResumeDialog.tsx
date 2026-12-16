import { t } from '../../i18n';
import type { SavedGame } from '../../storage/saved-game';
import { Dialog } from '../../ui/Dialog';
import { controlLabel } from './setup';
import { resumeGame } from './store';

const clockText = (ms: number): string => {
  const seconds = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

/** Offered when the page opens with a game left unfinished: continue it, or go on to start another. */
export function ResumeDialog({ saved, onNew }: { saved: SavedGame; onNew: () => void }) {
  const { setup } = saved;
  const moves = Math.ceil(saved.moves.length / 2);
  const left = saved.clocks.at(-1);
  const lines = [
    setup.mode === 'engine' ? t('resume.engine', { elo: setup.level }) : t('resume.local'),
    t('resume.moves', { n: moves }),
    ...(setup.time && left
      ? [`${controlLabel(setup.time)} · ${clockText(left.white)} / ${clockText(left.black)}`]
      : []),
  ];
  return (
    <Dialog
      title={t('resume.title')}
      subtitle={t('resume.subtitle')}
      onClose={onNew}
      actions={
        <>
          <button type="button" class="btn" onClick={onNew}>
            {t('resume.new')}
          </button>
          <button
            type="button"
            class="btn primary"
            autofocus
            onClick={() => {
              resumeGame(saved);
            }}
          >
            {t('resume.continue')}
          </button>
        </>
      }
    >
      <ul class="resume-facts">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </Dialog>
  );
}
