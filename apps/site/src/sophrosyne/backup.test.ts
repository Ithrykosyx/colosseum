import { describe, expect, it } from 'vitest';
import { mergeJournals, readBackup, toBackup } from '@/sophrosyne/backup';
import { changeDay, EMPTY, type Journal } from '@/sophrosyne/journal';

const TODAY = '2026-12-24';
const read = (value: unknown) => readBackup(JSON.stringify(value), 'Imported', TODAY);

describe('a backup', () => {
  it('comes back as it was saved', () => {
    const journal: Journal = changeDay(
      {
        ...EMPTY,
        goals: [
          {
            id: 'g',
            name: 'Run',
            kind: 'build',
            why: 'Air',
            days: [1],
            created: TODAY,
            ended: null,
          },
        ],
      },
      TODAY,
      { marks: { g: { outcome: 'held', urge: null } }, notes: 'Cold.', mood: 4 },
    );
    expect(readBackup(toBackup(journal), 'Imported', TODAY)).toEqual(journal);
  });

  it.each(['', 'not json', '[]', '{}', '{"version":1}', '{"app":"other","version":1}'])(
    'is refused if it is %j',
    (contents) => {
      expect(readBackup(contents, 'Imported', TODAY)).toBeNull();
    },
  );
});

describe('a file from the original page', () => {
  it('brings over the goal, days, check-ins and events', () => {
    const journal = read({
      version: 1,
      settings: {
        why: 'My reasons',
        customTriggers: ['Rain'],
        checkins: [
          { id: 'c1', title: 'Evening', time: '21:00', days: [1, 2], created: '2026-12-02' },
        ],
      },
      days: {
        '2026-12-02': {
          status: 'strong',
          mood: 4,
          urge: 2,
          triggers: ['Late night', 'Rain'],
          notes: 'Went for a walk.',
          done: { c1: true },
          events: [{ id: 'e1', title: 'Therapy', time: '' }],
        },
        '2026-12-03': { status: 'slipped' },
        '2026-12-04': {},
      },
    });
    expect(journal?.goals).toMatchObject([
      { name: 'Imported', kind: 'resist', why: 'My reasons', created: '2026-12-02', ended: null },
    ]);
    expect(journal?.checkIns).toMatchObject([{ id: 'c1', name: 'Evening', days: [1, 2] }]);
    expect(journal?.days['2026-12-02']).toEqual({
      marks: { imported: { outcome: 'held', urge: 2 } },
      checkIns: { c1: { done: true, thoughts: '' } },
      mood: 4,
      triggers: ['lateNight', 'Rain'],
      notes: 'Went for a walk.',
      events: [{ id: 'e1', name: 'Therapy', time: '' }],
    });
    expect(journal?.days['2026-12-03']?.marks.imported?.outcome).toBe('slipped');
  });

  it('keeps the reasons even if no day was logged', () => {
    const journal = read({ version: 1, settings: { why: 'My reasons' }, days: {} });
    expect(journal?.goals).toMatchObject([{ why: 'My reasons', created: TODAY }]);
  });
});

describe('merging', () => {
  it('fills gaps without replacing anything', () => {
    const mine = changeDay(EMPTY, TODAY, { notes: 'Mine', triggers: ['stress'] });
    const theirs = changeDay(changeDay(EMPTY, TODAY, { notes: 'Old', mood: 3 }), '2026-12-01', {
      notes: 'Earlier',
    });
    const merged = mergeJournals(mine, theirs);
    expect(merged.days[TODAY]).toMatchObject({ notes: 'Mine', mood: 3, triggers: ['stress'] });
    expect(merged.days['2026-12-01']?.notes).toBe('Earlier');
    expect(mergeJournals(merged, theirs)).toEqual(merged);
  });
});
