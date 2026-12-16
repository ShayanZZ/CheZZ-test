import { PACKS_SUPPORTED } from '../../engine/engine-files';
import { t } from '../../i18n';
import {
  ANALYSIS_DEPTHS,
  ENGINE_POWERS,
  MAX_ANALYSIS_LINES,
  REVIEW_EFFORTS,
  type EnginePower,
} from '../../storage/settings';
import type { SegmentOption } from '../../ui/Segmented';
import { LIGHT_DEPTH, effectiveDepth } from './power';

const EFFORT_LABEL = {
  quick: 'review.effort.quick',
  standard: 'review.effort.standard',
  deep: 'review.effort.deep',
} as const;

/** Choices for the number of engine lines (1 to the maximum). */
export const lineOptions = (): SegmentOption<string>[] =>
  Array.from({ length: MAX_ANALYSIS_LINES }, (_, i) => ({
    value: String(i + 1),
    label: String(i + 1),
  }));

/**
 * Choices for the search depth; 0 means no limit. With light analysis every depth above the cap is shown but locked,
 * because the search would stop at the cap anyway (the tip says so).
 */
export const depthOptions = (power: EnginePower = 'standard'): SegmentOption<string>[] =>
  ANALYSIS_DEPTHS.map((depth) => {
    const option =
      depth === 0
        ? { value: '0', label: '∞', tip: t('analysis.depth.none') }
        : { value: String(depth), label: String(depth) };
    const locked = power === 'light' && (depth === 0 || depth > LIGHT_DEPTH);
    return locked
      ? { ...option, locked, tip: t('analysis.depth.locked', { depth: LIGHT_DEPTH }) }
      : option;
  });

/** The depth button to show as chosen: with light analysis the chosen depth is capped, so the cap is what is on. */
export const shownDepth = (chosen: number, power: EnginePower): string =>
  String(effectiveDepth(chosen, power));

/** Choices for how thoroughly a game review searches. */
export const effortOptions = (): SegmentOption<(typeof REVIEW_EFFORTS)[number]>[] =>
  REVIEW_EFFORTS.map((value) => ({ value, label: t(EFFORT_LABEL[value]) }));

/**
 * Choices for how hard the engine works: three levels for analysis and review, each with its own tip.
 * Where the downloaded full neural network cannot be stored (the single-file version), Full is shown but locked, and
 * its tip says why.
 */
export const powerOptions = (): SegmentOption<(typeof ENGINE_POWERS)[number]>[] => {
  const packs = PACKS_SUPPORTED as boolean; // a build-time constant, widened so the check below is not flagged
  return ENGINE_POWERS.map((value) => {
    const option = {
      value,
      label: t(`analysis.power.${value}`),
      tip: t(`analysis.power.${value}.tip`, { depth: LIGHT_DEPTH }),
    };
    return value === 'full' && !packs
      ? { ...option, locked: true, tip: t('power.full.single-file') }
      : option;
  });
};
