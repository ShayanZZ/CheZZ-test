import { signal } from '@preact/signals';
import {
  PackError,
  PackLoader,
  detectCapabilities,
  manifestProblems,
  type BuildId,
  type Capabilities,
  type EngineManifest,
  type PackBuild,
  type PackErrorCode,
  type PackLoaderOptions,
  type PackStore,
} from '@chezz/engine';

/** Where the person stands with the optional strong engine (the full Stockfish network). */
export type StrongEngineState =
  /** Looking for what is installed and what the site offers. */
  | { status: 'checking' }
  /** This page cannot offer it: the single-file build, no WebAssembly, no pack on this host, or offline for good. */
  | { status: 'unavailable'; reason: 'single-file' | 'no-wasm' | 'not-hosted' | 'offline' }
  | { status: 'not-installed'; bytes: number; threaded: boolean }
  | {
      status: 'downloading';
      bytes: number;
      threaded: boolean;
      loaded: number;
      chunk: number;
      chunks: number;
    }
  | { status: 'installed'; bytes: number; threaded: boolean }
  | {
      status: 'error';
      code: PackErrorCode | 'unexpected';
      bytes: number;
      threaded: boolean;
    };

export interface StrongEngineOptions {
  /** False where downloads cannot work (the single-file build, which is opened from disk). */
  supported: boolean;
  /** Absolute URL of `engine-packs.json`; chunk addresses inside it are relative to it. */
  manifestUrl: string;
  /** Address of a build's script, which ships with the app (so an installed pack starts offline). */
  scriptUrl: (file: string) => string;
  store: PackStore;
  fetch?: typeof fetch;
  capabilities?: () => Capabilities;
  /** Remembers which engine version the stored files belong to, so an upgrade clears the old ones. */
  marker?: { get: () => string | null; set: (version: string) => void };
  /** Asks the browser to keep the files under storage pressure. */
  persist?: () => Promise<boolean>;
  loader?: Partial<Omit<PackLoaderOptions, 'store'>>;
  /** How long to wait for the manifest before relying on what is stored. */
  manifestTimeoutMs?: number;
}

const MANIFEST_KEY = 'engine-packs.json';

/** Reads `engine-packs.json`; anything else (a host that answers every address with the app's page) is not a manifest. */
export function parseManifest(value: unknown): EngineManifest | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { engineVersion, builds } = value as { engineVersion?: unknown; builds?: unknown };
  if (typeof engineVersion !== 'string' || !Array.isArray(builds)) return undefined;
  const packs: PackBuild[] = [];
  for (const entry of builds as unknown[]) {
    const build = entry as Partial<PackBuild> | null;
    if (build?.kind !== 'pack' || typeof build.id !== 'string') return undefined;
    if (typeof build.scriptUrl !== 'string' || typeof build.threaded !== 'boolean')
      return undefined;
    if (typeof build.wasm?.bytes !== 'number' || !Array.isArray(build.wasm.chunks))
      return undefined;
    packs.push(build as PackBuild);
  }
  const manifest: EngineManifest = { engineVersion, builds: packs };
  return manifestProblems(manifest).length === 0 ? manifest : undefined;
}

const fileName = (url: string): string => url.split('/').pop() ?? url;

/**
 * Manages the optional strong engine: Stockfish with its full neural network (about 94 MB, too large to ship with
 * the app). The files are served next to the app in chunks, downloaded on request, verified, and kept in their own
 * cache so they work offline afterwards. Everything here is data and promises; the Settings card only shows it.
 */
export class StrongEngine {
  readonly state = signal<StrongEngineState>({ status: 'checking' });
  /** Changes whenever the installed pack appears or disappears, so engines started earlier can be replaced. */
  readonly generation = signal(0);

  readonly loader: PackLoader;
  private readonly options: StrongEngineOptions;
  private readonly fetchFn: typeof fetch;
  private readonly caps: () => Capabilities;
  private manifest: EngineManifest | undefined;
  /** The flavour this device would use, and whether its files are stored. */
  private picked: PackBuild | undefined;
  private installedBuild: PackBuild | undefined;
  private abort: AbortController | undefined;
  private started: Promise<void> | undefined;
  private localDone: Promise<void> | undefined;

  constructor(options: StrongEngineOptions) {
    this.options = options;
    this.fetchFn = options.fetch ?? ((input, init) => fetch(input, init));
    this.caps = options.capabilities ?? detectCapabilities;
    this.loader = new PackLoader({
      store: options.store,
      fetch: this.fetchFn,
      ...options.loader,
    });
  }

