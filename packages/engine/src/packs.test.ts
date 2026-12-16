import { describe, expect, it, vi } from 'vitest';
import type { PackBuild } from './builds';
import { createEngine } from './builds';
import { MemoryPackStore, PackError, PackLoader } from './packs';
import { FakeTransport } from './testing/fake-transport';

const urlOf = (input: RequestInfo | URL): string =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
const bytes = (n: number, seed: number) =>
  Uint8Array.from({ length: n }, (_, i) => (i * 31 + seed) % 256);
const hex = async (data: Uint8Array<ArrayBuffer>) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

async function fixture() {
  const files = new Map<string, Uint8Array<ArrayBuffer>>([
    ['/p/1', bytes(1000, 1)],
    ['/p/2', bytes(1000, 2)],
    ['/p/3', bytes(500, 3)],
  ]);
  const build: PackBuild = {
    kind: 'pack',
    id: 'full-single',
    threaded: false,
    scriptUrl: '/p/engine.js',
    wasm: {
      bytes: 2500,
      chunks: await Promise.all(
        [...files].map(async ([url, data]) => ({
          url,
          bytes: data.byteLength,
          sha256: await hex(data),
        })),
      ),
    },
  };
  const requests: string[] = [];
  const fetchFn = (input: RequestInfo | URL) => {
    const url = urlOf(input);
    requests.push(url);
    const data = files.get(url);
    return Promise.resolve(
      data ? new Response(data.slice()) : new Response('nope', { status: 404 }),
    );
  };
  const store = new MemoryPackStore();
  const loader = new PackLoader({ store, fetch: fetchFn, delay: () => Promise.resolve() });
  return { files, build, requests, store, loader, fetchFn };
}

describe('PackLoader', () => {
  it('downloads every chunk, reports byte progress and then reports the pack as installed', async () => {
    const { build, loader, requests } = await fixture();
    expect(await loader.isInstalled(build)).toBe(false);
    const progress: number[] = [];
    await loader.install(build, { onProgress: (p) => progress.push(p.loadedBytes) });
    expect(requests).toEqual(['/p/1', '/p/2', '/p/3']);
    expect(progress.at(-1)).toBe(2500);
    expect([...progress].sort((a, b) => a - b)).toEqual(progress);
    expect(await loader.isInstalled(build)).toBe(true);
  });

  it('resumes: chunks already stored are not downloaded again', async () => {
    const { build, loader, requests } = await fixture();
    await loader.install(build);
    requests.length = 0;
    await loader.install(build);
    expect(requests).toEqual([]);
  });

  it('re-fetches only a chunk that was removed or has the wrong size', async () => {
    const { build, loader, requests, store } = await fixture();
    await loader.install(build);
    const key = [...store.entries.keys()][1]!;
    store.entries.set(key, new Blob([new Uint8Array(3)]));
    requests.length = 0;
    await loader.install(build);
    expect(requests).toEqual(['/p/2']);
  });

  it('retries a corrupted download and then succeeds', async () => {
    const { build, files, loader } = await fixture();
    let calls = 0;
    const flaky = new PackLoader({
      store: new MemoryPackStore(),
      delay: () => Promise.resolve(),
      fetch: (input: RequestInfo | URL) => {
        const url = urlOf(input);
        const data = files.get(url)!;
        calls++;
        return Promise.resolve(
          new Response(url === '/p/1' && calls === 1 ? bytes(1000, 99) : data.slice()),
        );
      },
    });
    await flaky.install(build);
    expect(await flaky.isInstalled(build)).toBe(true);
    expect(calls).toBe(4);
    expect(loader).toBeDefined();
  });

  it('gives up with an integrity error after repeated checksum failures', async () => {
    const { build } = await fixture();
    const loader = new PackLoader({
      store: new MemoryPackStore(),
      delay: () => Promise.resolve(),
      attempts: 2,
      fetch: () => Promise.resolve(new Response(bytes(1000, 42))),
    });
    await expect(loader.install(build)).rejects.toMatchObject({
      name: 'PackError',
      code: 'integrity',
    });
  });

  it('reports server errors as network errors and cancellation as aborted', async () => {
    const { build } = await fixture();
    const down = new PackLoader({
      store: new MemoryPackStore(),
      delay: () => Promise.resolve(),
      attempts: 2,
      fetch: () => Promise.resolve(new Response('x', { status: 503 })),
    });
    await expect(down.install(build)).rejects.toMatchObject({ code: 'network' });
    const { loader } = await fixture();
    await expect(loader.install(build, { signal: AbortSignal.abort() })).rejects.toMatchObject({
      code: 'aborted',
    });
  });

  it('maps a full disk to a storage-full error', async () => {
    const { build, fetchFn } = await fixture();
    const store = new MemoryPackStore();
    store.put = () => Promise.reject(new DOMException('quota', 'QuotaExceededError'));
    const loader = new PackLoader({ store, fetch: fetchFn });
    await expect(loader.install(build)).rejects.toMatchObject({ code: 'storage-full' });
  });

  it('opens the pack as one blob that holds the chunks in order, and refuses an incomplete pack', async () => {
    const { build, files, loader } = await fixture();
    await expect(loader.open(build)).rejects.toBeInstanceOf(PackError);
    await loader.install(build);
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const { wasmUrl, release } = await loader.open(build);
    expect(wasmUrl).toBe('blob:test');
    const blob = create.mock.calls[0]![0] as Blob;
    expect(blob.size).toBe(2500);
    expect(blob.type).toBe('application/wasm');
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(
      new Uint8Array([...files.get('/p/1')!, ...files.get('/p/2')!, ...files.get('/p/3')!]),
    );
    release();
    expect(revoke).toHaveBeenCalledWith('blob:test');
    create.mockRestore();
    revoke.mockRestore();
  });

  it('remove() deletes the stored chunks', async () => {
    const { build, loader } = await fixture();
    await loader.install(build);
    await loader.remove(build);
    expect(await loader.isInstalled(build)).toBe(false);
  });

  it('createEngine hands the blob URL to the worker and revokes it on dispose', async () => {
    const { build, loader } = await fixture();
    await loader.install(build);
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:pack');
    const seen: (string | undefined)[] = [];
    const engine = await createEngine(build, {
      loader,
      createTransport: (_script, wasm) => (seen.push(wasm), new FakeTransport()),
    });
    await engine.ready;
    expect(seen).toEqual(['blob:pack']);
    engine.dispose();
    expect(revoke).toHaveBeenCalledWith('blob:pack');
    vi.restoreAllMocks();
  });

  it('clear() empties the store', async () => {
    const { build, loader, store } = await fixture();
    await loader.install(build);
    expect(await loader.isInstalled(build)).toBe(true);
    await store.clear();
    expect(await loader.isInstalled(build)).toBe(false);
  });
});
