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
  Vector3,
  WebGLRenderer,
  type Texture,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { seeded } from '@colosseum/core/random';
import type { Theme } from '@colosseum/core/preferenceOptions';
import type { Flying, Happening, Pose } from '@/vulcan/engine/arena';
import type { Vec } from '@/vulcan/engine/blocks';
import { nth } from '@/vulcan/engine/lists';
import { standAt } from '@/vulcan/engine/view';
import { MISSILES, type Weapon } from '@/vulcan/engine/weapons';
import type { Bout } from '@/vulcan/bout';
import { Effects } from '@/vulcan/scene/effects';
import { HEAT_STOPS } from '@/vulcan/scene/heat';
import { Workshop } from '@/vulcan/scene/models';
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
/** How far behind the anvil and above it one looks from. */
const EYE = { back: 6.5, up: 2.6 };
const FOV = { near: 22, normal: 38, far: 56 };
const ANVIL_SCALE = 0.62;

const SHARD_COLORS: Partial<Record<string, string>> = {
  timber: '#b98550',
  marble: '#e6e0d3',
  gold: '#ffcf5a',
};

const heatStops = HEAT_STOPS.map(([at, color]) => ({ at, color: new Color(color) }));

function heatColor(heat: number, into: Color): Color {
  const next = heatStops.findIndex(({ at }) => at >= heat);
  if (next <= 0) return into.copy(nth(heatStops, 0).color);
  const [low, high] = [nth(heatStops, next - 1), nth(heatStops, next)];
  return into.lerpColors(low.color, high.color, (heat - low.at) / (high.at - low.at));
}

const COLD = new Color('#8d9099');

