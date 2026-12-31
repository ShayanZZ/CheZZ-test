/** Messages between the page and the model worker. */
export type MaiaRequest =
  | { type: 'init'; model: ArrayBuffer; runtime: ArrayBuffer }
  | { type: 'eval'; id: number; tokens: Float32Array; elo: number };

export type MaiaResponse =
  | { type: 'ready' }
  | { type: 'result'; id: number; policy: Float32Array; win: number }
  | { type: 'failed'; id?: number; message: string };
