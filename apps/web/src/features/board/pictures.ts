import { loadPictures } from '@chezz/pieces';
import { signal } from '@preact/signals';
import { t } from '../../i18n';
import { toast } from '../../ui/toast';

/** Turns true once the picture pieces have arrived. Anything that draws pieces reads it, so that it draws again. */
export const picturesReady = signal(false);

export const fetchPictures = (): Promise<void> =>
  loadPictures().then(
    () => {
      picturesReady.value = true;
    },
    () => {
      toast(t('pieces.loadFailed'));
    },
  );

/** Call while rendering pieces: the component then draws again when the pictures arrive. */
export const watchPictures = (): boolean => picturesReady.value;
