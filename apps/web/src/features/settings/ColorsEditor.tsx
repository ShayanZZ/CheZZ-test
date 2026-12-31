import { ownPieces, samePieces } from '../../storage/colors';
import { CustomPieces } from './CustomPieces';
import { watchPictures } from '../board/pictures';
import { useSlidingMark } from '../../ui/motion';
import { pieceSetById, pieceSvg } from '@chezz/pieces';
import { useRef, useState } from 'preact/hooks';
import { t, tKey } from '../../i18n';
import {
  PRESET_FILE_NAME,
  parsePreset,
  presetToJson,
  type Look,
  type PresetError,
} from '../../storage/color-preset';
import {
  COLOR_GROUPS,
  DEFAULT_COLORS,
  PIECE_PALETTES,
  matchingPalette,
  withPalette,
  type ColorKey,
} from '../../storage/colors';
import { settings, updateSettings } from '../../storage/settings';
import { ColorField } from '../../ui/ColorField';
import { Collapse } from '../../ui/Morph';
import { Icon } from '../../ui/Icon';
import { copyText, download } from '../play/board-image';

interface Status {
  text: string;
  error: boolean;
}

const lookOf = (): Look => {
  const { boardTheme, customBoard, colors } = settings.value;
  return { boardTheme, customBoard, colors };
};

/** The sentence for a preset that could not be read: what is wrong and, where it helps, which field. */
function describe(error: PresetError): string {
  switch (error.reason) {
    case 'json':
    case 'kind':
      return t('settings.colors.error.kind');
    case 'version':
      return t('settings.colors.error.version');
    case 'color':
      return t('settings.colors.error.color', {
        name:
          error.detail === 'colors'
            ? t('settings.section.colors')
            : tKey(`settings.color.${error.detail}`),
      });
    case 'board':
      return t('settings.colors.error.board', { name: boardField(error.detail) });
  }
}
const boardField = (key: string): string =>
  key === 'light'
    ? t('settings.custom.light')
    : key === 'dark'
      ? t('settings.custom.dark')
      : t('settings.section.board');

/**
 * Color cards shown inside a settings tab: piece palettes and pickers on Pieces; square marks, arrows and color
 * presets (the whole look as text or a file) on Board.
 */
