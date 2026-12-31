import { BOARD_THEMES, type BoardTheme, type CustomBoard } from './settings';
import { COLOR_KEYS, isHexColor, type Colors } from './colors';

/** What a color preset file says about itself, so a CheZZ file is told apart from any other JSON. */
export const PRESET_KIND = 'chezz-colors';
export const PRESET_VERSION = 1;
export const PRESET_FILE_NAME = 'CheZZ-colors.json';

/** The look a preset describes: the board and every color of `Colors`. */
export interface Look {
  boardTheme: BoardTheme;
  customBoard: CustomBoard;
  colors: Colors;
}

/** Why a preset could not be read. `detail` names the color or board field when one is at fault. */
export type PresetError =
  { reason: 'json' | 'kind' | 'version' } | { reason: 'color' | 'board'; detail: string };

export type PresetResult = { ok: true; look: Look } | ({ ok: false } & PresetError);

/** The preset as text, to copy or save. It always carries the custom board's colors, so choosing Custom later works. */
export function presetToJson(look: Look): string {
  return JSON.stringify(
    {
      kind: PRESET_KIND,
      version: PRESET_VERSION,
      board: { theme: look.boardTheme, light: look.customBoard.light, dark: look.customBoard.dark },
      colors: look.colors,
    },
    null,
    2,
  );
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Reads a preset. Anything the preset leaves out keeps the value in `current`, so a short hand-written file works; a
 * value that is present but wrong stops the whole import (nothing is applied halfway) and says which one it was.
 */
export function parsePreset(text: string, current: Look): PresetResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'json' };
  }
  // Files exported before the spelling change carry the old kind.
  if (!isRecord(data) || (data.kind !== PRESET_KIND && data.kind !== 'chezz-colo' + 'urs'))
    return { ok: false, reason: 'kind' };
  if (typeof data.version === 'number' && data.version > PRESET_VERSION) {
    return { ok: false, reason: 'version' };
  }

  const colors: Record<string, string> = { ...current.colors };
  if (data.colors !== undefined) {
    if (!isRecord(data.colors)) return { ok: false, reason: 'color', detail: 'colors' };
    for (const key of COLOR_KEYS) {
      const value = data.colors[key];
      if (value === undefined) continue;
      if (!isHexColor(value)) return { ok: false, reason: 'color', detail: key };
      colors[key] = value.toLowerCase();
    }
  }

  let boardTheme = current.boardTheme;
  let customBoard = current.customBoard;
  if (data.board !== undefined) {
    if (!isRecord(data.board)) return { ok: false, reason: 'board', detail: 'board' };
    const { theme, light, dark } = data.board;
    if (theme !== undefined) {
      const found = BOARD_THEMES.find((name) => name === theme);
      if (!found) return { ok: false, reason: 'board', detail: 'theme' };
      boardTheme = found;
    }
    customBoard = { ...current.customBoard };
    for (const [side, value] of [
      ['light', light],
      ['dark', dark],
    ] as const) {
      if (value === undefined) continue;
      if (!isHexColor(value)) return { ok: false, reason: 'board', detail: side };
      customBoard[side] = value.toLowerCase();
    }
  }
  return { ok: true, look: { boardTheme, customBoard, colors: colors as Colors } };
}
