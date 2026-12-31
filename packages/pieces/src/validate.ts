import type { PieceSet } from './types';
import { PIECE_ROLES } from './types';

const PATH_DATA = /^[MLHVCQAZ0-9eE.,\s-]+$/;

/** Problems found in a piece set (empty when it is sound). Used by tests and by the contribution checklist. */
export function validatePieceSet(set: PieceSet): string[] {
  const problems: string[] = [];
  if (!/^[a-z][a-z0-9-]*$/.test(set.id))
    problems.push(`id "${set.id}" must be lowercase letters, digits and dashes`);
  if (set.name.trim() === '') problems.push('name is empty');
  if (set.outline <= 0 || set.outline > 6) problems.push('outline must be between 0 and 6 units');
  if (set.lineWidth <= 0 || set.lineWidth > 6)
    problems.push('lineWidth must be between 0 and 6 units');
  for (const role of PIECE_ROLES) {
    const art = set.pieces[role] as (typeof set.pieces)[typeof role] | undefined;
    if (!art) {
      problems.push(`${role}: missing`);
      continue;
    }
    if (art.body.length === 0 && !art.drawing && !art.pictures)
      problems.push(`${role}: no body paths`);
    for (const d of [
      ...art.body,
      ...(art.lines ?? []),
      ...(art.marks ?? []),
      ...(art.shades ?? []),
      ...(art.lights ?? []),
    ]) {
      if (!PATH_DATA.test(d) || !d.startsWith('M'))
        problems.push(`${role}: invalid path data "${d.slice(0, 24)}"`);
    }
  }
  return problems;
}
