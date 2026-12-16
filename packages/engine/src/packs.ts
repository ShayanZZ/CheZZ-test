import type { PackBuild } from './builds';

export type PackErrorCode = 'network' | 'integrity' | 'storage-full' | 'aborted';

export class PackError extends Error {
  constructor(
    readonly code: PackErrorCode,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = 'PackError';
  }
}

/** Where downloaded chunks are kept between sessions. */
export interface PackStore {
  get(key: string): Promise<Blob | undefined>;
  put(key: string, blob: Blob): Promise<void>;
  delete(key: string): Promise<boolean>;
  /** Removes everything this store holds (used when a new engine version makes stored files obsolete). */
  clear(): Promise<void>;
}

export class MemoryPackStore implements PackStore {
  readonly entries = new Map<string, Blob>();
  get(key: string): Promise<Blob | undefined> {
    return Promise.resolve(this.entries.get(key));
  }
  put(key: string, blob: Blob): Promise<void> {
    this.entries.set(key, blob);
    return Promise.resolve();
  }
  delete(key: string): Promise<boolean> {
    return Promise.resolve(this.entries.delete(key));
  }
  clear(): Promise<void> {
    this.entries.clear();
    return Promise.resolve();
  }
}

/** Browser Cache Storage. Keys are turned into synthetic same-origin URLs, which never reach the network. */
export class CachePackStore implements PackStore {
  constructor(private readonly cacheName = 'chezz-engine-packs') {}

  private request(key: string): Request {
    return new Request(
      new URL(`/__engine-pack__/${encodeURIComponent(key)}`, globalThis.location.origin),
    );
  }

  async get(key: string): Promise<Blob | undefined> {
    const cache = await caches.open(this.cacheName);
    return (await cache.match(this.request(key)))?.blob();
  }

  async put(key: string, blob: Blob): Promise<void> {
    const cache = await caches.open(this.cacheName);
    await cache.put(this.request(key), new Response(blob));
  }

  async delete(key: string): Promise<boolean> {
    const cache = await caches.open(this.cacheName);
    return cache.delete(this.request(key));
  }

  async clear(): Promise<void> {
    await caches.delete(this.cacheName);
  }
}

export interface DownloadProgress {
  loadedBytes: number;
  totalBytes: number;
  /** 1-based number of the chunk being downloaded. */
  chunk: number;
  chunks: number;
}

export interface InstallOptions {
  signal?: AbortSignal;
  onProgress?: (progress: DownloadProgress) => void;
}

export interface PackLoaderOptions {
  store: PackStore;
  fetch?: typeof fetch;
  /** Attempts per chunk before giving up. Default 3. */
  attempts?: number;
  /** Wait before a retry. Replace in tests. */
  delay?: (ms: number) => Promise<void>;
  /** Hex SHA-256 of some bytes. Defaults to Web Crypto. */
  sha256?: (data: ArrayBuffer) => Promise<string>;
}

