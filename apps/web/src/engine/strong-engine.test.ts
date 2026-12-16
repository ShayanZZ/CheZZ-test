import { MemoryPackStore, type Capabilities, type EngineManifest } from '@chezz/engine';
import { describe, expect, it } from 'vitest';
import { StrongEngine, parseManifest, type StrongEngineOptions } from './strong-engine';

const MANIFEST_URL = 'https://chezz.test/engine-pack/engine-packs.json';
const bytesOf = (n: number, seed: number) =>
  Uint8Array.from({ length: n }, (_, i) => (i * 17 + seed) % 256);
const sha = async (data: Uint8Array<ArrayBuffer>) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

/** A site that offers both full flavours as small fake chunks; `version` changes the engine version. */
async function site(version = '19.0.1') {
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  const pack = async (id: 'full-single' | 'full-multi', threaded: boolean, seed: number) => {
    const chunks = [];
    for (const [n, size] of [800, 700].entries()) {
      const name = `stockfish-${id}.wasm.00${n + 1}`;
      const data = bytesOf(size, seed + n);
      files.set(`https://chezz.test/engine-pack/${name}`, data);
      chunks.push({ url: name, bytes: size, sha256: await sha(data) });
    }
    return {
      kind: 'pack' as const,
      id,
      threaded,
      scriptUrl: `${id === 'full-multi' ? 'stockfish-19' : 'stockfish-19-single'}.js`,
      wasm: { bytes: 1500, chunks },
    };
  };
  const manifest: EngineManifest = {
    engineVersion: version,
    builds: [await pack('full-single', false, 1), await pack('full-multi', true, 9)],
  };
  const text = JSON.stringify(manifest);
  const requests: string[] = [];
  let online = true;
  let hosted = true;
  const fetchFn: typeof fetch = (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    requests.push(url);
    if (!online) return Promise.reject(new TypeError('Failed to fetch'));
    if (url === MANIFEST_URL) {
      return Promise.resolve(
        hosted
          ? new Response(text, { headers: { 'Content-Type': 'application/json' } })
          : new Response('<!doctype html><title>CheZZ</title>', { status: 200 }),
      );
    }
    const data = files.get(url);
    return Promise.resolve(data ? new Response(data.slice()) : new Response('', { status: 404 }));
  };
  return {
    fetchFn,
    requests,
    files,
    go: (state: { online?: boolean; hosted?: boolean }) => {
      online = state.online ?? online;
      hosted = state.hosted ?? hosted;
    },
  };
}

const caps = (sharedMemory: boolean): Capabilities => ({
  wasm: true,
  sharedMemory,
  hardwareConcurrency: 4,
});

function make(overrides: Partial<StrongEngineOptions> & { fetch: typeof fetch }) {
  let marker: string | null = null;
  const store = new MemoryPackStore();
  const options: StrongEngineOptions = {
    supported: true,
    manifestUrl: MANIFEST_URL,
    scriptUrl: (file) => `https://chezz.test/engine/${file}`,
    store,
    capabilities: () => caps(true),
    marker: {
      get: () => marker,
      set: (version) => {
        marker = version;
      },
    },
    persist: () => Promise.resolve(true),
    loader: { delay: () => Promise.resolve() },
    ...overrides,
  };
  return { engine: new StrongEngine(options), store, marker: () => marker };
}

describe('parseManifest', () => {
  it('rejects pages that are not manifests', () => {
    expect(parseManifest('<html>')).toBeUndefined();
    expect(parseManifest({ engineVersion: '19', builds: 'x' })).toBeUndefined();
    expect(
      parseManifest({ engineVersion: '19', builds: [{ kind: 'bundled', id: 'lite' }] }),
    ).toBeUndefined();
  });

  it('rejects a manifest whose chunks do not add up', () => {
    const bad = {
      engineVersion: '19',
      builds: [
        {
          kind: 'pack',
          id: 'full-single',
          threaded: false,
          scriptUrl: 'a.js',
          wasm: { bytes: 10, chunks: [{ url: 'a', bytes: 5, sha256: 'f'.repeat(64) }] },
        },
      ],
    };
    expect(parseManifest(bad)).toBeUndefined();
  });
});

