import { pieceSvg, type PieceSet } from '@chezz/pieces';

import { watchPictures } from '../features/board/pictures';
import { CSS_PIECE_COLORS } from '../storage/colors';

/** King, knight and pawn of a set, to choose it by sight. */
export function PiecePreview({ set, size = 36 }: { set: PieceSet; size?: number }) {
  const roles = ['king', 'knight', 'pawn'] as const;
  watchPictures();
  return (
    <span class="set-preview" aria-hidden="true">
      {roles.map((role, i) => (
        <span
          key={role}
          style={
            i === 1
              ? undefined
              : {
                  '--leaf-fill': '#3d6537',
                  '--bloom-fill': '#f0a646',
                  '--light-art': '0',
                  '--dark-art': '1',
                }
          }
          dangerouslySetInnerHTML={{
            __html: pieceSvg(
              set,
              set.pieces[role],
              CSS_PIECE_COLORS[i === 1 ? 'white' : 'black'],
              size,
            ),
          }}
        />
      ))}
    </span>
  );
}
