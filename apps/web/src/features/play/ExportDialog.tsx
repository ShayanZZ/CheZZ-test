import { useSlidingMark } from '../../ui/motion';
import { fenOf, toPgn, type Game, type Position, type Square, type TreeNode } from '@chezz/core';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { t } from '../../i18n';
import { settings } from '../../storage/settings';
import { Dialog } from '../../ui/Dialog';
import { Icon } from '../../ui/Icon';
import { Collapse, Swap } from '../../ui/Morph';
import { toast } from '../../ui/toast';
import { squaresOfUci } from '../board/geometry';
import {
  boardSvg,
  canvasBlob,
  copyText,
  createFrameRenderer,
  download,
  drawSvg,
  type FrameRenderer,
  takesPiece,
} from './board-image';
import { captureEndsAt } from '../board/capture-motion';

type Tab = 'notation' | 'image' | 'video';

const TABS: readonly { id: Tab; label: () => string; tip: () => string }[] = [
  { id: 'notation', label: () => 'PGN / FEN', tip: () => t('export.notation.tip') },
  { id: 'image', label: () => t('export.image'), tip: () => t('export.image.tip') },
  { id: 'video', label: () => t('export.video'), tip: () => t('export.video.tip') },
];

/** Milliseconds each move stays on screen in a replay clip. */
const FRAME_MS = 800;
/** Milliseconds a piece takes to glide to its new square. */
const SLIDE_MS = 380;
/** The same glide when the person steps or jumps through the clip by hand. */
const SEEK_MS = 220;
const ease = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

const squareColors = (): { light: string; dark: string } => {
  const style = getComputedStyle(document.documentElement);
  return {
    light: style.getPropertyValue('--sq-light').trim() || '#b7c4a8',
    dark: style.getPropertyValue('--sq-dark').trim() || '#6f8f68',
  };
};

interface ExportDialogProps {
  game: Game;
  /** The position being looked at: the FEN and the picture show it. */
  node: TreeNode;
  onClose: () => void;
}

/** Export: the game as PGN, the position as FEN, the board as a PNG, and a replay clip of the game. */
export function ExportDialog({ game, node, onClose }: ExportDialogProps) {
  const tabMark = useSlidingMark();
  const [tab, setTab] = useState<Tab>('notation');
  const pgn = useMemo(() => toPgn(game), [game]);
  const fen = useMemo(() => fenOf(game.position(node)), [game, node]);
  const copy = async (text: string, what: string): Promise<void> => {
    toast((await copyText(text)) ? t('export.copied', { what }) : t('export.copyFailed'));
  };

  return (
    <Dialog title={t('export.title')} subtitle={t('export.subtitle')} onClose={onClose} wide>
      <div ref={tabMark} class="dl-tabs markable" role="tablist" aria-label={t('export.format')}>
        <span class="slide-mark" aria-hidden="true" />
        {TABS.map((item) => (
          <button
            type="button"
            role="tab"
            key={item.id}
            aria-selected={item.id === tab}
            class={`dl-tab${item.id === tab ? ' on' : ''}`}
            title={item.tip()}
            onClick={() => {
              setTab(item.id);
            }}
          >
            {item.label()}
          </button>
        ))}
      </div>
      <Swap id={tab}>
        <div class="export-body">
          {tab === 'notation' ? (
            <>
              <TextExport
                text={pgn}
                what="PGN"
                tip={t('export.pgn.tip')}
                file="chezz-game.pgn"
                extension=".pgn"
                rows={7}
                copy={copy}
              />
              <TextExport
                text={fen}
                what="FEN"
                tip={t('export.fen.tip')}
                file="chezz-position.fen"
                extension=".fen"
                rows={2}
                copy={copy}
              />
            </>
          ) : null}
          {tab === 'image' ? <ImageExport game={game} node={node} /> : null}
          {tab === 'video' ? <VideoExport game={game} /> : null}
        </div>
      </Swap>
    </Dialog>
  );
}

function TextExport({
  text,
  what,
  tip,
  file,
  extension,
  rows,
  copy,
}: {
  text: string;
  what: string;
  tip: string;
  file: string;
  extension: string;
  rows: number;
  copy: (text: string, what: string) => Promise<void>;
}) {
  return (
    <div class="export-block">
      <div class="export-block-title" title={tip}>
        {what}
      </div>
      <textarea
        class="import-text export-text"
        readOnly
        rows={rows}
        spellcheck={false}
        value={text}
        aria-label={what}
      />
      <div class="export-actions">
        <button
          type="button"
          class="btn"
          onClick={() => {
            void copy(text, what);
          }}
        >
          <Icon name="copy" />
          <span>{t('export.copy', { what })}</span>
        </button>
        <button
          type="button"
          class="btn"
          onClick={() => {
            download(new Blob([text], { type: 'text/plain' }), file);
          }}
        >
          <Icon name="download" />
          <span>{t('export.download', { what: extension })}</span>
        </button>
      </div>
    </div>
  );
}

