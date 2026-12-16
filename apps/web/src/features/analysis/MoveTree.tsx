import type { TreeNode } from '@chezz/core';
import type { ComponentChild } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { t } from '../../i18n';
import { scrollWithin } from '../../ui/scroll';
import { squaresOfUci } from '../board/geometry';
import { hideMovePreview, showMovePreview } from './MovePreview';
import { CLASS_GLYPH, CLASS_LABEL, isMarked } from './review-classes';
import type { AnalysisSession } from './session';

/**
 * The game as a tree. The main line is laid out in two columns, White and Black, like the move list while playing;
 * every alternative opens its own indented block right after the move it replaces and runs inline. Clicking a
 * move puts the board on it.
 */
export function MoveTree({ session }: { session: AnalysisSession }) {
  session.track();
  const current = session.snapshot.value.node;
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollWithin(host.current, host.current?.querySelector('.current'));
  }, [current.id]);

  const { game } = session;
  const button = (node: TreeNode): ComponentChild => {
    const rating = session.review.moveFor(node)?.classification;
    return (
      <button
        type="button"
        key={node.id}
        class={`move${node.id === current.id ? ' current' : ''}`}
        aria-current={node.id === current.id ? 'true' : undefined}
        onPointerEnter={(event) => {
          if (event.pointerType !== 'mouse') return;
          const white = game.moverOf(node) === 'white';
          const number = Math.ceil(node.ply / 2);
          showMovePreview(
            {
              position: game.position(node),
              lastMove: squaresOfUci(node.uci),
              orientation: session.flipped.value ? 'black' : 'white',
              title: `${number}${white ? '.' : '...'} ${node.san}`,
              note: rating ? t(CLASS_LABEL[rating]) : undefined,
            },
            event.currentTarget,
          );
        }}
        onPointerLeave={hideMovePreview}
        onClick={() => {
          hideMovePreview();
          session.goTo(node);
        }}
      >
        {node.san}
        {rating && isMarked(rating) ? (
          <span class={`cls cls-${rating}`}>{CLASS_GLYPH[rating]}</span>
        ) : null}
      </button>
    );
  };
  /** A move with its number, for the inline lines of a variation. */
  const item = (node: TreeNode, forceNumber: boolean): ComponentChild => {
    const white = game.moverOf(node) === 'white';
    return (
      <span class="move-item" key={node.id}>
        {white || forceNumber ? (
          <span class="move-number">
            {game.moveNumberOf(node)}
            {white ? '.' : '…'}
          </span>
        ) : null}
        {button(node)}
      </span>
    );
  };

  /** Appends the moves after `parent`; its first child continues the line and the others become blocks. */
  const lineAfter = (parent: TreeNode, forceNumber: boolean, out: ComponentChild[]): void => {
    let at = parent;
    let force = forceNumber;
    for (;;) {
      const [main, ...alternatives] = at.children;
      if (!main) return;
      out.push(item(main, force));
      for (const alternative of alternatives) out.push(variation(alternative));
      force = alternatives.length > 0;
      at = main;
    }
  };
  const variation = (alternative: TreeNode): ComponentChild => {
    const block: ComponentChild[] = [item(alternative, true)];
    lineAfter(alternative, false, block);
    return (
      <div class="variation" key={`v${alternative.id}`}>
        {block}
      </div>
    );
  };

  // Main line: one row per move number. A variation closes the row it follows, so a Black move that comes after a
  // variation of White's move starts its own row, marked "1…".
  const content: ComponentChild[] = [];
  let row: { number: number; white?: TreeNode; black?: TreeNode } | undefined;
  const flush = (): void => {
    if (!row) return;
    const { number, white, black } = row;
    row = undefined;
    content.push(
      <div class="mrow" key={`r${(white ?? black)?.id ?? number}`}>
        <span class="move-number">
          {number}
          {white ? '.' : '…'}
        </span>
        {white ? button(white) : <span />}
        {black ? button(black) : <span />}
      </div>,
    );
  };
  for (const node of game.tree.mainline()) {
    if (game.moverOf(node) === 'white') {
      flush();
      row = { number: game.moveNumberOf(node), white: node };
    } else if (row) row.black = node;
    else row = { number: game.moveNumberOf(node), black: node };
    const alternatives = node.parent?.children.filter((child) => child !== node) ?? [];
    if (alternatives.length > 0) {
      flush();
      for (const alternative of alternatives) content.push(variation(alternative));
    }
  }
  flush();
  return (
    <div class="tree" ref={host} aria-label={t('analysis.moves')}>
      {content.length === 0 ? <span class="muted">{t('analysis.noMoves')}</span> : content}
    </div>
  );
}
