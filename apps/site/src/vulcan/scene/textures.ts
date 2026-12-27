import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';
import { between, seeded, type Random } from '@colosseum/core/random';
import { pick } from '@/vulcan/engine/lists';

type Draw = (context: CanvasRenderingContext2D, size: number, random: Random) => void;

function painted(size: number, draw: Draw, repeats = true): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (context) draw(context, size, seeded(size + draw.length * 7));
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  if (repeats) texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

function speckle(context: CanvasRenderingContext2D, size: number, random: Random, most: number) {
  for (let i = 0; i < size * 5; i++) {
    context.fillStyle = `rgb(${random() < 0.5 ? '0 0 0' : '255 255 255'} / ${random() * most})`;
    context.fillRect(random() * size, random() * size, 2, 2);
  }
}

/** The grain runs along the picture. */
export const timber = () =>
  painted(256, (context, size, random) => {
    context.fillStyle = '#b57f4a';
    context.fillRect(0, 0, size, size);
    for (let i = 0; i < 46; i++) {
      const y = random() * size;
      const sway = between(random, 1, 5);
      context.strokeStyle = random() < 0.7 ? 'rgb(84 48 20 / 26%)' : 'rgb(255 214 160 / 22%)';
      context.lineWidth = between(random, 0.6, 3);
      context.beginPath();
      // Whole waves, so that one end meets the other.
      for (let x = 0; x <= size; x += 8) {
        context.lineTo(x, y + Math.sin((x / size) * Math.PI * 2) * sway);
      }
      context.stroke();
    }
    speckle(context, size, random, 0.05);
  });

export const marble = () =>
  painted(512, (context, size, random) => {
    context.fillStyle = '#ece7dc';
    context.fillRect(0, 0, size, size);
    for (let i = 0; i < 15; i++) {
      let [x, y] = [random() * size, random() * size];
      const heading = between(random, 0.4, 1.1);
      context.strokeStyle = `rgb(${random() < 0.6 ? '120 118 126' : '176 148 112'} / ${between(random, 0.12, 0.38)})`;
      context.lineWidth = between(random, 0.8, 3.2);
      context.beginPath();
      context.moveTo(x, y);
      for (let step = 0; step < 22; step++) {
        x += Math.cos(heading + between(random, -0.7, 0.7)) * 16;
        y += Math.sin(heading + between(random, -0.7, 0.7)) * 16;
        context.lineTo(x, y);
      }
      context.stroke();
    }
    speckle(context, size, random, 0.035);
  });

export const metal = () =>
  painted(256, (context, size, random) => {
    context.fillStyle = '#9a9ca3';
    context.fillRect(0, 0, size, size);
    for (let i = 0; i < 90; i++) {
      const [x, y, r] = [random() * size, random() * size, between(random, 6, 22)];
      const glow = context.createRadialGradient(x, y, 0, x, y, r);
      const shade = random() < 0.5 ? '255 255 255' : '30 32 40';
      glow.addColorStop(0, `rgb(${shade} / 22%)`);
      glow.addColorStop(1, `rgb(${shade} / 0%)`);
      context.fillStyle = glow;
      context.fillRect(x - r, y - r, r * 2, r * 2);
    }
    speckle(context, size, random, 0.06);
  });

export const sand = () =>
  painted(512, (context, size, random) => {
    context.fillStyle = '#d9bd8b';
    context.fillRect(0, 0, size, size);
    for (let i = 0; i < 160; i++) {
      const [x, y, r] = [random() * size, random() * size, between(random, 12, 60)];
      const glow = context.createRadialGradient(x, y, 0, x, y, r);
      const shade = random() < 0.5 ? '255 240 205' : '120 86 48';
      glow.addColorStop(0, `rgb(${shade} / 13%)`);
      glow.addColorStop(1, `rgb(${shade} / 0%)`);
      context.fillStyle = glow;
      context.fillRect(x - r, y - r, r * 2, r * 2);
    }
    speckle(context, size, random, 0.12);
  });

