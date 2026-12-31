import type { MoveClass } from '@chezz/analysis';
import { classIcon } from '../board/class-icons';

/** The round colored mark of a move's rating. */
export function ClassMark({ rating }: { rating: MoveClass }) {
  return (
    <span
      class={`cls cls-${rating}`}
      aria-hidden="true"
      // Fixed drawings from our own table, never user input.
      dangerouslySetInnerHTML={{ __html: classIcon(rating) }}
    />
  );
}
