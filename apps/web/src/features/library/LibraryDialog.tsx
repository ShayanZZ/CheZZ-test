import { requestPersistentStorage } from '@chezz/engine';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { t, tKey } from '../../i18n';
import { Dialog } from '../../ui/Dialog';
import { Icon } from '../../ui/Icon';
import { Collapse } from '../../ui/Morph';
import { Segmented, type SegmentOption } from '../../ui/Segmented';
import { toast } from '../../ui/toast';
import { settings } from '../../storage/settings';
import { copyText, download } from '../play/board-image';
import { IMPORT_LIMIT, entriesFromPgn, joinPgn, outcomeForPerson, type LibraryGame } from './entry';
import { library } from './library';
import type { QueueProgress } from './review-queue';
import { openFromLibrary } from './open';
import { reviewQueue } from './review-run';
import {
  DEFAULT_QUERY,
  dayOf,
  queryGames,
  type LibraryQuery,
  type ResultFilter,
  type ReviewFilter,
  type SortKey,
  type SourceFilter,
  RESULTS,
  REVIEWS,
  SORTS,
  SOURCES,
} from './query';
import { readView, writeView } from './view';

const PAGE = 60;

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

function dateText(entry: LibraryGame): string {
  const [year = 0, month = 1, day = 1] = dayOf(entry).split('-').map(Number);
  return dateFormat.format(new Date(year, month - 1, day));
}

/** Names as the person knows them: "You" and the engine for their own games, the PGN's names otherwise. */
function players(entry: LibraryGame): { white: string; black: string } {
  if (entry.source === 'engine' && entry.playerColor) {
    const you = t('library.you');
    const engine = t('library.engineName', { elo: entry.level ?? 0 });
    return entry.playerColor === 'white'
      ? { white: you, black: engine }
      : { white: engine, black: you };
  }
  if (entry.source === 'local') return { white: t('play.white'), black: t('play.black') };
  return { white: entry.white, black: entry.black };
}

const movesText = (plies: number): string => {
  const n = Math.ceil(plies / 2);
  return n === 1 ? t('library.moves.one') : t('library.moves', { n });
};

const countText = (n: number): string =>
  n === 1 ? t('library.count.one') : t('library.count', { n });

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(bytes < 10 * 1024 ** 2 ? 1 : 0)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
}

function fileName(games: readonly LibraryGame[]): string {
  const first = games[0];
  if (games.length === 1 && first) {
    const { white, black } = players(first);
    const clean = (name: string): string =>
      name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
    return `CheZZ-${clean(white)}-vs-${clean(black)}-${dayOf(first)}.pgn`;
  }
  return `CheZZ-games-${new Date().toISOString().slice(0, 10)}.pgn`;
}

async function deviceUsage(): Promise<{ used: number; quota: number } | undefined> {
  try {
    const estimate = await navigator.storage.estimate();
    if (estimate.usage !== undefined && estimate.quota !== undefined && estimate.quota > 0)
      return { used: estimate.usage, quota: estimate.quota };
  } catch {
    // Not available in this browser or page: the note then shows the library only.
  }
  return undefined;
}

function StorageNote({ games }: { games: readonly LibraryGame[] }) {
  const [device, setDevice] = useState<{ used: number; quota: number } | undefined>(undefined);
  useEffect(() => {
    let current = true;
    void deviceUsage().then((usage) => {
      if (current) setDevice(usage);
    });
    return () => {
      current = false;
    };
  }, [games.length]);
  const size = games.reduce((sum, game) => sum + game.size, 0);
  return (
    <div class="lib-storage">
      <span>
        {t('library.storage', { games: countText(games.length), size: formatBytes(size) })}
      </span>
      {device ? (
        <>
          <span class="lib-meter" aria-hidden="true">
            <span
              style={{
                width: `${Math.max(2, Math.min(100, (device.used / device.quota) * 100))}%`,
              }}
            />
          </span>
          <span>
            {t('library.storage.device', {
              used: formatBytes(device.used),
              quota: formatBytes(device.quota),
            })}
          </span>
        </>
      ) : null}
    </div>
  );
}

