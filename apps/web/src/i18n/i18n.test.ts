import { describe, expect, it } from 'vitest';
import { format, t } from './index';

describe('i18n', () => {
  it('returns catalog strings', () => {
    expect(t('app.name')).toBe('CheZZ');
  });

  it('interpolates named parameters', () => {
    expect(format('Move {n} of {total}', { n: 3, total: 40 })).toBe('Move 3 of 40');
  });

  it('leaves unknown placeholders untouched', () => {
    expect(format('Hello {name}', {})).toBe('Hello {name}');
  });
});
