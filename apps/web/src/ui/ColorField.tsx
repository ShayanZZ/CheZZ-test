import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '../i18n';
import { hslToRgb, hsvToRgb, parseHex, rgbToHsl, rgbToHsv, toHex } from './colour-math';
import type { Hsv, Rgb } from './colour-math';
import { Collapse } from './Morph';
import { Segmented } from './Segmented';

type Format = 'hex' | 'rgb' | 'hsl';

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/**
 * A colour field: a row with the colour and its hex code that opens an in-app picker. The picker has a square for saturation
 * and brightness, a hue slider and three clearly labelled tabs (HEX, RGB, HSL) for typing a value; it opens on HEX. It replaces
 * the browser's own colour dialog, whose switch between the formats is a tiny icon that is easy to miss.
 */
export function ColorField({
  label,
  tip,
  value,
  defaultValue,
  onChange,
}: {
  defaultValue: string;
  label: string;
  tip?: string;
  /** `#rrggbb`. */
  value: string;
  onChange: (hex: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<Format>('hex');
  const rgb: Rgb = parseHex(value) ?? { r: 0, g: 0, b: 0 };
  const [hsv, setHsv] = useState<Hsv>(() => rgbToHsv(rgb));
  const [hexText, setHexText] = useState(value.toLowerCase());
  const root = useRef<HTMLDivElement>(null);

  // A value that changes from outside (a preset, a reset) moves the picker; the hue of a grey is kept while the person drags.
  useEffect(() => {
    const parsed = parseHex(value);
    if (!parsed) return;
    setHexText(toHex(parsed));
    if (toHex(hsvToRgb(hsv)) !== toHex(parsed)) setHsv(rgbToHsv(parsed));
  }, [value]);

  // Close on a press outside or on Escape (which must not close the settings dialog as well).
  useEffect(() => {
    if (!open) return undefined;
    const down = (event: PointerEvent) => {
      const el = event.target as HTMLElement;
      const box = el.getBoundingClientRect();
      // A press on a scrollbar scrolls the page; it is not a press outside the picker.
      if (
        event.clientX >= box.left + el.clientLeft + el.clientWidth ||
        event.clientY >= box.top + el.clientTop + el.clientHeight
      ) {
        if (el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth) return;
      }
      if (!root.current?.contains(el)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    };
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key, true);
    };
  }, [open]);

  const commitHsv = (next: Hsv) => {
    setHsv(next);
    const hex = toHex(hsvToRgb(next));
    setHexText(hex);
    onChange(hex);
  };
  const commitRgb = (next: Rgb) => {
    const converted = rgbToHsv(next);
    commitHsv({ ...converted, h: converted.s === 0 ? hsv.h : converted.h });
  };

  const pickSquare = (event: PointerEvent) => {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    commitHsv({
      h: hsv.h,
      s: clamp((event.clientX - box.left) / box.width, 0, 1),
      v: 1 - clamp((event.clientY - box.top) / box.height, 0, 1),
    });
  };

  const hsl = rgbToHsl(rgb);
  const numberField = (name: string, current: number, max: number, set: (n: number) => void) => (
    <label>
      <span>{name}</span>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={max}
        value={current}
        onInput={(event) => {
          const text = event.currentTarget.value;
          if (text === '' || Number.isNaN(Number(text))) return;
          set(clamp(Math.round(Number(text)), 0, max));
        }}
      />
    </label>
  );

  return (
    <div class="color-field-wrap" ref={root}>
      <button
        type="button"
        class="color-field"
        aria-expanded={open}
        title={tip}
        onClick={() => {
          setOpen(!open);
          if (!open) setFormat('hex');
        }}
      >
        <span class="color-label">{label}</span>
        <span class="swatch" style={{ background: value }} aria-hidden="true" />
        <span class="hex">{value}</span>
      </button>
      <Collapse open={open}>
        <div class="color-panel" role="group" aria-label={label}>
          <div
            class="color-sv"
            aria-hidden="true"
            style={{ '--hue': String(Math.round(hsv.h)) }}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              pickSquare(event);
            }}
            onPointerMove={(event) => {
              if (event.buttons & 1) pickSquare(event);
            }}
          >
            <span class="thumb" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }} />
          </div>
          <input
            class="color-hue"
            type="range"
            min={0}
            max={360}
            value={Math.round(hsv.h)}
            aria-label={t('settings.picker.hue')}
            onInput={(event) => {
              commitHsv({ ...hsv, h: Number(event.currentTarget.value) });
            }}
          />
          <Segmented<Format>
            label={t('settings.picker.format')}
            hideLabel
            value={format}
            options={[
              { value: 'hex', label: t('settings.picker.hex') },
              { value: 'rgb', label: t('settings.picker.rgb') },
              { value: 'hsl', label: t('settings.picker.hsl') },
            ]}
            onChange={setFormat}
          />
          {format === 'hex' && (
            <label class="color-hex-row">
              <span>{t('settings.picker.hexCode')}</span>
              <input
                class="color-hex"
                type="text"
                spellcheck={false}
                autocomplete="off"
                maxLength={7}
                value={hexText}
                onInput={(event) => {
                  const text = event.currentTarget.value;
                  setHexText(text);
                  const parsed = parseHex(text);
                  if (parsed) commitRgb(parsed);
                }}
                onBlur={() => {
                  setHexText(toHex(rgb));
                }}
              />
            </label>
          )}
          {format === 'rgb' && (
            <div class="color-inputs">
              {numberField(t('settings.picker.red'), rgb.r, 255, (r) => {
                commitRgb({ ...rgb, r });
              })}
              {numberField(t('settings.picker.green'), rgb.g, 255, (g) => {
                commitRgb({ ...rgb, g });
              })}
              {numberField(t('settings.picker.blue'), rgb.b, 255, (b) => {
                commitRgb({ ...rgb, b });
              })}
            </div>
          )}
          {format === 'hsl' && (
            <div class="color-inputs">
              {numberField(t('settings.picker.hue'), hsl.h, 360, (h) => {
                commitRgb(hslToRgb({ ...hsl, h }));
              })}
              {numberField(t('settings.picker.saturation'), hsl.s, 100, (s) => {
                commitRgb(hslToRgb({ ...hsl, s }));
              })}
              {numberField(t('settings.picker.lightness'), hsl.l, 100, (l) => {
                commitRgb(hslToRgb({ ...hsl, l }));
              })}
            </div>
          )}
          <button
            type="button"
            class="btn"
            disabled={value.toLowerCase() === defaultValue.toLowerCase()}
            onClick={() => {
              onChange(defaultValue);
            }}
          >
            {t('settings.picker.reset')}
          </button>
        </div>
      </Collapse>
    </div>
  );
}