describe('StrongEngine', () => {
  it('is unavailable in the single-file build and never asks the network', async () => {
    const s = await site();
    const { engine } = make({ supported: false, fetch: s.fetchFn });
    await engine.start();
    expect(engine.state.value).toEqual({ status: 'unavailable', reason: 'single-file' });
    expect(s.requests).toEqual([]);
  });

  it('is unavailable on a host that answers every address with the app page', async () => {
    const s = await site();
    s.go({ hosted: false });
    const { engine } = make({ fetch: s.fetchFn });
    await engine.start();
    expect(engine.state.value).toEqual({ status: 'unavailable', reason: 'not-hosted' });
  });

  it('says offline when nothing is stored and the network is down', async () => {
    const s = await site();
    s.go({ online: false });
    const { engine } = make({ fetch: s.fetchFn });
    await engine.start();
    expect(engine.state.value).toEqual({ status: 'unavailable', reason: 'offline' });
  });

  it('offers the multi-thread flavour on an isolated page and the single-thread one otherwise', async () => {
    const s = await site();
    const isolated = make({ fetch: s.fetchFn });
    await isolated.engine.start();
    expect(isolated.engine.state.value).toEqual({
      status: 'not-installed',
      bytes: 1500,
      threaded: true,
    });
    const plain = make({ fetch: s.fetchFn, capabilities: () => caps(false) });
    await plain.engine.start();
    expect(plain.engine.state.value).toMatchObject({ status: 'not-installed', threaded: false });
  });

  it('downloads, verifies and installs, then reports the installed build with absolute addresses', async () => {
    const s = await site();
    const { engine, marker } = make({ fetch: s.fetchFn });
    await engine.start();
    const seen: string[] = [];
    const stop = engine.state.subscribe((state) => seen.push(state.status));
    await engine.install();
    stop();
    expect(engine.state.value).toEqual({ status: 'installed', bytes: 1500, threaded: true });
    expect(seen).toContain('downloading');
    expect(engine.installed()?.id).toBe('full-multi');
    expect(engine.installed()?.scriptUrl).toBe('https://chezz.test/engine/stockfish-19.js');
    expect(engine.installed()?.wasm.chunks[0]?.url).toBe(
      'https://chezz.test/engine-pack/stockfish-full-multi.wasm.001',
    );
    expect([...engine.installedIds()]).toEqual(['full-multi']);
    expect(engine.network).toBe('full');
    expect(marker()).toBe('19.0.1');
  });

  it('counts a change of what is installed in `generation`', async () => {
    const s = await site();
    const { engine } = make({ fetch: s.fetchFn });
    await engine.start();
    const before = engine.generation.value;
    await engine.install();
    expect(engine.generation.value).toBe(before + 1);
    await engine.remove();
    expect(engine.generation.value).toBe(before + 2);
    expect(engine.state.value.status).toBe('not-installed');
    expect(engine.installed()).toBeUndefined();
  });

  it('keeps what was downloaded when cancelled and continues from there', async () => {
    const s = await site();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let calls = 0;
    const slow: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith('.002')) {
        calls += 1;
        if (calls === 1) {
          await gate;
          if (init?.signal?.aborted) throw new DOMException('aborted', 'AbortError');
        }
      }
      return s.fetchFn(input, init);
    };
    const { engine, store } = make({ fetch: slow });
    await engine.start();
    const running = engine.install();
    // Wait until the first chunk is stored and the second one is pending.
    while (store.entries.size < 2) await new Promise((resolve) => setTimeout(resolve, 5));
    engine.cancel();
    release();
    await running;
    expect(engine.state.value).toMatchObject({ status: 'not-installed' });
    const stored = store.entries.size;
    await engine.install();
    expect(engine.state.value.status).toBe('installed');
    expect(store.entries.size).toBe(stored + 1);
    expect(s.requests.filter((url) => url.endsWith('stockfish-full-multi.wasm.001'))).toHaveLength(
      1,
    );
  });

  it('reports a failed download and offers a retry that works', async () => {
    const s = await site();
    let broken = true;
    const flaky: typeof fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (broken && url.endsWith('.002')) return Promise.resolve(new Response('', { status: 500 }));
      return s.fetchFn(input, init);
    };
    const { engine } = make({
      fetch: flaky,
      loader: { attempts: 1, delay: () => Promise.resolve() },
    });
    await engine.start();
    await engine.install();
    expect(engine.state.value).toMatchObject({ status: 'error', code: 'network' });
    broken = false;
    await engine.install();
    expect(engine.state.value.status).toBe('installed');
  });

  it('refuses a corrupted download', async () => {
    const s = await site();
    const corrupt: typeof fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith('.001') && url.includes('multi')) {
        return Promise.resolve(new Response(bytesOf(800, 99)));
      }
      return s.fetchFn(input, init);
    };
    const { engine } = make({
      fetch: corrupt,
      loader: { attempts: 1, delay: () => Promise.resolve() },
    });
    await engine.start();
    await engine.install();
    expect(engine.state.value).toMatchObject({ status: 'error', code: 'integrity' });
    expect(engine.installed()).toBeUndefined();
  });

  it('finds an installed pack from local files first and keeps it when the site is offline', async () => {
    const s = await site();
    const first = make({ fetch: s.fetchFn });
    await first.engine.start();
    await first.engine.install();

    s.go({ online: false });
    const again = make({ fetch: s.fetchFn, store: first.store });
    await again.engine.ready();
    expect(again.engine.installed()?.id).toBe('full-multi');
    await again.engine.start();
    expect(again.engine.state.value.status).toBe('installed');
  });

  it('keeps an installed pack when the site stops offering it', async () => {
    const s = await site();
    const first = make({ fetch: s.fetchFn });
    await first.engine.start();
    await first.engine.install();
    s.go({ hosted: false });
    const again = make({ fetch: s.fetchFn, store: first.store });
    await again.engine.start();
    expect(again.engine.state.value.status).toBe('installed');
  });

  it('deletes files of an older engine version and offers the new download', async () => {
    const old = await site('19.0.1');
    const first = make({ fetch: old.fetchFn });
    await first.engine.start();
    await first.engine.install();
    expect(first.engine.state.value.status).toBe('installed');

    const next = await site('19.1.0');
    // The next release's files have the same names but another version; the marker is what changed.
    const upgraded = make({
      fetch: next.fetchFn,
      store: first.store,
      marker: { get: () => '19.0.1', set: () => undefined },
    });
    await upgraded.engine.ready();
    expect(upgraded.engine.installed()?.id).toBe('full-multi');
    await upgraded.engine.start();
    expect(upgraded.engine.state.value).toMatchObject({ status: 'not-installed' });
    expect(upgraded.engine.installed()).toBeUndefined();
    expect(upgraded.engine.generation.value).toBeGreaterThan(0);
  });
});