const percent = (value: number | null): string =>
  value === null ? '–' : String(Math.round(value));

/** What the list says about the engine review of a game: the accuracy of both sides, or that one is on its way. */
function ReviewNote({
  entry,
  waiting,
  running,
}: {
  entry: LibraryGame;
  waiting: boolean;
  running: QueueProgress | undefined;
}) {
  if (running) {
    const detail =
      running.total > 0
        ? ` ${t('library.review.positions', { done: running.done, total: running.total })}`
        : '';
    return <span class="lib-review busy">{`${t('library.review.running')}${detail}`}</span>;
  }
  if (waiting) return <span class="lib-review busy">{t('library.review.queued')}</span>;
  const { review } = entry;
  if (!review) return null;
  const { white, black } = review.summary;
  // Summaries saved before a rating existed have no count for it.
  const bad = (side: typeof white): number => {
    const counts: Partial<typeof side.counts> = side.counts;
    return (counts.mistake ?? 0) + (counts.blunder ?? 0);
  };
  return (
    <span
      class="lib-review"
      title={t('library.review.accuracy.tip', {
        effort: tKey(`review.effort.${review.effort}`).toLowerCase(),
        whiteBad: bad(white),
        blackBad: bad(black),
      })}
    >
      {t('library.review.accuracy', {
        white: percent(white.accuracy),
        black: percent(black.accuracy),
      })}
    </span>
  );
}

function Row({
  entry,
  selected,
  onSelect,
  onOpen,
  onDownload,
  onDelete,
  waiting,
  running,
}: {
  entry: LibraryGame;
  selected: boolean;
  /** In the review queue, not started. */
  waiting: boolean;
  /** The game the queue is reviewing now. */
  running: QueueProgress | undefined;
  onSelect: (on: boolean) => void;
  onOpen: () => void;
  onDownload: () => void;
  onDelete: () => void;
}) {
  const { white, black } = players(entry);
  const person = outcomeForPerson(entry);
  const tone = person ?? (entry.result === '*' ? 'unfinished' : 'mark');
  const chip = person ? t(`library.out.${person}`) : tKey(`library.mark.${entry.result}`);
  const meta = [
    dateText(entry),
    movesText(entry.plies),
    entry.termination ? tKey(`result.${entry.termination}`) : undefined,
    entry.opening,
    entry.control,
  ].filter((part): part is string => part !== undefined && part !== '');
  return (
    <li class={`lib-row${selected ? ' selected' : ''}`}>
      <input
        type="checkbox"
        class="lib-check"
        checked={selected}
        aria-label={t('library.select')}
        onChange={(event) => {
          onSelect(event.currentTarget.checked);
        }}
      />
      <button type="button" class="lib-main" title={t('library.open.tip')} onClick={onOpen}>
        <span class="lib-top">
          <span class="lib-players">{t('library.vs', { white, black })}</span>
          <span class={`lib-chip tone-${tone}`}>{chip}</span>
        </span>
        <span class="lib-meta">{meta.join(' · ')}</span>
        <ReviewNote entry={entry} waiting={waiting} running={running} />
      </button>
      <span class="lib-actions">
        <button
          type="button"
          class="icon-btn small"
          title={t('library.download.tip')}
          aria-label={t('library.download')}
          onClick={onDownload}
        >
          <Icon name="download" />
        </button>
        <button
          type="button"
          class="icon-btn small"
          title={t('library.delete.tip')}
          aria-label={t('library.delete')}
          onClick={onDelete}
        >
          <Icon name="trash" />
        </button>
      </span>
    </li>
  );
}

