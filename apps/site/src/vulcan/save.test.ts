import { beforeEach, expect, it } from 'vitest';
import { honorsStore, isOpen, keepBest, keepMedal } from '@/vulcan/save';

beforeEach(() => honorsStore.clear());

it('keeps the better medal', () => {
  keepMedal('kindling', 2);
  keepMedal('kindling', 1);
  expect(honorsStore.get().medals.kindling).toBe(2);
  keepMedal('kindling', 3);
  expect(honorsStore.get().medals.kindling).toBe(3);
});

it('keeps the best score of each contest', () => {
  keepBest('spoils', 7);
  keepBest('spoils', 4);
  keepBest('tongs', 2);
  expect(honorsStore.get().best).toEqual({ spoils: 7, tongs: 2 });
});

it('opens a level once the one before it has any medal', () => {
  expect(isOpen(honorsStore.get(), 0)).toBe(true);
  expect(isOpen(honorsStore.get(), 1)).toBe(false);
  keepMedal('kindling', 1);
  expect(isOpen(honorsStore.get(), 1)).toBe(true);
  expect(isOpen(honorsStore.get(), 2)).toBe(false);
});
