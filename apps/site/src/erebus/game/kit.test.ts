import { MeshBasicMaterial, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { seeded } from '@colosseum/core/random';
import { AREA, areaAt, areaKey } from '@/erebus/game/cave';
import { Haunting, MAX_PRESENCES } from '@/erebus/game/haunting';
import { castAtItems, ITEMS, type ItemId, type Placed } from '@/erebus/game/items';
import { BOX_COUNT, Kit } from '@/erebus/game/kit';
import type { Sound } from '@/erebus/game/sensing';
import { TARTARUS } from '@/erebus/game/terrain';
import { Walker } from '@/erebus/game/walker';
import { World } from '@/erebus/game/world';

const STEP = 1 / 60;
const BODY = { radius: 0.35, height: 1.8 };
const nowhere = () => false;

function setUp(...found: ItemId[]) {
  const body = new Walker(new Vector3(0, 0.9, 0), BODY, { resolve: () => true });
  const player = { body, eye: new Vector3(0, 1.65, 0), heading: new Vector3(0, 0, -1) };
  let lying: Placed[] = found.map((id) => ({ id, at: new Vector3(0.5, 0.9, 0) }));
  const world = {
    items: () => lying,
    take: (id: ItemId) => (lying = lying.filter((item) => item.id !== id)),
  };
  const wound = vi.fn<(from: Vector3) => number>();
  let wounds = 0;
  wound.mockImplementation(() => ++wounds);
  const remove = vi.fn();
  const scratch = vi.fn(() => false);
  const presences = [
    { body: new Walker(new Vector3(0, 0.9, -1), BODY, { resolve: () => true }), wound },
  ];
  const sounds: Sound[] = [];
  const kit = new Kit(
    world,
    { presences, remove } as unknown as ConstructorParameters<typeof Kit>[1],
    player,
    (sound) => sounds.push(sound),
    scratch,
  );
  found.forEach(() => kit.pickUp());
  const pass = (seconds: number, isLost: (at: Vector3) => boolean = nowhere) => {
    for (let t = 0; t < seconds; t += STEP) kit.update(STEP, isLost);
  };
  return { kit, player, sounds, wound, remove, scratch, presences, pass };
}

describe('Kit', () => {
  it('grants nothing: a key does nothing until its item is found', () => {
    const { kit, sounds, wound } = setUp();
    kit.toggleGlasses();
    kit.toggleMap();
    kit.placeBox();
    kit.stab();
    kit.blow();
    expect([kit.glassesOn, kit.mapOpen, kit.placed.length, sounds.length]).toEqual([
      false,
      false,
      0,
      0,
    ]);
    expect(wound).not.toHaveBeenCalled();
  });

  it('can lose what it carries, and be given it again as new', () => {
    const { kit } = setUp('glasses', 'boxes');
    kit.placeBox();
    kit.lose('boxes');
    kit.lose('glasses');
    expect([kit.glassesOn, kit.placed.length, kit.boxesReady, kit.carried.size]).toEqual([
      false,
      0,
      0,
      0,
    ]);
    kit.receive('boxes');
    expect(kit.boxesReady).toBe(BOX_COUNT);
    // What is carried already is left as it is.
    kit.placeBox();
    kit.receive('boxes');
    expect(kit.placed).toHaveLength(1);
  });

  it('picks up only what is within reach, and puts glasses straight on', () => {
    const { kit, player } = setUp('glasses');
    expect(kit.glassesOn).toBe(true);
    expect(kit.inReach).toBeNull();
    kit.toggleGlasses();
    expect(kit.glassesOn).toBe(false);
    player.eye.x = 10;
    kit.pickUp();
    expect([...kit.carried]).toEqual(['glasses']);
  });

  it('plays a music box for a while, as a sound that is not alien, drawing what hears it', () => {
    const { kit, sounds, pass } = setUp('boxes');
    kit.placeBox();
    pass(5);
    expect(kit.lure).not.toBeNull();
    pass(20);
    expect(kit.lure).toBeNull();
    expect(sounds.length).toBeGreaterThan(20);
    expect(sounds.every(({ byPlayer }) => byPlayer)).toBe(true);
  });

  it('carries three music boxes, and rewinds one before it can be placed again', () => {
    const { kit, pass } = setUp('boxes');
    for (let i = 0; i < BOX_COUNT + 1; i++) kit.placeBox();
    expect(kit.placed).toHaveLength(BOX_COUNT);
    expect(kit.notice).toBe('boxesBusy');
    kit.pickUp();
    expect(kit.boxesReady).toBe(0);
    pass(11);
    expect(kit.boxesReady).toBe(1);
  });

  it('gives back a music box whose place is gone', () => {
    const { kit, pass } = setUp('boxes');
    kit.placeBox();
    pass(STEP, () => true);
    expect(kit.placed).toHaveLength(0);
    pass(11);
    expect(kit.boxesReady).toBe(BOX_COUNT);
  });

  it('cuts only what is ahead, and otherwise marks the rock if there is any', () => {
    const { kit, player, wound, scratch, sounds, pass } = setUp('knife');
    player.heading.set(0, 0, 1);
    kit.stab();
    expect(kit.notice).toBe('knifeMissed');
    expect(sounds).toHaveLength(0);
    scratch.mockReturnValue(true);
    pass(1);
    kit.stab();
    expect(kit.notice).toBe('scratched');
    expect(sounds).toHaveLength(1);
    expect(wound).not.toHaveBeenCalled();
  });

  it('wounds, enrages, then ends a presence, and only the end leaves a thread', () => {
    const { kit, wound, remove, presences, pass } = setUp('knife');
    for (const [notice, hasThread] of [
      ['wounded', false],
      ['enraged', false],
      ['ended', true],
    ] as const) {
      kit.stab();
      // The arm needs a moment: a second cut at once does nothing.
      kit.stab();
      expect([kit.notice, kit.hasThread]).toEqual([notice, hasThread]);
      pass(1);
    }
    expect(wound).toHaveBeenCalledTimes(3);
    expect(remove).toHaveBeenCalledExactlyOnceWith(presences[0]);
    expect(kit.carried.has('knife')).toBe(true);
  });

  it('presses a mark deeper each time, then smooths it out', () => {
    const { kit, player } = setUp('map');
    const depths = () => kit.marks.map(({ depth }) => depth);
    kit.mark();
    kit.mark();
    expect(depths()).toEqual([2]);
    player.body.position.x = 5;
    kit.mark();
    expect(depths()).toEqual([2, 1]);
    player.body.position.x = 0;
    kit.mark();
    kit.mark();
    expect(depths()).toEqual([1]);
  });
});

it('shows every item to a ray that points at it, and none to a ray that does not', () => {
  for (const id of ITEMS) {
    const items = [{ id, at: new Vector3(0, 0, -3) }];
    let hits = 0;
    for (let i = 0; i < 400; i++) {
      const target = new Vector3((i % 20) * 0.03 - 0.3, Math.floor(i / 20) * 0.025, -3);
      const origin = new Vector3(0, 1, 0);
      const direction = target.sub(origin).normalize();
      if (castAtItems(items, origin, direction, 10)) hits++;
    }
    expect(hits).toBeGreaterThan(5);
    expect(castAtItems(items, new Vector3(), new Vector3(0, 0, 1), 10)).toBeNull();
    expect(castAtItems(items, new Vector3(), new Vector3(0, 0, -1), 1)).toBeNull();
  }
});

describe('Haunting', () => {
  it('gathers presences up to a limit, each with its own voice, all kept within reach', () => {
    const random = seeded(6);
    const world = new World(random, new MeshBasicMaterial());
    const voices = new Set<number | undefined>();
    const haunting = new Haunting(world, random, ({ voice }) => voices.add(voice));
    expect(haunting.presences).toHaveLength(1);
    const player = new Walker(world.spawn.clone(), BODY, world);
    for (let t = 0; t < 600; t += STEP) {
      const changed = world.update(STEP, player.position);
      const isLost = (at: Vector3) => changed.includes(areaKey(...areaAt(at)));
      haunting.update(STEP, player, isLost, null, TARTARUS);
    }
    expect(haunting.presences).toHaveLength(MAX_PRESENCES);
    expect(voices).toEqual(new Set([0, 1, 2, 3]));
    for (const { position } of haunting.bodies) {
      expect(position.distanceTo(player.position)).toBeLessThan(AREA * 3);
      expect(world.holds(position)).toBe(true);
      const floor = world.cast(position, new Vector3(0, -1, 0), 3);
      expect(floor?.distance).toBeLessThan(1.5);
    }
  }, 20_000);

  it('stays emptier near the top than at the bottom', () => {
    const random = seeded(6);
    const world = new World(random, new MeshBasicMaterial());
    const haunting = new Haunting(world, random, () => undefined);
    const player = new Walker(world.spawn.clone(), BODY, world);
    for (let t = 0; t < 400; t += STEP) haunting.update(STEP, player, nowhere, null, 5);
    expect(haunting.presences).toHaveLength(1);
  });
});