  /** Looks at what is stored and asks the site what it offers. Safe to call more than once. */
  start(): Promise<void> {
    this.started ??= this.run();
    return this.started;
  }

  /** Resolves once what is installed is known from local files (never waits for the network). */
  async ready(): Promise<void> {
    void this.start();
    await this.localDone;
  }

  /** The files of the installed pack, ready for `createEngine`, or none. */
  installed(): PackBuild | undefined {
    return this.installedBuild;
  }

  installedIds(): Set<BuildId> {
    return new Set(this.installedBuild ? [this.installedBuild.id] : []);
  }

  /** What the engine behind Full analysis, review and play is, in words for the interface. */
  get network(): 'full' | 'lite' {
    return this.installedBuild ? 'full' : 'lite';
  }

  private setState(next: StrongEngineState): void {
    this.state.value = next;
  }

  private async run(): Promise<void> {
    const { supported } = this.options;
    if (!supported) {
      this.setState({ status: 'unavailable', reason: 'single-file' });
      this.localDone = Promise.resolve();
      return;
    }
    if (!this.caps().wasm) {
      this.setState({ status: 'unavailable', reason: 'no-wasm' });
      this.localDone = Promise.resolve();
      return;
    }
    let finishLocal!: () => void;
    this.localDone = new Promise<void>((resolve) => {
      finishLocal = resolve;
    });
    try {
      const stored = await this.readStored();
      if (stored) await this.adopt(stored, { quiet: true });
      finishLocal();
      const fetched = await this.fetchManifest();
      if (fetched.manifest && fetched.text !== undefined) {
        await this.acceptNetworkManifest(fetched.manifest, fetched.text);
      } else if (!this.installedBuild && !(fetched.failed && stored)) {
        // Nothing installed and nothing to download: offline for good, or this host does not offer the pack.
        this.setState({ status: 'unavailable', reason: fetched.failed ? 'offline' : 'not-hosted' });
      }
    } catch {
      if (this.state.value.status === 'checking') {
        this.setState({ status: 'unavailable', reason: 'not-hosted' });
      }
    } finally {
      finishLocal();
    }
  }

  private async readStored(): Promise<EngineManifest | undefined> {
    try {
      const blob = await this.options.store.get(MANIFEST_KEY);
      if (!blob) return undefined;
      return this.resolve(parseManifest(JSON.parse(await blob.text())));
    } catch {
      return undefined;
    }
  }

  private async fetchManifest(): Promise<{
    manifest?: EngineManifest;
    text?: string;
    failed: boolean;
  }> {
    try {
      const response = await this.fetchFn(this.options.manifestUrl, {
        cache: 'no-cache',
        signal: AbortSignal.timeout(this.options.manifestTimeoutMs ?? 8000),
      });
      if (!response.ok) return { failed: false };
      const text = await response.text();
      let parsed: EngineManifest | undefined;
      try {
        parsed = parseManifest(JSON.parse(text));
      } catch {
        return { failed: false };
      }
      if (!parsed) return { failed: false };
      await this.options.store.put(MANIFEST_KEY, new Blob([text], { type: 'application/json' }));
      const manifest = this.resolve(parsed);
      return manifest ? { manifest, text, failed: false } : { failed: false };
    } catch {
      return { failed: true };
    }
  }

  /** Makes chunk and script addresses absolute: chunks sit next to the manifest, scripts ship with the app. */
  private resolve(manifest: EngineManifest | undefined): EngineManifest | undefined {
    if (!manifest) return undefined;
    const base = new URL(this.options.manifestUrl);
    return {
      engineVersion: manifest.engineVersion,
      builds: manifest.builds.map((build) =>
        build.kind === 'pack'
          ? {
              ...build,
              scriptUrl: this.options.scriptUrl(fileName(build.scriptUrl)),
              wasm: {
                bytes: build.wasm.bytes,
                chunks: build.wasm.chunks.map((chunk) => ({
                  ...chunk,
                  url: new URL(chunk.url, base).href,
                })),
              },
            }
          : build,
      ),
    };
  }

