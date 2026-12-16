import { useSlidingMark } from '../ui/motion';
import { PIECE_SETS, pieceSetById } from '@chezz/pieces';
import { t, tKey } from '../i18n';
import { installApp, installOffer } from '../pwa/install';
import { BOARD_THEMES, settings, updateSettings } from '../storage/settings';
import { BrandMark } from '../ui/BrandMark';
import { Icon } from '../ui/Icon';
import { Menu } from '../ui/Menu';
import { PiecePreview } from '../ui/PiecePreview';

/**
 * Brand on the left; on the right the controls of the app itself: appearance (board colours and piece set), sound and
 * settings. What can be done with games (library, import, export, editor, analysis) is in the panel. Shared by every screen.
 */
export function Topbar({ onSettings }: { onSettings: () => void }) {
  const swatchMark = useSlidingMark();
  const setsMark = useSlidingMark();
  const config = settings.value;
  const set = pieceSetById(config.pieceSet);
  return (
    <header class="topbar">
      <div class="brand">
        <BrandMark size={32} />
        <h1 class="brand-name">{t('app.name')}</h1>
      </div>
      <div class="top-actions">
        {installOffer.value && (
          <button
            type="button"
            class="icon-btn"
            title={t('topbar.install')}
            aria-label={t('topbar.install')}
            onClick={installApp}
          >
            <Icon name="download" />
          </button>
        )}
        <Menu
          title={t('topbar.appearance')}
          iconOnly
          anchorGroup
          popClass="appearance"
          label={<Icon name="palette" />}
        >
          {(close) => (
            <>
              <div class="ap-group">
                <h2 class="ap-title" id="ap-theme">
                  {t('topbar.theme')}
                </h2>
                <div
                  ref={swatchMark}
                  class="ap-swatches markable"
                  role="group"
                  aria-labelledby="ap-theme"
                >
                  <span class="slide-mark" aria-hidden="true" />
                  {BOARD_THEMES.map((theme) => (
                    <button
                      type="button"
                      aria-pressed={theme === config.boardTheme}
                      key={theme}
                      title={tKey(`settings.theme.${theme}`)}
                      aria-label={tKey(`settings.theme.${theme}`)}
                      class={`ap-swatch theme-${theme}${theme === config.boardTheme ? ' on' : ''}`}
                      onClick={() => {
                        updateSettings({ boardTheme: theme });
                        close();
                      }}
                    >
                      <span class="swatch-dot" />
                    </button>
                  ))}
                </div>
              </div>
              <div class="ap-group">
                <h2 class="ap-title" id="ap-pieces">
                  {t('topbar.pieces')}
                </h2>
                <div
                  ref={setsMark}
                  class="ap-sets markable"
                  role="group"
                  aria-labelledby="ap-pieces"
                >
                  <span class="slide-mark" aria-hidden="true" />
                  {PIECE_SETS.map((option) => (
                    <button
                      type="button"
                      aria-pressed={option.id === set.id}
                      key={option.id}
                      class={`ap-set${option.id === set.id ? ' on' : ''}`}
                      onClick={() => {
                        updateSettings({ pieceSet: option.id });
                        close();
                      }}
                    >
                      <PiecePreview set={option} size={22} />
                      <span class="ap-set-name">{option.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </Menu>
        <button
          type="button"
          class="icon-btn"
          aria-pressed={config.sound}
          title={config.sound ? t('topbar.sound.on') : t('topbar.sound.off')}
          onClick={() => {
            updateSettings({ sound: !config.sound });
          }}
        >
          <Icon name="sound" />
        </button>
        <button
          type="button"
          class="icon-btn"
          title={t('topbar.settings')}
          aria-label={t('action.settings')}
          onClick={onSettings}
        >
          <Icon name="sliders" />
        </button>
      </div>
    </header>
  );
}
