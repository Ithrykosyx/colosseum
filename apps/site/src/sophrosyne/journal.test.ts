import { afterEach, describe, expect, it } from 'vitest';
import {
  changeDay,
  checkInsOn,
  deleteGoal,
  EMPTY,
  goalsOn,
  journalStore,
  knownTriggers,
  standing,
  stopCheckIn,
  type CheckIn,
  type Goal,
  type Journal,
  type Outcome,
} from '@/sophrosyne/journal';

const TODAY = '2026-12-24'; // A Thursday.
const goal: Goal = {
  id: 'g',
  name: 'Read',
  kind: 'build',
  why: '',
  days: [0, 1, 2, 3, 4, 5, 6],
  created: '2026-12-01',
  ended: null,
};
const checkIn: CheckIn = { ...goal, id: 'c', name: 'Evening', time: '21:00' };

function marked(outcomes: Record<string, Outcome>, of: Goal = goal): Journal {
  return Object.entries(outcomes).reduce<Journal>(
    (journal, [day, outcome]) =>
      changeDay(journal, day, { marks: { [of.id]: { outcome, urge: null } } }),
    { ...EMPTY, goals: [of] },
  );
}

afterEach(() => {
  journalStore.clear();
});

describe('standing', () => {
  it('counts a hard day as held, and keeps the best streak after a slip', () => {
    const journal = marked({
      '2026-12-18': 'held',
      '2026-12-19': 'struggled',
      '2026-12-20': 'held',
      '2026-12-21': 'slipped',
      '2026-12-22': 'held',
      '2026-12-23': 'held',
    });
    const recentGoal = { ...goal, created: '2026-12-18' };
    expect(standing(journal, recentGoal, TODAY)).toEqual({
      current: 2,
      best: 3,
      held: 5,
      recent: 6,
    });
  });

  it('waits for today, but not for a day left blank before it', () => {
    expect(standing(marked({ '2026-12-23': 'held' }), goal, TODAY).current).toBe(1);
    expect(standing(marked({ '2026-12-22': 'held' }), goal, TODAY).current).toBe(0);
    expect(standing(marked({ '2026-12-24': 'slipped' }), goal, TODAY).current).toBe(0);
  });

  it('passes over days the goal does not apply to', () => {
    const weekly = { ...goal, days: [1, 3], created: '2026-12-16' };
    const journal = marked(
      { '2026-12-16': 'held', '2026-12-21': 'held', '2026-12-23': 'held' },
      weekly,
    );
    expect(standing(journal, weekly, TODAY)).toEqual({ current: 3, best: 3, held: 3, recent: 3 });
  });

  it('looks back 30 days, and further for the best streak', () => {
    const journal = marked({
      '2026-11-23': 'held',
      '2026-11-24': 'held',
      '2026-11-25': 'held',
    });
    expect(standing(journal, goal, TODAY)).toMatchObject({ best: 3, held: 1 });
  });

  it('stops counting blank days once a goal has ended', () => {
    const ended = { ...goal, created: '2026-12-10', ended: '2026-12-12' };
    const journal = marked({ '2026-12-10': 'held', '2026-12-11': 'held' }, ended);
    expect(standing(journal, ended, TODAY)).toEqual({ current: 2, best: 2, held: 2, recent: 2 });
  });
});

describe('what a day shows', () => {
  it('offers goals for days before they were added, but check-ins only from then on', () => {
    const journal = { ...EMPTY, goals: [goal], checkIns: [checkIn] };
    expect(goalsOn(journal, '2026-11-30')).toEqual([goal]);
    expect(checkInsOn(journal, '2026-11-30')).toEqual([]);
    expect(checkInsOn(journal, '2026-12-01')).toEqual([checkIn]);
  });

  it('keeps an ended goal on the days it was marked', () => {
    const ended = { ...goal, ended: '2026-12-10' };
    const journal = marked({ '2026-12-20': 'held' }, ended);
    expect(goalsOn(journal, '2026-12-20')).toEqual([ended]);
    expect(goalsOn(journal, '2026-12-21')).toEqual([]);
  });

  it('puts check-ins in order of time, with those at no set time last', () => {
    const morning = { ...checkIn, id: 'm', time: '08:00' };
    const whenever = { ...checkIn, id: 'w', time: '' };
    const journal = { ...EMPTY, checkIns: [whenever, checkIn, morning] };
    expect(checkInsOn(journal, TODAY).map(({ id }) => id)).toEqual(['m', 'c', 'w']);
  });

  it('offers triggers the person has used before', () => {
    const journal = changeDay(EMPTY, TODAY, { triggers: ['stress', 'Rain'] });
    expect(knownTriggers(journal).filter((name) => name === 'stress')).toHaveLength(1);
    expect(knownTriggers(journal).at(-1)).toBe('Rain');
  });
});

describe('removing', () => {
  it('leaves a stopped check-in, and its thoughts, on past days', () => {
    const journal = changeDay({ ...EMPTY, checkIns: [checkIn] }, '2026-12-20', {
      checkIns: { c: { done: true, thoughts: 'Calm.' } },
    });
    const stopped = stopCheckIn(journal, 'c', TODAY);
    expect(checkInsOn(stopped, '2026-12-20')).toHaveLength(1);
    expect(checkInsOn(stopped, TODAY)).toEqual([]);
    expect(stopCheckIn({ ...EMPTY, checkIns: [checkIn] }, 'c', TODAY)).toEqual(EMPTY);
  });

  it('takes a goal and its marks, and nothing else', () => {
    const journal = changeDay(marked({ [TODAY]: 'held' }), TODAY, { notes: 'Kept.' });
    const after = deleteGoal(journal, 'g');
    expect(after.goals).toEqual([]);
    expect(after.days[TODAY]).toMatchObject({ marks: {}, notes: 'Kept.' });
  });
});

describe('a damaged journal', () => {
  it('loses only the damaged parts', () => {
    const day = { marks: { g: { outcome: 'held', urge: 9 } }, mood: 'fine', notes: 'Still here.' };
    localStorage.setItem(
      'sophrosyne.journal',
      JSON.stringify({
        goals: [goal, { id: 'x' }],
        checkIns: 7,
        days: { [TODAY]: day, soon: day },
      }),
    );
    const journal = journalStore.get();
    expect(journal.goals).toEqual([goal]);
    expect(Object.keys(journal.days)).toEqual([TODAY]);
    expect(journal.days[TODAY]).toMatchObject({
      marks: { g: { outcome: 'held', urge: null } },
      mood: null,
      notes: 'Still here.',
    });
  });
});
