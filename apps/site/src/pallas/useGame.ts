import { useState } from 'react';
import { play, replay } from '@/pallas/engine/game';
import { gainsIn, type Gain } from '@/pallas/news';
import type { Action, Game, News } from '@/pallas/engine/state';
import { saveGame, type Saved } from '@/pallas/save';

interface Entry {
  id: number;
  news: News;
}
interface Table {
  game: Game;
  actions: Action[];
  chronicle: Entry[];
  /** What came of the last moves, to be shown as it happens. */
  news: readonly News[];
  /** What the last scoring move gave, and for what. */
  gains: readonly Gain[];
  kept: boolean;
}

const entries = (news: readonly News[], from: number) =>
  news.map((each, index): Entry => ({ id: from + index, news: each }));

/** The game on the table, saved after every move. */
export function useGame({ setup, actions }: Saved) {
  const [table, setTable] = useState<Table>(() => {
    const { news, ...replayed } = replay(setup, actions);
    return { ...replayed, chronicle: entries(news, 0), news: [], gains: [], kept: true };
  });

  /** Plays moves in order, and stops at one the rules do not allow. Returns the game after them. */
  function act(...moves: Action[]): Game {
    let { game } = table;
    const news: News[] = [];
    const played: Action[] = [];
    for (const move of moves) {
      const next = play(game, move);
      if (!next) break;
      game = next;
      news.push(...next.news);
      played.push(move);
    }
    if (played.length === 0) return game;
    const all = [...table.actions, ...played];
    const gains = gainsIn(news);
    setTable({
      game,
      actions: all,
      chronicle: [...table.chronicle, ...entries(news, table.chronicle.length)],
      news,
      gains: gains.length > 0 ? gains : table.gains,
      kept: saveGame(setup, all),
    });
    return game;
  }

  return { ...table, act };
}
