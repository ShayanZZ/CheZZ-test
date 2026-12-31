import type { MoveModel } from '@chezz/engine';
import { createMaiaWorker, loadMaiaFiles } from './maia-files';
import type { MaiaRequest, MaiaResponse } from './maia-protocol';

interface Answer {
  policy: Float32Array;
  win: number;
}
interface Pending {
  resolve: (answer: Answer) => void;
  reject: (error: Error) => void;
}

let shared: Promise<MoveModel> | undefined;

async function start(): Promise<MoveModel> {
  const { model, runtime } = await loadMaiaFiles();
  const worker = createMaiaWorker();
  const send = (message: MaiaRequest, transfer: Transferable[]): void => {
    worker.postMessage(message, transfer);
  };
  const pending = new Map<number, Pending>();
  let nextId = 0;

  await new Promise<void>((ready, failed) => {
    /** A dead worker is dropped, so the next move starts a fresh one. */
    const stop = (message: string): void => {
      const error = new Error(`The opponent model stopped: ${message}`);
      worker.terminate();
      shared = undefined;
      for (const request of pending.values()) request.reject(error);
      pending.clear();
      failed(error);
    };
    worker.onerror = (event) => {
      stop(event.message || 'its worker could not start');
    };
    worker.onmessage = ({ data }: MessageEvent<MaiaResponse>) => {
      if (data.type === 'ready') ready();
      else if (data.type === 'result') {
        pending.get(data.id)?.resolve({ policy: data.policy, win: data.win });
        pending.delete(data.id);
      } else stop(data.message);
    };
    send({ type: 'init', model, runtime }, [model, runtime]);
  });

  return {
    evaluate: (tokens, elo) =>
      new Promise<Answer>((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        send({ type: 'eval', id, tokens, elo }, [tokens.buffer]);
      }),
  };
}

/** The opponent model, loaded once. A failed load is tried again on the next call. */
export function loadMaia(): Promise<MoveModel> {
  shared ??= start().catch((error: unknown) => {
    shared = undefined;
    throw error;
  });
  return shared;
}

/** Loads in the background so the first move does not wait. */
export function preloadMaia(): void {
  void loadMaia().catch((error: unknown) => {
    console.warn('CheZZ: the opponent model could not be loaded yet:', error);
  });
}
