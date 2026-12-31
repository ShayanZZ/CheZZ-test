import { settings, type EnginePower } from '../storage/settings';
import { signal } from '@preact/signals';
import {
  TOP_LEVEL,
  needsEngine,
  type RatingScale,
  CachePackStore,
  EnginePool,
  createEngine,
  detectCapabilities,
  recommendedPoolSize,
  recommendedThreads,
  requestPersistentStorage,
  selectBuild,
  type BuildId,
  type EngineBuild,
  type EngineManifest,
  type UciEngine,
} from '@chezz/engine';
import { describeFailure, type EngineInfo } from '../features/analysis/engine-info';
import { PACKS_SUPPORTED, bundledBuilds, packManifestUrl, packScriptUrl } from './engine-files';
import { preloadMaia } from './maia-service';
import { StrongEngine } from './strong-engine';

export interface EngineState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  build?: BuildId;
  /** Which neural network and how many threads the running engine has (once it is ready). */
  info?: EngineInfo;
}

/** Progress of the shared engine, for the UI. */
export const engineState = signal<EngineState>({ status: 'idle' });

/** The lite builds ship with the app, so they work offline from the first launch (see `engine-files.ts`). */
export const bundledManifest = (): EngineManifest => ({
  engineVersion: '19.0.1',
  builds: bundledBuilds(),
});

const ENGINE_PACK_MARKER = 'chezz.engine-pack';

/**
 * The optional full engine: Stockfish with its full neural network, downloaded on request and kept for offline use.
 * When installed it serves games against the engine and, with the analysis engine set to Full, analysis and review.
 */
export const strongEngine = new StrongEngine({
  supported: PACKS_SUPPORTED,
  manifestUrl: packManifestUrl(),
  scriptUrl: packScriptUrl,
  store: new CachePackStore(),
  marker: {
    get: () => {
      try {
        return localStorage.getItem(ENGINE_PACK_MARKER);
      } catch {
        return null;
      }
    },
    set: (version) => {
      try {
        localStorage.setItem(ENGINE_PACK_MARKER, version);
      } catch {
        // Private mode: the marker only prevents a leftover old pack from being kept.
      }
    },
  },
  persist: requestPersistentStorage,
});

/** What each running engine was built from, so the screen can say which neural network is searching. */
const infoOf = new WeakMap<object, EngineInfo>();

/** The neural network and thread count behind a running engine (undefined for an engine this module did not start). */
export function engineInfoOf(engine: object): EngineInfo | undefined {
  return infoOf.get(engine);
}

let shared: Promise<UciEngine> | undefined;
/** What the shared engine was built for; a change replaces it before the next move. */
let sharedFor: string | undefined;

const isTop = (level: number): boolean => level >= TOP_LEVEL;
const sharedKey = (level: number): string => `${strongEngine.generation.peek()}:${isTop(level)}`;

export interface GetEngineOptions {
  /** Start again when the running engine had to give up the full neural network, so a new game tries it once more. */
  retryFull?: boolean;
}

/**
 * One engine for playing. The chosen Elo is the whole strength setting: every level below Maximum runs the same
 * compact single-thread build (the one the levels were measured with), on every device. Maximum runs the strongest
 * engine on the device. The Light / Standard / Full choice belongs to analysis and review only.
 */
export function getEngine(
  level: number = settings.peek().setup.level,
  { retryFull = false }: GetEngineOptions = {},
): Promise<UciEngine> {
  const stale =
    shared !== undefined &&
    sharedFor !== undefined &&
    (sharedFor !== sharedKey(level) ||
      (retryFull && engineState.peek().info?.fallback !== undefined));
  if (stale && shared) {
    const old = shared;
    shared = undefined;
    sharedFor = undefined;
    old
      .then((engine) => {
        engine.dispose();
      })
      .catch(() => undefined);
  }
  shared ??= (async () => {
    await strongEngine.ready();
    sharedFor = sharedKey(level);
    if (!isTop(level)) return start({ hashMb: 32, maxThreads: 1, only: 'lite-single' });
    return start({ hashMb: 32, maxThreads: 4 });
  })().catch((error: unknown) => {
    shared = undefined;
    sharedFor = undefined;
    engineState.value = { status: 'error' };
    throw error;
  });
  return shared;
}

/**
 * A separate engine for analysis, so analysing never interrupts a game being played. It gets a larger hash and
 * more threads than the playing engine. The caller owns it and must `dispose()` it when the analysis closes.
 */
export async function createAnalysisEngine(power: EnginePower = 'standard'): Promise<UciEngine> {
  await strongEngine.ready();
  // Light: the smallest single-thread build with a small hash, so the phone stays cool and the battery lasts.
  if (power === 'light') return start({ hashMb: 32, maxThreads: 1, only: 'lite-single' }, false);
  // Standard: the compact neural network on as many threads as the device allows. Full adds the downloaded network.
  return start({ hashMb: 96, maxThreads: 4, compactOnly: power === 'standard' }, false);
}

/** Identifies the engine behind a review, so a cached evaluation is never reused with another engine or build. */
export const REVIEW_ENGINE_ID = 'Stockfish 19 (lite, single thread)';
const REVIEW_ENGINE_ID_FULL = 'Stockfish 19 (full network, single thread)';

/** The build a review searches with: the full engine when it is downloaded and the analysis engine is set to Full. */
function reviewBuild(power: EnginePower): EngineBuild {
  const pack = power === 'full' ? strongEngine.installed() : undefined;
  if (pack) return pack;
  const lite = bundledManifest().builds.find((candidate) => candidate.id === 'lite-single');
  if (!lite) throw new Error('The single-thread engine build is missing.');
  return lite;
}

