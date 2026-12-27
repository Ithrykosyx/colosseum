import { equalStripes } from '@/prometheus/flags';

/** Colors that go well together and stand for nothing. */
export const PALETTES = {
  dusk: equalStripes('#141633', '#4b2e6f', '#b5476b', '#f08a5d', '#ffd9a0'),
  ember: equalStripes('#1a0a0a', '#5c1a1b', '#b8321f', '#f2762e', '#ffce73'),
  tide: equalStripes('#04263a', '#0b5563', '#2a9d8f', '#a8dcc5', '#f4f1de'),
  forest: equalStripes('#10201a', '#24483a', '#5b8c5a', '#b5c99a', '#f1ecce'),
  rosewater: equalStripes('#4a2c3f', '#a85c7a', '#e8a0ac', '#f9d6d0', '#fff5ee'),
  aurora: equalStripes('#0a1128', '#1c5d6b', '#3ddc97', '#a06cd5', '#f5d0fe'),
  citrus: equalStripes('#264d1f', '#8ab833', '#f7e64a', '#ffa62b', '#f25c3d'),
  storm: equalStripes('#12161c', '#33404f', '#6b7f94', '#aebfcc', '#eef3f6'),
  orchid: equalStripes('#24103a', '#5e2a84', '#a64ac9', '#ec85c4', '#fbe3f0'),
  desert: equalStripes('#3b2417', '#8c4a2b', '#d08c4f', '#ecc48b', '#8fb8ba'),
  glacier: equalStripes('#0d2440', '#1f5f99', '#5fb0dd', '#bfe5f2', '#ffffff'),
  ink: equalStripes('#0b0b0f', '#3a3a44', '#c9a227', '#efe6cf'),
};
export type PaletteId = keyof typeof PALETTES;
export const PALETTE_IDS = Object.keys(PALETTES) as PaletteId[];