/** The saved games: search, filter, sort, open one on the analysis board, export or delete a selection, import PGN files. */
export function LibraryDialog({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState<LibraryQuery>(readView);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [limit, setLimit] = useState(PAGE);
  const fileInput = useRef<HTMLInputElement>(null);
  // What the last action did. It sits inside the dialog: a modal dialog makes everything outside it inert, so a toast
  // could not carry an Undo button that can be pressed.
  const [notice, setNotice] = useState<{ id: number; text: string; undo?: () => void } | undefined>(
    undefined,
  );
  const [noticeOpen, setNoticeOpen] = useState(false);
  const noticeId = notice?.id;
  useEffect(() => {
    if (noticeId === undefined) return undefined;
    const timer = setTimeout(() => {
      setNoticeOpen(false);
    }, 8000);
    return () => {
      clearTimeout(timer);
    };
  }, [noticeId]);
  const say = (text: string, undo?: () => void): void => {
    setNotice({ id: Date.now(), text, ...(undo ? { undo } : {}) });
    setNoticeOpen(true);
  };

  useEffect(() => {
    void library.load();
  }, []);

  const games = library.games.value;
  const ready = library.status.value === 'ready';
  const hasGames = games.length > 0;
  // The saved games exist only in this browser: ask it not to clear them when the device runs short of space.
  useEffect(() => {
    if (hasGames) void requestPersistentStorage().catch(() => false);
  }, [hasGames]);
  const shown = useMemo(() => queryGames(games, query), [games, query]);
  const visible = shown.slice(0, limit);
  const chosen = useMemo(() => games.filter((game) => selected.has(game.id)), [games, selected]);
  const working = reviewQueue.progress.value;
  const queued = reviewQueue.pending.value;
  // The queue goes on when the dialog is closed; its end is told in a toast, which shows above any dialog.
  const review = (list: readonly LibraryGame[]): void => {
    const effort = settings.value.analysis.reviewEffort;
    const todo = list.filter((game) => game.plies > 0 && game.review?.effort !== effort);
    if (todo.length === 0) {
      say(t('library.review.nothing', { effort: tKey(`review.effort.${effort}`).toLowerCase() }));
      return;
    }
    void reviewQueue.start(todo, effort).then((result) => {
      const text = result.failed
        ? t('library.review.failed', { n: result.reviewed })
        : result.cancelled
          ? t('library.review.stopped', { n: result.reviewed })
          : result.reviewed === 1
            ? t('library.review.done.one')
            : t('library.review.done', { n: result.reviewed });
      toast(text);
      reviewQueue.dismiss();
    });
  };
  const filtered =
    query.text.trim() !== '' ||
    query.source !== 'all' ||
    query.result !== 'all' ||
    query.review !== 'all';

  const change = (patch: Partial<LibraryQuery>): void => {
    const next = { ...query, ...patch };
    setQuery(next);
    writeView(next);
    setLimit(PAGE);
  };
  const toggle = (id: string, on: boolean): void => {
    const next = new Set(selected);
    if (on) next.add(id);
    else next.delete(id);
    setSelected(next);
  };
  const allShownSelected = shown.length > 0 && shown.every((game) => selected.has(game.id));

  const remove = (ids: readonly string[]): void => {
    const removed = library.remove(ids);
    if (removed.length === 0) return;
    setSelected(new Set([...selected].filter((id) => !ids.includes(id))));
    say(
      removed.length === 1
        ? t('library.deleted.one')
        : t('library.deleted.many', { n: removed.length }),
      () => {
        library.restore(removed);
      },
    );
  };
  const save = (list: readonly LibraryGame[]): void => {
    download(new Blob([joinPgn(list)], { type: 'application/x-chess-pgn' }), fileName(list));
  };
  const open = (entry: LibraryGame): void => {
    if (openFromLibrary(entry)) onClose();
    else say(t('library.openFailed'));
  };

  const importFiles = async (files: FileList): Promise<void> => {
    let added = 0;
    let dupes = 0;
    let left = 0;
    let found = false;
    try {
      for (const file of files) {
        const read = entriesFromPgn(await file.text(), Date.now());
        // Text that is no PGN reads as one game without moves: that is "no game", not a game left out.
        if (!read || read.entries.length === 0) continue;
        found = true;
        const result = library.add(read.entries, true);
        added += result.added.length;
        dupes += result.duplicates;
        left += read.empty + read.beyondLimit;
      }
    } catch {
      say(t('library.import.failed'));
      return;
    }
    if (!found) {
      say(t('library.import.none'));
      return;
    }
    const parts = [
      added === 1 ? t('library.import.added.one') : t('library.import.added', { n: added }),
      ...(dupes > 0 ? [t('library.import.dupes', { n: dupes })] : []),
      ...(left > 0 ? [t('library.import.skipped', { n: left, limit: IMPORT_LIMIT })] : []),
    ];
    say(parts.join(' · '));
  };

  const sourceOptions: SegmentOption<SourceFilter>[] = SOURCES.map((value) => ({
    value,
    label: tKey(`library.source.${value}`),
  }));

  return (
    <Dialog
      wide
      class="library-dialog"
      title={t('library.title')}
      subtitle={t('library.subtitle')}
      onClose={onClose}
      actions={
        <>
          <button
            type="button"
            class="btn"
            title={t('library.import.tip')}
            onClick={() => {
              fileInput.current?.click();
            }}
          >
            <Icon name="upload" />
            <span>{t('library.import')}</span>
          </button>
        </>
      }
    >
      <input
        ref={fileInput}
        type="file"
        class="visually-hidden"
        accept=".pgn,.txt,text/plain,application/x-chess-pgn"
        multiple
        tabIndex={-1}
        onChange={(event) => {
          const input = event.currentTarget;
          const files = input.files;
          if (files && files.length > 0) void importFiles(files).then(() => (input.value = ''));
        }}
      />
      {ready ? (
        <>
          <div class="lib-search">
            <Icon name="search" />
            <input
              type="search"
              class="input"
              value={query.text}
              placeholder={t('library.search')}
              aria-label={t('library.search')}
              onInput={(event) => {
                change({ text: event.currentTarget.value });
              }}
            />
          </div>
          <div class="lib-filters">
            <Segmented
              label={t('library.source')}
              hideLabel
              compact
              value={query.source}
              options={sourceOptions}
              onChange={(source) => {
                change({ source });
              }}
            />
            <div class="lib-selects">
              <select
                class="input"
                aria-label={t('library.result')}
                value={query.result}
                onChange={(event) => {
                  change({ result: event.currentTarget.value as ResultFilter });
                }}
              >
                {RESULTS.map((value) => (
                  <option key={value} value={value}>
                    {tKey(`library.result.${value}`)}
                  </option>
                ))}
              </select>
              <select
                class="input"
                aria-label={t('library.reviewed')}
                value={query.review}
                onChange={(event) => {
                  change({ review: event.currentTarget.value as ReviewFilter });
                }}
              >
                {REVIEWS.map((value) => (
                  <option key={value} value={value}>
                    {t(`library.reviewed.${value}`)}
                  </option>
                ))}
              </select>
              <select
                class="input"
                aria-label={t('library.sort')}
                value={query.sort}
                onChange={(event) => {
                  change({ sort: event.currentTarget.value as SortKey });
                }}
              >
                {SORTS.map((value) => (
                  <option key={value} value={value}>
                    {tKey(`library.sort.${value}`)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div class="lib-count">
            <span role="status">
              {filtered
                ? t('library.count.filtered', { shown: shown.length, total: games.length })
                : countText(games.length)}
            </span>
            {shown.length > 0 ? (
              <button
                type="button"
                class="lib-link"
                onClick={() => {
                  setSelected(allShownSelected ? new Set() : new Set(shown.map((game) => game.id)));
                }}
              >
                {allShownSelected ? t('library.clearSelection') : t('library.selectAll')}
              </button>
            ) : null}
          </div>
          <Collapse open={noticeOpen}>
            <div class="lib-notice" role="status">
              <span>{notice?.text}</span>
              {notice?.undo ? (
                <button
                  type="button"
                  class="lib-link"
                  onClick={() => {
                    notice.undo?.();
                    setNoticeOpen(false);
                  }}
                >
                  {t('library.undo')}
                </button>
              ) : null}
            </div>
          </Collapse>
          <Collapse open={working !== undefined}>
            <div class="lib-queue" role="status">
              <span>
                {working && reviewQueue.paused.value
                  ? t('library.review.paused')
                  : working
                    ? `${t('library.review.progress', { position: working.position, of: working.of })} · ${
                        working.total > 0
                          ? t('library.review.positions', {
                              done: working.done,
                              total: working.total,
                            })
                          : t('library.review.starting')
                      }`
                    : ''}
              </span>
              <button
                type="button"
                class="lib-link"
                title={t('library.review.cancel.tip')}
                onClick={() => {
                  reviewQueue.cancel();
                }}
              >
                {t('library.review.cancel')}
              </button>
            </div>
          </Collapse>
          <Collapse open={chosen.length > 0}>
            <div class="lib-bulk">
              <strong>{t('library.selected', { n: chosen.length })}</strong>
              <span class="lib-bulk-actions">
                <button
                  type="button"
                  class="btn"
                  title={t('library.download.tip')}
                  onClick={() => {
                    save(chosen);
                  }}
                >
                  <Icon name="download" />
                  <span>{t('library.download')}</span>
                </button>
                <button
                  type="button"
                  class="btn"
                  title={t('library.copy.tip')}
                  onClick={() => {
                    void copyText(joinPgn(chosen)).then((done) => {
                      say(done ? t('library.copied') : t('export.copyFailed'));
                    });
                  }}
                >
                  <Icon name="copy" />
                  <span>{t('library.copy')}</span>
                </button>
                <button
                  type="button"
                  class="btn"
                  title={t('library.review.tip')}
                  disabled={working !== undefined}
                  onClick={() => {
                    review(chosen);
                  }}
                >
                  <Icon name="chart" />
                  <span>{t('library.review')}</span>
                </button>
                <button
                  type="button"
                  class="btn"
                  title={t('library.delete.tip')}
                  onClick={() => {
                    remove(chosen.map((game) => game.id));
                  }}
                >
                  <Icon name="trash" />
                  <span>{t('library.delete')}</span>
                </button>
              </span>
            </div>
          </Collapse>
          {games.length === 0 ? (
            <div class="lib-empty">
              <strong>{t('library.empty')}</strong>
              <span>{t('library.empty.sub')}</span>
            </div>
          ) : shown.length === 0 ? (
            <div class="lib-empty">
              <strong>{t('library.noMatch')}</strong>
              <span>{t('library.noMatch.sub')}</span>
              <button
                type="button"
                class="btn"
                onClick={() => {
                  setQuery(DEFAULT_QUERY);
                  writeView(DEFAULT_QUERY);
                }}
              >
                {t('library.showAll')}
              </button>
            </div>
          ) : (
            <ul class="lib-list">
              {visible.map((entry) => (
                <Row
                  key={entry.id}
                  entry={entry}
                  selected={selected.has(entry.id)}
                  waiting={queued.has(entry.id) && working?.id !== entry.id}
                  running={working?.id === entry.id ? working : undefined}
                  onSelect={(on) => {
                    toggle(entry.id, on);
                  }}
                  onOpen={() => {
                    open(entry);
                  }}
                  onDownload={() => {
                    save([entry]);
                  }}
                  onDelete={() => {
                    remove([entry.id]);
                  }}
                />
              ))}
            </ul>
          )}
          {shown.length > visible.length ? (
            <button
              type="button"
              class="btn lib-more"
              onClick={() => {
                setLimit(limit + PAGE);
              }}
            >
              {t('library.more')}
            </button>
          ) : null}
          {library.storeKind.value === 'memory' ? (
            <p class="lib-note warn">{t('library.memoryOnly')}</p>
          ) : null}
          {library.problem.value && library.storeKind.value !== 'memory' ? (
            <p class="lib-note warn" role="alert">
              {t('library.problem', { reason: library.problem.value })}
            </p>
          ) : null}
          <StorageNote games={games} />
        </>
      ) : (
        <p class="lib-note">{t('library.loading')}</p>
      )}
    </Dialog>
  );
}
