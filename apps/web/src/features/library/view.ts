import { DEFAULT_QUERY, RESULTS, REVIEWS, SORTS, SOURCES, type LibraryQuery } from './query';

const KEY = 'chezz.library.view';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

function browserStore(): Store | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

const pick = <T extends string>(list: readonly T[], value: unknown, fallback: T): T =>
  list.find((item) => item === value) ?? fallback;

/** The filters and order last used. The search words are not kept: each visit starts with an empty box. */
export function readView(from: Store | undefined = browserStore()): LibraryQuery {
  try {
    const raw = JSON.parse(from?.getItem(KEY) ?? 'null') as Record<string, unknown> | null;
    return {
      text: '',
      source: pick(SOURCES, raw?.source, DEFAULT_QUERY.source),
      result: pick(RESULTS, raw?.result, DEFAULT_QUERY.result),
      review: pick(REVIEWS, raw?.review, DEFAULT_QUERY.review),
      sort: pick(SORTS, raw?.sort, DEFAULT_QUERY.sort),
    };
  } catch {
    return DEFAULT_QUERY;
  }
}

export function writeView(query: LibraryQuery, to: Store | undefined = browserStore()): void {
  const { source, result, review, sort } = query;
  try {
    to?.setItem(KEY, JSON.stringify({ source, result, review, sort }));
  } catch {
    // Storage is full or blocked: the choice then lasts only while the dialog is open.
  }
}
