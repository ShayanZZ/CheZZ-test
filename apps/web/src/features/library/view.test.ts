import { describe, expect, it } from 'vitest';
import { DEFAULT_QUERY } from './query';
import { readView, writeView } from './view';

function memory(initial?: string) {
  let value = initial ?? null;
  return {
    getItem: () => value,
    setItem: (_: string, next: string) => {
      value = next;
    },
  };
}

describe('library view', () => {
  it('keeps the filters and the order, not the search words', () => {
    const store = memory();
    const query = {
      ...DEFAULT_QUERY,
      text: 'sicilian',
      source: 'engine',
      sort: 'longest',
    } as const;
    writeView(query, store);
    expect(readView(store)).toEqual({ ...query, text: '' });
  });

  it('falls back to the defaults for damaged or unknown values', () => {
    expect(readView(memory('not json'))).toEqual(DEFAULT_QUERY);
    expect(readView(memory('{"source":"cloud","sort":"oldest"}'))).toEqual({
      ...DEFAULT_QUERY,
      sort: 'oldest',
    });
    expect(readView(undefined)).toEqual(DEFAULT_QUERY);
  });
});
