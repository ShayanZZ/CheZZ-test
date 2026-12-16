import { afterEach, describe, expect, it, vi } from 'vitest';
import { MIN_HEIGHT, MIN_WIDTH, fitScale, toLayout, uiScale } from './scale';

/** A root element that only records its styles. */
function fakeRoot() {
  const props = new Map<string, string>();
  const style = {
    zoom: '',
    setProperty: (name: string, value: string) => props.set(name, value),
    removeProperty: (name: string) => {
      if (name === 'zoom') style.zoom = '';
      props.delete(name);
      return '';
    },
  };
  return { root: { style } as unknown as HTMLElement, style, props };
}

function windowOf(width: number, height: number): void {
  vi.stubGlobal('window', { innerWidth: width, innerHeight: height });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fitScale', () => {
  it('leaves a window of the designed size or larger alone', () => {
    for (const [w, h] of [
      [MIN_WIDTH, MIN_HEIGHT],
      [390, 844],
      [1440, 900],
    ] as const) {
      windowOf(w, h);
      const { root, style, props } = fakeRoot();
      expect(fitScale(root)).toBe(1);
      expect(style.zoom).toBe('');
      expect(props.size).toBe(0);
      expect(uiScale()).toBe(1);
    }
  });

  it('shrinks everything by the same factor in a narrower window', () => {
    windowOf(160, 800);
    const { root, style, props } = fakeRoot();
    expect(fitScale(root)).toBe(0.5);
    expect(style.zoom).toBe('0.5');
    // The layout still sees a window of the designed width.
    expect(props.get('--app-w')).toBe(`${MIN_WIDTH}px`);
    expect(props.get('--app-h')).toBe('1600px');
  });

  it('keeps shrinking, without a lower limit, as the window gets smaller', () => {
    let last = 1;
    for (const width of [300, 200, 100, 50, 20]) {
      windowOf(width, 700);
      const { root, props } = fakeRoot();
      const k = fitScale(root);
      expect(k).toBeCloseTo(width / MIN_WIDTH, 10);
      expect(k).toBeLessThan(last);
      expect(props.get('--app-w')).toBe(`${MIN_WIDTH}px`);
      last = k;
    }
  });

  it('follows the height too, when that is the smaller side', () => {
    windowOf(1280, 160);
    const { root, props } = fakeRoot();
    expect(fitScale(root)).toBe(0.5);
    expect(props.get('--app-h')).toBe(`${MIN_HEIGHT}px`);
    expect(props.get('--app-w')).toBe('2560px');
  });

  it('turns window pixels into layout pixels and back to normal when the window grows', () => {
    windowOf(160, 800);
    const { root } = fakeRoot();
    fitScale(root);
    expect(toLayout(50)).toBe(100);
    windowOf(800, 800);
    fitScale(root);
    expect(toLayout(50)).toBe(50);
  });

  it('does nothing in a window without size', () => {
    windowOf(0, 0);
    const { root, style } = fakeRoot();
    expect(fitScale(root)).toBe(1);
    expect(style.zoom).toBe('');
  });
});
