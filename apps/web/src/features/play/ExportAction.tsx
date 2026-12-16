import type { Game, TreeNode } from '@chezz/core';
import { useState } from 'preact/hooks';
import { t } from '../../i18n';
import { Icon } from '../../ui/Icon';
import { ExportDialog } from './ExportDialog';

/** The Export button with its dialog: the game as PGN, the position as FEN, the board as a picture or a replay clip. */
export function ExportAction({ game, node }: { game: Game; node: TreeNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        class="btn stacked"
        title={t('action.export.tip')}
        onClick={() => {
          setOpen(true);
        }}
      >
        <Icon name="download" />
        <span>{t('action.export')}</span>
      </button>
      {open ? (
        <ExportDialog
          game={game}
          node={node}
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}
