import {
  DoubleSide,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import type { VisionMode } from '@colosseum/core/preferenceOptions';
import { Hands, handShape, printIntensity, type Handprint } from '@/erebus/game/hands';
import { hear, SOUND_POINT_LIFETIME } from '@/erebus/game/hearing';
import { areaAt, areaKey } from '@/erebus/game/cave';
import { meadow, shaft, SHAFT_PERIOD, type Ending } from '@/erebus/game/endings';
import { Haunting } from '@/erebus/game/haunting';
import { castAtItems, ITEMS, type ItemId, type Placed } from '@/erebus/game/items';
import { Kit, type Bearing, type Mark, type Notice } from '@/erebus/game/kit';
import { Omens, type Omen } from '@/erebus/game/omens';
import { SCAN_PALETTES, SOUND_PALETTES, TINTS } from '@/erebus/game/palette';
import { Player } from '@/erebus/game/player';
import { PointCloud } from '@/erebus/game/pointCloud';
import { SCAN, scan } from '@/erebus/game/scanner';
import type { CastRay, Hit, Sound } from '@/erebus/game/sensing';
import { ASPHODEL, depthOf, FATHOM, START_DEPTH, TARTARUS } from '@/erebus/game/terrain';
import { World } from '@/erebus/game/world';

export type Equipment = 'hands' | 'lidar';

/** What the player is holding, for the line at the foot of the screen. */
export interface Status {
  equipment: Equipment;
  carried: readonly ItemId[];
  glassesOn: boolean;
  boxesReady: number;
  inReach: ItemId | null;
  notice: Notice | null;
  /** Which way the notice is about, if it is about one. */
  bearing: Bearing;
  /** In fathoms, to the nearest half. */
  depth: number;
  /** The color of the scanner, between 0 and the number of tints. */
  tint: number;
}

/** How an attempt went, for its last screen. */
export interface Outcome {
  ending: Ending;
  /** In seconds. */
  time: number;
  /** In fathoms, like the depth. */
  walked: number;
  found: number;
  ended: number;
}

export interface MapView {
  areas: ReturnType<World['chart']>;
  marks: readonly Mark[];
  at: Vector3;
  heading: Vector3;
  /** What the thread on the map leads along, once there is one. */
  thread: Vector3[];
}

export interface GameEvents {
  onPause: () => void;
  onStatus: (status: Status) => void;
  /** Null when the map is put away. */
  onMap: (map: MapView | null) => void;
  onBrightnessStep: (step: number) => void;
  onEnding: (outcome: Outcome) => void;
}

/** What is being shown. `paused` keeps the last frame of play on screen. */
type Mode = 'title' | 'calibration' | 'playing' | 'paused' | Ending;

const PHYSICS_STEP = 1 / 60;
const MAX_FRAME = 0.1;
const MOUSE_SENSITIVITY = 0.0022;
const KEY_LOOK_SPEED = 1.8;
const TITLE_SCAN_INTERVAL = 0.9;
const TITLE_TURN_SPEED = 0.06;
const FOREVER = 1e9;
const MAP_INTERVAL = 0.1;
/** Of the wheel, for one color to become the next. */
const PIXELS_PER_TINT = 400;
const PIXELS_PER_LINE = 16;
/** How far apart the dots fly when the player is pushed, and when the dark closes in. */
const SHOCK = { shove: 0.6, hush: 0.15 } as const;
const TREMOR_TIME = 1.8;
const TREMOR_REACH = 0.05;
const DRIFT_SPEED = 0.35;
const FALL_SPEED = 9;
const SCRATCH_REACH = 1.1;
/** Four cuts side by side: across, and up to half this long either way. */
const SCRATCH = { cuts: 4, gap: 0.045, length: 0.34, points: 60 } as const;

/** Everything that changes from one attempt to the next. */
interface Run {
  world: World;
  player: Player;
  haunting: Haunting;
  omens: Omens;
  kit: Kit;
  hands: Hands;
  cast: CastRay;
  time: number;
  walked: number;
}

/** Runs Erebus in a container element. Throws if the browser cannot provide WebGL 2. */
export class Game {
  private readonly renderer: WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(75, 1, 0.05, 200);
  private readonly rockMaterial = new MeshBasicMaterial({
    color: 0x000000,
    side: DoubleSide,
    // Set back a little, or each surface would cover half of every point lying on it.
    polygonOffset: true,
    polygonOffsetFactor: 6,
    polygonOffsetUnits: 1,
  });
  private readonly listeners = new AbortController();
  private readonly resizeObserver: ResizeObserver;
  private readonly keys = new Set<string>();
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  private readonly lidarCloud = new PointCloud({
    capacity: 400_000,
    color: [1, 1, 1],
    size: 9,
    maxSize: 10,
  });
  private readonly handsCloud = new PointCloud({
    capacity: 120_000,
    color: [0.8, 0.78, 0.74],
    size: 15,
    maxSize: 26,
    softness: 1,
  });
  private readonly soundCloud = new PointCloud({
    capacity: 200_000,
    color: SOUND_PALETTES.default.base,
    size: 9.5,
    maxSize: 18,
    softness: 1,
    softFalloff: 2.2,
    seeThroughWalls: true,
    // Far slower than real sound, whose arrival would be too quick to see.
    wave: { speed: 14, decay: 0.35, hotScale: 2.4 },
  });
  /** Cuts in the rock, which stay when everything else fades. */
  private readonly scratchCloud = new PointCloud({
    capacity: 40_000,
    color: [0.95, 0.9, 0.8],
    size: 9,
    maxSize: 12,
    softness: 0.6,
  });
  /** What the senses show. All of it can be cleared, or knocked out of the player's head. */
  private readonly senses = [this.lidarCloud, this.handsCloud, this.soundCloud];
  private readonly clouds = [...this.senses, this.scratchCloud];

  private mode: Mode = 'title';
  private run: Run;
  private equipment: Equipment = 'hands';
  /** Our own clock, stopped while paused so that nothing fades behind the menu. */
  private now = 0;
  private lastFrame = 0;
  private physicsDebt = 0;
  private scanReadyAt = 0;
  private scanPressed = false;
  private scanHeld = false;
  private frame = 0;
  private lastStatus = '';
  private mapReadyAt = 0;
  private sensitivity = 1;
  private tint = 0;
  private tremor = 0;

  constructor(
    container: HTMLElement,
    private readonly events: GameEvents,
  ) {
    this.renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 1);
    container.append(this.renderer.domElement);

    for (const cloud of this.clouds) this.scene.add(cloud.object);

    // Blending has to happen in linear light, as it did in Godot, or faint points vanish.
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new OutputPass());

    this.run = this.createRun();
    this.showTitle();
    this.listen();
    this.resizeObserver = new ResizeObserver(() => this.resize(container));
    this.resizeObserver.observe(container);
    this.resize(container);
    this.frame = requestAnimationFrame(this.tick);
  }

  /** A slow scan of a chamber, playing behind the title. */
  showTitle(): void {
    this.enter('title');
    this.restart();
    this.camera.position.copy(this.run.player.eye);
    this.camera.rotation.set(0, 0, 0);
  }

  /** A single handprint on black, for judging brightness against. */
  showCalibration(): void {
    this.enter('calibration');
    this.camera.position.copy(this.run.player.eye);
    this.camera.rotation.set(0, 0, 0);
    const centre = this.camera.position.clone().add(new Vector3(0.12, 0, -0.45));
    const print = handShape('right', Math.random);
    this.handsCloud.add(
      {
        positions: print.map((point) => centre.clone().add(new Vector3(point.x, point.y, 0))),
        intensities: print.map(() => printIntensity(Math.random)),
      },
      FOREVER,
      this.now,
    );
  }

  /** Starts over. Resolves to false if the browser refused to capture the mouse. */
  async start(): Promise<boolean> {
    if (!(await this.captureMouse())) return false;
    this.enter('playing');
    this.restart();
    this.equipment = 'hands';
    this.lastStatus = '';
    return true;
  }

  async resume(): Promise<boolean> {
    if (!(await this.captureMouse())) return false;
    this.mode = 'playing';
    return true;
  }

  /** The attempt that is going on, if any, for the console. */
  get current(): Pick<Run, 'kit' | 'omens'> | null {
    return this.mode === 'playing' || this.mode === 'paused' ? this.run : null;
  }

  /** Lets go of the mouse, which pauses. */
  release(): void {
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    this.pause();
  }

  setBrightness(brightness: number): void {
    for (const cloud of this.clouds) cloud.setBrightness(brightness);
  }

  setVision(vision: VisionMode): void {
    this.soundCloud.setColors(SOUND_PALETTES[vision]);
    this.lidarCloud.setScanColors(SCAN_PALETTES[vision]);
  }

  setSensitivity(sensitivity: number): void {
    this.sensitivity = sensitivity;
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.listeners.abort();
    this.resizeObserver.disconnect();
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    for (const cloud of this.clouds) cloud.dispose();
    this.run.world.dispose();
    this.rockMaterial.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private enter(mode: Mode): void {
    this.mode = mode;
    this.scanReadyAt = 0;
    this.tremor = 0;
    for (const cloud of this.clouds) cloud.clear();
  }

  private restart(): void {
    this.scene.remove(this.run.world.group);
    this.run.world.dispose();
    this.run = this.createRun();
  }

  private createRun(): Run {
    const emit = (sound: Sound) => {
      if (!kit.glassesOn) return;
      this.soundCloud.add(hear(cast, sound, Math.random), SOUND_POINT_LIFETIME, this.now);
    };
    const carried = new Set<ItemId>();
    const world = new World(Math.random, this.rockMaterial, () =>
      ITEMS.filter((id) => !carried.has(id)),
    );
    const player = new Player(world, emit, () => this.reducedMotion.matches);
    const haunting = new Haunting(world, Math.random, emit, (from, strength) => {
      player.shove(from, strength);
      this.shock(SHOCK.shove * strength);
      kit.announce('shoved');
    });
    const omens = new Omens(world, Math.random, emit);
    const kit = new Kit(world, haunting, player, emit, () => this.scratch(), carried);
    let things: Placed[] = [];
    let listedAt = -1;
    const cast: CastRay = (origin, direction, range) => {
      // Listed once a frame, not once for each of thousands of rays.
      if (listedAt !== this.now) {
        things = [...world.items(), ...kit.placed];
        listedAt = this.now;
      }
      let nearest: Hit | null = world.cast(origin, direction, range);
      nearest = castAtItems(things, origin, direction, nearest?.distance ?? range) ?? nearest;
      return haunting.cast(origin, direction, nearest?.distance ?? range) ?? nearest;
    };
    // Drawn black so that it hides what is behind it. There are no lights, ever.
    this.scene.add(world.group);
    const hands = new Hands(cast, Math.random);
    return { world, player, haunting, omens, kit, hands, cast, time: 0, walked: 0 };
  }

  private captureMouse(): Promise<boolean> {
    const canvas = this.renderer.domElement;
    const { promise, resolve } = Promise.withResolvers<boolean>();
    const options = { once: true, signal: this.listeners.signal };
    document.addEventListener(
      'pointerlockchange',
      () => resolve(document.pointerLockElement === canvas),
      options,
    );
    document.addEventListener('pointerlockerror', () => resolve(false), options);
    // Older Safari returns nothing here and reports only through the events above.
    void Promise.resolve(canvas.requestPointerLock()).catch(() => resolve(false));
    return promise;
  }

  private pause(): void {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.keys.clear();
    this.scanHeld = false;
    this.events.onPause();
  }

  private listen(): void {
    const { signal } = this.listeners;
    const canvas = this.renderer.domElement;
    document.addEventListener(
      'pointerlockchange',
      () => {
        if (document.pointerLockElement !== canvas) this.pause();
      },
      { signal },
    );
    document.addEventListener(
      'mousemove',
      (event) => {
        if (this.mode !== 'playing') return;
        const turn = MOUSE_SENSITIVITY * this.sensitivity;
        this.run.player.look(event.movementX * turn, event.movementY * turn);
      },
      { signal },
    );
    canvas.addEventListener(
      'wheel',
      (event) => {
        if (this.mode !== 'playing' || this.equipment !== 'lidar') return;
        event.preventDefault();
        const pixels = event.deltaY * (event.deltaMode === 0 ? 1 : PIXELS_PER_LINE);
        this.turnTint(pixels / PIXELS_PER_TINT);
      },
      { signal, passive: false },
    );
    document.addEventListener('mousedown', (event) => event.button === 0 && this.holdScan(), {
      signal,
    });
    document.addEventListener('mouseup', () => (this.scanHeld = false), { signal });
    document.addEventListener('keydown', (event) => this.onKeyDown(event), { signal });
    document.addEventListener(
      'keyup',
      (event) => {
        this.keys.delete(event.code);
        if (event.code === 'Space') this.scanHeld = false;
      },
      { signal },
    );
    window.addEventListener('blur', () => this.keys.clear(), { signal });
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (this.mode !== 'playing' || event.ctrlKey || event.metaKey) return;
    this.keys.add(event.code);
    if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();
    if (event.key === '-') this.events.onBrightnessStep(-0.1);
    if (event.key === '+' || event.key === '=') this.events.onBrightnessStep(0.1);
    if (event.repeat) return;
    this.use(event);
  }

  private use({ code, key }: KeyboardEvent): void {
    const { kit } = this.run;
    if (code === 'Digit1') this.equipment = 'hands';
    if (code === 'Digit2') this.equipment = 'lidar';
    if (code === 'Digit3') kit.toggleGlasses();
    if (code === 'Digit4' || code === 'KeyM') kit.toggleMap();
    if (code === 'Digit5') kit.placeBox();
    if (code === 'Digit6' || code === 'KeyK') kit.stab();
    if (code === 'Digit7' || key === '?') kit.blow();
    if (code === 'KeyE' || code === 'KeyF') kit.pickUp();
    if (code === 'KeyR') for (const cloud of this.senses) cloud.clear();
    if (code === 'KeyC' && this.equipment === 'lidar') this.turnTint(1 - (this.tint % 1));
    if (code === 'Space') this.holdScan();
  }

  private turnTint(by: number): void {
    this.tint = (((this.tint + by) % TINTS) + TINTS) % TINTS;
  }

  /** What was sensed so far is knocked loose. With reduced motion it only fades. */
  private shock(spread: number): void {
    for (const cloud of this.senses) {
      cloud.shock(this.now, this.reducedMotion.matches ? 0 : spread);
    }
  }

  /** Four cuts across the rock ahead, if any is within reach. */
  private scratch(): boolean {
    const { player, cast } = this.run;
    const forward = new Vector3(0, 0, -1).applyQuaternion(player.view);
    if (!cast(player.eye, forward, SCRATCH_REACH)) return false;
    const right = new Vector3(1, 0, 0).applyQuaternion(player.view);
    const up = new Vector3(0, 1, 0).applyQuaternion(player.view);
    const { cuts, gap, length, points } = SCRATCH;
    const positions = Array.from({ length: cuts * points }, (_, index) => {
      const along = ((index % points) / points - 0.5) * length;
      const across = (Math.floor(index / points) - (cuts - 1) / 2) * gap;
      const direction = forward
        .clone()
        .addScaledVector(right, across + along * 0.35)
        .addScaledVector(up, along)
        .normalize();
      const hit = cast(player.eye, direction, SCRATCH_REACH * 1.5);
      return hit?.point.addScaledVector(hit.normal, 0.006);
    }).filter((point) => point !== undefined);
    const intensities = positions.map(() => 0.16 + Math.random() * 0.1);
    this.scratchCloud.add({ positions, intensities }, FOREVER, this.now);
    return true;
  }

  private feel(print: Handprint | null): void {
    if (print) this.handsCloud.add(print, print.lifetime, this.now);
  }

  private foretell(omen: Omen, toward: Vector3 | null): void {
    const { player, kit } = this.run;
    if (omen === 'tremor') this.tremor = TREMOR_TIME;
    if (omen === 'hush') this.shock(SHOCK.hush);
    if (omen === 'passing') this.feel(this.run.hands.brush(player.eye, player.view));
    // With nowhere to lead, there is nothing to tell.
    if ((omen === 'water' || omen === 'draft') && !toward) return;
    const way = (toward ?? player.body.position).clone().sub(player.body.position).setY(0);
    const ahead = way.dot(player.heading);
    const aside = way.dot(new Vector3(-player.heading.z, 0, player.heading.x));
    const bearing =
      Math.abs(ahead) >= Math.abs(aside)
        ? ahead >= 0
          ? 'ahead'
          : 'behind'
        : aside > 0
          ? 'right'
          : 'left';
    kit.announce(omen, bearing);
  }

  /** One of the two ways out. */
  private finish(ending: Ending): void {
    const { time, walked, kit, world } = this.run;
    this.enter(ending);
    this.keys.clear();
    this.scanHeld = false;
    world.group.visible = false;
    this.camera.position.set(0, 0, 0);
    this.camera.rotation.set(ending === 'tartarus' ? -Math.PI / 2 : 0.04, 0, 0);
    const scene = ending === 'tartarus' ? shaft : meadow;
    this.lidarCloud.add(scene(Math.random), FOREVER, this.now);
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    this.events.onMap(null);
    this.events.onEnding({
      ending,
      time,
      walked: walked / FATHOM,
      found: kit.carried.size,
      ended: kit.ended,
    });
  }

  private holdScan(): void {
    if (this.mode !== 'playing') return;
    // With the map open, the hand is holding the pen.
    if (this.run.kit.mapOpen) {
      this.run.kit.mark();
      return;
    }
    this.scanPressed = true;
    this.scanHeld = true;
  }

  private axis(negative: string, positive: string): number {
    return Number(this.keys.has(positive)) - Number(this.keys.has(negative));
  }

  private resize(container: HTMLElement): void {
    const { clientWidth, clientHeight } = container;
    if (clientWidth === 0 || clientHeight === 0) return;
    const pixelRatio = Math.min(devicePixelRatio, 2);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(clientWidth, clientHeight);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(clientWidth, clientHeight);
    this.camera.aspect = clientWidth / clientHeight;
    this.camera.updateProjectionMatrix();
    for (const cloud of this.clouds) cloud.setViewportHeight(clientHeight * pixelRatio);
  }

  private readonly tick = (time: number): void => {
    this.frame = requestAnimationFrame(this.tick);
    const delta = Math.min((time - this.lastFrame) / 1000, MAX_FRAME);
    this.lastFrame = time;
    if (this.mode !== 'paused') this.now += delta;

    if (this.mode === 'playing') this.play(delta);
    if (this.mode === 'title') {
      if (!this.reducedMotion.matches) this.camera.rotation.y += delta * TITLE_TURN_SPEED;
      this.pulse(TITLE_SCAN_INTERVAL);
    }

    if (!this.reducedMotion.matches) {
      if (this.mode === 'asphodel') this.camera.position.z -= delta * DRIFT_SPEED;
      if (this.mode === 'tartarus') {
        this.camera.position.y = (this.camera.position.y - delta * FALL_SPEED) % SHAFT_PERIOD;
        this.camera.rotation.z += delta * TITLE_TURN_SPEED * 3;
      }
    }

    for (const cloud of this.clouds) cloud.setNow(this.now);
    this.composer.render(delta);
  };

  private play(delta: number): void {
    const { world, player, haunting, omens, kit, hands } = this.run;
    this.run.time += delta;
    const turn = KEY_LOOK_SPEED * this.sensitivity * delta;
    player.look(
      this.axis('ArrowLeft', 'ArrowRight') * turn,
      this.axis('ArrowUp', 'ArrowDown') * turn,
    );

    const from = player.eye;
    this.physicsDebt += delta;
    while (this.physicsDebt >= PHYSICS_STEP) {
      this.physicsDebt -= PHYSICS_STEP;
      from.copy(player.eye);
      const input = { right: this.axis('KeyA', 'KeyD'), forward: this.axis('KeyS', 'KeyW') };
      player.update(PHYSICS_STEP, input, haunting.bodies);
      const changed = new Set(world.update(PHYSICS_STEP, player.body.position));
      const isLost = ({ x, z }: { x: number; z: number }) =>
        changed.size > 0 && changed.has(areaKey(...areaAt({ x, z })));
      kit.update(PHYSICS_STEP, isLost);
      this.run.walked += from.distanceTo(player.eye);
      const depth = depthOf(player.body.position.y);
      haunting.update(PHYSICS_STEP, player.body, isLost, kit.lure ?? omens.lure, depth);
      const sign = omens.update(
        PHYSICS_STEP,
        player.body.position,
        depth / TARTARUS,
        player.heading,
      );
      if (sign) this.foretell(sign.omen, sign.toward);
      // Or what was felt and scanned there would be left hanging in the air.
      if (changed.size > 0) {
        this.lidarCloud.forget((x, z) => isLost({ x, z }));
        this.handsCloud.forget((x, z) => isLost({ x, z }));
        this.scratchCloud.forget((x, z) => isLost({ x, z }));
      }
    }
    // Between physics steps, or movement judders on screens faster than 60 Hz.
    this.camera.position.lerpVectors(from, player.eye, this.physicsDebt / PHYSICS_STEP);
    this.camera.quaternion.copy(player.view);
    this.tremor = Math.max(0, this.tremor - delta);
    if (this.tremor > 0 && !this.reducedMotion.matches) {
      const reach = (this.tremor / TREMOR_TIME) * TREMOR_REACH;
      this.camera.position.x += Math.sin(this.now * 61) * reach;
      this.camera.position.y += Math.sin(this.now * 47) * reach;
    }

    const depth = depthOf(player.body.position.y);
    if (depth <= ASPHODEL || depth >= TARTARUS) {
      this.finish(depth <= ASPHODEL ? 'asphodel' : 'tartarus');
      return;
    }

    const scanning = this.equipment === 'lidar';
    this.feel(hands.tick(delta, this.now, player.eye, player.view, scanning));
    if (scanning && this.scanPressed) this.pulse(SCAN.clickInterval);
    else if (scanning && this.scanHeld) this.pulse(SCAN.holdInterval);
    this.scanPressed = false;
    this.report();
  }

  private report(): void {
    const { kit, world, player } = this.run;
    const status: Status = {
      equipment: this.equipment,
      carried: [...kit.carried],
      glassesOn: kit.glassesOn,
      boxesReady: kit.boxesReady,
      inReach: kit.inReach,
      notice: kit.notice,
      bearing: kit.bearing,
      depth: Math.round(depthOf(player.body.position.y) * 2) / 2,
      tint: Math.round(this.tint * 8) / 8,
    };
    const summary = JSON.stringify(status);
    if (summary !== this.lastStatus) this.events.onStatus(status);
    this.lastStatus = summary;

    if (kit.mapOpen && this.now >= this.mapReadyAt) {
      this.mapReadyAt = this.now + MAP_INTERVAL;
      const at = player.body.position.clone();
      // On toward whichever way out the player has come closer to so far.
      const deeper = depthOf(at.y) >= START_DEPTH;
      const thread = kit.hasThread ? [at, ...world.wayToward(at, deeper)] : [];
      const { marks } = kit;
      this.events.onMap({ areas: world.chart(), marks, at, heading: player.heading, thread });
    } else if (!kit.mapOpen && this.mapReadyAt > 0) {
      this.mapReadyAt = 0;
      this.events.onMap(null);
    }
  }

  /** Scans from the camera, unless the last pulse was too recent. */
  private pulse(interval: number): void {
    if (this.now < this.scanReadyAt) return;
    this.scanReadyAt = this.now + interval;
    const { position, quaternion } = this.camera;
    this.lidarCloud.add(
      scan(this.run.cast, position, quaternion, Math.random, this.tint),
      SCAN.pointLifetime,
      this.now,
    );
  }
}