function ImageExport({ game, node }: { game: Game; node: TreeNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const { light, dark } = squareColors();
    void drawSvg(
      el,
      boardSvg({
        position: game.position(node),
        lastMove: node.parent ? squaresOfUci(node.uci) : undefined,
        pieceSetId: settings.value.pieceSet,
        light,
        dark,
      }),
    );
  }, [game, node]);
  return (
    <>
      <canvas ref={canvas} class="export-canvas" width={800} height={800} />
      <div class="export-actions">
        <button
          type="button"
          class="btn"
          onClick={() => {
            const el = canvas.current;
            if (!el) return;
            void (async () => {
              const blob = await canvasBlob(el);
              try {
                if (!blob) throw new Error('no image');
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                toast(t('export.copied', { what: t('export.image') }));
              } catch {
                toast(t('export.copyFailed'));
              }
            })();
          }}
        >
          <Icon name="copy" />
          <span>{t('export.image.copy')}</span>
        </button>
        <button
          type="button"
          class="btn"
          onClick={() => {
            const el = canvas.current;
            if (!el) return;
            void canvasBlob(el).then((blob) => {
              if (blob) download(blob, 'chezz-board.png');
            });
          }}
        >
          <Icon name="download" />
          <span>{t('export.download', { what: '.png' })}</span>
        </button>
      </div>
    </>
  );
}

/** Picks the recording format the browser can make: MP4 where offered, else WebM. */
const recorderType = (wanted: 'webm' | 'mp4'): string | undefined => {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates =
    wanted === 'mp4'
      ? ['video/mp4;codecs=avc1', 'video/mp4']
      : // VP8 first: a software VP9 encoder cannot keep up with a canvas that changes every frame and silently drops most of
        // them, so the glides vanished from the clip. VP8 plays everywhere WebM does.
        ['video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/webm'];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
};

