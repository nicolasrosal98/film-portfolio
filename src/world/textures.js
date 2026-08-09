import * as THREE from 'three';

/**
 * Canvas-generated textures. Nothing here touches the network, so the template
 * renders on first run with no assets committed. Swap in real images by giving
 * a config item an `image` path — see loadImageTexture() below.
 */

const MONO = "ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";
const SANS = "'Helvetica Neue', Helvetica, Arial, sans-serif";

let maxAnisotropy = 4;
let accent = '#ff5b2e';

export function setAnisotropy(value) {
  maxAnisotropy = value;
}

/** Keeps canvas artwork on the same accent as the CSS and the 3D outlines. */
export function setAccent(value) {
  accent = value;
}

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function toTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic PRNG so a given hue always produces the same placeholder. */
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/**
 * Draws text with manual letter-spacing. ctx.letterSpacing exists in recent
 * browsers but isn't universal, so we place glyphs ourselves.
 */
function tracked(ctx, text, x, y, spacing, align = 'left') {
  const chars = [...text];
  let total = 0;
  for (const c of chars) total += ctx.measureText(c).width + spacing;
  total -= spacing;

  let cursor = x;
  if (align === 'center') cursor = x - total / 2;
  else if (align === 'right') cursor = x - total;

  for (const c of chars) {
    ctx.fillText(c, cursor, y);
    cursor += ctx.measureText(c).width + spacing;
  }
  return total;
}

/** Film-grain speckle laid over whatever is already on the canvas. */
function grain(ctx, w, h, amount = 0.08, seed = 7) {
  const rand = rng(seed * 977);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 255 * amount;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

function vignette(ctx, w, h, strength = 0.75) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.15, w / 2, h / 2, Math.max(w, h) * 0.72);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

/**
 * An abstract "frame grab": graded sky gradient, a light source, layered
 * silhouettes and grain. Reads as a still at a glance, costs nothing to ship.
 */
function paintFrame(ctx, w, h, hue, seed) {
  const rand = rng(seed);

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, `hsl(${hue}, 45%, ${6 + rand() * 6}%)`);
  sky.addColorStop(0.55, `hsl(${hue + 10}, 60%, ${26 + rand() * 10}%)`);
  sky.addColorStop(1, `hsl(${hue - 14}, 35%, ${8 + rand() * 5}%)`);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Key light blooming just above the horizon.
  const lx = w * (0.2 + rand() * 0.6);
  const ly = h * (0.42 + rand() * 0.18);
  const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, w * (0.28 + rand() * 0.25));
  glow.addColorStop(0, `hsla(${hue + 24}, 95%, 78%, 0.85)`);
  glow.addColorStop(0.35, `hsla(${hue + 12}, 85%, 58%, 0.28)`);
  glow.addColorStop(1, 'hsla(0,0%,0%,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Silhouette bands — receding hills / rooftops / bodies.
  const layers = 3 + Math.floor(rand() * 2);
  for (let l = 0; l < layers; l++) {
    const t = l / layers;
    const baseY = h * (0.58 + t * 0.3);
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, baseY);
    let x = 0;
    while (x < w) {
      const step = w * (0.06 + rand() * 0.16);
      const y = baseY - h * rand() * (0.12 - t * 0.06) * (l === 0 ? 1.6 : 1);
      ctx.lineTo(Math.min(x + step, w), y);
      x += step;
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = `hsla(${hue - 8}, ${28 - l * 6}%, ${7 - l}%, ${0.92 - t * 0.25})`;
    ctx.fill();
  }

  // Anamorphic-ish horizontal streak through the light source.
  ctx.globalCompositeOperation = 'screen';
  const streak = ctx.createLinearGradient(0, ly, w, ly);
  streak.addColorStop(0, 'hsla(200,90%,60%,0)');
  streak.addColorStop(0.5, `hsla(${hue + 40}, 90%, 62%, 0.22)`);
  streak.addColorStop(1, 'hsla(200,90%,60%,0)');
  ctx.fillStyle = streak;
  ctx.fillRect(0, ly - h * 0.012, w, h * 0.024);
  ctx.globalCompositeOperation = 'source-over';

  vignette(ctx, w, h, 0.68);
  grain(ctx, w, h, 0.07, seed);
}

/** Landscape still with a title strip beneath — used for the FILMS wall. */
export function filmPlateTexture(item, index) {
  const W = 1024;
  const H = 768;
  const frameH = 576; // 16:9 image area
  const { canvas, ctx } = makeCanvas(W, H);

  ctx.fillStyle = '#07090d';
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, frameH);
  ctx.clip();
  paintFrame(ctx, W, frameH, item.hue ?? 30, (index + 1) * 1337);
  ctx.restore();

  // Info plate.
  ctx.fillStyle = '#0a0d13';
  ctx.fillRect(0, frameH, W, H - frameH);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(48, frameH + 1, W - 96, 1);

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#f2f4f8';
  ctx.font = `600 54px ${SANS}`;
  tracked(ctx, item.title.toUpperCase(), 48, frameH + 82, 3);

  ctx.fillStyle = accent;
  ctx.font = `500 24px ${MONO}`;
  tracked(ctx, item.role.toUpperCase(), 48, frameH + 126, 2);

  ctx.fillStyle = 'rgba(230,236,245,0.5)';
  ctx.font = `400 22px ${MONO}`;
  tracked(ctx, item.meta.toUpperCase(), 48, frameH + 166, 1.5);

  ctx.fillStyle = '#f2f4f8';
  ctx.font = `500 40px ${MONO}`;
  tracked(ctx, item.year, W - 48, frameH + 86, 2, 'right');

  // Frame index, top-left, like a slate.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = `500 22px ${MONO}`;
  tracked(ctx, `A${String(index + 1).padStart(3, '0')}`, 32, 44, 2);

  return toTexture(canvas);
}