/** The identity of the engine `createReviewPool(power)` would use right now (part of the evaluation cache key). */
export function reviewEngineId(power: EnginePower = 'standard'): string {
  return reviewBuild(power).kind === 'pack' ? REVIEW_ENGINE_ID_FULL : REVIEW_ENGINE_ID;
}

/**
 * A pool of single-thread engines for reviewing a whole game: positions are searched in parallel without needing
 * cross-origin isolation. Light uses one lite engine. With the full engine downloaded, Full uses at most two of
 * them (each holds the full network in memory), and one on a phone. The caller owns the pool and must `dispose()` it.
 */
export function createReviewPool(power: EnginePower = 'standard'): EnginePool {
  const build = reviewBuild(power);
  const strong = build.kind === 'pack';
  const onPhone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const wanted = recommendedPoolSize(navigator.hardwareConcurrency);
  const size = power === 'light' ? 1 : strong ? (onPhone ? 1 : Math.min(2, wanted)) : wanted;
  return new EnginePool({
    size,
    create: async () => {
      const engine = await createEngine(build, { loader: strongEngine.loader });
      try {
        await engine.ready;
      } catch (error) {
        engine.dispose();
        throw error;
      }
      return engine;
    },
    configure: (engine) => engine.setOptions({ hashMb: strong ? 32 : 16, threads: 1 }),
  });
}

interface StartOptions {
  hashMb: number;
  maxThreads: number;
  /** Use only this build (when it can run here). */
  only?: BuildId;
  /** Never use the downloaded full network, even when it is installed. */
  compactOnly?: boolean;
}

async function start(
  { hashMb, maxThreads, only, compactOnly }: StartOptions,
  publish = true,
): Promise<UciEngine> {
  if (publish) engineState.value = { status: 'loading' };
  const caps = detectCapabilities();
  const manifest = bundledManifest();
  const pack = strongEngine.installed();
  if (pack && only === undefined && !compactOnly) manifest.builds = [...manifest.builds, pack];
  const installed = strongEngine.installedIds();
  const failed = new Set<BuildId>();
  let lastError: unknown;
  /** Why the full neural network failed, kept so the screen can say the compact one is running instead. */
  let fullFailure: string | undefined;
  for (;;) {
    const build = selectBuild(
      {
        ...manifest,
        builds: manifest.builds.filter(
          (b) => !failed.has(b.id) && (only === undefined || b.id === only),
        ),
      },
      caps,
      installed,
    );
    if (!build) throw new Error('No engine build can run on this device.', { cause: lastError });
    let engine: UciEngine | undefined;
    try {
      const began = performance.now();
      engine = await createEngine(build, { loader: strongEngine.loader });
      const created = performance.now();
      await engine.ready;
      const ready = performance.now();
      const threads = Math.min(maxThreads, recommendedThreads(caps, build));
      await engine.setOptions({ hashMb, threads });
      markEngineStart(build.id, began, created, ready, performance.now());
      const network = build.id.startsWith('full') ? 'full' : 'compact';
      const info: EngineInfo = {
        network,
        threads,
        ...(network === 'compact' && fullFailure !== undefined ? { fallback: fullFailure } : {}),
      };
      infoOf.set(engine, info);
      if (publish) engineState.value = { status: 'ready', build: build.id, info };
      return engine;
    } catch (error) {
      lastError = error;
      failed.add(build.id);
      engine?.dispose();
      if (build.id.startsWith('full')) {
        fullFailure ??= describeFailure(error);
        // Diagnostic for whoever opens the console: the person sees the reason on screen.
        console.warn(`CheZZ: the full engine (${build.id}) could not start:`, error);
      }
    }
  }
}

/**
 * Records how long each step of starting an engine took, as User Timing measures (`chezz.engine.<build>.<step>`), so the
 * start-up of the larger builds can be inspected in the browser's performance panel without any extra tooling.
 */
function markEngineStart(
  build: BuildId,
  began: number,
  created: number,
  ready: number,
  done: number,
): void {
  try {
    const steps: [string, number, number][] = [
      ['files', began, created],
      ['boot', created, ready],
      ['options', ready, done],
    ];
    for (const [step, from, to] of steps)
      performance.measure(`chezz.engine.${build}.${step}`, { start: from, end: to });
  } catch {
    // Timing is a diagnostic only.
  }
}

/**
 * Starts loading in the background so the first move does not wait for the engine. At the start of a game it starts
 * the full neural network again if the last attempt had to give it up.
 */
export function preloadEngine(level?: number, options: GetEngineOptions = {}): void {
  void getEngine(level, options).catch(() => undefined);
}

/** Gets whatever this opponent needs ready before its first move. */
export function preloadOpponent({ level, scale }: { level: number; scale: RatingScale }): void {
  if (!isTop(level)) preloadMaia();
  if (needsEngine(level, scale)) preloadEngine(level, { retryFull: true });
}

/**
 * Called once when the app opens. The compact engine is tiny, so it starts at once. The downloaded full engine is
 * about 94 MB, so when the last game was at Maximum it waits for a game to start (`startGame`, `resumeGame`).
 */
export function warmUpEngine(): void {
  void strongEngine
    .ready()
    .then(() => {
      const { level } = settings.peek().setup;
      if (!isTop(level)) preloadMaia();
      if (!(isTop(level) && strongEngine.installed())) preloadEngine();
    })
    .catch(() => undefined);
}