export function ColorsEditor({ part }: { part: 'pieces' | 'board' }) {
  watchPictures();
  const paletteMark = useSlidingMark();
  const current = settings.value;
  const colors = current.colors;
  const set = pieceSetById(current.pieceSet);
  const active = matchingPalette(colors);
  const [status, setStatus] = useState<Status | undefined>(undefined);
  // The message stays in place while its box folds away.
  const lastStatus = useRef<Status | undefined>(undefined);
  if (status) lastStatus.current = status;
  const picker = useRef<HTMLInputElement>(null);
  const { customPieceOn, customPiece, customPieces } = settings.value;
  const custom = customPieceOn || !matchingPalette(colors);
  const groups = COLOR_GROUPS.filter((group) => (group.id === 'pieces') === (part === 'pieces'));
  const keys: ColorKey[] = groups.flatMap((group) => [...group.keys]);
  const changed = keys.some((key) => colors[key] !== DEFAULT_COLORS[key]);

  const apply = (text: string): void => {
    const result = parsePreset(text, lookOf());
    if (!result.ok) {
      setStatus({ text: describe(result), error: true });
      return;
    }
    updateSettings(result.look);
    setStatus({ text: t('settings.colors.applied'), error: false });
  };

  const copy = async (): Promise<void> => {
    const ok = await copyText(presetToJson(lookOf()));
    setStatus({
      text: ok ? t('settings.colors.copied') : t('settings.colors.error.clipboard'),
      error: !ok,
    });
  };

  const paste = async (): Promise<void> => {
    let text: string;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      setStatus({ text: t('settings.colors.error.clipboard'), error: true });
      return;
    }
    apply(text);
  };

  const save = (): void => {
    download(new Blob([presetToJson(lookOf())], { type: 'application/json' }), PRESET_FILE_NAME);
    setStatus({ text: t('settings.colors.saved', { name: PRESET_FILE_NAME }), error: false });
  };

  const load = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    try {
      apply(await file.text());
    } catch {
      setStatus({ text: t('settings.colors.error.file'), error: true });
    }
  };

  const groupTitle = (id: string): string =>
    id === 'pieces' ? t('settings.palette') : tKey(`settings.colors.group.${id}`);
  return (
    <>
      {groups.map((group) => (
        <section
          class="settings-card"
          key={group.id}
          aria-labelledby={`settings-colors-${group.id}`}
        >
          <h3 class="card-title" id={`settings-colors-${group.id}`}>
            {groupTitle(group.id)}
          </h3>
          {group.id === 'pieces' ? (
            <div
              ref={paletteMark}
              class="palette-list markable"
              role="radiogroup"
              aria-label={t('settings.palette')}
            >
              <span class="slide-mark" aria-hidden="true" />
              <button
                type="button"
                role="radio"
                aria-checked={custom}
                class={`palette-option custom-option${custom ? ' on' : ''}`}
                style={{ order: 1 }}
                onClick={() => {
                  updateSettings({ customPieceOn: true, colors: { ...colors, ...customPiece } });
                }}
              >
                <span class="palette-preview" aria-hidden="true">
                  {(['white', 'black'] as const).map((side) => (
                    <span
                      key={side}
                      dangerouslySetInnerHTML={{
                        __html: pieceSvg(
                          set,
                          set.pieces.king,
                          {
                            fill: customPiece[`${side}Fill`],
                            stroke: customPiece[`${side}Stroke`],
                          },
                          34,
                        ),
                      }}
                    />
                  ))}
                </span>
                <span>{t('settings.palette.custom')}</span>
              </button>
              {PIECE_PALETTES.map((palette) => (
                <button
                  type="button"
                  role="radio"
                  key={palette.id}
                  aria-checked={!custom && active?.id === palette.id}
                  class={`palette-option${!custom && active?.id === palette.id ? ' on' : ''}`}
                  onClick={() => {
                    updateSettings({ customPieceOn: false, colors: withPalette(colors, palette) });
                  }}
                >
                  <span class="palette-preview" aria-hidden="true">
                    {(['white', 'black'] as const).map((side) => (
                      <span
                        key={side}
                        dangerouslySetInnerHTML={{
                          __html: pieceSvg(
                            set,
                            set.pieces.king,
                            side === 'white'
                              ? {
                                  fill: palette.colors.whiteFill,
                                  stroke: palette.colors.whiteStroke,
                                }
                              : {
                                  fill: palette.colors.blackFill,
                                  stroke: palette.colors.blackStroke,
                                },
                            34,
                          ),
                        }}
                      />
                    ))}
                  </span>
                  <span>{tKey(`settings.palette.${palette.id}`)}</span>
                </button>
              ))}
            </div>
          ) : null}
          <Collapse open={group.id !== 'pieces' || custom}>
            {group.id === 'pieces' ? (
              <div class="custom-colors">
                <CustomPieces />
              </div>
            ) : null}
            <div class="color-group">
              {group.keys.map((key) => (
                <ColorField
                  key={key}
                  label={tKey(`settings.color.${key}`)}
                  tip={tKey(`settings.color.${key}.tip`)}
                  value={colors[key]}
                  defaultValue={DEFAULT_COLORS[key]}
                  onChange={(hex) => {
                    const next = { ...colors, [key]: hex };
                    if (group.id !== 'pieces') {
                      updateSettings({ colors: next });
                      return;
                    }
                    const mine = ownPieces(next);
                    updateSettings({
                      colors: next,
                      customPieceOn: true,
                      customPiece: mine,
                      customPieces: customPieces.map((p) =>
                        samePieces(p, customPiece) ? mine : p,
                      ),
                    });
                  }}
                />
              ))}
            </div>
          </Collapse>
        </section>
      ))}

      <div class="color-actions color-restore">
        <button
          type="button"
          class="btn"
          disabled={!changed}
          onClick={() => {
            updateSettings({
              colors: { ...colors, ...Object.fromEntries(keys.map((k) => [k, DEFAULT_COLORS[k]])) },
              ...(part === 'pieces' ? { customPieceOn: false } : {}),
            });
            setStatus(undefined);
          }}
        >
          {t('settings.colors.reset')}
        </button>
      </div>

      {part === 'board' ? (
        <section class="settings-card" aria-labelledby="settings-colors-presets">
          <h3 class="card-title" id="settings-colors-presets">
            {t('settings.card.presets')}
          </h3>
          <div class="color-share">
            <p class="settings-note">{t('settings.colors.share.note')}</p>
            <div class="color-actions">
              <button
                type="button"
                class="btn"
                title={t('settings.colors.copy.tip')}
                onClick={() => void copy()}
              >
                <Icon name="copy" />
                {t('settings.colors.copy')}
              </button>
              <button
                type="button"
                class="btn"
                title={t('settings.colors.paste.tip')}
                onClick={() => void paste()}
              >
                {t('settings.colors.paste')}
              </button>
              <button
                type="button"
                class="btn"
                title={t('settings.colors.save.tip')}
                onClick={save}
              >
                <Icon name="download" />
                {t('settings.colors.save')}
              </button>
              <button
                type="button"
                class="btn"
                title={t('settings.colors.load.tip')}
                onClick={() => picker.current?.click()}
              >
                <Icon name="upload" />
                {t('settings.colors.load')}
              </button>
              <input
                ref={picker}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(event) => {
                  const input = event.currentTarget;
                  void load(input.files?.[0]).then(() => {
                    input.value = '';
                  });
                }}
              />
            </div>
            <Collapse open={status !== undefined}>
              <p
                class={`color-status${lastStatus.current?.error ? ' error' : ''}`}
                role="status"
                aria-live="polite"
              >
                {lastStatus.current?.text}
              </p>
            </Collapse>
          </div>
        </section>
      ) : null}
    </>
  );
}
