import { describe, expect, it } from 'vitest';
import { describeFailure, runningLevel } from './engine-info';

describe('runningLevel', () => {
  it('keeps the chosen level when the engine for it is running', () => {
    expect(runningLevel('light', true, { network: 'compact', threads: 1 })).toEqual({
      level: 'light',
      network: 'compact',
    });
    expect(runningLevel('full', true, { network: 'full', threads: 4 })).toEqual({
      level: 'full',
      network: 'full',
    });
  });

  it('shows what is about to run before the engine has started', () => {
    expect(runningLevel('full', true)).toEqual({ level: 'full', network: 'full' });
    expect(runningLevel('full', false)).toEqual({ level: 'standard', network: 'compact' });
    expect(runningLevel('standard', true)).toEqual({ level: 'standard', network: 'compact' });
  });

  it('calls Full Standard when its neural network is not the one running', () => {
    const fallback = { network: 'compact', threads: 4, fallback: 'it did not start' } as const;
    expect(runningLevel('full', true, fallback)).toEqual({ level: 'standard', network: 'compact' });
  });
});

describe('describeFailure', () => {
  it('makes a short phrase for a sentence', () => {
    expect(describeFailure(new Error('The engine did not respond in time.'))).toBe(
      'the engine did not respond in time',
    );
    expect(describeFailure(new Error("uncaught SyntaxError: Unexpected token '<'"))).toBe(
      "syntaxError: Unexpected token '<'",
    );
  });

  it('copes with anything that is thrown', () => {
    expect(describeFailure('plain text')).toBe('plain text');
    expect(describeFailure(new Error('   '))).toBe('unknown error');
    expect(describeFailure(new Error('x'.repeat(300))).length).toBe(138);
  });
});
