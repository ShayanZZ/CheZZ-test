import type { GameOutcome } from '@chezz/core';
import { t, tKey } from '../../i18n';
import type { PlaySession } from './session';

/** Headline and detail for a finished game, for example "You win" / "by checkmate". */
export function describeOutcome(
  session: PlaySession,
  outcome: GameOutcome,
): { title: string; detail: string } {
  const detail = tKey(`result.${outcome.termination}`);
  if (!outcome.winner) return { title: t('result.draw'), detail };
  if (session.setup.mode === 'engine') {
    return {
      title: outcome.winner === session.playerColor ? t('result.you') : t('result.engine'),
      detail,
    };
  }
  return { title: t(outcome.winner === 'white' ? 'result.white' : 'result.black'), detail };
}
