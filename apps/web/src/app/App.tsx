import { useSignalEffect } from '@preact/signals';
import { pieceSetById } from '@chezz/pieces';
import { useEffect, useMemo, useState, useRef } from 'preact/hooks';
import { sounds } from '../audio/sounds';
import { engineState, warmUpEngine } from '../engine/engine-service';
import { watchTopFit } from './top-fit';
import { AnalysisScreen } from '../features/analysis/AnalysisScreen';
import { analysis, heatPrompt } from '../features/analysis/store';
import { HeatNotice } from '../features/analysis/HeatNotice';
import { watchPictures } from '../features/board/pictures';
import { installPieceSprite } from '../features/board/sprite';
import { LibraryDialog } from '../features/library/LibraryDialog';
import { library } from '../features/library/library';
import { libraryOpen } from '../features/library/state';
import { PlayScreen } from '../features/play/PlayScreen';
import { HomeScreen } from '../features/play/HomeScreen';
import { NewGameDialog } from '../features/play/NewGameDialog';
import { pendingGame, session } from '../features/play/store';
import { SettingsDialog, type SettingsSection } from '../features/settings/SettingsDialog';
import { t } from '../i18n';
import { applyPendingUpdate, offlineReady, updateReady } from '../pwa/register';
import { applyColors } from '../storage/colors';
import { settings } from '../storage/settings';
import { ToastHost, pinToast, toast, unpinToast } from '../ui/toast';
import { track } from '../ui/track';
import { TooltipHost } from '../ui/Tooltip';
import { transitioning } from '../ui/transition';

export function App() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection | undefined>(undefined);
  const current = session.value;
  const analysing = analysis.value;

  // Piece artwork and board colors follow the settings.
  useSignalEffect(() => {
    const set = pieceSetById(settings.value.pieceSet);
    // Read so that the symbols are drawn again when the picture pieces arrive.
    watchPictures();
    installPieceSprite(set);
    // A set that looks the same from either side gets a shadow without a direction (see board.css).
    document.documentElement.dataset.pieces = set.symmetric ? 'symmetric' : 'standard';
    document.documentElement.dataset.theme = settings.value.boardTheme;
    // The custom board's colors are always defined, so its swatch can show them while another board is in use.
    const { light, dark } = settings.value.customBoard;
    document.documentElement.style.setProperty('--custom-light', light);
    document.documentElement.style.setProperty('--custom-dark', dark);
    applyColors(document.documentElement, settings.value.colors);
    // Which engine build is running (or its state): visible to tests and when diagnosing a problem report.
    document.documentElement.dataset.engine = engineState.value.build ?? engineState.value.status;
  });

  // The board column uses the top of the window wherever the brand and the buttons leave room (see `top-fit.ts`).
  const topFit = useMemo(watchTopFit, []);
  useEffect(
    () => () => {
      topFit.stop();
    },
    [topFit],
  );
  // The sound set follows the setting (its files are decoded the first time they are used).
  useSignalEffect(() => {
    sounds.use(settings.value.soundSet);
  });
  useSignalEffect(() => {
    track(session.value, analysis.value, settings.value.pieceSet);
    topFit.schedule();
  });

  useEffect(() => {
    // Browsers allow audio only after a gesture; the first tap or key press unlocks it.
    const unlock = (): void => {
      sounds.unlock();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    warmUpEngine();
    // Games finished before the person opens the library are written as soon as it is ready.
    void library.load();
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Offline readiness and updates. On the start screen nothing can be lost (an unfinished game is saved and offered
  // again), so a waiting update is applied at once; during a game or an analysis it is offered with a toast that
  // stays until it is used, and is applied as soon as the person is back on the start screen.
  const updateDeferred = useRef(false);
  useSignalEffect(() => {
    if (!updateReady.value) {
      if (offlineReady.value) toast(t('pwa.offlineReady'));
      return undefined;
    }
    const startScreen =
      session.value === undefined && analysis.value === undefined && !transitioning.value;
    if (startScreen) {
      unpinToast();
      toast(t('pwa.updating'), { ms: 2000 });
      const timer = setTimeout(() => void applyPendingUpdate(), 500);
      return () => {
        clearTimeout(timer);
      };
    }
    if (!updateDeferred.current) {
      pinToast(t('pwa.updateAvailable'), [
        { label: t('pwa.updateAction'), run: () => void applyPendingUpdate() },
        {
          label: t('pwa.updateLater'),
          run: () => {
            updateDeferred.current = true;
            unpinToast();
          },
        },
      ]);
    }
    return undefined;
  });

  const openSettings = (section?: SettingsSection): void => {
    // Only a named section is kept: a click handler that passes its event on must not become one.
    setSettingsSection(section === 'engine' ? section : undefined);
    setSettingsOpen(true);
  };
  return (
    <>
      <div class="bg-glyph g1" aria-hidden="true">
        ♞
      </div>
      <div class="bg-glyph g2" aria-hidden="true">
        ♛
      </div>
      {/* The analysis board covers the game or home screen, which stay mounted underneath so nothing is lost. */}
      <div hidden={analysing !== undefined}>
        {current ? (
          <PlayScreen key={current.id} session={current} onSettings={openSettings} />
        ) : (
          <HomeScreen onSettings={openSettings} />
        )}
      </div>
      {analysing ? (
        <AnalysisScreen key={analysing.id} session={analysing} onSettings={openSettings} />
      ) : null}
      {pendingGame.value ? (
        <NewGameDialog
          game={pendingGame.value}
          onClose={() => {
            pendingGame.value = undefined;
          }}
        />
      ) : null}
      {libraryOpen.value ? (
        <LibraryDialog
          onClose={() => {
            libraryOpen.value = false;
          }}
        />
      ) : null}
      {heatPrompt.value ? <HeatNotice onOpen={heatPrompt.value} /> : null}
      <TooltipHost />
      <ToastHost />
      {settingsOpen ? (
        <SettingsDialog
          section={settingsSection}
          onClose={() => {
            setSettingsOpen(false);
          }}
        />
      ) : null}
    </>
  );
}
