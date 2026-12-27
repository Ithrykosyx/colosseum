import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PCFShadowMap,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  ShadowMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Object3D,
} from 'three';
import { between } from '@colosseum/core/random';
import { boardOf, endsOf, lastLaid, tileOf, type Board } from '@/pallas/engine/board';
import { cornerPlace, edgePlace, hexKey, SIDES, wrap, type Hex } from '@/pallas/engine/hex';
import { roadsFrom } from '@/pallas/engine/peace';
import { MOST_WORKS, type Building, type Game, type News } from '@/pallas/engine/state';
import { isLake, isWalled, type Land } from '@/pallas/engine/tiles';
import { numberName } from '@/pallas/news';
import { isStormy, zoneOf } from '@/pallas/engine/war';
import { laneOf, routesOf, SEA_LEVEL, type Lane, type Route } from '@/pallas/scene/channels';
import { Armies, type Battle } from '@/pallas/scene/armies';
import { Crowd, Sparks } from '@/pallas/scene/crowd';
import {
  clearGround,
  heightAt,
  paint,
  sidesOf,
  tileGeometry,
  treesOf,
  type Clearing,
  type LandColors,
} from '@/pallas/scene/ground';
import { Life } from '@/pallas/scene/life';
import { PIECES, rampart, type Piece } from '@/pallas/scene/pieces';
import type { Rig } from '@/pallas/scene/rig';
import { joint, jointsOf, road } from '@/pallas/scene/roads';
import { Sea } from '@/pallas/scene/sea';
import { CLEARED, looksIn, settlement, stageOf } from '@/pallas/scene/settlements';
import { landShadow, matte, weather } from '@/pallas/scene/shapes';
import {
  heartOf,
  homeOf,
  isOccupied,
  mineOf,
  placeOf,
  postOf,
  standingAt,
  type Site,
} from '@/pallas/scene/sites';
import { TEMPLE_OUT, TEMPLE_TOP } from '@/pallas/scene/temples';
import { mine, REACH, STRONGHOLDS } from '@/pallas/scene/strongholds';

export interface Colors {
  lands: LandColors;
  seats: readonly string[];
  sea: string;
  /** The family of fonts that numbers are written in. */
  numerals: string;
}
/** What is on the table, and what a person is trying out on it. */
export interface Shown {
  game: Game;
  /** What happened since the last time. */
  news: readonly News[];
  ghost: { place: Hex; lands: readonly Land[]; lakes: readonly Hex[] } | null;
  /** What would be built if the person went on, by whoever's turn it is. */
  plans: readonly Plan[];
  /** The zone whose ways across the sea are shown. */
  from: number | null;
  /** The end of a channel that is pointed at, as the numbers of both. */
  sailing: { route: number; end: number } | null;
}
export interface Plan {
  building: Building;
  /** A corner, or the edge for a road. */
  key: string;
}

const MAX_FRAME = 0.05;
/** Seconds for the land to rise and the light to fade when war begins. */
const WAR_TIME = 2.2;
/** How high the land and all that stands on it is drawn. */
export const RELIEF = { peace: 0.7, war: 1.2 };
const DROP_TIME = 0.55;
const POOL_TIME = 0.2;
const DROP_HEIGHT = 2.4;
/** Seconds between the tiles of a game that is just beginning, and of one that is taken up again. */
const STAGGER = { fresh: 0.11, known: 0.05 };
/** All of the land sinks into the sea while the window changes its size, and is then built anew. */
const SINK = { time: 0.2, depth: 4 };
/** The most seconds between the first and the last to come back, however many there are. */
const REBUILD = { land: 1.1, pieces: 0.8 };
/** A number slides in from the side, once its tile lies still. */
const DISC_TIME = 0.6;
const DISC_FAR = 1.6;
const LAKE_LEVEL = -0.13;
/** Rounds of war until the temples lie in ruins. */
const RUINED = 9;
/** Chances a second, in war and in peace. */
const OFTEN = { fire: 0.09, dig: 0.35 };
const FIRE_TIME = 6;
const MOST_TRENCHES = 60;
const POP_TIME = 0.35;
/** Walls take longer, and come up out of the ground. */
const RISE_TIME = 1.2;
/** The room that strongholds are drawn for. */
const FULL_ROOM = 0.38;
/** Drawn wider and higher than they were made, for a mine to be seen and for walls to tower. */
const GRAND = { mine: 1.2, walls: 1.3 };
const WAVE_TIME = 0.7;
const NOBODY = '#5b5a57';
const LAKE = '#3f87ad';
const LIGHT = {
  sky: { peace: 1.5, war: 0.62 },
  sun: { peace: 2.3, war: 1.35 },
  color: { peace: new Color('#fff3dc'), war: new Color('#ff9a5c') },
};
const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const settle = (t: number) => 1 - (1 - Math.min(t, 1)) ** 3;
/** Falls, and gives a little when it lands. */
const drop = (t: number) =>
  t < 0.7 ? 1 - (t / 0.7) ** 2 : t < 1 ? Math.sin(((t - 0.7) / 0.3) * Math.PI) * 0.05 : 0;

interface Pool {
  mesh: Mesh;
  /** How far it has spread. */
  share: number;
  leaving: boolean;
}
interface LaidTile {
  mesh: Mesh;
  sides: Uint8Array;
  disc: { mesh: Mesh; onTemple: boolean; age: number } | null;
  trees: readonly { x: number; z: number }[];
  /** How long since it began to fall. */
  age: number;
}
/** Open land that somebody has dug into. */
interface Trench {
  x: number;
  z: number;
  yaw: number;
  age: number;
}
/** Something that rises out of the ground, on ground that is cleared for it. */
interface Works {
  site: Site;
  /** What goes up around it next. It stays until that stands. */
  next?: string;
  /** How high it is once it stands. */
  tall: number;
  /** Miners are seen to arrive only once, when their quarry is closed. */
  isMine: boolean;
}
/** Ground that is cleared for what stands on it. */
interface Plot {
  tile: number;
  x: number;
  z: number;
  reach: number;
}
interface Wanted {
  make: () => Object3D;
  works?: Works;
  plots?: Plot[];
  /** The corner of a town, which has one at a time. */
  home?: string;
}
interface Placed extends Omit<Wanted, 'make'> {
  object: Object3D;
  age: number;
  leaving: boolean;
}
/** A side of a tile whose color is on its way to another. */
interface Repaint {
  tile: number;
  side: number;
  from: Color;
  to: Color;
  wait: number;
  age: number;
}
interface Wonder {
  object: Mesh<BufferGeometry, MeshBasicMaterial>;
  age: number;
  life: number;
}

