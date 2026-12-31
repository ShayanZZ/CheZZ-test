import { t } from '../../i18n';
import { DEFAULT_COLORS, ownPieces, samePieces, type OwnPieces } from '../../storage/colors';
import { settings, updateSettings } from '../../storage/settings';

/** The saved custom piece colors, with the same reset, add and remove as the custom boards. */
export function CustomPieces() {
  const { colors, customPiece, customPieces } = settings.value;
  const base = ownPieces(DEFAULT_COLORS);
  const use = (next: OwnPieces, list: readonly OwnPieces[] = customPieces) => {
    updateSettings({
      customPieceOn: true,
      customPiece: next,
      customPieces: list,
      colors: { ...colors, ...next },
    });
  };
  return (
    <>
      <div class="custom-saved" role="group" aria-label={t('settings.customPieces.saved')}>
        {customPieces.map((saved, i) => (
          <button
            type="button"
            key={i}
            class="custom-chip"
            aria-pressed={samePieces(saved, customPiece)}
            aria-label={`${t('settings.customPieces.saved')} ${i + 1}`}
            style={{ '--sq-light': saved.whiteFill, '--sq-dark': saved.blackFill }}
            onClick={() => {
              use(saved);
            }}
          >
            <span class="swatch-dot" />
          </button>
        ))}
      </div>
      <div class="custom-actions">
        <button
          type="button"
          class="btn"
          onClick={() => {
            use(
              base,
              customPieces.map((p) => (samePieces(p, customPiece) ? base : p)),
            );
          }}
        >
          {t('settings.custom.reset')}
        </button>
        <button
          type="button"
          class="btn"
          title={t('settings.customPieces.add.tip')}
          disabled={customPieces.some((p) => samePieces(p, base))}
          onClick={() => {
            use(base, [...customPieces, base]);
          }}
        >
          {t('settings.customPieces.add')}
        </button>
        <button
          type="button"
          class="btn"
          title={t('settings.customPieces.remove.tip')}
          disabled={customPieces.length < 2}
          onClick={() => {
            const rest = customPieces.filter((p) => !samePieces(p, customPiece));
            const next = rest[rest.length - 1];
            if (next) use(next, rest);
          }}
        >
          {t('settings.customPieces.remove')}
        </button>
      </div>
    </>
  );
}
