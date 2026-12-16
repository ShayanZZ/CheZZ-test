import { computed, effect, signal } from '@preact/signals';
import { Game } from '@chezz/core';
import { t } from '../../i18n';
import {
  createAnalysisEngine,
  createReviewPool,
  engineInfoOf,
  reviewEngineId,
  strongEngine,
} from '../../engine/engine-service';
import { evalCache } from '../../engine/eval-cache';
import { settings } from '../../storage/settings';
import { withTransition } from '../../ui/transition';
import { copyGame, type GameInput } from './import';
import { AnalysisSession } from './session';
import { keyOfGame } from '../library/entry';
import { library } from '../library/library';
import { keepReview, reviewQueue } from '../library/review-run';

/** The analysis board that is open, or `undefined` while it is closed. */
export const analysis = signal<AnalysisSession | undefined>(undefined);

/** Set while the warning about heat and battery is on screen: what to do once the person has chosen. */
export const heatPrompt = signal<(() => void) | undefined>(undefined);

const onPhone = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

const analysisSettings = computed(() => settings.value.analysis);

/** Opens a game (replacing any analysis already open). The engine starts with the board and stops when it closes. */
export function openAnalysis(
  game: Game,
  startAt: 'start' | 'end' = 'start',
  notice?: string,
  flipped = false,
): void {
  // On a phone the person is warned once (unless they ask not to be) that the engine heats the phone and drains the battery.
  if (onPhone() && !analysisSettings.value.heatNoticeSeen) {
    heatPrompt.value = () => {
      start(game, startAt, notice, flipped);
    };
    return;
  }
  start(game, startAt, notice, flipped);
}

function start(
  game: Game,
  startAt: 'start' | 'end',
  notice: string | undefined,
  flipped: boolean,
): void {
  const session = new AnalysisSession(game, {
    engine: () => createAnalysisEngine(analysisSettings.value.power),
    describeEngine: engineInfoOf,
    engineChanged: strongEngine.generation,
    settings: analysisSettings,
    startAt,
    flipped,
    reviewPool: () => createReviewPool(analysisSettings.value.power),
    reviewEngineId: () => reviewEngineId(analysisSettings.value.power),
    reviewCache: evalCache,
    onReviewed: (finished) => {
      keepReview(game, finished);
    },
  });
  session.notice.value = notice;
  withTransition(() => {
    analysis.peek()?.dispose();
    analysis.value = session;
  });
  // A game that was reviewed before (in the library queue or on this board) shows its marks and graph at once when
  // its evaluations are still in the cache; nothing is searched and nothing changes when they are not.
  const reviewed = library.byKey(keyOfGame(game))?.review;
  if (reviewed) void session.review.start(reviewed.effort, game.tree.root, { cachedOnly: true });
}

/** Opens what the import dialog read, telling the person when part of it was skipped. */
export function openImported(input: Extract<GameInput, { ok: true }>): void {
  const parts: string[] = [];
  if (input.gameCount > 1) parts.push(t('analysis.import.manyGames', { n: input.gameCount }));
  if (input.warnings.length > 0)
    parts.push(
      t('analysis.import.warnings', { n: input.warnings.length, first: input.warnings[0] ?? '' }),
    );
  openAnalysis(input.game, 'start', parts.join(' ') || undefined);
}

// A review on the analysis board goes first: the library's background queue waits for it. Following the signals (not
// the review's own callbacks) also lets the queue go on when the board is closed in the middle of a review.
effect(() => {
  reviewQueue.hold(analysis.value?.review.status.value === 'running');
});

/** An empty board in the standard starting position. */
export function openAnalysisBoard(): void {
  openAnalysis(Game.standard());
}

/** Analyses a copy of a game that was played here, positioned on its last move and turned the way the board was. */
export function analyseGame(source: Game, flipped = false): void {
  openAnalysis(copyGame(source), 'end', undefined, flipped);
}

export function closeAnalysis(): void {
  withTransition(() => {
    analysis.peek()?.dispose();
    analysis.value = undefined;
  });
}

// Nothing may keep working while the page is out of sight (a phone left in a pocket would stay hot): a few seconds after
// the page is hidden, or at once when it is being left, the analysis stops; it picks up again when the page is back.
const HIDDEN_GRACE_MS = 10_000;
if (typeof document !== 'undefined') {
  let timer: ReturnType<typeof setTimeout> | undefined;
  document.addEventListener('visibilitychange', () => {
    clearTimeout(timer);
    if (document.hidden)
      timer = setTimeout(() => {
        analysis.peek()?.pause();
      }, HIDDEN_GRACE_MS);
    else analysis.peek()?.resume();
  });
  window.addEventListener('pagehide', () => {
    clearTimeout(timer);
    analysis.peek()?.pause();
  });
  window.addEventListener('pageshow', () => {
    analysis.peek()?.resume();
  });
}
