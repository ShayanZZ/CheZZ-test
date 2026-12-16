import { describe, expect, it } from 'vitest';
import {
  MAX_CHUNK_BYTES,
  createEngine,
  manifestProblems,
  recommendedThreads,
  selectBuild,
} from './builds';
import type { Capabilities, EngineManifest, PackBuild } from './builds';
import { FakeTransport } from './testing/fake-transport';

const sha = 'a'.repeat(64);
const full = (id: 'full-single' | 'full-multi', threaded: boolean): PackBuild => ({
  kind: 'pack',
  id,
  threaded,
  scriptUrl: `/engine/${id}.js`,
  wasm: { bytes: 30, chunks: [{ url: `/engine/${id}.wasm.001`, bytes: 30, sha256: sha }] },
});
const manifest: EngineManifest = {
  engineVersion: '19',
  builds: [
    {
      kind: 'bundled',
      id: 'lite-single',
      threaded: false,
      scriptUrl: '/e/ls.js',
      wasmUrl: '/e/ls.wasm',
    },
    {
      kind: 'bundled',
      id: 'lite-multi',
      threaded: true,
      scriptUrl: '/e/lm.js',
      wasmUrl: '/e/lm.wasm',
    },
    full('full-single', false),
    full('full-multi', true),
    { kind: 'bundled', id: 'asm', threaded: false, scriptUrl: '/e/asm.js' },
  ],
};
const caps = (over: Partial<Capabilities> = {}): Capabilities => ({
  wasm: true,
  sharedMemory: false,
  hardwareConcurrency: 8,
  ...over,
});

describe('selectBuild', () => {
  it('uses the bundled lite single-thread build by default', () => {
    expect(selectBuild(manifest, caps())?.id).toBe('lite-single');
  });
  it('uses the multi-threaded lite build only when the page is cross-origin isolated', () => {
    expect(selectBuild(manifest, caps({ sharedMemory: true }))?.id).toBe('lite-multi');
  });
  it('uses a pack only when it is installed, preferring the full network', () => {
    expect(selectBuild(manifest, caps(), new Set(['full-single']))?.id).toBe('full-single');
    expect(
      selectBuild(manifest, caps({ sharedMemory: true }), new Set(['full-single', 'full-multi']))
        ?.id,
    ).toBe('full-multi');
    expect(selectBuild(manifest, caps({ sharedMemory: true }), new Set(['full-multi']))?.id).toBe(
      'full-multi',
    );
    expect(selectBuild(manifest, caps(), new Set(['full-multi']))?.id).toBe('lite-single'); // threaded pack, no isolation
  });
  it('can prefer the lite engine even when the full pack is installed', () => {
    expect(selectBuild(manifest, caps(), new Set(['full-single']), { preferFull: false })?.id).toBe(
      'lite-single',
    );
  });
  it('falls back to asm.js without WebAssembly, and to nothing for an empty manifest', () => {
    expect(selectBuild(manifest, caps({ wasm: false }))?.id).toBe('asm');
    expect(selectBuild({ engineVersion: '19', builds: [] }, caps())).toBeUndefined();
  });
});

describe('recommendedThreads', () => {
  it('is 1 for single-thread builds and leaves a core free for threaded ones', () => {
    const [liteSingle, liteMulti] = manifest.builds;
    expect(recommendedThreads(caps(), liteSingle!)).toBe(1);
    expect(recommendedThreads(caps({ hardwareConcurrency: 8 }), liteMulti!)).toBe(7);
    expect(recommendedThreads(caps({ hardwareConcurrency: 2 }), liteMulti!)).toBe(1);
    expect(recommendedThreads(caps({ hardwareConcurrency: 64 }), liteMulti!)).toBe(8);
  });
});

describe('manifestProblems', () => {
  it('accepts a sound manifest', () => {
    expect(manifestProblems(manifest)).toEqual([]);
  });
  it('reports size, checksum and duplicate problems', () => {
    const bad: EngineManifest = {
      engineVersion: '19',
      builds: [
        {
          ...full('full-single', false),
          wasm: {
            bytes: 10,
            chunks: [{ url: 'x', bytes: MAX_CHUNK_BYTES + 1, sha256: 'zz' }],
          },
        },
        full('full-single', false),
      ],
    };
    const problems = manifestProblems(bad).join('\n');
    expect(problems).toContain('listed twice');
    expect(problems).toContain('larger than 20 MiB');
    expect(problems).toContain('no valid SHA-256');
    expect(problems).toContain('add up to');
  });
});

describe('createEngine', () => {
  it('passes the script and the wasm URL to the transport', async () => {
    const seen: [string, string | undefined][] = [];
    const engine = await createEngine(manifest.builds[0]!, {
      createTransport: (script, wasm) => (seen.push([script, wasm]), new FakeTransport()),
    });
    await engine.ready;
    expect(seen).toEqual([['/e/ls.js', '/e/ls.wasm']]);
    engine.dispose();
  });
  it('needs a loader for pack builds', async () => {
    await expect(
      createEngine(full('full-single', false), { createTransport: () => new FakeTransport() }),
    ).rejects.toThrow('needs a loader');
  });
});