/** Gray and uneven, with stones and air holes in it, and the marks of the boards it was poured in. */
export const concrete = () =>
  painted(512, (context, size, random) => {
    context.fillStyle = '#a5a197';
    context.fillRect(0, 0, size, size);
    // Drawn again past each edge, so that the picture repeats without a seam.
    const around = (x: number, y: number, r: number, draw: (x: number, y: number) => void) => {
      for (const across of [x - size, x, x + size]) {
        for (const down of [y - size, y, y + size]) {
          if (across > -r && across < size + r && down > -r && down < size + r) draw(across, down);
        }
      }
    };
    for (let i = 0; i < 70; i++) {
      const r = between(random, 30, 110);
      const shade = random() < 0.5 ? '226 221 208' : '74 72 70';
      around(random() * size, random() * size, r, (x, y) => {
        const glow = context.createRadialGradient(x, y, 0, x, y, r);
        glow.addColorStop(0, `rgb(${shade} / 13%)`);
        glow.addColorStop(1, `rgb(${shade} / 0%)`);
        context.fillStyle = glow;
        context.fillRect(x - r, y - r, r * 2, r * 2);
      });
    }
    for (let i = 0; i < 230; i++) {
      const r = between(random, 1.5, 6);
      const [flat, lean] = [between(random, 0.55, 1), random() * Math.PI];
      const color = pick(['#8b877f', '#bdb8ab', '#7d7a76', '#a08f7c', '#c9c4b8'], random);
      context.globalAlpha = between(random, 0.25, 0.7);
      around(random() * size, random() * size, r, (x, y) => {
        context.fillStyle = color;
        context.beginPath();
        context.ellipse(x, y, r, r * flat, lean, 0, Math.PI * 2);
        context.fill();
      });
    }
    context.globalAlpha = 1;
    for (let board = 0; board < 4; board++) {
      const y = (board + 0.5) * (size / 4);
      context.fillStyle = 'rgb(48 46 44 / 34%)';
      context.fillRect(0, y, size, 2);
      context.fillStyle = 'rgb(255 252 240 / 24%)';
      context.fillRect(0, y + 2, size, 2);
    }
    for (let i = 0; i < 85; i++) {
      const r = between(random, 0.8, 3.4);
      around(random() * size, random() * size, r + 1, (x, y) => {
        context.fillStyle = 'rgb(255 252 240 / 40%)';
        context.beginPath();
        context.arc(x + 0.7, y + 0.9, r, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = 'rgb(52 49 46 / 80%)';
        context.beginPath();
        context.arc(x, y, r, 0, Math.PI * 2);
        context.fill();
      });
    }
    speckle(context, size, random, 0.09);
  });

/** Charred timber, still glowing where it has split. */
export const char = () =>
  painted(311, (context, size, random) => {
    context.fillStyle = '#3a1a0e';
    context.fillRect(0, 0, size, size);
    context.lineCap = 'round';
    for (let i = 0; i < 90; i++) {
      const [x, y, long] = [random() * size, random() * size, between(random, 12, 60)];
      context.strokeStyle = pick(['#ffb347', '#ff7a1c', '#e2470f', '#1a0b06'], random);
      context.lineWidth = between(random, 2, 6);
      context.beginPath();
      context.moveTo(x - long / 2, y);
      context.lineTo(x + long / 2, y + between(random, -5, 5));
      context.stroke();
    }
  });

/** Seas and craters, with rays around the youngest of them. */
export const moon = () =>
  painted(512, (context, size, random) => {
    context.fillStyle = '#d9dff2';
    context.fillRect(0, 0, size, size);
    const spot = (x: number, y: number, r: number, color: string) => {
      // Drawn on both sides of the seam.
      for (const at of [x - size, x, x + size]) {
        const glow = context.createRadialGradient(at, y, r * 0.2, at, y, r);
        glow.addColorStop(0, color);
        glow.addColorStop(1, 'rgb(217 223 242 / 0%)');
        context.fillStyle = glow;
        context.fillRect(at - r, y - r, r * 2, r * 2);
      }
    };
    for (let i = 0; i < 16; i++) {
      const y = between(random, 0.25, 0.75) * size;
      spot(random() * size, y, between(random, 34, 84), 'rgb(112 124 170 / 60%)');
    }
    for (let i = 0; i < 60; i++) {
      const [x, y, r] = [
        random() * size,
        between(random, 0.12, 0.88) * size,
        3 + random() ** 3 * 20,
      ];
      context.beginPath();
      context.arc(x, y, r, 0, Math.PI * 2);
      context.fillStyle = 'rgb(92 104 150 / 42%)';
      context.fill();
      context.beginPath();
      context.arc(x + r * 0.16, y + r * 0.16, r * 0.82, 0, Math.PI * 2);
      context.fillStyle = 'rgb(240 244 255 / 62%)';
      context.fill();
    }
    speckle(context, size, random, 0.05);
  });

const NUMERALS: Record<number, string> = { 1: 'I', 2: 'II', 3: 'III', 5: 'V', 10: 'X' };

/** Two branches of leaves, open at the top. */
function wreath(context: CanvasRenderingContext2D, middle: number, radius: number, leaf: number) {
  for (let i = 1; i < 12; i++) {
    for (const side of [-1, 1]) {
      const angle = Math.PI / 2 + side * i * 0.235;
      context.save();
      context.translate(middle + Math.cos(angle) * radius, middle + Math.sin(angle) * radius);
      context.rotate(angle + side * 0.9);
      context.beginPath();
      context.ellipse(0, 0, leaf, leaf * 0.37, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
  }
}

/** The outline of a throwing hammer, leaning to the right. */
function hammer(context: CanvasRenderingContext2D, x: number, y: number, size: number): Path2D {
  const shape = new Path2D();
  shape.rect(-0.36 * size, -0.5 * size, 0.72 * size, 0.36 * size);
  shape.rect(-0.07 * size, -0.14 * size, 0.14 * size, 0.64 * size);
  const placed = new Path2D();
  placed.addPath(shape, new DOMMatrix().translate(x, y).rotate(24));
  context.fill(placed);
  return placed;
}

/** What it is worth, in a wreath, on every side of it. */
export const gold = (worth: number) =>
  painted(
    256,
    (context, size) => {
      const middle = size / 2;
      const glow = context.createRadialGradient(middle, middle, 20, middle, middle, size * 0.7);
      glow.addColorStop(0, '#ffe08a');
      glow.addColorStop(1, '#d99a1e');
      context.fillStyle = glow;
      context.fillRect(0, 0, size, size);
      context.strokeStyle = '#7a4a05';
      context.lineWidth = 7;
      context.strokeRect(14, 14, size - 28, size - 28);
      context.fillStyle = '#7a4a05';
      wreath(context, middle, 82, 15);
      context.font = "800 92px 'Cinzel Variable', serif";
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(NUMERALS[worth] ?? String(worth), middle, middle + 6);
    },
    false,
  );

/** A hammer that comes back, in the gold and purple of a triumph. */
export const laurel = () =>
  painted(
    256,
    (context, size) => {
      const middle = size / 2;
      const glow = context.createRadialGradient(middle, middle, 20, middle, middle, size * 0.7);
      glow.addColorStop(0, '#8b46b0');
      glow.addColorStop(1, '#4a1c66');
      context.fillStyle = glow;
      context.fillRect(0, 0, size, size);
      context.strokeStyle = '#f0c052';
      context.lineWidth = 9;
      context.strokeRect(15, 15, size - 30, size - 30);
      context.fillStyle = '#f0c052';
      wreath(context, middle, 84, 19);
      context.fillStyle = '#fff3d6';
      hammer(context, middle, middle + 4, 92);
    },
    false,
  );

/** Her face, with the snakes. */
export const gorgon = () =>
  painted(
    256,
    (context, size) => {
      const middle = size / 2;
      context.fillStyle = '#3f6b58';
      context.fillRect(0, 0, size, size);
      context.strokeStyle = '#142a22';
      context.lineWidth = 8;
      context.strokeRect(12, 12, size - 24, size - 24);
      context.lineCap = 'round';
      context.lineWidth = 13;
      for (let i = 0; i < 9; i++) {
        const angle = Math.PI + (i / 8) * Math.PI;
        const [x, y] = [Math.cos(angle), Math.sin(angle)];
        context.strokeStyle = '#a5d66b';
        context.beginPath();
        context.moveTo(middle + x * 44, middle + 6 + y * 48);
        context.quadraticCurveTo(
          middle + x * 78 - y * 22,
          middle + y * 78 + x * 22,
          middle + x * 94,
          middle + y * 94 + 4,
        );
        context.stroke();
      }
      context.fillStyle = '#d8ecc0';
      context.beginPath();
      context.ellipse(middle, middle + 18, 50, 60, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#b3261e';
      for (const side of [-1, 1]) {
        context.beginPath();
        context.ellipse(middle + side * 21, middle + 6, 14, 8, side * 0.35, 0, Math.PI * 2);
        context.fill();
      }
      context.fillStyle = '#142a22';
      context.fillRect(middle - 26, middle + 42, 52, 11);
      context.fillStyle = '#fff';
      for (const x of [-20, 10]) context.fillRect(middle + x, middle + 42, 10, 16);
    },
    false,
  );

export const spark = () =>
  painted(
    64,
    (context, size) => {
      const middle = size / 2;
      const glow = context.createRadialGradient(middle, middle, 0, middle, middle, middle);
      glow.addColorStop(0, 'rgb(255 255 255 / 100%)');
      glow.addColorStop(0.35, 'rgb(255 255 255 / 55%)');
      glow.addColorStop(1, 'rgb(255 255 255 / 0%)');
      context.fillStyle = glow;
      context.fillRect(0, 0, size, size);
    },
    false,
  );

/** What was gained or lost, as it rises from where it was. A hammer after it says it was a throw. */
export const gain = (text: string, color: string, isThrow: boolean) =>
  painted(
    128,
    (context, size) => {
      context.font = `800 ${isThrow ? 54 : 64}px 'Cinzel Variable', serif`;
      const x = size * (isThrow ? 0.32 : 0.5);
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.lineWidth = 12;
      context.lineJoin = 'round';
      context.strokeStyle = '#17130c';
      context.strokeText(text, x, size / 2);
      context.fillStyle = color;
      if (isThrow) {
        context.stroke(hammer(context, size * 0.76, size / 2, 46));
        hammer(context, size * 0.76, size / 2, 46);
      }
      context.fillText(text, x, size / 2);
    },
    false,
  );
