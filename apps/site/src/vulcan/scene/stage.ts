import {
  ACESFilmicToneMapping,
  BackSide,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  EdgesGeometry,
  BoxGeometry,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Quaternion,
  RingGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
  type Texture,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { seeded } from '@colosseum/core/random';
import type { Theme } from '@colosseum/core/preferenceOptions';
import type { Flying, Happening, Pose } from '@/vulcan/engine/arena';
import { block, type Block, type Kind, type Vec } from '@/vulcan/engine/blocks';
import { nth } from '@/vulcan/engine/lists';
import { anvilHeight, EYE, HAND, lookedAt, standAt } from '@/vulcan/engine/view';
import { MISSILES, QUAKE_RADIUS, type Weapon } from '@/vulcan/engine/weapons';
import type { Bout } from '@/vulcan/bout';
import { Armory, type Arm, type Flight } from '@/vulcan/scene/arms';
import { DEBRIS_COLORS } from '@/vulcan/scene/debris';
import { Effects } from '@/vulcan/scene/effects';
import { Workshop } from '@/vulcan/scene/models';
import { Pool } from '@/vulcan/scene/pool';
import { sand } from '@/vulcan/scene/textures';

interface Sky {
  top: string;
  low: string;
  sun: string;
  sunlight: number;
  fill: number;
  sand: string;
  stone: string;
  mountain: string;
}

const SKIES: Record<Theme, Sky> = {
  light: {
    top: '#4f94cf',
    low: '#f4dfba',
    sun: '#fff0d2',
    sunlight: 2.9,
    fill: 1.1,
    sand: '#fff3dc',
    stone: '#e8d9bd',
    mountain: '#8f8496',
  },
  dark: {
    top: '#0a0d24',
    low: '#522637',
    sun: '#b9c8ff',
    sunlight: 1.75,
    fill: 0.85,
    sand: '#93827f',
    stone: '#75697a',
    mountain: '#1c1528',
  },
};

const ARCADE = { bays: 44, radius: 48, height: 7.5 };
/** For the moon one looks from higher up and further back, so that it hangs below its mark. */
const MOON_EYE = { away: 13, above: 0.25 };
/** What needs no anvil floats high enough to be seen over the page's own controls. */
const LIFT = 0.45;
const FOV = { near: 22, normal: 38, far: 56 };
const ANVIL_SCALE = 0.62;
/** How far something thrown has flown once it no longer shows that the anvil stood lower. */
const RISEN = 8;

const from = ({ x, y, z }: Vector3): Vec => [x, y, z];

/** Goes a share of the way that does not depend on how often it is called. */
const toward = (now: number, then: number, rate: number, seconds: number) =>
  now + (then - now) * (1 - Math.exp(-rate * seconds));

/** Draws the arena and everything in it. The bout decides what is where. */
export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV.normal, 1, 0.1, 600);
  private readonly shop = new Workshop();
  private readonly effects: Effects;
  private readonly bout: Bout;
  private readonly calm: boolean;
  private readonly blocks: Object3D[];
  /** Where each block was last hit, as the block itself sees it. */
  private readonly struck = new Map<number, Vec>();
  private readonly flying = new Map<number, Flight & { start: Vector3; sunk: number }>();
  private readonly sun = new DirectionalLight();
  private readonly fill = new HemisphereLight();
  private readonly sky: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly skyline = {
    top: { value: new Color() },
    low: { value: new Color() },
    stars: { value: 0 },
  };
  private readonly themed: {
    ground: MeshStandardMaterial;
    stone: MeshStandardMaterial;
    mountain: MeshStandardMaterial;
  };
  private readonly environment: Texture;
  private readonly anvil = new Group();
  private readonly column: Object3D;
  private readonly bench: Object3D;
  private readonly armory: Armory;
  private readonly arms = new Map<Weapon, Arm>();
  /** How much of its charge each arm shows, which fades once it is let go. */
  private charge = 0;
  private readonly pool: Pool;
  /** Between the anvil and what the tongs hold, and around what they could. */
  private readonly chain: Mesh;
  private readonly outline: LineSegments;
  /** Colors in what an ember would set on fire. */
  private readonly kindling: Mesh;
  private readonly shown = { yaw: 0, height: 0, ring: 0, x: 0, z: 0, zoom: FOV.normal, moon: 0 };
  /** How much lower the anvil stands than where things are really thrown from. */
  private sunk = 0;
  private zoom = FOV.normal;
  private shake = 0;
  private time = 0;
  private readonly spare = { one: new Vector3(), from: new Quaternion(), to: new Quaternion() };

  constructor(canvas: HTMLCanvasElement, bout: Bout, calm: boolean) {
    this.bout = bout;
    this.calm = calm;
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    const generator = new PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.environment = generator.fromScene(room, 0.04).texture;
    room.dispose();
    generator.dispose();
    this.scene.environment = this.environment;
    this.scene.environmentIntensity = 0.5;

    this.effects = new Effects(calm);
    this.themed = this.surroundings();
    this.sky = this.firmament();
    this.light();

    this.blocks = bout.arena.pieces.map(({ block, id, cracked }) => {
      const made = this.shop.block(block, id);
      if (cracked) this.shop.crack(made, block, id);
      this.scene.add(made);
      return made;
    });

    this.armory = new Armory(this.shop);
    const { model, column } = this.armory.anvil();
    this.bench = model;
    this.column = column;
    this.anvil.scale.setScalar(ANVIL_SCALE);
    this.column.scale.set(ANVIL_SCALE, 1, ANVIL_SCALE);
    this.anvil.add(model);
    const lent = bout.setup.players.flatMap(({ powers }) => powers);
    for (const weapon of new Set<Weapon>(['hammer', ...lent])) {
      const arm = this.armory.arm(weapon);
      arm.model.traverse((each) => {
        // Their glow would otherwise be cut off by whatever is drawn before it.
        if (each instanceof Sprite) each.renderOrder = 2;
      });
      this.arms.set(weapon, arm);
      this.anvil.add(arm.model);
    }
    this.pool = new Pool(QUAKE_RADIUS);
    this.chain = new Mesh(
      this.shop.shape('link', () => new CylinderGeometry(0.035, 0.035, 1, 8).rotateX(Math.PI / 2)),
      this.shop.metal('#e2ab4c'),
    );
    this.kindling = new Mesh(
      this.shop.shape('kindling', () => new BoxGeometry(1, 1, 1)),
      this.shop.material(
        'kindling',
        () =>
          new MeshBasicMaterial({
            color: '#ff3d00',
            transparent: true,
            opacity: 0.45,
            depthWrite: false,
          }),
      ),
    );
    this.outline = new LineSegments(
      this.shop.shape('outline', () => new EdgesGeometry(new BoxGeometry(1, 1, 1))),
      this.shop.material('outline', () => new LineBasicMaterial({ color: '#fff3b0' })),
    );
    this.outline.add(this.kindling);
    this.scene.add(
      this.chain,
      this.outline,
      this.anvil,
      column,
      this.pool.mesh,
      this.effects.group,
    );

    this.rehearse(lent);

    const { yaw, height, ring } = bout.view;
    const [x, , z] = bout.center;
    // The first look sweeps in from the side.
    Object.assign(this.shown, {
      yaw: yaw + (calm ? 0 : 75),
      height: height + (calm ? 0 : 5),
      ring,
      x,
      z,
    });
  }

  dispose(): void {
    this.effects.dispose();
    this.armory.dispose();
    this.pool.dispose();
    this.shop.dispose();
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    for (const material of Object.values(this.themed)) {
      material.map?.dispose();
      material.dispose();
    }
    this.environment.dispose();
    this.sun.dispose();
    this.renderer.dispose();
  }

  /**
   * Draws a small sample of all that can come up later, under the ground. A browser prepares each
   * look when it first draws it, which would otherwise hold up the throw that needs it.
   */
  private rehearse(lent: readonly Weapon[]): void {
    const { shop, effects, bout } = this;
    const samples = new Group();
    const sample = (kind: Kind, change: (made: Object3D, of: Block) => void) => {
      const of = block(kind, [0, 0, 0], [0.7, 0.7, 0.7]);
      const made = shop.block(of, 0);
      change(made, of);
      samples.add(made);
    };
    if (bout.setup.blocks.some(({ kind }) => kind === 'concrete')) {
      sample('concrete', (made, of) => shop.crack(made, of, 0));
    }
    if (lent.includes('ember')) sample('timber', (made, of) => shop.burn(made, of.size));
    if (lent.includes('winter')) sample('timber', (made, of) => shop.freeze(made, of));
    // The effects drop their materials when they end. These stay, and what was prepared with them.
    samples.add(
      new Mesh(
        shop.shape('orb', () => new SphereGeometry(1, 28, 20)),
        shop.material('sample', () => new MeshBasicMaterial({ transparent: true })),
      ),
      new Sprite(
        shop.material(
          'sampleGlow',
          () => new SpriteMaterial({ map: effects.glow, transparent: true }),
        ),
      ),
    );
    samples.traverse((each) => {
      each.frustumCulled = false;
    });
    const [x, , z] = bout.center;
    samples.position.set(x, -2, z);
    effects.pass(
      samples,
      0.3,
      () => undefined,
      () => undefined,
    );
  }

  private surroundings(): Stage['themed'] {
    const map = sand();
    map.repeat.set(14, 14);
    const ground = new MeshStandardMaterial({ map, roughness: 1 });
    const floor = new Mesh(
      this.shop.shape('ground', () => new CircleGeometry(120, 72).rotateX(-Math.PI / 2)),
      ground,
    );
    floor.receiveShadow = true;

    const stone = new MeshStandardMaterial({ roughness: 0.9 });
    const { bays, radius, height } = ARCADE;
    const width = (2 * Math.PI * radius) / bays;
    const arcade = new InstancedMesh(this.shop.arch(width * 1.02, height), stone, bays * 2);
    const dummy = new Object3D();
    for (let tier = 0; tier < 2; tier++) {
      for (let i = 0; i < bays; i++) {
        const angle = (i / bays) * Math.PI * 2;
        dummy.position.set(
          Math.sin(angle) * (radius + tier),
          tier * height,
          Math.cos(angle) * (radius + tier),
        );
        dummy.rotation.y = angle;
        dummy.updateMatrix();
        arcade.setMatrixAt(tier * bays + i, dummy.matrix);
      }
    }
    const rim = new Mesh(
      this.shop.shape('rim', () => new RingGeometry(20, 20.35, 96).rotateX(-Math.PI / 2)),
      stone,
    );
    rim.position.y = 0.02;
    rim.receiveShadow = true;

    // The mountain with the forge under it.
    const mountain = new MeshStandardMaterial({ roughness: 1, flatShading: true });
    const random = seeded(4);
    const cone = this.shop.shape('mountain', () => {
      const shape = new ConeGeometry(150, 95, 40, 7);
      const at = shape.getAttribute('position');
      for (let i = 0; i < at.count; i++) {
        const cut = Math.min(at.getY(i), 33);
        at.setXYZ(i, at.getX(i) * (0.9 + random() * 0.2), cut, at.getZ(i) * (0.9 + random() * 0.2));
      }
      shape.computeVertexNormals();
      return shape;
    });
    const peak = new Mesh(cone, mountain);
    peak.position.set(-90, 30, -250);
    this.scene.add(floor, rim, arcade, peak);
    return { ground, stone, mountain };
  }

  private firmament(): Stage['sky'] {
    const sky = new Mesh(
      new SphereGeometry(420, 32, 20),
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        uniforms: this.skyline,
        vertexShader: `varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec3 vAt; uniform vec3 top; uniform vec3 low; uniform float stars;
          float spot(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
          void main() {
            vec3 way = normalize(vAt);
            float up = clamp(way.y * 1.7 + 0.04, 0.0, 1.0);
            vec3 color = mix(low, top, smoothstep(0.0, 0.62, up));
            float star = step(0.9985, spot(floor(way * 160.0))) * up;
            gl_FragColor = vec4(color + star * stars, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.scene.add(sky);
    return sky;
  }

  private light(): void {
    const { sun } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {
      left: -21,
      right: 21,
      top: 21,
      bottom: -21,
      near: 5,
      far: 90,
    });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun, sun.target, this.fill);
  }

  paint(theme: Theme): void {
    const sky = SKIES[theme];
    const { top, low, stars } = this.skyline;
    top.value.set(sky.top);
    low.value.set(sky.low);
    stars.value = theme === 'dark' ? 0.8 : 0;
    this.sun.color.set(sky.sun);
    this.sun.intensity = sky.sunlight;
    this.fill.color.set(sky.top).lerp(new Color('#fff'), 0.6);
    this.fill.groundColor.set(sky.low);
    this.fill.intensity = sky.fill;
    this.themed.ground.color.set(sky.sand);
    this.themed.stone.color.set(sky.stone);
    this.themed.mountain.color.set(sky.mountain);
    this.scene.fog = new Fog(sky.low, 90, 700);
  }

  resize(width: number, height: number): void {
    const ratio = Math.min(window.devicePixelRatio, 2);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.effects.resize(height * ratio);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** Closer for more than nothing, further for less. */
  zoomBy(amount: number): void {
    this.zoom = Math.min(FOV.far, Math.max(FOV.near, this.zoom - amount));
  }

  /** The line of sight through a point of the picture, from -1 to 1 each way. */
  sight(x: number, y: number): { start: Vec; toward: Vec } {
    const start = this.camera.position;
    const way = this.spare.one.set(x, y, 0.5).unproject(this.camera).sub(start).normalize();
    return { start: [start.x, start.y, start.z], toward: [way.x, way.y, way.z] };
  }

  /** Where a line of sight passes the middle of what is thrown at. */
  abreast({ start, toward: way }: { start: Vec; toward: Vec }): Vec {
    const [x, , z] = this.bout.center;
    const [awayX, awayZ] = [start[0] - x, start[2] - z];
    const closing = way[0] * awayX + way[2] * awayZ;
    const distance = -(awayX ** 2 + awayZ ** 2) / (closing || -1);
    return [
      start[0] + way[0] * distance,
      start[1] + way[1] * distance,
      start[2] + way[2] * distance,
    ];
  }

  /** Where a place is in the picture, as shares of its width and height. */
  locate([x, y, z]: Vec): { x: number; y: number } {
    const at = this.spare.one.set(x, y, z).project(this.camera);
    return { x: (at.x + 1) / 2, y: (1 - at.y) / 2 };
  }

  frame(seconds: number, news: readonly Happening[]): void {
    this.time += seconds;
    for (const each of news) this.show(each);
    this.place();
    this.look(seconds);
    this.dress(seconds);
    this.effects.advance(seconds);
    this.renderer.render(this.scene, this.camera);
  }

  private settle(object: Object3D, now: Pose, was: Pose): void {
    const { from, to } = this.spare;
    const { between } = this.bout;
    object.position.set(
      was.at[0] + (now.at[0] - was.at[0]) * between,
      was.at[1] + (now.at[1] - was.at[1]) * between,
      was.at[2] + (now.at[2] - was.at[2]) * between,
    );
    object.quaternion.copy(from.set(...was.turn).slerp(to.set(...now.turn), between));
  }

  private place(): void {
    const { arena } = this.bout;
    for (const piece of arena.pieces) {
      const object = nth(this.blocks, piece.id);
      object.visible = piece.state === 'whole';
      if (object.visible) this.settle(object, piece, piece.was);
    }
    for (const each of arena.flying) {
      const flight = this.flying.get(each.id) ?? this.launch(each);
      const { model, trail, upright, live, start, sunk } = flight;
      this.settle(model, each, each.was);
      // It leaves from the anvil, and has joined its real path well before it can hit anything.
      const left = Math.max(0, 1 - model.position.distanceTo(start) / RISEN);
      model.position.y -= sunk * left ** 2;
      if (upright) model.quaternion.copy(this.camera.quaternion);
      live?.(this.calm ? 0 : this.time);
      if (this.calm) continue;
      const large = each.weapon === 'moon';
      const [x, y, z] = from(model.position);
      // Around the moon and not behind it, where the light would hide it from whoever threw it.
      const angle = Math.random() * Math.PI * 2;
      const wide = large ? MISSILES.moon.radius * 1.25 : 0;
      this.effects.scatter([x + Math.cos(angle) * wide, y + Math.sin(angle) * wide, z], trail, {
        count: 2,
        speed: large ? 0.5 : 0.8,
        size: large ? 0.35 : 0.5,
        life: large ? 0.8 : 0.35,
        weight: 0,
      });
    }
    for (const [id, { model, trail, weapon }] of this.flying) {
      if (arena.flying.some((each) => each.id === id)) continue;
      const isMoon = weapon === 'moon';
      this.effects.scatter(from(model.position), trail, {
        count: isMoon ? 90 : 18,
        speed: isMoon ? 6 : 2.5,
        size: isMoon ? 0.5 : 0.25,
        life: isMoon ? 1.2 : 0.7,
        weight: -0.05,
      });
      if (isMoon) this.effects.swell(from(model.position), 3, '#c3d0ff', 0.8);
      this.scene.remove(model);
      this.flying.delete(id);
    }
  }

  private launch({ id, weapon, was }: Flying) {
    const flight = {
      ...this.armory.flight(weapon, this.bout.heat),
      start: new Vector3(...was.at),
      sunk: this.sunk,
    };
    this.flying.set(id, flight);
    this.scene.add(flight.model);
    return flight;
  }

  private look(seconds: number): void {
    const { bout, shown, camera } = this;
    const { phase } = bout.snapshot();
    const isOwn = phase === 'aiming' || phase === 'heating' || phase === 'pulling';
    const rate = this.calm ? 1000 : isOwn ? 14 : 2.6;
    const [x, , z] = bout.center;
    const { yaw, height } = bout.view;
    // The short way around.
    const gap = ((((yaw - shown.yaw) % 360) + 540) % 360) - 180;
    shown.yaw = toward(shown.yaw, shown.yaw + gap, rate, seconds);
    shown.height = toward(shown.height, height, rate, seconds);
    shown.x = toward(shown.x, x, rate, seconds);
    shown.z = toward(shown.z, z, rate, seconds);
    shown.zoom = toward(shown.zoom, this.zoom, this.calm ? 1000 : 10, seconds);

    shown.moon = toward(shown.moon, bout.snapshot().weapon === 'moon' ? 1 : 0, rate / 2, seconds);
    const stand = standAt([shown.x, 0, shown.z], shown);
    const angle = (shown.yaw * Math.PI) / 180;
    this.shake = Math.max(0, this.shake - seconds * 1.6);
    const jolt = this.calm ? 0 : this.shake ** 2 * 0.35;
    const steep = Math.atan2(stand[1] - bout.middle, shown.ring) + MOON_EYE.above;
    const back = EYE.back + (Math.cos(steep) * MOON_EYE.away - EYE.back) * shown.moon;
    const up = EYE.up + (Math.sin(steep) * MOON_EYE.away - EYE.up) * shown.moon;
    camera.position.set(
      stand[0] + Math.sin(angle) * back + Math.sin(this.time * 47) * jolt,
      stand[1] + up + Math.sin(this.time * 61) * jolt,
      stand[2] + Math.cos(angle) * back,
    );
    camera.lookAt(shown.x, lookedAt(bout.middle), shown.z);
    // A tall, narrow window needs a wider view to show as much.
    const wide = Math.max(1, 1.15 / camera.aspect);
    const fov = (2 * Math.atan(Math.tan((shown.zoom * Math.PI) / 360) * wide) * 180) / Math.PI;
    if (Math.abs(fov - camera.fov) > 0.001) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();

    const floats = !['hammer', 'moon'].includes(bout.snapshot().weapon);
    // The moon is looked at from further away, and hangs where it is thrown from.
    const rest = stand[1] - HAND;
    this.sunk = (rest - anvilHeight(stand[1], bout.middle, shown.ring)) * (1 - shown.moon);
    this.anvil.position.set(stand[0], rest - this.sunk + (floats ? LIFT : 0), stand[2]);
    this.anvil.rotation.y = angle;
    this.column.position.copy(this.anvil.position).y -= 1.5 * ANVIL_SCALE;
    this.column.scale.y = Math.max(0.01, this.column.position.y);

    this.sun.position.set(shown.x + 16, 34, shown.z + 14);
    this.sun.target.position.set(shown.x, 0, shown.z);
  }

  /** The anvil and what lies on it, the flames and the chain of the tongs. */
  private dress(seconds: number): void {
    const { bout } = this;
    const { phase, weapon, match } = bout.snapshot();
    const isTongs = match.rules.goal === 'tongs';
    const isReady = phase !== 'flying' && phase !== 'over' && !isTongs;
    const isHeating = phase === 'heating';
    this.bench.visible = this.column.visible = weapon === 'hammer';
    this.charge = isHeating ? bout.heat : toward(this.charge, 0, this.calm ? 1000 : 12, seconds);
    for (const [each, { model }] of this.arms) model.visible = isReady && each === weapon;
    const arm = this.arms.get(weapon);
    if (arm && isReady) {
      arm.dress(this.charge, this.calm ? 0 : this.time);
      if (isHeating && !this.calm) {
        const { x, y, z } = this.anvil.position;
        arm.spray(this.effects, [x, y + 0.6, z], bout.heat);
      }
    }
    this.pool.show(
      weapon === 'quake' && (phase === 'aiming' || isHeating) ? bout.aim : null,
      this.charge,
      this.calm ? 0 : seconds,
    );

    const { held } = bout.snapshot();
    const holding = held === null ? undefined : this.blocks[held];
    this.outline.visible = phase === 'aiming' && !!holding;
    this.kindling.visible = weapon === 'ember';
    this.chain.visible = phase === 'pulling' && !!holding;
    if (held !== null && holding) {
      this.outline.position.copy(holding.position);
      this.outline.quaternion.copy(holding.quaternion);
      this.outline.scale.set(...nth(bout.setup.blocks, held).size).multiplyScalar(1.04);
      const start = this.spare.one.copy(this.anvil.position);
      this.chain.position.copy(start).lerp(holding.position, 0.5);
      this.chain.lookAt(holding.position);
      this.chain.scale.z = start.distanceTo(holding.position);
    }

    if (!this.calm) {
      this.shop.flames.forEach((flame, i) => {
        const breath = Math.sin(this.time * 2.1 + i * 1.7) * 0.06;
        flame.scale.y = flame.scale.x * (1 + breath);
      });
    }
  }

  /** The trident comes down and stands in the ground, with water leaping up around it. */
  private plunge(x: number, z: number): void {
    const trident = this.armory.plunging();
    this.effects.pass(
      trident,
      1.6,
      (gone) => {
        const down = Math.min(1, gone / 0.12);
        trident.position.set(x, 3.6 + (1 - down ** 2) * 12, z);
        trident.scale.setScalar(1.8 * Math.min(1, (1 - gone) * 6));
      },
      () => undefined,
    );
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const [dx, dz] = [Math.sin(angle) * 3, Math.cos(angle) * 3];
      this.effects.scatter([x + dx, 0.2, z + dz], '#8fdcff', {
        count: 9,
        speed: 9,
        size: 0.4,
        life: 0.9,
        weight: 0.5,
      });
    }
  }

  /** A hole in the air that draws everything in, until it closes. */
  private open(at: Vec, radius: number): void {
    const { effects, shop } = this;
    const dark = new Mesh(
      shop.shape('orb', () => new SphereGeometry(1, 28, 20)),
      shop.material('orb', () => new MeshBasicMaterial({ color: '#0a0413' })),
    );
    const rings = [0, 1, 2].map((i) => {
      const ring = new Mesh(
        shop.shape('shade', () => new TorusGeometry(1, 0.045, 8, 48)),
        shop.material(
          `shade${i % 2}`,
          () => new MeshBasicMaterial({ color: '#a06bff', transparent: true, opacity: 0.85 }),
        ),
      );
      ring.rotation.set(i * 1.1 + 0.5, i, 0);
      dark.add(ring);
      return ring;
    });
    dark.position.set(...at);
    effects.pass(
      dark,
      1.5,
      (gone) => {
        const open = Math.min(1, gone * 6, (1 - gone) * 8);
        dark.scale.setScalar(0.01 + open * 0.85);
        rings.forEach((ring, i) => {
          ring.scale.setScalar(
            1.25 + i * 0.3 + (this.calm ? 0 : (1 - ((gone * 4 + i / 3) % 1)) * 0.8),
          );
          ring.rotation.z = gone * 9;
        });
        if (gone < 0.85) {
          effects.gather(at, radius, Math.random() < 0.25 ? '#6ff0a8' : '#a06bff', 6, 0.55);
        }
      },
      () => undefined,
    );
    this.shake = Math.min(1, this.shake + 0.35);
  }

  private show(each: Happening): void {
    const { effects, bout } = this;
    switch (each.type) {
      case 'hit':
        this.struck.set(
          each.id,
          from(nth(this.blocks, each.id).worldToLocal(new Vector3(...each.at))),
        );
        if (each.force > 12) {
          effects.scatter(each.at, '#ffd08a', {
            count: Math.min(30, 6 + each.force / 6),
            speed: 7,
          });
          this.shake = Math.min(0.7, this.shake + each.force / 500);
        }
        return;
      case 'broke': {
        const { kind, size } = nth(bout.setup.blocks, each.id);
        const { frozen } = nth(bout.arena.pieces, each.id);
        effects.shatter(each.at, size, frozen ? '#cfeaff' : DEBRIS_COLORS[kind]);
        return;
      }
      case 'crumbled':
      case 'burnt': {
        const block = nth(bout.setup.blocks, each.id);
        const color = each.type === 'burnt' ? '#3a2a22' : DEBRIS_COLORS[block.kind];
        effects.crumble(nth(bout.arena.pieces, each.id), block, color);
        return;
      }
      case 'cracked':
        this.shop.crack(
          nth(this.blocks, each.id),
          nth(bout.setup.blocks, each.id),
          each.id,
          this.struck.get(each.id),
        );
        effects.shatter(
          each.at,
          nth(bout.setup.blocks, each.id).size,
          DEBRIS_COLORS.concrete,
          3,
          8,
        );
        return;
      case 'froze':
        this.shop.freeze(nth(this.blocks, each.id), nth(bout.setup.blocks, each.id));
        return;
      case 'lit':
        this.shop.burn(nth(this.blocks, each.id), nth(bout.setup.blocks, each.id).size);
        effects.scatter(each.at, '#ff8a2a', { count: 14, speed: 2.5, life: 0.8, weight: -0.2 });
        return;
      case 'loosened':
        effects.ripple(each.at, 2.4, '#e08ba0', 0.7);
        effects.scatter(each.at, '#e08ba0', { count: 24, speed: 4 });
        return;
      case 'laurel':
        effects.shatter(each.at, [0.8, 0.8, 0.8], DEBRIS_COLORS.laurel, 4, 18);
        effects.scatter(each.at, '#ffd85a', { count: 24, speed: 4, size: 0.4, weight: 0.1 });
        effects.ripple(each.at, 2.2, '#d9a4ff', 0.7);
        effects.tell(each.at, '+1', '#e6c2ff', true);
        return;
      case 'swallowed':
        effects.shatter(each.at, [0.4, 0.4, 0.4], '#3a2458', 2, 8);
        effects.swell(each.at, 0.9, '#a06bff', 0.3);
        return;
      case 'frost':
        effects.swell(each.at, each.radius, '#bfe6ff', 0.6);
        effects.ripple([each.at[0], 0, each.at[2]], each.radius * 1.4, '#bfe6ff');
        effects.scatter(each.at, '#e2f5ff', {
          count: 110,
          speed: each.radius * 2.6,
          size: 0.4,
          life: 1.4,
          weight: 0.03,
        });
        return;
      case 'abyss':
        this.open(each.at, each.radius);
        return;
      case 'burst':
        effects.swell(each.at, each.radius, '#ff9a3a', 0.5);
        effects.swell(each.at, each.radius * 0.55, '#fff0b8', 0.3);
        effects.scatter(each.at, '#ff7a2a', {
          count: 70,
          speed: each.radius * 3.4,
          size: 0.55,
          life: 0.8,
          weight: 0.15,
        });
        effects.shatter(each.at, [0.8, 0.8, 0.8], '#a8401f', 9);
        effects.ripple([each.at[0], 0, each.at[2]], each.radius * 1.4, '#ffb03a');
        this.shake = Math.min(1, this.shake + 0.6);
        return;
      case 'scored': {
        const { worth } = nth(bout.setup.blocks, each.id);
        effects.scatter(each.at, '#ffd85a', {
          count: 24,
          speed: 5,
          size: 0.4,
          life: 0.8,
          weight: 0.1,
        });
        effects.pay(each.at, worth);
        effects.tell(each.at, `+${worth}`, '#ffd85a');
        return;
      }
      case 'fell': {
        const { kind, worth } = nth(bout.setup.blocks, each.id);
        const [x, , z] = each.at;
        if (kind === 'gorgon') {
          // With gold to clear it costs a throw, and otherwise gold.
          const isThrow = bout.snapshot().match.rules.goal === 'gold';
          effects.tell(each.at, `−${worth}`, '#a5d66b', isThrow);
          effects.hiss(each.at);
          effects.shatter(each.at, nth(bout.setup.blocks, each.id).size, DEBRIS_COLORS.gorgon, 3.5);
        } else if (kind === 'eagle') {
          effects.ripple([x, 0, z], 3.2, '#ffd85a', 1.1);
          effects.scatter(each.at, '#ffd85a', { count: 30, speed: 5, size: 0.35, life: 0.9 });
          this.shake = Math.min(0.8, this.shake + 0.3);
        } else if (kind === 'hearth') {
          effects.swell(each.at, 2.2, '#ff7a2a', 0.8);
          effects.scatter(each.at, '#ff7a2a', {
            count: 50,
            speed: 5,
            size: 0.4,
            life: 1.2,
            weight: -0.05,
          });
        } else
          effects.scatter([x, 0.1, z], '#c9ae7e', {
            count: 6,
            speed: 1.8,
            size: 0.5,
            life: 0.5,
            weight: 0,
          });
        return;
      }
      case 'vanished':
        effects.swell(each.at, 1.3, '#bfe4f5', 0.7);
        effects.scatter(each.at, '#cfeaf5', {
          count: 26,
          speed: 2,
          size: 0.6,
          life: 0.9,
          weight: -0.06,
        });
        return;
      case 'taken':
        effects.scatter(each.at, '#e2ab4c', { count: 24, speed: 3, life: 0.7, weight: 0 });
        effects.tell(each.at, '+1', '#ffd85a');
        return;
      case 'bolt':
        effects.lightning(each.foot);
        effects.swell(each.at, 3, '#fff3b0', 0.4);
        effects.scatter(each.at, '#fff3b0', { count: 50, speed: 9, size: 0.35 });
        this.shake = Math.min(1, this.shake + 0.5);
        return;
      case 'thunder': {
        const [x, , z] = each.at;
        effects.swell(each.at, each.radius, '#ffe46b', 0.5);
        effects.swell(each.at, each.radius * 0.55, '#ffffff', 0.3);
        effects.scatter(each.at, '#fff3b0', { count: 90, speed: 12, size: 0.45, life: 0.8 });
        effects.scatter(each.at, '#7fb4ff', { count: 40, speed: 7, size: 0.4, life: 0.9 });
        effects.shatter(each.at, [0.8, 0.8, 0.8], '#6b5a48', 9);
        effects.ripple([x, 0, z], each.radius * 1.8, '#ffe46b');
        this.shake = 1;
        return;
      }
      case 'quake': {
        const [x, , z] = bout.aim;
        this.plunge(x, z);
        for (const [index, radius] of [4, 7, QUAKE_RADIUS].entries()) {
          effects.ripple([x, 0, z], radius, '#6fb4d6', 1 + index * 0.35);
        }
        this.shake = 1;
      }
    }
  }
}
