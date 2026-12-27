import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  MeshDepthMaterial,
  MeshLambertMaterial,
  Quaternion,
  Vector2,
  Vector3,
  Vector4,
  Euler,
  type ColorRepresentation,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/*
 * Everything on the board is put together from a few plain shapes, joined into one geometry for
 * each thing. Colors, what bends in the wind and what takes a player's color lie in the vertices.
 */

export type Root = readonly [x: number, y: number, z: number, kind: number];
export const TREE = -1;
/** Lies loose in a quarry, and like a tree can be cleared away. */
export const ROCK = -1.25;
/** Part of a temple, which falls in a war. Those with less than this fall later. */
export const RUIN = -2;
const ROOTLESS: Root = [0, 0, 0, 0];

export interface Part {
  at?: readonly [number, number, number];
  turn?: readonly [number, number, number];
  size?: readonly [number, number, number] | number;
  /** How far its top moves in the wind. */
  sway?: number;
  /** What it grows from: a point, and `TREE`, `ROCK`, `RUIN` or the time of year from 1 to 2 that it is a crop. */
  root?: Root;
  /** How much of a player's color it takes, from 0 to 1. */
  tint?: number;
}

const box = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const cone = new ConeGeometry(0.5, 1, 6).translate(0, 0.5, 0);
const tube = new CylinderGeometry(0.5, 0.5, 1, 8).translate(0, 0.5, 0);
/** Round enough for a number to lie on. */
const disc = new CylinderGeometry(0.5, 0.5, 1, 28).translate(0, 0.5, 0);
const ball = new IcosahedronGeometry(0.5, 1);
const rock = new IcosahedronGeometry(0.5, 0);
/** All but the round ones stand on the ground rather than around it. */
export const SHAPES = { box, cone, tube, disc, ball, rock };

/** Stands on the ground over an outline without dents, whose points are given as x and z. */
export function prism(
  outline: readonly (readonly [number, number])[],
  tall: number,
): BufferGeometry {
  const turning = outline.reduce((sum, [x, z], index) => {
    const [nx, nz] = outline[(index + 1) % outline.length] ?? [0, 0];
    return sum + x * nz - nx * z;
  }, 0);
  const around = turning > 0 ? [...outline].reverse() : outline;
  const [first = [0, 0] as const] = around;
  const positions = around.flatMap(([x, z], index) => {
    const [nx, nz] = around[(index + 1) % around.length] ?? first;
    const [low, high] = [
      [x, 0, z],
      [nx, tall, nz],
    ] as const;
    return [
      [...low, nx, 0, nz, ...high],
      [...low, ...high, x, tall, z],
      [first[0], tall, first[1], x, tall, z, ...high],
    ].flat();
  });
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(positions, 3));
  return shape;
}

/** One shape, placed, colored, and ready to be joined with others. */
export function part(
  shape: BufferGeometry,
  color: ColorRepresentation,
  { at = [0, 0, 0], turn = [0, 0, 0], size = 1, sway = 0, tint = 0, root = ROOTLESS }: Part = {},
): BufferGeometry {
  const scale = typeof size === 'number' ? new Vector3(size, size, size) : new Vector3(...size);
  const placed = (shape.index ? shape.toNonIndexed() : shape.clone()).applyMatrix4(
    new Matrix4().compose(
      new Vector3(...at),
      new Quaternion().setFromEuler(new Euler(...turn)),
      scale,
    ),
  );
  placed.deleteAttribute('uv');
  placed.computeVertexNormals();
  const { count } = placed.getAttribute('position');
  const position = placed.getAttribute('position');
  const { r, g, b } = new Color(color);
  const [colors, sways, tints]: [number[], number[], number[]] = [[], [], []];
  for (let i = 0; i < count; i++) {
    colors.push(r, g, b);
    sways.push(sway * Math.max(0, position.getY(i) - at[1]));
    tints.push(tint);
  }
  return withAttributes(placed, colors, sways, tints, root);
}

export function withAttributes(
  geometry: BufferGeometry,
  colors: number[],
  sways: number[],
  tints: number[],
  root: Root = ROOTLESS,
): BufferGeometry {
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('sway', new Float32BufferAttribute(sways, 1));
  geometry.setAttribute('tint', new Float32BufferAttribute(tints, 1));
  geometry.setAttribute(
    'root',
    new Float32BufferAttribute(
      tints.flatMap(() => root),
      4,
    ),
  );
  return geometry;
}

/** Joins parts into one geometry, and lets go of them. */
export function join(parts: readonly BufferGeometry[]): BufferGeometry {
  const joined = mergeGeometries([...parts]);
  for (const each of parts) each.dispose();
  return joined;
}

/** Shared by every material, and changed in one place for each frame. */
export const weather = {
  time: { value: 0 },
  wind: { value: 1 },
  war: { value: 0 },
  /** From 0 to 1, as a war wears the temples down. */
  decay: { value: 0 },
};

