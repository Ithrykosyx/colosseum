import type { Vector3 } from 'three';
import type { Haunting } from '@/erebus/game/haunting';
import { withinReach, type ItemId, type Placed } from '@/erebus/game/items';
import type { Omen } from '@/erebus/game/omens';
import type { Player } from '@/erebus/game/player';
import { FATAL } from '@/erebus/game/presence';
import type { Sound } from '@/erebus/game/sensing';
import type { World } from '@/erebus/game/world';

export const BOX_COUNT = 3;
const PLAY_TIME = 20;
const REWIND_TIME = 10;
const NOTE_INTERVAL = 0.8;
const NOTE = { loudness: 0.35, radius: 5 } as const;

const GROAN = { loudness: 0.8, radius: 9 } as const;
/** The tube groans again as it is turned back over. */
const GROAN_ECHO_DELAY = 0.7;
/** How long a groan is worth going to look at. */
const GROAN_MEMORY = 8;

const KNIFE_REACH = 1.5;
const KNIFE_RECOVERY = 0.6;
const SCRAPE = { loudness: 0.3, radius: 4 } as const;
const NOTICE_TIME = 8;

/** Marks this close together are the same mark, pressed harder. */
const MARK_SPACING = 1;
const DEEPEST_MARK = 3;

/** An item's own id announces that it was found. */
export type Notice =
  | ItemId
  | Omen
  | 'start'
  | 'wounded'
  | 'enraged'
  | 'ended'
  | 'shoved'
  | 'scratched'
  | 'knifeMissed'
  | 'boxesBusy';
/** Which way something is, from where the player faces. */
export type Bearing = 'ahead' | 'behind' | 'left' | 'right';

export interface Mark {
  at: Vector3;
  /** 1 to 3. */
  depth: number;
}

interface MusicBox {
  /** Null while carried. */
  at: Vector3 | null;
  playing: number;
  winding: number;
}

/** Everything found in the dark, and what it does. */
export class Kit {
  marks: Mark[] = [];
  glassesOn = false;
  mapOpen = false;
  notice: Notice | null = 'start';
  bearing: Bearing = 'ahead';
  /** What the third cut leaves behind: a thread on the map that leads on. */
  hasThread = false;
  /** How many presences were cut down for good. */
  ended = 0;
  private noticeTime = NOTICE_TIME;
  private knifeReadyIn = 0;
  private boxes: MusicBox[] = [];
  private groan: { at: Vector3; age: number; echoed: boolean } | null = null;

  constructor(
    private readonly world: Pick<World, 'items' | 'take'>,
    private readonly haunting: Pick<Haunting, 'presences' | 'remove'>,
    private readonly player: Pick<Player, 'body' | 'eye' | 'heading'>,
    private readonly emit: (sound: Sound) => void,
    /** Cuts whatever rock is within reach, and tells whether there was any. */
    private readonly scratch: () => boolean,
    readonly carried = new Set<ItemId>(),
  ) {}

  get boxesReady(): number {
    return this.boxes.filter(({ at, winding }) => !at && winding <= 0).length;
  }

  /** Music boxes standing in the world, where the senses can find them. */
  get placed(): Placed[] {
    return this.boxes.flatMap(({ at }) => (at ? [{ id: 'boxes' as const, at }] : []));
  }

  /** What could be picked up from here. */
  get inReach(): ItemId | null {
    return withinReach([...this.world.items(), ...this.placed], this.player.eye)?.id ?? null;
  }

  /** The newest sound worth going to look at. */
  get lure(): Vector3 | null {
    if (this.groan) return this.groan.at;
    return this.boxes.findLast(({ playing }) => playing > 0)?.at ?? null;
  }

  /** `isLost` tells whether a place is no longer what it was. */
  update(delta: number, isLost: (at: Vector3) => boolean): void {
    this.noticeTime -= delta;
    if (this.noticeTime <= 0) this.notice = null;
    this.knifeReadyIn -= delta;

    for (const box of this.boxes) {
      if (!box.at) {
        box.winding = Math.max(0, box.winding - delta);
        continue;
      }
      // The rock closed over it. It turns up in the pack again, and nobody asks how.
      if (isLost(box.at)) {
        this.collect(box);
        continue;
      }
      if (box.playing <= 0) continue;
      const notes = Math.ceil(box.playing / NOTE_INTERVAL);
      box.playing -= delta;
      if (Math.ceil(box.playing / NOTE_INTERVAL) < notes) this.sound(box.at, NOTE);
    }

    if (!this.groan) return;
    this.groan.age += delta;
    if (!this.groan.echoed && this.groan.age >= GROAN_ECHO_DELAY) {
      this.groan.echoed = true;
      this.sound(this.player.body.position, { ...GROAN, loudness: GROAN.loudness / 2 });
    }
    if (this.groan.age >= GROAN_MEMORY) this.groan = null;
  }

