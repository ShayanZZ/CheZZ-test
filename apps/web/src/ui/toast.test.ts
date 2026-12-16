import { afterEach, expect, it, vi } from 'vitest';
import { pinToast, shownToast, toast, unpinToast } from './toast';

afterEach(() => vi.useRealTimers());

it('brings a pinned message back after a short one', () => {
  vi.useFakeTimers();
  pinToast('update', []);
  toast('copied');
  expect(shownToast()).toBe('copied');
  vi.runAllTimers();
  expect(shownToast()).toBe('update');
  unpinToast();
  vi.runAllTimers();
  expect(shownToast()).toBeUndefined();
});
