import { pieceMarkup, PIECE_ROLES, type PieceSet } from '@chezz/pieces';

const SPRITE_ID = 'chezz-piece-sprite';

/** Installs (or replaces) the SVG symbols for a piece set. Pieces on the board refer to them as `#pc-<role>`. */
export function installPieceSprite(set: PieceSet): void {
  let sprite: Element | null = document.getElementById(SPRITE_ID);
  if (!sprite) {
    sprite = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    sprite.id = SPRITE_ID;
    sprite.setAttribute('width', '0');
    sprite.setAttribute('height', '0');
    sprite.setAttribute('aria-hidden', 'true');
    sprite.setAttribute('style', 'position:absolute');
    document.body.prepend(sprite);
  }
  sprite.innerHTML = `<defs>${PIECE_ROLES.map(
    (role) =>
      `<symbol id="pc-${role}" viewBox="0 0 100 100">${pieceMarkup(set, set.pieces[role])}</symbol>`,
  ).join('')}</defs>`;
}