/** The one tree that is being felled: where it stands, how far it leans, and how large it is. */
export const felled = {
  tree: { value: new Vector4(1e4, 1e4, 0, 1) },
  toward: { value: new Vector2(1, 0) },
};
/**
 * Matte, colored by its vertices. Where `tint` is set they take a player's color: from the instance,
 * or on land from `own`, and there only as far as the war has begun.
 */
export function matte(kind: 'instance' | 'land'): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true });
  const colored =
    kind === 'land'
      ? 'vColor.rgb = mix(vColor.rgb, own, tint * war);'
      : `#ifdef USE_INSTANCING_COLOR
          vColor.rgb = mix(color, instanceColor, tint);
        #endif`;
  material.onBeforeCompile = (shader) => {
    enliven(shader, kind);
    shader.vertexShader = shader.vertexShader.replace(
      '#include <color_vertex>',
      `#include <color_vertex>\n${colored}`,
    );
  };
  material.customProgramCacheKey = () => `pallas-${kind}`;
  return material;
}

/** Land casts the shadow of how it now stands, and not of how it was made. */
export function landShadow(): MeshDepthMaterial {
  const material = new MeshDepthMaterial();
  material.onBeforeCompile = (shader) => enliven(shader, 'land');
  material.customProgramCacheKey = () => 'pallas-shadow';
  return material;
}

/** Seconds from one harvest to the next. */
const YEAR = 90;

/** Seconds from one breeze over the land to the next, and how long each spot leans in it. */
const BREEZE = { every: 40, time: 5 };

/** What flies in the wind never rests. What grows leans over once in each breeze, and lies still. */
const GUST = {
  instance: 'sin(time * 1.4 + spot.x * 1.3 + spot.z * 0.8) + 0.5 * sin(time * 3.1 + spot.x * 4.0)',
  land: `0.5 - 0.5 * cos(${2 * Math.PI} * min(mod(time - spot.x * 0.4 - spot.z * 0.25, ${BREEZE.every.toFixed(1)}) / ${BREEZE.time.toFixed(1)}, 1.0))`,
};

/** Bends things in the wind. On land, crops also grow and are cut, and a tree may be felled. */
function enliven(shader: WebGLProgramParametersWithUniforms, kind: 'instance' | 'land'): void {
  Object.assign(shader.uniforms, weather, felled);
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      attribute float sway;
      attribute float tint;
      ${kind === 'land' ? 'attribute vec3 own;\nattribute vec4 root;' : ''}
      uniform float time;
      uniform float wind;
      uniform float war;
      uniform float decay;
      uniform vec4 tree;
      uniform vec2 toward;`,
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 spot = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
      #else
        vec3 spot = (modelMatrix * vec4(position, 1.0)).xyz;
      #endif
      float gust = ${GUST[kind]};
      transformed.x += gust * sway * wind * (1.0 + war);
      transformed.z += gust * 0.5 * sway * wind * (1.0 + war);
      ${kind === 'land' ? GROWTH : ''}`,
    );
}
/** Where nothing may move, the crops stand ripe. */
const GROWTH = `
  if (root.w > 0.5 && wind > 0.0) {
    // Nobody harvests in a war.
    float year = mix(fract(time / ${YEAR.toFixed(1)} + root.w), 0.7, step(0.5, war));
    float cut = step(0.86, year);
    float tall = mix(mix(0.12, 1.0, smoothstep(0.0, 0.55, year)), 0.12, cut);
    transformed = root.xyz + (transformed - root.xyz) * vec3(1.0, tall, 1.0);
    #ifdef USE_COLOR
      vec3 young = mix(vec3(0.17, 0.36, 0.06), vColor.rgb, smoothstep(0.3, 0.62, year));
      vColor.rgb = mix(young, vec3(0.5, 0.33, 0.12), cut);
    #endif
  } else if (root.w < -1.5) {
    float fallen = smoothstep(0.0, 0.25, decay + root.w + 2.0) * step(0.01, decay);
    float lean = root.w > -2.01 ? transformed.x * 0.35 : 0.0;
    transformed.y = root.y + (transformed.y - root.y) * mix(1.0, 0.2 - root.w * 0.05, fallen) + lean * fallen;
  } else if (root.w < -0.5) {
    vec2 foot = (modelMatrix * vec4(root.xyz, 1.0)).xz;
    if (distance(foot, tree.xy) < 0.01) {
      vec3 up = (transformed - root.xyz) * tree.w;
      float along = dot(up.xz, toward);
      vec2 aside = up.xz - along * toward;
      up.xz = aside + toward * (along * cos(tree.z) + up.y * sin(tree.z));
      up.y = up.y * cos(tree.z) - along * sin(tree.z);
      transformed = root.xyz + up;
    }
  }`;