/** Everything that is drawn. Throws if the browser cannot provide WebGL 2. */
export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  /** Flattened in peace, and drawn up to its full height for war. */
  private readonly land = new Group();
  private readonly sky = new HemisphereLight('#dfeeff', '#6b5a44');
  private readonly sun = new DirectionalLight();
  private readonly sea: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly shade = new Mesh(new PlaneGeometry(200, 200), new ShadowMaterial());
  private readonly landMaterial = matte('land');
  private readonly pieceMaterial = matte('instance');
  private readonly landShadow = landShadow();
  private readonly ghostMaterial = matte('land');
  private readonly planMaterial = matte('instance');
  private readonly crowd = new Crowd(this.pieceMaterial);
  private readonly sparks = new Sparks();
  private readonly armies: Armies;
  private readonly life: Life;
  /** For what is drawn with the land, and stretched as it is. */
  private readonly seaLevel = () => SEA_LEVEL / this.land.scale.y;
  private readonly tide = new Sea(this.crowd, this.seaLevel);
  private plans: { key: string; objects: Object3D[] } = { key: '', objects: [] };
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  private readonly pieceShapes = new Map<string, BufferGeometry>();
  private readonly numbers = new Map<number, MeshLambertMaterial[]>();
  private readonly discShape = new CylinderGeometry(0.25, 0.25, 0.06, 28);
  /** One hexagon of water, for lakes and for the shallows that a war reveals. */
  private readonly waterShape = new CylinderGeometry(0.99, 0.99, 0.02, 6);
  private readonly shallows = new Group();
  private readonly lakeMaterial = seaMaterial();
  private readonly shoalMaterial = seaMaterial();
  /** The lakes that the tile being tried would make. */
  private readonly poolMaterial = seaMaterial(0.7);
  private readonly pools = new Map<string, Pool>();
  private readonly laid: LaidTile[] = [];
  private readonly placed = new Map<string, Placed>();
  /** The ground that was last cleared on each tile. */
  private readonly cleared = new Map<number, string>();
  private readonly painted = new Map<number, string>();
  private repaints: Repaint[] = [];
  private wonders: Wonder[] = [];
  private ramparts: Mesh[] = [];
  private walled: Board | null = null;
  /** One from each end of every channel. */
  private lanes: { mesh: Lane; route: number; end: number }[] = [];
  private charted: readonly Route[] = [];
  private trenches: Trench[] = [];
  private fires: { at: Vector3; age: number }[] = [];
  /** Someone at work in a quarry, until these blows have been struck. */
  private miner: { at: Vector3; blows: number; wait: number } = {
    at: new Vector3(),
    blows: 0,
    wait: 3,
  };
  /** What has already been celebrated, which is shown again with every plan. */
  private told: readonly News[] = [];
  private ghost: {
    mesh: Mesh;
    key: string;
    lands: readonly Land[];
    turn: number;
  } | null = null;
  private shown: Shown | null = null;
  private atWar = false;
  private isFirst = true;
  private isAway = false;
  /** How far the land has sunk, from 0 to 1. */
  private sunk = 0;
  /** Seconds until all the land lies there again, for others to stand on. */
  private unlaid = 0;
  /** How much of what a war put up along the borders and at sea is there. */
  private raised = 1;
  private isStale = true;
  private frame = 0;
  private last = 0;

  constructor(
    container: HTMLElement,
    private readonly rig: Rig,
    private colors: Colors,
    /** Called after the view has moved, to bring along what lies over it. */
    private readonly onView: () => void,
  ) {
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    container.prepend(this.renderer.domElement);
    this.sea = new Mesh(new PlaneGeometry(400, 400), seaMaterial());
    this.sea.rotation.x = this.shade.rotation.x = -Math.PI / 2;
    this.sea.position.y = SEA_LEVEL;
    this.shade.position.y = SEA_LEVEL + 0.01;
    this.shade.receiveShadow = true;
    this.ghostMaterial.transparent = true;
    this.ghostMaterial.opacity = 0.85;
    this.planMaterial.transparent = true;
    this.planMaterial.opacity = 0.75;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.normalBias = 0.03;
    this.land.add(this.crowd.group);
    this.shallows.position.y = SEA_LEVEL + 0.03;
    this.scene.add(
      this.land,
      this.sky,
      this.sun,
      this.sun.target,
      this.sea,
      this.shallows,
      this.shade,
      this.sparks.mesh,
    );
    this.armies = new Armies(
      this.crowd,
      this.sparks,
      (owner) => this.seat(owner),
      (x, z) => this.height(x, z),
      this.seaLevel,
      (strength) => rig.jolt(strength),
    );
    this.life = new Life(
      this.crowd,
      (x, z) => this.height(x, z),
      (owner) => this.seat(owner),
      ({ x, z }) => {
        const leaves = { count: 14, force: 0.8, size: 1.1, life: 1.1, weight: 1.2 };
        this.sparks.burst(new Vector3(x, 0.15, z), '#7fbf6a', leaves);
      },
    );
    this.frame = requestAnimationFrame(this.tick);
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.crowd.dispose();
    this.sparks.dispose();
    for (const shape of this.pieceShapes.values()) shape.dispose();
    for (const { mesh } of this.laid) mesh.geometry.dispose();
    for (const mesh of this.ramparts) mesh.geometry.dispose();
    this.clearLanes();
    for (const { object } of this.wonders) object.geometry.dispose();
    this.ghost?.mesh.geometry.dispose();
    for (const materials of this.numbers.values()) {
      for (const material of materials) {
        material.map?.dispose();
        material.dispose();
      }
    }
    this.waterShape.dispose();
    this.poolMaterial.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  resize(width: number, height: number): void {
    if (width === 0 || height === 0) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(width, height, false);
    // A new size wipes the picture, which must not be seen before the next frame.
    this.rig.update(0, this.still);
    this.onView();
    this.draw(0);
  }

  /** Lets everything sink into the sea. */
  sink(): void {
    this.isAway = true;
    this.isStale = true;
  }

  /** Builds everything anew, land first. Returns the seconds until that lies there. */
  rebuild(): number {
    this.isAway = false;
    this.sunk = 0;
    this.isStale = true;
    if (this.still) return 0;
    const { laid } = this;
    const step = Math.min(STAGGER.known, REBUILD.land / laid.length);
    laid.forEach((each, index) => {
      each.age = -index * step;
      if (each.disc) each.disc.age = each.age - DROP_TIME;
    });
    this.unlaid = laid.length > 0 ? (laid.length - 1) * step + DROP_TIME : 0;
    const pieces = [...this.placed.values()].filter(({ leaving }) => !leaving);
    pieces.forEach((each, index) => {
      each.age = -this.unlaid - (index / pieces.length) * REBUILD.pieces;
    });
    this.raised = 0;
    this.life.scatter();
    this.armies.muster();
    for (const trench of this.trenches) trench.age = 0;
    return this.unlaid;
  }

  /** Colors follow the theme. Tiles keep theirs, which are the same in both. */
  setColors(colors: Colors): void {
    this.colors = colors;
    this.isStale = true;
  }

  show(shown: Shown): void {
    const { game } = shown;
    const news = shown.news === this.told ? [] : shown.news;
    this.told = shown.news;
    this.shown = shown;
    this.atWar = game.war !== null && game.outcome?.reason !== 'peace';
    this.isStale = true;
    if (this.isFirst && this.atWar) this.rig.war = 1;
    this.layTiles(game);
    this.putPieces(game);
    this.paintZones(game, news);
    this.wall(game);
    this.floodCoast(game);
    this.tryOut(shown);
    this.plan(shown);
    this.life.sync(game, (corner) => 1 + stageOf(roadsFrom(game, corner)));
    this.chart(shown);
    if (!this.still && !this.isAway) for (const each of news) this.celebrate(game, each);
    const battles = this.atWar ? battlesIn(game, news) : [];
    const camps = this.atWar
      ? (game.war?.zones ?? []).map((zone) => ({
          ...zone,
          ...this.baseOf(game, zone.region, zone.works),
        }))
      : [];
    this.armies.sync(camps, battles, this.still || this.isFirst);
    this.isFirst = false;
  }

  /** An army stands in the open, in the yard of its stronghold, or close together by a temple. */
  private baseOf(game: Game, region: number, works: number) {
    const board = boardOf(game.tiles);
    const heart = heartOf(game, region);
    const isWithin = works > 0 && isWalled(board.province(region).land);
    const isByTemple = game.tiles[heart.tile]?.temple != null;
    return { heart, yard: isWithin || isByTemple ? heart.room / FULL_ROOM : null };
  }

  private get still(): boolean {
    return this.reducedMotion.matches;
  }
  private seat(owner: number | null): Color {
    return new Color((owner === null ? null : this.colors.seats[owner]) ?? NOBODY);
  }
  private height(x: number, z: number): number | null {
    const { game } = this.shown ?? {};
    return game ? heightAt(game.tiles, boardOf(game.tiles).at, x, z) : null;
  }

  private layTiles(game: Game): void {
    const { tiles } = game;
    // Another game, or the same one from the start.
    if (tiles.length < this.laid.length) {
      for (const { mesh } of this.laid.splice(0)) {
        this.land.remove(mesh);
        if (mesh.geometry !== this.waterShape) mesh.geometry.dispose();
      }
      this.painted.clear();
      this.cleared.clear();
      this.trenches = [];
    }
    const known = this.laid.length;
    const isFresh = this.isFirst && Object.keys(game.towns).length === 0;
    const step = isFresh ? STAGGER.fresh : STAGGER.known;
    const added = tiles.slice(known);
    added.forEach((tile, index) => {
      const lake = isLake(tile);
      const geometry = lake ? this.waterShape : tileGeometry(tile, this.colors.lands);
      const mesh = new Mesh(geometry, lake ? this.lakeMaterial : this.landMaterial);
      const { x, z } = placeOf(tile);
      mesh.position.set(x, lake ? LAKE_LEVEL : 0, z);
      if (!lake) {
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.customDepthMaterial = this.landShadow;
      }
      const pool = lake && this.pools.get(hexKey(tile));
      if (pool) this.drain(hexKey(tile), pool);
      const isAtOnce = this.still || (this.isFirst && this.atWar) || Boolean(pool);
      const wait = isAtOnce ? 0 : index * step;
      // Numbers wait until all the land lies there, if it all comes at once.
      const last = isFresh ? added.length * step + (index * step) / 2 : wait;
      const disc =
        tile.number === null
          ? null
          : {
              mesh: this.disc(tile.number),
              onTemple: tile.temple !== null,
              age: isAtOnce ? DISC_TIME : -last - DROP_TIME,
            };
      if (disc) {
        mesh.add(disc.mesh);
      }
      this.land.add(mesh);
      const trees = lake ? [] : treesOf(geometry).map((tree) => ({ x: x + tree.x, z: z + tree.z }));
      const sides = lake ? new Uint8Array() : sidesOf(geometry);
      this.laid.push({ mesh, sides, disc, trees, age: isAtOnce ? DROP_TIME : -wait });
    });
  }

  /** The land that the shallows were last put around. */
  private flooded: Board | null = null;
  /** The sea comes closer when the war begins, and fills whatever gaps there are. */
  private floodCoast(game: Game): void {
    const board = this.atWar ? boardOf(game.tiles) : null;
    if (board === this.flooded) return;
    this.flooded = board;
    const places = board?.frontier() ?? [];
    this.shallows.clear();
    for (const place of places) {
      const mesh = new Mesh(this.waterShape, this.shoalMaterial);
      const { x, z } = placeOf(place);
      mesh.position.set(x, 0, z);
      this.shallows.add(mesh);
    }
  }

  private disc(number: number): Mesh {
    const materials =
      this.numbers.get(number) ??
      numberMaterials(number, this.colors.numerals, () => {
        this.isStale = true;
      });
    this.numbers.set(number, materials);
    const disc = new Mesh(this.discShape, materials);
    // The top of a cylinder is mapped a quarter turn away from how it is read here.
    disc.rotation.y = Math.PI / 2;
    disc.castShadow = disc.receiveShadow = true;
    return disc;
  }

  private shape(key: string, make: () => BufferGeometry): BufferGeometry {
    const shape = this.pieceShapes.get(key) ?? make();
    this.pieceShapes.set(key, shape);
    return shape;
  }

  /** One of its kind, in the color of its owner. */
  private piece(
    key: string,
    make: () => BufferGeometry,
    owner: number | null,
    material = this.pieceMaterial,
  ): Object3D {
    const mesh = new InstancedMesh(this.shape(key, make), material, 1);
    const holder = new Group();
    mesh.setMatrixAt(0, holder.matrix);
    mesh.setColorAt(0, owner === null ? new Color('#ffffff') : this.seat(owner));
    mesh.castShadow = mesh.receiveShadow = true;
    holder.add(mesh);
    return holder;
  }

  /** A road, or all of a town or a city. */
  private built(
    game: Game,
    { building, key }: Plan,
    owner: number,
    material = this.pieceMaterial,
  ): Object3D {
    if (building === 'road') {
      const object = this.piece(`road-${owner}`, () => road(owner), owner, material);
      const { x, y } = edgePlace(key);
      const [a, b] = endsOf(key).map(cornerPlace);
      const angle = a && b ? Math.atan2(b.y - a.y, b.x - a.x) : 0;
      const beside = [-0.1, 0.1].map((d) =>
        this.height(x - Math.sin(angle) * d, y + Math.cos(angle) * d),
      );
      object.position.set(x, Math.max(0, ...beside.map((each) => each ?? 0)), y);
      object.rotation.y = -angle;
      return object;
    }
    const { x, y } = cornerPlace(key);
    const { turn, stage, slots, roads } = looksIn(game, key, owner);
    const isCity = building === 'city';
    const object = this.piece(
      // What a town looks like does not depend on its lands.
      `${building} ${stage} ${JSON.stringify([isCity ? slots : slots.map(Boolean), roads])}`,
      () => settlement({ slots, roads }, isCity, stage),
      owner,
      material,
    );
    object.position.set(x, 0, y);
    object.rotation.y = turn;
    return object;
  }

  /** Shows what is about to be built, floating over its place and easy to see through. */
  private plan({ game, plans }: Shown): void {
    const key = plans.map((each) => `${each.building} ${each.key}`).join();
    if (key === this.plans.key) return;
    this.land.remove(...this.plans.objects);
    const objects = plans.map((each) => {
      const object = this.built(game, each, game.turn, this.planMaterial);
      // Larger and higher than it will be, to be seen around its mark and over the trees.
      const isRoad = each.building === 'road';
      object.scale.setScalar(isRoad ? 1 : 1.2);
      object.userData.y = object.position.y + (isRoad ? 0.05 : 0.2);
      return object;
    });
    if (objects.length > 0) this.land.add(...objects);
    this.plans = { key, objects };
  }

  /** Puts out what is missing, and takes back what should no longer be there. */
  private putPieces(game: Game): void {
    const wanted = this.worksIn(game);
    const want = (kind: Piece, id: string, owner: number | null, x: number, z: number) => {
      const make = () => {
        const object = this.piece(kind, PIECES[kind], owner);
        object.position.set(x, this.height(x, z) ?? 0, z);
        return object;
      };
      wanted.set(`${kind}:${id}:${owner}`, { make });
    };
    for (const [edge, player] of Object.entries(game.roads)) {
      const make = () => this.built(game, { building: 'road', key: edge }, player);
      wanted.set(`road:${edge}`, { make });
    }
    for (const { corner, player, turn, arms } of jointsOf(game)) {
      const make = () => {
        const object = this.piece(`joint-${arms}`, () => joint(arms), player);
        const { x, y } = cornerPlace(corner);
        object.position.set(x, 0, y);
        object.rotation.y = -turn;
        return object;
      };
      wanted.set(`joint:${corner}:${player}:${arms}:${turn.toFixed(1)}`, { make });
    }
    const board = boardOf(game.tiles);
    for (const [corner, { player, city: isCity }] of Object.entries(game.towns)) {
      const building = isCity ? 'city' : 'town';
      const { x, y } = cornerPlace(corner);
      const looks = JSON.stringify(looksIn(game, corner, player));
      wanted.set(`${building}:${corner}:${player}:${looks}`, {
        make: () => this.built(game, { building, key: corner }, player),
        plots: [...new Set(board.around(corner).map(tileOf))].map((tile) => ({
          tile,
          x,
          z: y,
          reach: CLEARED,
        })),
        home: corner,
      });
    }
    if (!this.atWar) {
      for (const { player, area, priest } of game.hoplites) {
        const tile = game.tiles[tileOf(area)];
        if (!tile) continue;
        const { x, z } = postOf(tile, area % 6, priest);
        want(priest ? 'priest' : 'hoplite', `${area}`, player, x, z);
      }
    }
    /** How long each town waits for the land that it will also stand on. */
    const waits = new Map<string, number>();
    for (const [key, { make, works, plots = [], home }] of wanted) {
      const known = this.placed.get(key);
      if (known) known.leaving = false;
      else {
        const object = make();
        this.land.add(object);
        const isKnown = works !== undefined && (this.isFirst || (works.isMine && this.atWar));
        const isAtOnce = this.still || isKnown;
        // Nothing is built on a tile before it has come down.
        const under = plots.map(({ tile }) => this.laid[tile]?.age ?? DROP_TIME);
        const age = isAtOnce ? RISE_TIME : Math.min(0, ...under.map((each) => each - DROP_TIME));
        this.placed.set(key, { object, age, leaving: false, works, plots, home });
        if (home) waits.set(home, -age);
        if (works && !isAtOnce) this.dust(works.site);
      }
    }
    for (const [key, each] of this.placed) {
      if (wanted.has(key) || each.leaving) continue;
      each.leaving = true;
      // What was there stays until then, and while the new one grows over it.
      if (each.home) each.age += (waits.get(each.home) ?? 0) + POP_TIME / 2;
      if (!each.works) continue;
      if (each.works.next && wanted.has(each.works.next)) each.age = RISE_TIME * 2;
      else if (each.works.isMine) each.age = 0;
      else if (!this.still) this.dust(each.works.site);
    }
  }

  /** Mining towns, and the strongholds that whoever holds a quarry or a forest has built so far. */
  private worksIn(game: Game): Map<string, Wanted> {
    const board = boardOf(game.tiles);
    const works = new Map<string, Wanted>();
    const build = (
      key: string,
      { site, next, isMine }: Omit<Works, 'tall'>,
      owner: number | null,
      shape: string,
      make: () => BufferGeometry,
    ) => {
      const { x, z, room } = site;
      const size = (room / FULL_ROOM) * (isMine ? GRAND.mine : 1);
      const tall = isMine ? size : Math.sqrt(size) * GRAND.walls;
      works.set(key, {
        works: { site, tall, isMine, ...(next && { next }) },
        plots: [{ tile: site.tile, x, z, reach: room + 0.12 }],
        make: () => {
          const object = this.piece(shape, make, owner);
          object.position.set(x, this.footing(x, z, isMine ? 0 : REACH * size), z);
          object.scale.setScalar(size);
          return object;
        },
      });
    };
    if (!this.atWar) {
      for (const region of board.regions) {
        const site = mineOf(game, region.id);
        if (!site) continue;
        // It moves away once a town is built where it stands.
        const at = `${site.x.toFixed(2)},${site.z.toFixed(2)}`;
        build(`mine:${region.id}:${at}`, { site, isMine: true }, null, 'mine', () => mine(false));
      }
      return works;
    }
    for (const { region, owner, works: level } of game.war?.zones ?? []) {
      const province = board.province(region);
      const site = heartOf(game, region);
      if (!isWalled(province.land)) continue;
      const key = (stage: number) => `works:${region}:${owner}:${stage}`;
      // In the end, a keep stands where the miners were.
      if (mineOf(game, region) && level < MOST_WORKS) {
        const camp = { site, next: key(MOST_WORKS), isMine: true };
        build(`mine-war:${region}`, camp, null, 'mine-war', () => mine(true));
      }
      const make = STRONGHOLDS[province.land][level - 1];
      if (!make) continue;
      const walls = { site, next: key(level + 1), isMine: false };
      build(key(level), walls, owner, `${province.land}-${level}`, make);
    }
    return works;
  }
  /** High enough for all of it to be seen, since its walls reach down. */
  private footing(x: number, z: number, reach: number): number {
    const around = SIDES.map((side) =>
      this.height(x + Math.cos(side) * reach, z + Math.sin(side) * reach),
    );
    return Math.max(...around.map((each) => each ?? 0));
  }
  private dust({ x, z, room }: Site): void {
    for (const side of SIDES) {
      const angle = (side * Math.PI) / 3;
      const [dx, dz] = [Math.cos(angle) * room * 0.75, Math.sin(angle) * room * 0.75];
      const dust = { count: 7, force: 0.6, size: 1.4, life: 0.9, weight: 0.8 };
      this.sparks.burst(new Vector3(x + dx, 0.05, z + dz), '#d8c8a8', dust);
    }
  }

  /** Woods and rocks make way for what is built among them, and are back once it is gone. */
  private clear(): void {
    const clearings = new Map<number, Clearing[]>();
    for (const { plots = [], works, age } of this.placed.values()) {
      const share = settle(Math.max(age, 0) / (works ? RISE_TIME : POP_TIME));
      for (const { x, z, reach, tile } of plots) {
        const { position } = this.laid[tile]?.mesh ?? {};
        if (!position) continue;
        const clearing = { x: x - position.x, z: z - position.z, reach, share };
        clearings.set(tile, [...(clearings.get(tile) ?? []), clearing]);
      }
    }
    for (const tile of new Set([...clearings.keys(), ...this.cleared.keys()])) {
      const on = clearings.get(tile) ?? [];
      const key = JSON.stringify(on);
      const laid = this.laid[tile];
      if (!laid || key === (this.cleared.get(tile) ?? '[]')) continue;
      this.cleared.set(tile, key);
      clearGround(laid.mesh.geometry, on);
    }
  }

  /** Land takes the color of whoever holds it, spreading from where they came in. */
  private paintZones(game: Game, news: readonly News[]): void {
    const { war } = game;
    if (!war) return;
    const board = boardOf(game.tiles);
    const taken = new Map(
      battlesIn(game, news).map(({ from, to }) => [to, heartOf(game, from)] as const),
    );
    for (const { region, owner } of war.zones) {
      const color = owner === null ? NOBODY : (this.colors.seats[owner] ?? NOBODY);
      const before = this.painted.get(region);
      if (before === color) continue;
      this.painted.set(region, color);
      const source = taken.get(region) ?? heartOf(game, region);
      const delay = taken.has(region) ? 1.1 : 0;
      for (const area of board.province(region).areas) {
        const [index, side] = [tileOf(area), area % 6];
        const [tile, laid] = [game.tiles[index], this.laid[index]];
        if (!tile || !laid) continue;
        const to = new Color(color);
        if (before === undefined || this.still) {
          paint(laid.mesh.geometry, laid.sides, side, to);
          continue;
        }
        const { x, z } = standingAt(tile, side, 0.6);
        const wait = delay + Math.hypot(x - source.x, z - source.z) * 0.14;
        this.repaints.push({ tile: index, side, from: new Color(before), to, wait, age: 0 });
      }
    }
  }

  private wall(game: Game): void {
    const board = game.war && this.atWar ? boardOf(game.tiles) : null;
    if (board === this.walled) return;
    this.walled = board;
    for (const mesh of this.ramparts.splice(0)) this.land.remove(mesh);
    if (!board) return;
    const build = (key: string, length: number, x: number, z: number, angle: number) => {
      const mesh = new Mesh(
        this.shape(key, () => rampart(length)),
        this.pieceMaterial,
      );
      const beside = [-0.08, 0.08].map((d) =>
        this.height(x - Math.sin(angle) * d, z + Math.cos(angle) * d),
      );
      mesh.position.set(x, Math.max(0, ...beside.map((each) => each ?? 0)), z);
      mesh.rotation.y = -angle;
      mesh.castShadow = true;
      this.land.add(mesh);
      this.ramparts.push(mesh);
    };
    board.tiles.forEach((tile, index) => {
      if (isLake(tile)) return;
      for (const side of SIDES) {
        const area = index * 6 + side;
        const { id } = board.province(area);
        const across = board.across(area);
        if (across !== null && across > area && board.province(across).id !== id) {
          const { x, z } = standingAt(tile, side, 1);
          build('rampart-edge', 1, x, z, (side * Math.PI) / 3 + Math.PI / 2);
        }
        if (board.province(index * 6 + wrap(side + 1)).id !== id) {
          const angle = ((side + 0.5) * Math.PI) / 3;
          const { x, z } = placeOf(tile);
          build('rampart-in', 0.97, x + Math.cos(angle) * 0.48, z + Math.sin(angle) * 0.48, angle);
        }
      }
    });
  }

  /** Water that is gone, or that has become a lake. */
  private drain(key: string, { mesh }: Pool): void {
    this.land.remove(mesh);
    this.pools.delete(key);
  }
  private tryOut({ ghost }: Shown): void {
    const lakes = new Map(ghost?.lakes.map((place) => [hexKey(place), place]));
    for (const [key, pool] of this.pools) pool.leaving = !lakes.has(key);
    for (const [key, place] of lakes) {
      if (this.pools.has(key)) continue;
      const mesh = new Mesh(this.waterShape, this.poolMaterial);
      const { x, z } = placeOf(place);
      mesh.position.set(x, LAKE_LEVEL, z);
      this.land.add(mesh);
      this.pools.set(key, { mesh, share: 0, leaving: false });
    }
    const key = ghost ? hexKey(ghost.place) : '';
    const before = this.ghost;
    const isSame =
      before?.key === key && before.lands.every((land, side) => land === ghost?.lands[side]);
    if (isSame) return;
    if (before) {
      this.land.remove(before.mesh);
      before.mesh.geometry.dispose();
      this.ghost = null;
    }
    if (!ghost) return;
    const { place, lands } = ghost;
    const mesh = new Mesh(
      tileGeometry({ ...place, lands, temple: null }, this.colors.lands),
      this.ghostMaterial,
    );
    const { x, z } = placeOf(place);
    mesh.position.set(x, 0, z);
    mesh.castShadow = true;
    mesh.customDepthMaterial = this.landShadow;
    // Turned in place, it swings around from how it lay.
    const steps =
      before?.key === key
        ? SIDES.findIndex((step) =>
            SIDES.every((side) => lands[side] === before.lands[wrap(side - step)]),
          )
        : 0;
    const turn = this.still ? 0 : (Math.max(steps, 0) * Math.PI) / 3;
    this.land.add(mesh);
    this.ghost = { mesh, key, lands, turn };
  }

  private clearLanes(): void {
    for (const { mesh } of this.lanes.splice(0)) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
  /** Channels are there to be seen for as long as there is war, and those of a zone stand out. */
  private chart({ game, from, sailing }: Shown): void {
    const routes = this.atWar ? routesOf(game.tiles) : [];
    if (routes !== this.charted) {
      this.clearLanes();
      this.charted = routes;
      this.lanes = routes.flatMap(({ ways }, route) =>
        ways.map((way, end) => ({ mesh: laneOf(way), route, end })),
      );
      for (const { mesh } of this.lanes) this.scene.add(mesh);
    }
    const isClosed = game.war !== null && isStormy(game.war);
    for (const { mesh, route, end } of this.lanes) {
      const start =
        sailing?.route === route ? sailing.end : (routes[route]?.zones.indexOf(from ?? -1) ?? -1);
      const isNear = start >= 0;
      const { color, flow } = mesh.material.uniforms;
      (color?.value as Color).set(isNear ? '#ffd27a' : '#dff3f7');
      // Ships can leave from either end, until it is clear which one they leave from.
      if (flow) flow.value = isNear && end !== start ? -1 : 1;
      mesh.userData.strength = isClosed ? 0.1 : isNear ? 1 : from === null ? 0.6 : 0.2;
    }
  }

  /** What the gods do can be seen. So can the battles over land that was shared in peace. */
  private celebrate(game: Game, news: News): void {
    const at = (region: number) => {
      const { x, z } = heartOf(game, region);
      return new Vector3(x, (this.height(x, z) ?? 0) + 0.05, z);
    };
    if (news.kind === 'returned') for (const place of news.regions.map(at)) this.raise(place);
    if (news.kind === 'prayed' && game.war) {
      const mine = game.war.zones.filter(({ owner }) => owner === news.player).slice(0, 8);
      const places = news.regions.length > 0 ? news.regions : mine.map(({ region }) => region);
      for (const place of places.map(at)) {
        if (news.god === 'zeus') {
          this.wonder(bolt(), '#dfe9ff', place, 0.55);
          this.sparks.burst(place, '#dfe9ff', { count: 40, force: 2.6, life: 0.6 });
          this.rig.jolt(0.14);
        } else this.raise(place);
      }
    }
    const over = (area: number) => {
      const { x, z } = homeOf(game, area);
      return new Vector3(x, (this.height(x, z) ?? 0) + 0.1, z);
    };
    if (news.kind === 'closed') {
      // Leaves from a forest, and chips from a quarry.
      const leaves = { count: 46, force: 1.5, size: 1.5, life: 1.6, weight: 0.7 };
      const chips = { count: 40, force: 2.2, size: 1.3, life: 0.9, weight: 4 };
      const isForest = news.land === 'forest';
      const color = isForest ? '#7fbf6a' : '#d5d9e0';
      this.sparks.burst(over(news.area), color, isForest ? leaves : chips);
    }
    if (news.kind === 'held') this.raise(over(news.area));
    if (news.kind === 'temple' && !game.war) this.raise(over(news.area));
    if (news.kind === 'built' && news.at !== null && news.building !== 'road') {
      const { x, y } = cornerPlace(news.at);
      const dust = { count: 18, force: 0.9, size: 1.5, life: 0.8, weight: 1 };
      this.sparks.burst(new Vector3(x, 0.15, y), '#e2d3b0', dust);
    }
    if (news.kind === 'laid') {
      const last = lastLaid(game.tiles);
      this.landed = last < 0 ? null : last;
    }
  }
  /** A pillar of light. */
  private raise(place: Vector3): void {
    const pillar = new CylinderGeometry(0.3, 0.42, 5, 20, 1, true).translate(0, 2.5, 0);
    this.wonder(pillar, '#ffdf9a', place, 1.3);
    this.sparks.burst(place, '#ffdf9a', { count: 16, force: 0.8, life: 1.3, weight: -1.2 });
  }
  /** The tile that is about to come down. */
  private landed: number | null = null;

  private wonder(shape: BufferGeometry, color: string, at: Vector3, life: number): void {
    const material = new MeshBasicMaterial({
      color,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    const object = new Mesh(shape, material);
    object.position.copy(at);
    this.scene.add(object);
    this.wonders.push({ object, age: 0, life });
  }

  private readonly tick = (now: number): void => {
    this.frame = requestAnimationFrame(this.tick);
    const delta = Math.min((now - this.last) / 1000, MAX_FRAME);
    this.last = now;
    const { rig, still } = this;
    const goal = Number(this.atWar);
    if (rig.war !== goal) {
      const step = still ? 1 : delta / WAR_TIME;
      rig.war = goal > rig.war ? Math.min(goal, rig.war + step) : Math.max(goal, rig.war - step);
    }
    const { version } = rig;
    rig.update(delta, still);
    if (rig.version !== version) {
      this.isStale = true;
      this.onView();
    }
    // Nothing moves of its own accord for those who asked for that.
    if (still && !this.isStale) return;
    this.draw(delta);
  };

  private draw(delta: number): void {
    this.isStale = false;
    this.animate(this.still ? 10 : delta, this.still);
    this.renderer.render(this.scene, this.rig.camera);
  }

  private animate(delta: number, still: boolean): void {
    const { war } = this.rig;
    if (!still) weather.time.value += delta;
    weather.war.value = war;
    weather.wind.value = Number(!still);
    this.land.scale.y = mix(RELIEF.peace, RELIEF.war, war);
    if (this.isAway) this.sunk = Math.min(this.sunk + delta / SINK.time, 1);
    else if (this.unlaid > 0) this.unlaid -= delta;
    else this.raised = Math.min(this.raised + delta / RISE_TIME, 1);
    const isLaid = this.sunk < 1 && this.unlaid <= 0;
    /** What stands in the sea itself, and so does not sink with the land. */
    const atSea = war * settle(this.raised) * (1 - this.sunk);
    this.land.position.y = -SINK.depth * this.sunk ** 2;
    this.land.visible = this.sunk < 1;
    this.sparks.mesh.visible = !this.isAway;
    this.light(war, atSea);

    this.laid.forEach((each, index) => {
      if (each.age < DROP_TIME) {
        each.age += delta;
        const share = Math.max(each.age, 0) / DROP_TIME;
        // Water fills its gap from the middle, and land comes down.
        if (each.sides.length > 0) each.mesh.position.y = drop(share) * DROP_HEIGHT;
        each.mesh.scale.setScalar(Math.max(settle(share * 1.6), 0.001));
        if (share >= 1 && index === this.landed) {
          const { x, z } = each.mesh.position;
          const spray = { count: 26, force: 1.8, size: 1.1, weight: 4 };
          this.sparks.burst(new Vector3(x, -0.1, z), '#d9e8ee', spray);
          this.landed = null;
        }
      }
      if (!each.disc) return;
      const { mesh, onTemple } = each.disc;
      if (each.disc.age < DISC_TIME) each.disc.age += delta;
      const far = 1 - settle(Math.max(each.disc.age, 0) / DISC_TIME);
      const base = onTemple ? TEMPLE_TOP : 0;
      mesh.position.set(far * DISC_FAR, base + 0.03 + far * 0.5, onTemple ? TEMPLE_OUT : 0);
      mesh.visible = war < 1 && each.disc.age > 0;
      mesh.scale.y = Math.max(1 - war, 0.001);
    });
    for (const [key, each] of this.placed) {
      const span = each.works ? RISE_TIME : POP_TIME;
      each.age = each.leaving ? each.age - delta : Math.min(each.age + delta, span);
      if (each.leaving && each.age <= 0) {
        this.land.remove(each.object);
        this.placed.delete(key);
      }
      const share = Math.max(settle(each.age / span), 0.001);
      each.object.visible = each.age > 0;
      if (each.works) each.object.scale.y = each.works.tall * share;
      else each.object.scale.setScalar(share);
    }
    this.clear();
    this.repaints = this.repaints.filter((each) => {
      each.age += delta;
      const share = (each.age - each.wait) / WAVE_TIME;
      const laid = this.laid[each.tile];
      if (share > 0 && laid) {
        paint(
          laid.mesh.geometry,
          laid.sides,
          each.side,
          each.from.clone().lerp(each.to, Math.min(share, 1)),
        );
      }
      return share < 1;
    });
    for (const [key, pool] of this.pools) {
      pool.share = Math.min(pool.share + (pool.leaving ? -delta : delta) / POOL_TIME, 1);
      if (pool.share <= 0) this.drain(key, pool);
      else pool.mesh.scale.setScalar(settle(pool.share));
    }
    if (this.ghost) {
      const { mesh } = this.ghost;
      mesh.visible = isLaid;
      this.ghost.turn *= Math.exp(-delta * 14);
      mesh.rotation.y = this.ghost.turn;
      mesh.position.y = 0.3 + (still ? 0 : Math.sin(weather.time.value * 2.6) * 0.06);
    }
    const hover = still ? 0 : Math.sin(weather.time.value * 3) * 0.03;
    for (const object of this.plans.objects) {
      object.position.y = Number(object.userData.y) + hover;
      object.visible = isLaid;
    }
    const walls = Math.max(war * settle(this.raised), 0.001);
    for (const mesh of this.ramparts) {
      mesh.scale.y = walls;
      mesh.visible = walls > 0.001;
    }
    for (const { mesh } of this.lanes) {
      const { strength, time } = mesh.material.uniforms;
      if (strength) strength.value = Number(mesh.userData.strength) * atSea;
      if (time) time.value = weather.time.value;
    }
    this.wonders = this.wonders.filter((each) => {
      each.age += delta;
      each.object.visible = isLaid;
      each.object.material.opacity = 0.75 * (1 - each.age / each.life);
      if (each.age < each.life) return true;
      this.scene.remove(each.object);
      each.object.geometry.dispose();
      each.object.material.dispose();
      return false;
    });
    this.crowd.clear();
    const { game } = this.shown ?? {};
    if (this.atWar && isLaid) {
      this.armies.update(delta, weather.time.value);
      if (game) this.ravage(game, delta, still);
      if (game && !still) this.tide.update(delta, game.tiles);
    }
    if (game && war < 0.5 && isLaid) {
      const isDown = (tile: number) => (this.laid[tile]?.age ?? 0) >= DROP_TIME;
      this.life.update(still ? 0 : delta, weather.time.value, game, isDown);
      const chosen = Math.floor(Math.random() * this.laid.length);
      // A tree would come down on the temple beside it.
      const trees = game.tiles[chosen]?.temple ? [] : this.treesOn(chosen);
      if (!still) {
        this.life.fell(trees, delta);
        this.mine(game, delta);
      }
    }
    this.crowd.flush();
    this.sparks.update(still ? 10 : delta);
  }

  /** The trees of a tile that have not made way for anything. */
  private treesOn(tile: number): readonly { x: number; z: number }[] {
    const plots = [...this.placed.values()].flatMap(({ plots: each = [] }) =>
      each.filter((plot) => plot.tile === tile),
    );
    return (this.laid[tile]?.trees ?? []).filter((tree) =>
      plots.every(({ x, z, reach }) => Math.hypot(x - tree.x, z - tree.z) >= reach),
    );
  }

  /** Now and then a pickaxe strikes sparks somewhere in a quarry. */
  private mine(game: Game, delta: number): void {
    const { miner } = this;
    miner.wait -= delta;
    if (miner.wait > 0) return;
    // Somebody may have come to stand there since.
    if (isOccupied(game, miner.at)) miner.blows = 0;
    if (miner.blows > 0) {
      miner.blows--;
      miner.wait = miner.blows > 0 ? 0.55 : between(Math.random, 3, 8);
      const chips = { count: 5, force: 0.9, size: 0.55, life: 0.4, weight: 5 };
      this.sparks.burst(miner.at, '#ffd98a', chips);
      return;
    }
    const sides = this.sidesWith(game, (land) => land === 'quarry');
    const [index, side] = sides[Math.floor(Math.random() * sides.length)] ?? [];
    const tile = game.tiles[index ?? -1];
    if (!tile || side === undefined || (this.laid[index ?? -1]?.age ?? 0) < DROP_TIME) {
      miner.wait = 1;
      return;
    }
    const { x, z } = standingAt(tile, side, between(Math.random, 0.6, 0.8));
    if (isOccupied(game, { x, z })) {
      miner.wait = 1;
      return;
    }
    miner.at.set(x, (this.height(x, z) ?? 0) + 0.03, z);
    miner.blows = 3 + Math.floor(Math.random() * 3);
  }
  private sidesWith(game: Game, wanted: (land: Land) => boolean): [number, number][] {
    return game.tiles.flatMap(({ lands }, index) =>
      lands.flatMap((land, side): [number, number][] => (wanted(land) ? [[index, side]] : [])),
    );
  }

  /** What a war does to the land: woods catch fire, plains are dug up, and temples fall down. */
  private ravage(game: Game, delta: number, still: boolean): void {
    const { war, phase } = game;
    if (!war) return;
    const worn = phase === 'verdict' ? 0 : Math.min((war.round - 1) / RUINED, 1);
    weather.decay.value += (worn - weather.decay.value) * (still ? 1 : Math.min(delta, 1));

    const wanted = phase === 'verdict' ? 0 : Math.min(war.round * 3, MOST_TRENCHES);
    if (this.trenches.length < wanted && (still || Math.random() < delta * OFTEN.dig)) {
      const plains = this.sidesWith(game, (land) => !isWalled(land));
      const [index, side = 0] = plains[Math.floor(Math.random() * plains.length)] ?? [];
      const tile = game.tiles[index ?? -1];
      if (tile) {
        const yaw = Math.PI / 2 - (side * Math.PI) / 3;
        this.trenches.push({ ...standingAt(tile, side, 0.82), yaw, age: 0 });
      }
    }
    for (const trench of this.trenches) {
      trench.age = Math.min(trench.age + delta / 3, 1);
      const { x, z, yaw, age } = trench;
      this.crowd.draw('trench', { x, y: (this.height(x, z) ?? 0) + 0.004, z, yaw, size: age });
    }
    if (still) return;

    if (this.fires.length < 2 && Math.random() < delta * OFTEN.fire) {
      const wooded = [...this.laid.keys()].filter((tile) => this.laid[tile]?.trees.length);
      const trees = this.treesOn(wooded[Math.floor(Math.random() * wooded.length)] ?? -1);
      const tree = trees[Math.floor(Math.random() * trees.length)];
      if (tree) this.fires.push({ at: new Vector3(tree.x, 0.12, tree.z), age: 0 });
    }
    this.fires = this.fires.filter((fire) => (fire.age += delta) < FIRE_TIME);
    for (const { at, age } of this.fires) {
      const heat = Math.sin((age / FIRE_TIME) * Math.PI);
      const from = at
        .clone()
        .add(new Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).multiplyScalar(0.2));
      if (Math.random() < delta * 34 * heat) {
        const flame = { count: 1, force: 0.16, size: 2.1 * heat, life: 0.7, weight: -1.1 };
        this.sparks.burst(from, Math.random() < 0.5 ? '#ff7a2b' : '#ffc04a', flame);
      }
      if (Math.random() < delta * 7 * heat) {
        const smoke = { count: 1, force: 0.12, size: 2.4, life: 1.8, weight: -0.6 };
        this.sparks.burst(from.setY(0.4), '#4a4540', smoke);
      }
    }
  }

  /** `atSea` is how much of the shallows is there. */
  private light(war: number, atSea: number): void {
    const { sky, sun, sea, shade } = this;
    sky.intensity = mix(LIGHT.sky.peace, LIGHT.sky.war, war);
    sun.intensity = mix(LIGHT.sun.peace, LIGHT.sun.war, war);
    sun.color.lerpColors(LIGHT.color.peace, LIGHT.color.war, war);
    const { tiles } = this.shown?.game ?? { tiles: [] };
    const reach =
      Math.max(3, ...tiles.map((tile) => Math.hypot(placeOf(tile).x, placeOf(tile).z))) + 2;
    // Lower in the sky when it is war, so that the shadows are longer.
    sun.position.set(-reach * 1.1, reach * mix(2.4, 1.15, war), reach * mix(0.7, -0.9, war));
    const { camera } = sun.shadow;
    if (camera.right !== reach) {
      Object.assign(camera, {
        left: -reach,
        right: reach,
        top: reach,
        bottom: -reach,
        near: 0.1,
        far: reach * 6,
      });
      camera.updateProjectionMatrix();
    }
    const water = new Color(this.colors.sea).multiplyScalar(mix(1, 0.32, war));
    const lake = new Color(LAKE).multiplyScalar(mix(1, 0.45, war));
    const shoal = water.clone().lerp(lake, 0.4 * war);
    for (const [material, tone] of [
      [sea.material, water],
      [this.lakeMaterial, lake],
      [this.poolMaterial, lake],
      [this.shoalMaterial, shoal],
    ] as const) {
      const { color, time } = material.uniforms;
      if (!color || !time) continue;
      (color.value as Color).copy(tone);
      time.value = weather.time.value;
    }
    this.shallows.visible = atSea > 0;
    this.shallows.position.y = SEA_LEVEL + 0.03 - (1 - atSea) * 0.06;
    shade.material.opacity = mix(0.22, 0.45, war);
    this.renderer.setClearColor(water);
  }
}

/** The blows that were just struck, put together for each zone they came from and fell on. */
export function battlesIn(game: Game, news: readonly News[]): Battle[] {
  const board = boardOf(game.tiles);
  const battles = new Map<string, Battle>();
  for (const each of news) {
    if (each.kind !== 'struck') continue;
    const { from, to } = each;
    const key = `${from}-${to}`;
    const known = battles.get(key);
    if (known) known.blows++;
    else battles.set(key, { from, to, blows: 1, ...wayOf(game, board, from, to) });
  }
  // Land that nobody held is taken without a blow, but still marched on.
  return [...battles.values()].filter(({ from }) => zoneOf(game, from) !== undefined);
}

function wayOf(
  game: Game,
  board: Board,
  from: number,
  to: number,
): Pick<Battle, 'style' | 'course'> {
  const route = routesOf(game.tiles).find(
    ({ zones }) => zones.includes(from) && zones.includes(to),
  );
  if (!route) return { style: board.province(from).land };
  const [one, other] = route.ways;
  return { style: 'sea', course: route.zones[0] === from ? [one, other] : [other, one] };
}

/** A jagged flash from the sky. */
function bolt(): BufferGeometry {
  const shape = new PlaneGeometry(0.16, 6, 1, 14).translate(0, 3, 0);
  const position = shape.getAttribute('position');
  for (let row = 0; row < 14; row++) {
    const aside = (Math.random() - 0.5) * 0.55;
    for (const index of [row * 2, row * 2 + 1]) position.setX(index, position.getX(index) + aside);
  }
  return shape;
}

/** Green for what is rolled often, and orange for what is rolled seldom. */
const inkOf = (number: number) => {
  if (number === 6 || number === 8) return '#007d1a';
  return number <= 3 || number >= 11 ? '#b04400' : '#17130c';
};
/** The side, the top and the bottom of a number disc. `onChange` is called once its font is there. */
function numberMaterials(
  number: number,
  family: string,
  onChange: () => void,
): MeshLambertMaterial[] {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext('2d');
  const name = numberName(number);
  const font = `900 ${name.length > 2 ? 52 : 80}px ${family}`;
  const write = () => {
    if (!pen) return;
    pen.fillStyle = '#fdf8ec';
    pen.fillRect(0, 0, 128, 128);
    pen.fillStyle = inkOf(number);
    pen.font = font;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillText(name, 64, 68);
  };
  write();
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  // Without its font, the number stays as it was first written.
  void document.fonts.load(font, name).then(
    () => {
      write();
      map.needsUpdate = true;
      onChange();
    },
    (error: unknown) => console.error('Pallas could not load the font of its numbers', error),
  );
  const plain = new MeshLambertMaterial({ color: '#c9bfa8' });
  return [plain, new MeshLambertMaterial({ map }), plain];
}

/** Flat water with slow glints on it. */
function seaMaterial(opacity = 1): ShaderMaterial {
  return new ShaderMaterial({
    transparent: opacity < 1,
    uniforms: {
      color: { value: new Color() },
      time: { value: 0 },
      opacity: { value: opacity },
    },
    vertexShader: `
      varying vec2 at;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        at = world.xz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform vec3 color;
      uniform float time;
      uniform float opacity;
      varying vec2 at;
      void main() {
        vec2 p = at * 1.1;
        float wave = sin(p.x * 1.7 + time * 0.5 + sin(p.y * 1.3 - time * 0.3) * 1.6)
          + sin(p.y * 2.3 - time * 0.4 + sin(p.x * 0.9 + time * 0.2) * 1.9);
        float glint = smoothstep(1.55, 1.95, wave) * 0.35 * smoothstep(40.0, 8.0, length(at));
        gl_FragColor = vec4(color * (1.0 + glint + wave * 0.025), opacity);
        #include <colorspace_fragment>
      }`,
  });
}
