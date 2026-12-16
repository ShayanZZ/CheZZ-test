import { WorkerTransport } from './transport';
import { UciEngine } from './uci-engine';
import type { UciEngineOptions } from './uci-engine';
import type { PackLoader } from './packs';

/** The Stockfish.js flavours. "lite" uses the small network (about 1.7 MB); "full" the large one (about 94 MB). */
export type BuildId = 'lite-single' | 'lite-multi' | 'full-single' | 'full-multi' | 'asm';

/** Ships inside the app and is available offline from the first launch. */
export interface BundledBuild {
  kind: 'bundled';
  id: BuildId;
  /** Needs a cross-origin isolated page (shared memory). */
  threaded: boolean;
  scriptUrl: string;
  /** Absent for the asm.js build, which has no separate WASM file. */
  wasmUrl?: string;
}

export interface ChunkedFile {
  bytes: number;
  chunks: readonly { url: string; bytes: number; sha256: string }[];
}

/** Opt-in download: the script is small and ships with the app, the WASM is fetched in chunks on request. */
export interface PackBuild {
  kind: 'pack';
  id: BuildId;
  threaded: boolean;
  scriptUrl: string;
  wasm: ChunkedFile;
}

export type EngineBuild = BundledBuild | PackBuild;

export interface EngineManifest {
  /** Stockfish version these files belong to; part of the cache key, so an upgrade re-downloads. */
  engineVersion: string;
  builds: readonly EngineBuild[];
}

/** What the current device and page can run. */
export interface Capabilities {
  wasm: boolean;
  /** Cross-origin isolated and `SharedArrayBuffer` available: multi-threaded builds work. */
  sharedMemory: boolean;
  hardwareConcurrency: number;
}

export function detectCapabilities(): Capabilities {
  const g = globalThis as {
    WebAssembly?: unknown;
    SharedArrayBuffer?: unknown;
    crossOriginIsolated?: boolean;
    navigator?: { hardwareConcurrency?: number };
  };
  return {
    wasm: typeof g.WebAssembly === 'object',
    sharedMemory: g.crossOriginIsolated === true && typeof g.SharedArrayBuffer === 'function',
    hardwareConcurrency: g.navigator?.hardwareConcurrency ?? 2,
  };
}

export interface SelectOptions {
  /** Prefer the full network when its pack is installed. Default true. */
  preferFull?: boolean;
}

/**
 * Picks the best build this device can run right now: threaded over single-thread when shared memory is available,
 * the full network over lite when its pack is installed, and asm.js only when WebAssembly is missing.
 * Returns `undefined` if the manifest has nothing usable.
 */
export function selectBuild(
  manifest: EngineManifest,
  caps: Capabilities,
  installed: ReadonlySet<BuildId> = new Set(),
  { preferFull = true }: SelectOptions = {},
): EngineBuild | undefined {
  const usable = manifest.builds.filter((build) => {
    if (build.id === 'asm') return true;
    if (!caps.wasm) return false;
    if (build.threaded && !caps.sharedMemory) return false;
    return build.kind === 'bundled' || installed.has(build.id);
  });
  const rank = (build: EngineBuild): number => {
    if (build.id === 'asm') return 0;
    const full = build.id.startsWith('full');
    return 1 + (full && preferFull ? 4 : 0) + (build.threaded ? 2 : 0);
  };
  return usable.sort((a, b) => rank(b) - rank(a))[0];
}

/** Threads to ask for: leave a core free for the UI, and never more than the build can use. */
export function recommendedThreads(caps: Capabilities, build: EngineBuild): number {
  if (!build.threaded) return 1;
  return Math.max(1, Math.min(8, Math.floor(caps.hardwareConcurrency) - 1));
}

/** Problems found in a manifest (empty when it is sound). Chunks must stay at or below 20 MiB for Cloudflare Pages. */
export const MAX_CHUNK_BYTES = 20 * 1024 * 1024;

export function manifestProblems(manifest: EngineManifest): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const build of manifest.builds) {
    if (ids.has(build.id)) problems.push(`${build.id}: listed twice`);
    ids.add(build.id);
    if (build.kind !== 'pack') continue;
    const total = build.wasm.chunks.reduce((sum, chunk) => sum + chunk.bytes, 0);
    if (build.wasm.chunks.length === 0) problems.push(`${build.id}: no chunks`);
    if (total !== build.wasm.bytes)
      problems.push(`${build.id}: chunks add up to ${total} bytes, expected ${build.wasm.bytes}`);
    for (const [i, chunk] of build.wasm.chunks.entries()) {
      if (chunk.bytes > MAX_CHUNK_BYTES)
        problems.push(`${build.id}: chunk ${i + 1} is larger than 20 MiB`);
      if (!/^[0-9a-f]{64}$/.test(chunk.sha256))
        problems.push(`${build.id}: chunk ${i + 1} has no valid SHA-256`);
    }
  }
  return problems;
}

export interface CreateEngineOptions extends UciEngineOptions {
  /** Required for pack builds. */
  loader?: PackLoader;
  /** Replace the transport (tests). */
  createTransport?: (
    scriptUrl: string,
    wasmUrl: string | undefined,
  ) => ConstructorParameters<typeof UciEngine>[0];
}

/** Starts an engine for a build. For packs, the downloaded WASM is exposed to the worker as a `blob:` URL. */
export async function createEngine(
  build: EngineBuild,
  options: CreateEngineOptions = {},
): Promise<UciEngine> {
  const { loader, createTransport, ...engineOptions } = options;
  let wasmUrl: string | undefined;
  let release: (() => void) | undefined;
  if (build.kind === 'pack') {
    if (!loader) throw new Error(`Build ${build.id} is a downloadable pack and needs a loader.`);
    const opened = await loader.open(build);
    wasmUrl = opened.wasmUrl;
    release = opened.release;
  } else {
    wasmUrl = build.wasmUrl;
  }
  const transport = createTransport
    ? createTransport(build.scriptUrl, wasmUrl)
    : new WorkerTransport({ scriptUrl: build.scriptUrl, ...(wasmUrl ? { wasmUrl } : {}) });
  return new UciEngine(transport, { ...engineOptions, ...(release ? { onDispose: release } : {}) });
}
