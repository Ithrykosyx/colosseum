import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Rig, ZOOM_STEP } from '@/pallas/scene/rig';

function wholeLand() {
  const rig = new Rig();
  const element = document.createElement('div');
  Object.defineProperties(element, { clientWidth: { value: 1000 }, clientHeight: { value: 800 } });
  rig.resize(element, { top: 0, right: 0, bottom: 0, left: 0 });
  rig.frame({ left: -9, right: 9, top: -7, bottom: 7 });
  rig.update(0, true);
  return rig;
}

function scaleAfter(factor: number, times: number) {
  const rig = wholeLand();
  for (let time = 0; time < times; time++) rig.zoom(factor);
  rig.update(0, true);
  return rig.scale;
}

it('comes no closer than three steps, however often it is asked to', () => {
  const whole = scaleAfter(ZOOM_STEP, 0);
  expect(scaleAfter(ZOOM_STEP, 3)).toBeCloseTo(whole * ZOOM_STEP ** 3);
  expect(scaleAfter(ZOOM_STEP, 12)).toBeCloseTo(whole * ZOOM_STEP ** 3);
  expect(scaleAfter(1 / ZOOM_STEP, 12)).toBeLessThan(whole);
});

it('comes back to the middle once it is zoomed out to the whole land', () => {
  const rig = wholeLand();
  const middle = () => {
    rig.update(0, true);
    return rig.project(new Vector3(0, 0, 0)).x;
  };
  const before = middle();
  rig.zoom(2);
  rig.pan(300, 0);
  rig.zoom(0.9);
  // Still close by, so it stays where it was moved to.
  expect(middle()).toBeGreaterThan(before + 100);
  rig.zoom(0.5);
  expect(middle()).toBeCloseTo(before);
});