function VideoExport({ game }: { game: Game }) {
  const frames = useMemo(() => {
    const line = game.tree.mainline();
    const list: { position: Position; lastMove: [Square, Square] | undefined }[] = [
      { position: game.position(game.tree.root), lastMove: undefined },
      ...line.map((node) => ({
        position: game.position(node),
        lastMove: squaresOfUci(node.uci),
      })),
    ];
    return list;
  }, [game]);
  const total = frames.length - 1;
  const canvas = useRef<HTMLCanvasElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<[number, number]>([0, total]);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState<number | undefined>();
  const colors = useMemo(squareColors, []);
  /** The frame on the canvas, and which animation owns the canvas (a newer one stops the older). */
  const shown = useRef(0);
  const owner = useRef(0);
  const recording = useRef(false);
  /**
   * While a clip is recorded this pushes the canvas into the video. The recorder is fed by hand (`requestFrame`) right after each
   * picture is drawn, so every animation frame of a glide becomes one video frame at a steady rate.
   */
  const pushFrame = useRef<(() => void) | undefined>(undefined);
  /** Pieces and squares prepared once for the canvas (see `createFrameRenderer`); drawing a frame with it is nearly free. */
  const [renderer, setRenderer] = useState<FrameRenderer>();
  /** Preparing the pieces failed; `attempt` runs it again. Until the renderer exists nothing can be drawn or recorded. */
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const pieceSet = settings.value.pieceSet;
  useEffect(() => {
    let current = true;
    setFailed(false);
    createFrameRenderer({ pieceSetId: pieceSet, ...colors, size: 640 }).then(
      (next) => {
        if (current) setRenderer(() => next);
      },
      () => {
        if (current) setFailed(true);
      },
    );
    return () => {
      current = false;
    };
  }, [pieceSet, colors, attempt]);

  const draw = (
    target: HTMLCanvasElement,
    i: number,
    from?: number,
    amount = 1,
    capture?: { elapsedMs: number; slideMs: number },
  ): void => {
    const frame = frames[i];
    const context = target.getContext('2d');
    if (!frame || !context || !renderer) return;
    const before = from !== undefined && (amount < 1 || capture) ? frames[from] : undefined;
    renderer(context, {
      position: frame.position,
      lastMove: frame.lastMove,
      ...(before ? { slide: { from: before.position, progress: amount } } : {}),
      ...(capture ? { capture } : {}),
    });
    pushFrame.current?.();
  };

  /** Runs `step` on the next animation frame, or after 50 ms where frames are paused (a background tab), whichever is first. */
  const tick = (step: (now: number) => void): void => {
    let fired = false;
    const run = (): void => {
      if (fired) return;
      fired = true;
      window.clearTimeout(timer);
      step(performance.now());
    };
    const timer = window.setTimeout(run, 50);
    requestAnimationFrame(run);
  };

  /**
   * Glides the pieces from the frame on the canvas to frame `to`, in either direction and over any distance, following the
   * clock: a slow device drops frames but never makes the glide longer.
   */
  const glide = (target: HTMLCanvasElement, to: number, ms: number): Promise<void> =>
    new Promise((resolve) => {
      const mine = ++owner.current;
      const from = shown.current;
      if (from === to) {
        draw(target, to);
        resolve();
        return;
      }
      const started = performance.now();
      // Only a single step forwards can take a piece; its effect runs on after the pieces have arrived.
      const before = frames[from];
      const after = frames[to];
      const takes =
        to === from + 1 &&
        before !== undefined &&
        after !== undefined &&
        takesPiece(before.position, after.position, 'white');
      const length = takes ? Math.max(ms, captureEndsAt(ms)) : ms;
      const step = (now: number): void => {
        if (owner.current !== mine) {
          resolve();
          return;
        }
        const elapsed = Math.max(0, now - started);
        const done = Math.min(1, elapsed / ms);
        if (done >= 1) shown.current = to;
        if (elapsed >= length) {
          draw(target, to);
          resolve();
          return;
        }
        draw(
          target,
          to,
          from,
          done >= 1 ? 1 : ease(done),
          takes ? { elapsedMs: elapsed, slideMs: ms } : undefined,
        );
        tick(step);
      };
      tick(step);
    });

  useEffect(() => {
    const target = canvas.current;
    if (!target || !renderer || recording.current) return;
    void glide(target, index, playing ? SLIDE_MS : SEEK_MS);
  }, [index, renderer]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setIndex((current) => {
        if (current >= range[1]) {
          setPlaying(false);
          return current;
        }
        return current + 1;
      });
    }, FRAME_MS);
    return () => {
      window.clearInterval(id);
    };
  }, [playing, range]);

  const record = async (format: 'webm' | 'mp4'): Promise<void> => {
    const target = canvas.current;
    const type = recorderType(format);
    // The buttons are disabled until the pieces are ready; a clip made without them would be empty.
    if (!renderer) return;
    if (!target || !type) {
      toast(t('export.video.unsupported', { format: format.toUpperCase() }));
      return;
    }
    setPlaying(false);
    recording.current = true;
    setProgress(0);
    const stream = target.captureStream(0);
    const [track] = stream.getVideoTracks() as CanvasCaptureMediaStreamTrack[];
    pushFrame.current = () => {
      track?.requestFrame();
    };
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6_000_000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    const finished = new Promise<void>((resolve) => {
      recorder.onstop = () => {
        resolve();
      };
    });
    const [start, end] = range;
    owner.current++;
    shown.current = start;
    draw(target, start);
    setIndex(start);
    recorder.start();
    for (let i = start; i <= end; i++) {
      const arrived = performance.now();
      if (i > start) {
        await glide(target, i, SLIDE_MS);
        setIndex(i);
      }
      setProgress((i - start) / Math.max(1, end - start));
      // Hold the position, drawing it again about ten times a second: the recorder leaves out a picture that was not
      // redrawn, so asking for the same frame again would cut the hold (and the last position) out of the clip.
      const until = arrived + (i === end ? FRAME_MS * 1.5 : FRAME_MS);
      while (performance.now() < until) {
        draw(target, i);
        await new Promise((resolve) =>
          setTimeout(resolve, Math.min(100, Math.max(0, until - performance.now()))),
        );
      }
    }
    // One more frame, which marks the end of the last position's hold.
    draw(target, end);
    recorder.stop();
    await finished;
    pushFrame.current = undefined;
    recording.current = false;
    setProgress(undefined);
    download(new Blob(chunks, { type }), `chezz-game.${format}`);
  };

  // The trim bar: drag the two handles to choose the clip, press anywhere on the bar to move the playhead.
  const drag = useRef<'start' | 'end' | undefined>(undefined);
  const place = (event: PointerEvent): number => {
    const box = bar.current?.getBoundingClientRect();
    if (!box || box.width === 0) return 0;
    return Math.round(Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)) * total);
  };
  const moveHandle = (event: PointerEvent): void => {
    if (!drag.current) return;
    const at = place(event);
    if (drag.current === 'start') {
      const start = Math.min(at, range[1]);
      setRange([start, range[1]]);
      setIndex(start);
    } else {
      const end = Math.max(at, range[0]);
      setRange([range[0], end]);
      setIndex(end);
    }
  };
  const grab = (which: 'start' | 'end') => (event: PointerEvent) => {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag.current = which;
    setPlaying(false);
    event.stopPropagation();
    event.preventDefault();
  };
  const release = (): void => {
    drag.current = undefined;
  };

  if (total === 0) return <p class="muted">{t('export.video.empty')}</p>;
  const busy = progress !== undefined;
  const preparing = !renderer;
  const left = (range[0] / total) * 100;
  const right = (range[1] / total) * 100;
  return (
    <>
      <canvas ref={canvas} class="export-canvas video" width={640} height={640} />
      <div class="vp-transport">
        <button
          type="button"
          class="vp-btn"
          title={t('action.previous')}
          aria-label={t('action.previous')}
          disabled={busy || preparing}
          onClick={() => {
            setPlaying(false);
            setIndex((i) => Math.max(0, i - 1));
          }}
        >
          <Icon name="prev" />
        </button>
        <button
          type="button"
          class={`vp-btn${playing ? ' on' : ''}`}
          title={playing ? t('export.video.pause') : t('export.video.play')}
          aria-label={playing ? t('export.video.pause') : t('export.video.play')}
          disabled={busy || preparing}
          onClick={() => {
            if (!playing && index >= range[1]) setIndex(range[0]);
            setPlaying(!playing);
          }}
        >
          <Icon name={playing ? 'pause' : 'play'} />
        </button>
        <button
          type="button"
          class="vp-btn"
          title={t('action.next')}
          aria-label={t('action.next')}
          disabled={busy || preparing}
          onClick={() => {
            setPlaying(false);
            setIndex((i) => Math.min(total, i + 1));
          }}
        >
          <Icon name="next" />
        </button>
      </div>
      <div class="vp-label">
        {t('export.video.label', { i: index, n: total, a: range[0], b: range[1] })}
      </div>
      <div
        ref={bar}
        class="trimbar"
        onPointerDown={(event) => {
          if (busy || drag.current) return;
          setPlaying(false);
          setIndex(place(event));
        }}
      >
        <div class="trim-region" style={{ left: `${left}%`, right: `${100 - right}%` }} />
        <div
          class="trim-handle"
          role="slider"
          aria-label={t('export.video.from', { n: range[0] })}
          aria-valuemin={0}
          aria-valuemax={range[1]}
          aria-valuenow={range[0]}
          style={{ left: `calc(${left}% - 6px)` }}
          onPointerDown={grab('start')}
          onPointerMove={moveHandle}
          onPointerUp={release}
          onPointerCancel={release}
        />
        <div
          class="trim-handle"
          role="slider"
          aria-label={t('export.video.to', { n: range[1] })}
          aria-valuemin={range[0]}
          aria-valuemax={total}
          aria-valuenow={range[1]}
          style={{ left: `calc(${right}% - 6px)` }}
          onPointerDown={grab('end')}
          onPointerMove={moveHandle}
          onPointerUp={release}
          onPointerCancel={release}
        />
        <div class="playhead" style={{ left: `calc(${(index / total) * 100}% - 1px)` }} />
      </div>
      <Collapse open={busy}>
        <div
          class="vp-progress"
          role="progressbar"
          aria-valuenow={Math.round((progress ?? 0) * 100)}
        >
          <div
            class="vp-progress-fill"
            style={{ width: `${Math.round((progress ?? 0) * 100)}%` }}
          />
        </div>
        <div class="vp-progress-label">
          {t('export.video.recording', { p: Math.round((progress ?? 0) * 100) })}
        </div>
      </Collapse>
      <Collapse open={preparing}>
        <div class="vp-progress-label" role="status">
          {failed ? (
            <>
              <span>{t('export.video.failed')} </span>
              <button
                type="button"
                class="btn"
                onClick={() => {
                  setAttempt((n) => n + 1);
                }}
              >
                <span>{t('export.video.retry')}</span>
              </button>
            </>
          ) : (
            t('export.video.preparing')
          )}
        </div>
      </Collapse>
      <div class="export-actions">
        <button
          type="button"
          class="btn"
          disabled={busy || preparing}
          title={preparing && !failed ? t('export.video.preparing') : undefined}
          onClick={() => {
            void record('webm');
          }}
        >
          <Icon name="download" />
          <span>{t('export.video.webm')}</span>
        </button>
        <button
          type="button"
          class="btn"
          disabled={busy || preparing}
          title={preparing && !failed ? t('export.video.preparing') : undefined}
          onClick={() => {
            void record('mp4');
          }}
        >
          <Icon name="download" />
          <span>{t('export.video.mp4')}</span>
        </button>
      </div>
    </>
  );
}
