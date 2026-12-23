import { detectPosition, type RasterImage } from '@chezz/vision';

/** Reads a screenshot off the page's thread, so the interface keeps moving meanwhile. */
self.onmessage = (event: MessageEvent<RasterImage>) => {
  self.postMessage(detectPosition(event.data));
};
