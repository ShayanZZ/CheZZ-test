import { pieceSvg, type PieceSet } from '@chezz/pieces';

import { CSS_PIECE_COLORS } from '../storage/colors';

/** King, knight and pawn of a set, to choose it by sight. */
export function PiecePreview({ set, size = 36 }: { set: PieceSet; size?: number }) {
  const roles = ['king', 'knight', 'pawn'] as const;
  return (
    <span class="set-preview" aria-hidden="true">
      {roles.map((role, i) => (
        <span
          key={role}
          dangerouslySetInnerHTML={{
            __html: pieceSvg(
              set,
              set.pieces[role],
              CSS_PIECE_COLORS[i === 1 ? 'black' : 'white'],
              size,
            ),
          }}
        />
      ))}
    </span>
  );
}
