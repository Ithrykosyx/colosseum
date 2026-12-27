import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';
import { between, seeded, type Random } from '@colosseum/core/random';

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

const NUMERALS: Record<number, string> = { 1: 'I', 2: 'II', 3: 'III', 5: 'V' };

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
      for (let i = 1; i < 12; i++) {
        for (const side of [-1, 1]) {
          const angle = Math.PI / 2 + side * i * 0.235;
          context.save();
          context.translate(middle + Math.cos(angle) * 82, middle + Math.sin(angle) * 82);
          context.rotate(angle + side * 0.9);
          context.beginPath();
          context.ellipse(0, 0, 15, 5.5, 0, 0, Math.PI * 2);
          context.fill();
          context.restore();
        }
      }
      context.font = "800 92px 'Cinzel Variable', serif";
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(NUMERALS[worth] ?? String(worth), middle, middle + 6);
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

/** What was gained, as it rises from where it was. */
export const gain = (text: string, color: string) =>
  painted(
    128,
    (context, size) => {
      context.font = "800 64px 'Cinzel Variable', serif";
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.lineWidth = 12;
      context.lineJoin = 'round';
      context.strokeStyle = '#17130c';
      context.strokeText(text, size / 2, size / 2);
      context.fillStyle = color;
      context.fillText(text, size / 2, size / 2);
    },
    false,
  );