  pickUp(): void {
    const { eye } = this.player;
    const found = withinReach(this.world.items(), eye);
    if (found) {
      this.receive(found.id);
      return;
    }
    const at = withinReach(this.placed, eye)?.at;
    const box = this.boxes.find((each) => each.at === at);
    if (at && box) this.collect(box);
  }

  /** Puts something in the pack, from wherever it is. */
  receive(id: ItemId): void {
    if (this.carried.has(id)) return;
    this.world.take(id);
    this.carried.add(id);
    if (id === 'glasses') this.glassesOn = true;
    if (id === 'boxes') {
      this.boxes = Array.from({ length: BOX_COUNT }, () => ({ at: null, playing: 0, winding: 0 }));
    }
    this.announce(id);
  }

  /** Loses something, which can then be found again. */
  lose(id: ItemId): void {
    this.carried.delete(id);
    if (id === 'glasses') this.glassesOn = false;
    if (id === 'map') this.mapOpen = false;
    if (id === 'boxes') this.boxes = [];
  }

  toggleGlasses(): void {
    if (this.carried.has('glasses')) this.glassesOn = !this.glassesOn;
  }

  toggleMap(): void {
    if (this.carried.has('map')) this.mapOpen = !this.mapOpen;
  }

  /** Presses the pen where the player stands: deeper each time, until the paper is smoothed. */
  mark(): void {
    const at = this.player.body.position.clone().setY(0);
    const same = this.marks.find((mark) => mark.at.distanceTo(at) < MARK_SPACING);
    if (!same) this.marks = [...this.marks, { at, depth: 1 }];
    else if (same.depth < DEEPEST_MARK) {
      this.marks = this.marks.map((m) => (m === same ? { ...m, depth: m.depth + 1 } : m));
    } else this.marks = this.marks.filter((mark) => mark !== same);
  }

  placeBox(): void {
    if (!this.carried.has('boxes')) return;
    const box = this.boxes.find(({ at, winding }) => !at && winding <= 0);
    if (!box) {
      this.announce('boxesBusy');
      return;
    }
    const { position, capsule } = this.player.body;
    box.at = position.clone().setY(position.y - capsule.height / 2);
    box.playing = PLAY_TIME;
  }

  /**
   * Cuts whatever is within reach. The first cut makes a presence wary, the second makes it hunt,
   * and the third ends it. On rock, the blade leaves a mark that lasts.
   */
  stab(): void {
    if (!this.carried.has('knife') || this.knifeReadyIn > 0) return;
    this.knifeReadyIn = KNIFE_RECOVERY;
    const { body, heading } = this.player;
    const struck = this.haunting.presences.find((presence) => {
      const away = presence.body.position.clone().sub(body.position).setY(0);
      return away.length() <= KNIFE_REACH && away.normalize().dot(heading) > 0.5;
    });
    if (!struck) {
      const scratched = this.scratch();
      if (scratched) this.sound(body.position, SCRAPE);
      this.announce(scratched ? 'scratched' : 'knifeMissed');
      return;
    }
    const wounds = struck.wound(body.position);
    if (wounds >= FATAL) {
      this.haunting.remove(struck);
      this.hasThread = true;
      this.ended++;
    }
    this.announce(wounds >= FATAL ? 'ended' : wounds === 1 ? 'wounded' : 'enraged');
  }

  blow(): void {
    if (!this.carried.has('tube') || (this.groan && this.groan.age < GROAN_ECHO_DELAY * 2)) return;
    this.groan = { at: this.player.body.position.clone(), age: 0, echoed: false };
    this.sound(this.groan.at, GROAN);
  }

  announce(notice: Notice, bearing: Bearing = 'ahead'): void {
    this.notice = notice;
    this.bearing = bearing;
    this.noticeTime = NOTICE_TIME;
  }

  private collect(box: MusicBox): void {
    box.at = null;
    box.playing = 0;
    box.winding = REWIND_TIME;
  }

  private sound(origin: Vector3, sound: Pick<Sound, 'loudness' | 'radius'>): void {
    this.emit({ origin: origin.clone(), ...sound, byPlayer: true });
  }
}
