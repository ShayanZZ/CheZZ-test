import { Game } from '@chezz/core';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { t } from '../../i18n';
import { Collapse } from '../../ui/Morph';
import { stateFromFen, type EditorState } from './model';

interface Line {
  eco: string;
  name: string;
  moves: string;
}
const MAX_SHOWN = 200;

/** Every named opening as a preset. Without a search it lists the main families; a search covers all of them. */
export function OpeningPicker({ onPick }: { onPick: (state: EditorState) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [lines, setLines] = useState<readonly Line[]>([]);

  useEffect(() => {
    if (!open || lines.length > 0) return;
    void import('@chezz/analysis/opening-lines').then(({ OPENING_LINES }) => {
      setLines(
        OPENING_LINES.split('\n').map((row) => {
          const [eco = '', name = '', moves = ''] = row.split('|');
          return { eco, name, moves };
        }),
      );
    });
  }, [open, lines.length]);

  const families = useMemo(() => {
    const found = new Map<string, Line>();
    for (const line of lines) {
      const known = found.get(line.name);
      if (!line.name.includes(':') && (!known || line.moves.length < known.moves.length))
        found.set(line.name, line);
    }
    return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [lines]);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches =
    words.length === 0
      ? families
      : lines.filter((line) => {
          const text = `${line.eco} ${line.name}`.toLowerCase();
          return words.every((word) => text.includes(word));
        });

  const pick = (line: Line) => {
    const game = Game.standard();
    for (const move of line.moves.split(' ')) game.playUci(move);
    const fen = game.tree.mainline().at(-1)?.fen;
    const state = fen ? stateFromFen(fen) : undefined;
    if (!state) return;
    onPick(state);
    setOpen(false);
  };

  return (
    <div class="ed-openings">
      <button
        type="button"
        class="btn small"
        aria-expanded={open}
        title={t('editor.openings.tip')}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {t('editor.openings')}
      </button>
      <Collapse open={open}>
        <div class="op-panel">
          <input
            class="input"
            type="search"
            aria-label={t('editor.openings.search')}
            placeholder={t('editor.openings.search')}
            value={query}
            onInput={(event) => {
              setQuery(event.currentTarget.value);
            }}
          />
          <div class="op-list">
            {matches.slice(0, MAX_SHOWN).map((line) => (
              <button
                type="button"
                class="op-row"
                key={`${line.eco}${line.name}${line.moves}`}
                onClick={() => {
                  pick(line);
                }}
              >
                <span class="op-eco">{line.eco}</span>
                <span>{line.name}</span>
              </button>
            ))}
          </div>
          <p class="note">
            {t('editor.openings.count', {
              shown: Math.min(matches.length, MAX_SHOWN),
              total: lines.length,
            })}
          </p>
        </div>
      </Collapse>
    </div>
  );
}