  /** Another engine version than the one the stored files belong to: drop them, they can never be used again. */
  private async acceptNetworkManifest(manifest: EngineManifest, text: string): Promise<void> {
    const { marker, store } = this.options;
    if (marker && marker.get() !== manifest.engineVersion) {
      const hadInstalled = this.installedBuild !== undefined;
      await store.clear();
      marker.set(manifest.engineVersion);
      this.installedBuild = undefined;
      if (hadInstalled) this.generation.value += 1;
      await store.put(MANIFEST_KEY, new Blob([text], { type: 'application/json' }));
    }
    if (this.state.value.status === 'downloading') {
      this.manifest = manifest;
      return;
    }
    await this.adopt(manifest, { quiet: false });
  }

  private pick(manifest: EngineManifest): PackBuild | undefined {
    const packs = manifest.builds.filter((build): build is PackBuild => build.kind === 'pack');
    return (
      packs.find((build) => build.threaded === this.caps().sharedMemory) ??
      packs.find((build) => !build.threaded)
    );
  }

  /** Works out what is installed for this device. `quiet` leaves an unavailable result for the network step. */
  private async adopt(manifest: EngineManifest, { quiet }: { quiet: boolean }): Promise<void> {
    this.manifest = manifest;
    const picked = this.pick(manifest);
    this.picked = picked;
    if (!picked) {
      this.setState({ status: 'unavailable', reason: 'not-hosted' });
      return;
    }
    const wasInstalled = this.installedBuild !== undefined;
    // Any flavour that is stored counts, so the review pool can use the single-thread one even on an isolated page.
    let found: PackBuild | undefined;
    for (const build of manifest.builds) {
      if (build.kind !== 'pack') continue;
      if (build.threaded && !this.caps().sharedMemory) continue;
      if (await this.loader.isInstalled(build)) {
        found = build;
        if (build.id === picked.id) break;
      }
    }
    this.installedBuild = found;
    if ((found !== undefined) !== wasInstalled) this.generation.value += 1;
    const info = { bytes: picked.wasm.bytes, threaded: picked.threaded };
    if (found) {
      this.setState({ status: 'installed', ...info });
    } else if (!quiet || this.state.value.status === 'checking') {
      this.setState({ status: 'not-installed', ...info });
    }
  }

  /** Downloads the files of the flavour that fits this device. Resumes where an earlier attempt stopped. */
  async install(): Promise<void> {
    await this.start();
    const current = this.state.value;
    if (current.status !== 'not-installed' && current.status !== 'error') return;
    const build = this.picked;
    if (!build) return;
    const controller = new AbortController();
    this.abort = controller;
    const info = { bytes: build.wasm.bytes, threaded: build.threaded };
    this.setState({
      status: 'downloading',
      ...info,
      loaded: 0,
      chunk: 1,
      chunks: build.wasm.chunks.length,
    });
    try {
      await this.options.persist?.().catch(() => false);
      let last = 0;
      await this.loader.install(build, {
        signal: controller.signal,
        onProgress: ({ loadedBytes, chunk, chunks }) => {
          const now = Date.now();
          if (now - last < 80 && loadedBytes < build.wasm.bytes) return;
          last = now;
          this.setState({ status: 'downloading', ...info, loaded: loadedBytes, chunk, chunks });
        },
      });
      this.installedBuild = build;
      this.generation.value += 1;
      this.setState({ status: 'installed', ...info });
    } catch (error) {
      if (error instanceof PackError && error.code === 'aborted') {
        this.setState({ status: 'not-installed', ...info });
      } else {
        const code = error instanceof PackError ? error.code : 'unexpected';
        this.setState({ status: 'error', code, ...info });
      }
    } finally {
      if (this.abort === controller) this.abort = undefined;
    }
  }

  /** Stops a running download. What was already stored stays, so the next attempt continues from there. */
  cancel(): void {
    this.abort?.abort();
  }

  /** Deletes the downloaded files (and stops a download). Engines already running keep working until closed. */
  async remove(): Promise<void> {
    await this.start();
    this.cancel();
    const manifest = this.manifest;
    if (!manifest) return;
    for (const build of manifest.builds) {
      if (build.kind === 'pack') await this.loader.remove(build);
    }
    const picked = this.picked;
    const hadInstalled = this.installedBuild !== undefined;
    this.installedBuild = undefined;
    if (hadInstalled) this.generation.value += 1;
    if (picked) {
      this.setState({
        status: 'not-installed',
        bytes: picked.wasm.bytes,
        threaded: picked.threaded,
      });
    }
  }
}
