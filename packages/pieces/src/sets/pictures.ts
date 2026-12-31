// The picture sets' artwork is large, so it is fetched on demand: the sets start with empty pictures that are filled in here.
import type { PieceRole, PieceSet } from '../types';
import { PIECE_ROLES } from '../types';

interface PictureArt {
  body: string[];
  pictures: [string, string];
}

const empty = (): PictureArt => ({ body: [], pictures: ['', ''] });
const perRole = (): Record<PieceRole, PictureArt> => ({
  king: empty(),
  queen: empty(),
  rook: empty(),
  bishop: empty(),
  knight: empty(),
  pawn: empty(),
});

export const regalArt = perRole();
export const heraldicArt = perRole();
export const alienArt = perRole();
export const cactusBishopArt: [string, string] = ['', ''];

/** Whether a set draws any piece from a picture that `loadPictures` has to fetch. */
export const needsPictures = (set: PieceSet): boolean =>
  Object.values(set.pieces).some((art) => art.pictures);

let loading: Promise<void> | undefined;

/** Fetches the picture artwork once; a failed fetch can be tried again. */
export function loadPictures(): Promise<void> {
  loading ??= import('./owner-art').then(
    (art) => {
      for (const role of PIECE_ROLES) {
        regalArt[role].pictures = [...art.regal[role].pictures] as [string, string];
        heraldicArt[role].pictures = [...art.heraldic[role].pictures] as [string, string];
        alienArt[role].pictures = [...art.alien[role].pictures] as [string, string];
      }
      cactusBishopArt[0] = art.cactusBishop[0];
      cactusBishopArt[1] = art.cactusBishop[1];
    },
    (error: unknown) => {
      loading = undefined;
      throw error;
    },
  );
  return loading;
}
