import { signal } from '@preact/signals';

/** Whether the game library dialog is open. Any screen can open it (the button is in the top bar). */
export const libraryOpen = signal(false);