/** Iron gives off light of its own, and shows less of what falls on it, the hotter it is. */
function glow(head: MeshStandardMaterial, heat: number): void {
  heatColor(heat, head.emissive);
  head.emissiveIntensity = heat ? 0.35 + heat * 0.75 : 0;
  head.color.copy(COLD).multiplyScalar(1 - Math.min(1, heat * 1.6) * 0.9);
}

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
  private readonly flying = new Map<number, Object3D>();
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
  private readonly hammer: ReturnType<Workshop['hammer']>;
  private readonly tokens = new Map<Weapon, Object3D>();
  /** Between the anvil and what the tongs hold, and around what they could. */
  private readonly chain: Mesh;
  private readonly outline: LineSegments;
  private readonly shown = { yaw: 0, height: 0, x: 0, z: 0, zoom: FOV.normal };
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

    this.blocks = bout.arena.pieces.map(({ block, id }) => {
      const made = this.shop.block(block, id);
      this.scene.add(made);
      return made;
    });

    const { model, column } = this.shop.anvil();
    this.column = column;
    this.hammer = this.shop.hammer();
    this.anvil.scale.setScalar(ANVIL_SCALE);
    this.column.scale.set(ANVIL_SCALE, 1, ANVIL_SCALE);
    this.anvil.add(model, this.hammer.model);
    for (const power of ['bolt', 'moon', 'quake', 'arrows'] as const) {
      const token = this.shop.token(power);
      token.position.y = power === 'moon' ? 0.62 : 0.15;
      this.tokens.set(power, token);
      this.anvil.add(token);
    }
    this.tokens.set('hammer', this.hammer.model);
    this.chain = new Mesh(
      this.shop.shape('link', () => new CylinderGeometry(0.035, 0.035, 1, 8).rotateX(Math.PI / 2)),
      this.shop.metal('#e2ab4c'),
    );
    this.outline = new LineSegments(
      this.shop.shape('outline', () => new EdgesGeometry(new BoxGeometry(1, 1, 1))),
      this.shop.material('outline', () => new LineBasicMaterial({ color: '#fff3b0' })),
    );
    this.scene.add(this.chain, this.outline, this.anvil, column, this.effects.group);

    const { yaw, height } = bout.view;
    const [x, , z] = bout.center;
    // The first look sweeps in from the side.
    Object.assign(this.shown, {
      yaw: yaw + (calm ? 0 : 75),
      height: height + (calm ? 0 : 5),
      x,
      z,
    });
  }

  dispose(): void {
    this.effects.dispose();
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
      const object = this.flying.get(each.id) ?? this.launch(each);
      this.settle(object, each, each.was);
      if (this.calm) continue;
      const { x, y, z } = object.position;
      const color = {
        hammer: '#ff8a2a',
        moon: '#a9bcff',
        arrows: '#ffe27a',
        bolt: '#fff',
        quake: '#fff',
      }[each.weapon];
      this.effects.scatter([x, y, z], color, {
        count: 2,
        speed: 0.8,
        size: 0.5,
        life: 0.35,
        weight: 0,
      });
    }
    for (const [id, object] of this.flying) {
      if (arena.flying.some((each) => each.id === id)) continue;
      const { x, y, z } = object.position;
      this.effects.scatter([x, y, z], '#ffb03a', {
        count: 18,
        speed: 2.5,
        life: 0.7,
        weight: -0.1,
      });
      this.scene.remove(object);
      this.flying.delete(id);
    }
  }

  private launch({ id, weapon }: Flying): Object3D {
    let object: Object3D;
    if (weapon === 'moon') object = this.shop.moon(MISSILES.moon.radius);
    else if (weapon === 'arrows') object = this.shop.arrow();
    else {
      const { model, head } = this.shop.hammer();
      glow(head, this.bout.heat);
      object = model;
    }
    this.flying.set(id, object);
    this.scene.add(object);
    return object;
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

    const stand = standAt([shown.x, 0, shown.z], shown);
    const angle = (shown.yaw * Math.PI) / 180;
    this.shake = Math.max(0, this.shake - seconds * 1.6);
    const jolt = this.calm ? 0 : this.shake ** 2 * 0.35;
    camera.position.set(
      stand[0] + Math.sin(angle) * EYE.back + Math.sin(this.time * 47) * jolt,
      stand[1] + EYE.up + Math.sin(this.time * 61) * jolt,
      stand[2] + Math.cos(angle) * EYE.back,
    );
    camera.lookAt(shown.x, bout.middle - 0.6, shown.z);
    // A tall, narrow window needs a wider view to show as much.
    const wide = Math.max(1, 1.15 / camera.aspect);
    const fov = (2 * Math.atan(Math.tan((shown.zoom * Math.PI) / 360) * wide) * 180) / Math.PI;
    if (Math.abs(fov - camera.fov) > 0.001) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();

    this.anvil.position.set(...stand).add(this.spare.one.set(0, -0.6, 0));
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
    for (const [each, token] of this.tokens) token.visible = isReady && each === weapon;

    const { model, head } = this.hammer;
    const heat = phase === 'heating' ? bout.heat : 0;
    glow(head, heat);
    const raised = phase === 'heating' ? 1 : 0;
    const rate = this.calm ? 1000 : 9;
    model.position.y = toward(model.position.y, 0.42 + raised * 0.55, rate, seconds);
    model.rotation.x = toward(model.rotation.x, raised ? -0.5 : -Math.PI / 2 + 0.18, rate, seconds);
    model.rotation.y = 0;
    if (phase === 'heating' && !this.calm && Math.random() < heat * 0.8) {
      const { x, y, z } = this.anvil.position;
      this.effects.scatter([x, y + 1, z], '#ffb03a', {
        count: 1,
        speed: 2.4,
        size: 0.12,
        life: 0.6,
        weight: -0.1,
      });
    }

    const { held } = bout.snapshot();
    const holding = held === null ? undefined : this.blocks[held];
    this.outline.visible = phase === 'aiming' && !!holding;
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

  private show(each: Happening): void {
    const { effects, bout } = this;
    switch (each.type) {
      case 'hit':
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
        effects.shatter(each.at, size, SHARD_COLORS[kind] ?? '#999');
        return;
      }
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
        const { worth, size } = nth(bout.setup.blocks, each.id);
        effects.scatter(each.at, '#ffd85a', {
          count: 34,
          speed: 5,
          size: 0.4,
          life: 0.9,
          weight: 0.1,
        });
        effects.shatter(each.at, size, '#ffcf5a', 3);
        effects.tell(each.at, `+${worth}`, '#ffd85a');
        return;
      }
      case 'fell': {
        const { kind, worth } = nth(bout.setup.blocks, each.id);
        const [x, , z] = each.at;
        if (kind === 'gorgon') {
          effects.tell(each.at, `−${worth}`, '#a5d66b');
          effects.scatter(each.at, '#a5d66b', { count: 24, speed: 4, life: 0.9 });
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
        effects.lightning(each.at);
        effects.swell(each.at, 3, '#fff3b0', 0.4);
        effects.scatter(each.at, '#fff3b0', { count: 50, speed: 9, size: 0.35 });
        this.shake = Math.min(1, this.shake + 0.5);
        return;
      case 'quake': {
        const [x, , z] = bout.center;
        for (const [index, radius] of [6, 11, 17].entries()) {
          effects.ripple([x, 0, z], radius, '#6fb4d6', 1 + index * 0.35);
        }
        this.shake = 1;
      }
    }
  }
}