const hex = (buffer: ArrayBuffer) =>
  [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');

const webCryptoSha256 = async (data: ArrayBuffer) =>
  hex(await crypto.subtle.digest('SHA-256', data));

/**
 * Downloads, verifies, stores and opens engine packs. Chunks are stored one by one, so an interrupted download
 * resumes where it stopped, and a damaged chunk is re-fetched without repeating the rest.
 */
export class PackLoader {
  private readonly store: PackStore;
  private readonly fetchFn: typeof fetch;
  private readonly attempts: number;
  private readonly delay: (ms: number) => Promise<void>;
  private readonly sha256: (data: ArrayBuffer) => Promise<string>;

  constructor(options: PackLoaderOptions) {
    this.store = options.store;
    this.fetchFn = options.fetch ?? ((input, init) => fetch(input, init));
    this.attempts = options.attempts ?? 3;
    this.delay = options.delay ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.sha256 = options.sha256 ?? webCryptoSha256;
  }

  private key(build: PackBuild, index: number): string {
    const chunk = build.wasm.chunks[index];
    // The hash is part of the key: a new engine version can never be mistaken for a stored old one.
    return `${build.id}/${String(index + 1).padStart(3, '0')}/${chunk?.sha256 ?? ''}`;
  }

  /** True when every chunk is stored with the expected size. */
  async isInstalled(build: PackBuild): Promise<boolean> {
    for (const [i, chunk] of build.wasm.chunks.entries()) {
      const blob = await this.store.get(this.key(build, i));
      if (blob?.size !== chunk.bytes) return false;
    }
    return true;
  }

  /** Downloads what is missing. Safe to call again after a failure or when already installed. */
  async install(build: PackBuild, { signal, onProgress }: InstallOptions = {}): Promise<void> {
    const total = build.wasm.bytes;
    let loaded = 0;
    for (const [i, chunk] of build.wasm.chunks.entries()) {
      const key = this.key(build, i);
      const stored = await this.store.get(key);
      if (stored?.size === chunk.bytes) {
        loaded += chunk.bytes;
        onProgress?.({
          loadedBytes: loaded,
          totalBytes: total,
          chunk: i + 1,
          chunks: build.wasm.chunks.length,
        });
        continue;
      }
      const base = loaded;
      const blob = await this.download(chunk, signal, (n) => {
        onProgress?.({
          loadedBytes: base + n,
          totalBytes: total,
          chunk: i + 1,
          chunks: build.wasm.chunks.length,
        });
      });
      try {
        await this.store.put(key, blob);
      } catch (cause) {
        const full = cause instanceof DOMException && cause.name === 'QuotaExceededError';
        throw new PackError(
          full ? 'storage-full' : 'integrity',
          full ? 'Not enough storage space.' : 'The download could not be saved.',
          { cause },
        );
      }
      loaded += chunk.bytes;
    }
  }

  /** Joins the stored chunks and exposes them as a `blob:` URL for the engine worker. Call `release` when done. */
  async open(build: PackBuild): Promise<{ wasmUrl: string; release: () => void }> {
    const parts: Blob[] = [];
    for (const [i, chunk] of build.wasm.chunks.entries()) {
      const blob = await this.store.get(this.key(build, i));
      if (blob?.size !== chunk.bytes) {
        throw new PackError('integrity', `Engine pack ${build.id} is not fully installed.`);
      }
      parts.push(blob);
    }
    const url = URL.createObjectURL(new Blob(parts, { type: 'application/wasm' }));
    return {
      wasmUrl: url,
      release: () => {
        URL.revokeObjectURL(url);
      },
    };
  }

  async remove(build: PackBuild): Promise<void> {
    for (let i = 0; i < build.wasm.chunks.length; i++) await this.store.delete(this.key(build, i));
  }

  private async download(
    chunk: { url: string; bytes: number; sha256: string },
    signal: AbortSignal | undefined,
    onBytes: (n: number) => void,
  ): Promise<Blob> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= this.attempts; attempt++) {
      if (signal?.aborted) throw new PackError('aborted', 'The download was cancelled.');
      try {
        onBytes(0);
        const response = await this.fetchFn(chunk.url, {
          ...(signal ? { signal } : {}),
          credentials: 'same-origin',
        });
        if (!response.ok) throw new PackError('network', `The server answered ${response.status}.`);
        const parts: Uint8Array<ArrayBuffer>[] = [];
        let received = 0;
        if (response.body) {
          const reader = response.body.getReader();
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            parts.push(value);
            received += value.byteLength;
            onBytes(received);
          }
        } else {
          parts.push(new Uint8Array(await response.arrayBuffer()));
          received = parts[0]?.byteLength ?? 0;
        }
        const blob = new Blob(parts);
        if (
          received !== chunk.bytes ||
          (await this.sha256(await blob.arrayBuffer())) !== chunk.sha256
        ) {
          throw new PackError('integrity', 'A downloaded engine file did not match its checksum.');
        }
        return blob;
      } catch (error) {
        if (signal?.aborted)
          throw new PackError('aborted', 'The download was cancelled.', { cause: error });
        lastError = error;
        if (attempt < this.attempts) await this.delay(500 * 2 ** (attempt - 1));
      }
    }
    throw lastError instanceof PackError
      ? lastError
      : new PackError('network', 'The engine download failed.', { cause: lastError });
  }
}

/** Asks the browser not to evict stored packs under storage pressure. Returns whether storage is persistent. */
export async function requestPersistentStorage(): Promise<boolean> {
  const storage = (globalThis as { navigator?: { storage?: StorageManager } }).navigator?.storage;
  if (!storage?.persist) return false;
  return (await storage.persisted()) || (await storage.persist());
}
