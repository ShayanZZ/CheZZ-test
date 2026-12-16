import { REVIEW_PRESETS, lineFromGame, reviewLine } from '@chezz/analysis';
import type { Game } from '@chezz/core';
import { evalCache } from '../../engine/eval-cache';
import { createReviewPool, reviewEngineId } from '../../engine/engine-service';
import type { FinishedReview } from '../analysis/review';
import { ratingThresholds, settings } from '../../storage/settings';
import { library } from './library';
import { ReviewQueue, attachFinishedReview, type ReviewRunner } from './review-queue';

/** Reviews a game with the engine level chosen in Settings. */
export const reviewWithEngine: ReviewRunner = async (game, { effort, signal, onProgress }) => {
  const { power, ratings } = settings.value.analysis;
  const engine = reviewEngineId(power);
  const pool = createReviewPool(power);
  try {
    const review = await reviewLine(pool, lineFromGame(game), {
      limits: REVIEW_PRESETS[effort],
      thresholds: ratingThresholds(ratings),
      cache: { store: evalCache, engineId: engine },
      signal,
      onProgress,
    });
    return { review, engine };
  } finally {
    pool.dispose();
  }
};

/** The background queue of this page. */
export const reviewQueue = new ReviewQueue(library, reviewWithEngine);

/** Keeps a review made on the analysis board with its saved game (see `attachFinishedReview`). */
export function keepReview(game: Game, finished: FinishedReview): void {
  attachFinishedReview(library, game, finished);
}