/** Index-card look for EDUCATION. */
export function educationCardTexture(item, index) {
  const W = 900;
  const H = 560;
  const { canvas, ctx } = makeCanvas(W, H);

  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#1c2431');
  g.addColorStop(1, '#0e131b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Hairline border + accent corner.
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, W - 48, H - 48);
  ctx.fillStyle = `hsl(${item.hue ?? 200}, 80%, 60%)`;
  ctx.fillRect(24, 24, 120, 4);

  ctx.fillStyle = 'rgba(230,236,245,0.62)';
  ctx.font = `500 22px ${MONO}`;
  tracked(ctx, item.years.toUpperCase(), 56, 104, 3);

  ctx.fillStyle = '#f4f6fa';
  ctx.font = `600 52px ${SANS}`;
  const words = item.title.toUpperCase().split(' ');
  let line = '';
  let y = 200;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > W - 130 && line) {
      tracked(ctx, line, 56, y, 2);
      line = w;
      y += 62;
    } else {
      line = test;
    }
  }
  tracked(ctx, line, 56, y, 2);

  ctx.fillStyle = `hsl(${item.hue ?? 200}, 80%, 72%)`;
  ctx.font = `500 28px ${MONO}`;
  tracked(ctx, item.place.toUpperCase(), 56, y + 76, 2);

  ctx.fillStyle = 'rgba(230,236,245,0.68)';
  ctx.font = `400 24px ${SANS}`;
  ctx.fillText(item.meta, 56, y + 128);

  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.font = `500 20px ${MONO}`;
  tracked(ctx, String(index + 1).padStart(2, '0'), W - 56, H - 56, 2, 'right');

  grain(ctx, W, H, 0.04, index * 31 + 5);
  return toTexture(canvas);
}

/** Square-ish photo with a caption bar — used for the contact sheet. */
export function photoTexture(item, index) {
  const W = 640;
  const H = 640;
  const pad = 26;
  const { canvas, ctx } = makeCanvas(W, H);

  ctx.fillStyle = '#0b0e14';
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.beginPath();
  ctx.rect(pad, pad, W - pad * 2, H - pad * 2 - 54);
  ctx.clip();
  paintFrame(ctx, W, H, item.hue ?? 210, (index + 3) * 7919);
  ctx.restore();

  ctx.fillStyle = 'rgba(240,244,250,0.72)';
  ctx.font = `500 20px ${MONO}`;
  tracked(ctx, item.caption.toUpperCase(), pad, H - 22, 2);

  ctx.fillStyle = accent;
  ctx.font = `500 20px ${MONO}`;
  tracked(ctx, String(index + 1).padStart(2, '0') + 'A', W - pad, H - 22, 2, 'right');

  return toTexture(canvas);
}

/** Big centred title card — the slate you land on. */
export function titleTexture({ heading, sub, note }) {
  const W = 2048;
  const H = 1024;
  const { canvas, ctx } = makeCanvas(W, H);

  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#e9eff7';
  ctx.font = `700 200px ${SANS}`;
  tracked(ctx, heading.toUpperCase(), W / 2, H / 2 + 20, 18, 'center');

  ctx.fillStyle = accent;
  ctx.font = `500 54px ${MONO}`;
  tracked(ctx, sub.toUpperCase(), W / 2, H / 2 + 130, 14, 'center');

  if (note) {
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.font = `400 40px ${MONO}`;
    tracked(ctx, note.toUpperCase(), W / 2, H / 2 + 216, 10, 'center');
  }

  // Rule lines flanking the title.
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W * 0.18, H / 2 - 150);
  ctx.lineTo(W * 0.82, H / 2 - 150);
  ctx.stroke();

  return toTexture(canvas);
}

/** End card: email + links, laid out like closing credits. */
export function contactTexture({ heading, sub, note }) {
  const W = 2048;
  const H = 1024;
  const { canvas, ctx } = makeCanvas(W, H);
  ctx.clearRect(0, 0, W, H);

  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.font = `500 44px ${MONO}`;
  tracked(ctx, heading.toUpperCase(), W / 2, 300, 16, 'center');

  ctx.fillStyle = '#e9eff7';
  ctx.font = `600 116px ${SANS}`;
  tracked(ctx, sub, W / 2, 440, 6, 'center');

  if (note) {
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = `400 38px ${MONO}`;
    tracked(ctx, note.toUpperCase(), W / 2, 528, 8, 'center');
  }

  return toTexture(canvas);
}

/** Faint floor grid that dissolves into the fog. */
export function floorTexture() {
  const S = 1024;
  const { canvas, ctx } = makeCanvas(S, S);
  ctx.fillStyle = '#080b11';
  ctx.fillRect(0, 0, S, S);

  ctx.strokeStyle = 'rgba(150,180,220,0.14)';
  ctx.lineWidth = 2;
  const step = S / 8;
  for (let i = 0; i <= 8; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, S);
    ctx.moveTo(0, i * step);
    ctx.lineTo(S, i * step);
    ctx.stroke();
  }
  grain(ctx, S, S, 0.05, 99);

  const tex = toTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(60, 60);
  return tex;
}

/** Loads a real image when a config item provides one. */
export function loadImageTexture(url, manager) {
  const loader = new THREE.TextureLoader(manager);
  const tex = loader.load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}
