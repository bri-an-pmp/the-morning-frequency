// The morning flower in 3D, drawn with colored text characters (the "dark · code" style).
// The flower is a real 3D model: a stem, up to three rings of petals (one per paragraph, shaped
// and colored by its mood), two leaves and a round center. Every frame it's turned, lit and
// projected onto a grid of characters: brighter spots get denser characters (. : - = + * … @),
// and outlines get slashes that follow the edge (- / | \), like an ASCII video.
// pythonProgram() writes the same model and the same steps as a Python program that prints the
// turning flower in a terminal; keep the two in step when changing the math here.
import { t } from './i18n.js';

export const PIC_W = 432, PIC_H = 576;          // picture size in canvas pixels
export const COLS = 72, ROWS = 60;               // characters across and down in the app
const D2R = Math.PI / 180;
const SCALE = 170;                               // pixels per model unit
const HEAD_X = 216, HEAD_Y = 285;                // where the flower's head sits
const DIST = 4;                                  // camera distance, for perspective
const PITCH = 35 * D2R;                          // looking down at the flower a little
const STEM_H = 1.45, STEM_R = 0.035;
const RING_LEN = [1, 0.72, 0.46];                // outer, middle, inner ring
const NT = 32, NS = 11;                           // samples along and across each petal
const RAMP = '.:-=+*cxoaOB#%@';
const STEM_RGB = [95, 208, 108];
// Night colors worked out from the page's color theme (see setNight): the background is a deep
// shade of it, shadows on the petals lean toward it, and the stem blends a little toward it.
// The petals keep their mood colors.
let night = nightFor('#2766a8');
function nightFor(accentHex) {
  const a = rgbOf(accentHex);
  return {
    bg: a.map(v => Math.round(v * 0.1 + 6)),
    shade: a.map(v => Math.round(v + (255 - v) * 0.15)),
    stem: STEM_RGB.map((v, i) => Math.round(v * 0.75 + a[i] * 0.25)),
  };
}
export function setNight(accentHex) { night = nightFor(accentHex); }
export function nightBg() { return '#' + night.bg.map(v => v.toString(16).padStart(2, '0')).join(''); }

// Petal width along its length (t from 0 at the center to 1 at the tip)
const SHAPES = {
  round: x => Math.pow(Math.max(0, Math.sin(Math.PI * x)), 0.6),
  point: x => Math.pow(Math.max(0, Math.sin(Math.PI * x)), 0.9) * (1 - 0.35 * x),
  ruffle: x => Math.pow(Math.max(0, Math.sin(Math.PI * x)), 0.6) * (1 + 0.12 * Math.sin(22 * x)),
  heart: x => Math.pow(Math.max(0, Math.sin(Math.PI * x * 0.8)), 0.5),
  square: x => (x < 0.15 ? x / 0.15 : 1),
  diamond: x => (x < 0.5 ? 2 * x : 2 * (1 - x)),
  spike: x => Math.pow(Math.max(0, 1 - x), 1.5),
};

// Each mood's petals: how many (n, from energy), length, width, shape, how far they rise (lift)
// and curl (degrees), twist (a pinwheel), alt (every other petal shorter), second (a second,
// shorter layer between them)
const PETALS = {
  joyful:      { n: e => Math.round(8 + e * 5), len: 1.0, wid: 0.30, shape: 'round', lift: 12, curl: 45 },
  celebratory: { n: () => 16, len: 1.05, wid: 0.13, shape: 'point', lift: 5, curl: 15 },
  'alegría':   { n: () => 10, len: 1.0, wid: 0.34, shape: 'ruffle', lift: 15, curl: 50 },
  groovy:      { n: () => 14, len: 1.0, wid: 0.24, shape: 'round', lift: 10, curl: 35, alt: 0.65 },
  hopeful:     { n: e => Math.round(6 + e * 4), len: 1.0, wid: 0.26, shape: 'point', lift: 35, curl: 35 },
  grateful:    { n: () => 9, len: 1.0, wid: 0.28, shape: 'point', lift: 15, curl: 40, second: 0.72 },
  loving:      { n: () => 6, len: 0.95, wid: 0.48, shape: 'heart', lift: 18, curl: 45 },
  ternura:     { n: () => 6, len: 0.8, wid: 0.5, shape: 'round', lift: 30, curl: 70 },
  nostalgic:   { n: () => 7, len: 1.0, wid: 0.3, shape: 'point', lift: 12, curl: 30, second: 0.92 },
  dreamy:      { n: () => 12, len: 1.0, wid: 0.16, shape: 'round', lift: 10, curl: 30, twist: 70 },
  reflective:  { n: () => 10, len: 0.95, wid: 0.26, shape: 'square', lift: 8, curl: 20 },
  analytical:  { n: () => 6, len: 1.0, wid: 0.55, shape: 'diamond', lift: 10, curl: 10 },
  melancholic: { n: () => 5, len: 1.05, wid: 0.22, shape: 'point', lift: -5, curl: -80 },
  tense:       { n: () => 17, len: 1.15, wid: 0.07, shape: 'spike', lift: 0, curl: 8 },
  duende:      { n: () => 10, len: 1.0, wid: 0.24, shape: 'point', lift: 30, curl: -60 },
};
const LEAF = { wid: 0.32, shape: 'point', lift: 30, curl: -25 };
const LEAVES = [[-0.8, 0], [-1.05, Math.PI]];    // [height on the stem, direction]

function rgbOf(hex) { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
// Mood colors lifted toward white so they glow on black
function glow(hex) { return rgbOf(hex).map(v => Math.round(v + (255 - v) * 0.22)); }

// A point on a petal: t along it, s across it (-1 to 1)
function petalPoint(shape, wid, L, lift, curl, phi0, twist, r0, tt, s) {
  const b = lift * D2R, c = curl * D2R;
  let r, h;
  if (Math.abs(c) < 1e-6) { r = L * tt * Math.cos(b); h = L * tt * Math.sin(b); }
  else { r = L * (Math.sin(b + c * tt) - Math.sin(b)) / c; h = L * (Math.cos(b) - Math.cos(b + c * tt)) / c; }
  r = r + r0;
  const w = SHAPES[shape](tt);
  const hw = wid * L * w * s;
  const phi = phi0 + twist * D2R * tt;
  const cp = Math.cos(phi), sp = Math.sin(phi);
  const spoon = 0.12 * wid * L * w * s * s;      // the petal's edges curl up a little, like a spoon
  return [cp * r - sp * hw, h + spoon, sp * r + cp * hw];
}

function normalAt(f, tt, s) {
  const p = f(tt, s);
  const dt = tt < 0.5 ? 1e-3 : -1e-3, ds = s < 0 ? 1e-3 : -1e-3;
  const a = f(tt + dt, s), b = f(tt, s + ds);
  const ax = a[0] - p[0], ay = a[1] - p[1], az = a[2] - p[2];
  const bx = b[0] - p[0], by = b[1] - p[1], bz = b[2] - p[2];
  let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
  const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
  if (len < 1e-12) return [p, [0, 1, 0]];
  nx = nx / len; ny = ny / len; nz = nz / len;
  return [p, [nx, ny, nz]];
}

// A ring's petal length (rounded, so the Python program gets the very same number)
function ringLength(ring, i) {
  const sp = PETALS[ring.mood] || PETALS.joyful;
  return Math.round(RING_LEN[i] * sp.len * (0.92 + 0.15 * ring.valence) * 1e4) / 1e4;
}

// One petal's sample points into the model
function addPetal(pts, sp, L, lift, curl, phi0, twist, r0, base, rgb, group) {
  const f = (tt, s) => {
    const q = petalPoint(sp.shape, sp.wid, L, lift, curl, phi0, twist, r0, tt, s);
    return [q[0] + base[0], q[1] + base[1], q[2] + base[2]];
  };
  for (let i = 0; i < NT; i++) {
    const tt = i / (NT - 1);
    for (let j = 0; j < NS; j++) {
      const s = -1 + 2 * j / (NS - 1);
      if (sp.shape === 'heart' && tt > 1 - 0.25 * Math.pow(1 - Math.abs(s), 1.5)) continue;   // the notch
      const [p, n] = normalAt(f, tt, s);
      pts.push([p[0], p[1], p[2], n[0], n[1], n[2], rgb[0], rgb[1], rgb[2], group, base[0], base[1], base[2]]);
    }
  }
}

// rings: [{ mood, color, energy, valence }] for up to 3 paragraphs; center: the center's color
// Groups: 0 stem, 1–3 rings, 4 leaves, 5 center (each can grow in on its own)
export function buildModel(rings, center) {
  const pts = [];
  for (let i = 0; i < 48; i++) {
    const y = -STEM_H * i / 47;
    for (let j = 0; j < 8; j++) {
      const a = 2 * Math.PI * j / 8;
      pts.push([STEM_R * Math.cos(a), y, STEM_R * Math.sin(a), Math.cos(a), 0, Math.sin(a), ...night.stem, 0, 0, 0, 0]);
    }
  }
  rings.forEach((ring, i) => {
    const sp = PETALS[ring.mood] || PETALS.joyful;
    const n = sp.n(ring.energy);
    const L = ringLength(ring, i);
    const lift = sp.lift + i * 18;
    const off = i * 0.37;
    const rgb = glow(ring.color);
    const layers = [[L, lift, off]];
    if (sp.second) layers.push([L * sp.second, lift + 10, off + Math.PI / n]);
    for (const [Ll, lf, of] of layers) {
      for (let k = 0; k < n; k++) {
        const Lk = sp.alt && k % 2 ? Ll * sp.alt : Ll;
        addPetal(pts, sp, Lk, lf, sp.curl, of + 2 * Math.PI * k / n, sp.twist || 0, 0.06, [0, i * 0.1, 0], rgb, i + 1);   // inner rings sit a little higher
      }
    }
  });
  if (rings.length >= 3) {
    for (const [y, phi] of LEAVES) addPetal(pts, LEAF, 0.6, LEAF.lift, LEAF.curl, phi, 0, 0.02, [0, y, 0], night.stem, 4);
  }
  if (rings.length) {
    const rgb = glow(center);
    for (let i = 0; i < 9; i++) {
      const th = Math.PI * i / 8;
      for (let j = 0; j < 14; j++) {
        const ph = 2 * Math.PI * j / 14;
        const nx = Math.sin(th) * Math.cos(ph), ny = Math.cos(th), nz = Math.sin(th) * Math.sin(ph);
        pts.push([0.11 * nx, 0.05 + 0.11 * ny, 0.11 * nz, nx, ny, nz, ...rgb, 5, 0, 0, 0]);
      }
    }
  }
  return pts;
}

// Turn, light and project the model onto a grid of characters.
// grow: how far each group has grown (0 = not yet, 1 = full size; a little over 1 springs).
export function renderGrid(pts, yaw, grow = [1, 1, 1, 1, 1, 1], cols = COLS, rows = ROWS) {
  const cw = PIC_W / cols, ch = PIC_H / rows;
  const size = cols * rows;
  const zb = new Float64Array(size).fill(-1e9);
  const lum = new Float64Array(size), rr = new Float64Array(size), gg = new Float64Array(size), bb = new Float64Array(size);
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(PITCH), sp = Math.sin(PITCH);
  const lx = -0.45, ly = 0.75, lz = 0.5, ll = Math.sqrt(lx * lx + ly * ly + lz * lz);
  const Lx = lx / ll, Ly = ly / ll, Lz = lz / ll;
  const hx0 = Lx, hy0 = Ly, hz0 = Lz + 1, hl = Math.sqrt(hx0 * hx0 + hy0 * hy0 + hz0 * hz0);
  const Hx = hx0 / hl, Hy = hy0 / hl, Hz = hz0 / hl;
  const [S0, S1, S2] = night.shade;
  for (const q of pts) {
    const g = grow[q[9]];
    if (!(g > 0)) continue;
    let x = q[0], y = q[1], z = q[2];
    if (q[9] === 0) {
      if (y + STEM_H > g * STEM_H + 1e-9) continue;          // the stem grows up from the ground
    } else {
      x = q[10] + (x - q[10]) * g; y = q[11] + (y - q[11]) * g; z = q[12] + (z - q[12]) * g;
    }
    // turn around the stem, then tilt to look down a little
    const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
    const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
    let nx = q[3] * cy + q[5] * sy;
    const nz1 = -q[3] * sy + q[5] * cy;
    let ny = q[4] * cp - nz1 * sp, nz = q[4] * sp + nz1 * cp;
    const f = DIST / (DIST - z2);
    const col = Math.floor((HEAD_X + x1 * f * SCALE) / cw), row = Math.floor((HEAD_Y - y2 * f * SCALE) / ch);
    if (col < 0 || col >= cols || row < 0 || row >= rows) continue;
    const k = row * cols + col;
    if (z2 <= zb[k]) continue;
    let back = false;
    if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; back = true; }   // the underside of a petal
    const diff = Math.max(0, nx * Lx + ny * Ly + nz * Lz);
    const spec = Math.pow(Math.max(0, nx * Hx + ny * Hy + nz * Hz), 16);
    let v = 0.22 + 0.62 * diff + 0.30 * spec;
    if (back) v = v * 0.65;
    v = Math.min(1, v);
    zb[k] = z2; lum[k] = v;
    const m = 0.55 + 0.95 * v;
    const tint = (1 - v) * 0.3;                                    // shadows lean toward the theme color
    rr[k] = Math.min(255, q[6] * m * (1 - tint) + S0 * 0.8 * tint);
    gg[k] = Math.min(255, q[7] * m * (1 - tint) + S1 * 0.8 * tint);
    bb[k] = Math.min(255, q[8] * m * (1 - tint) + S2 * 0.8 * tint);
  }
  // Characters: density for brightness, slashes along the outlines
  const chars = new Array(size).fill(' ');
  const height = k => (zb[k] > -1e8 ? 1 + 0.5 * zb[k] : 0);
  const at = (c, r) => (c < 0 || c >= cols || r < 0 || r >= rows ? 0 : height(r * cols + c));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const k = r * cols + c;
      if (zb[k] <= -1e8) continue;
      let edge = false;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const c2 = c + dc, r2 = r + dr;
        if (c2 < 0 || c2 >= cols || r2 < 0 || r2 >= rows) { edge = true; break; }
        const k2 = r2 * cols + c2;
        if (zb[k2] <= -1e8 || Math.abs(zb[k2] - zb[k]) > 0.45) { edge = true; break; }
      }
      if (edge) {
        const gx = (at(c + 1, r - 1) + 2 * at(c + 1, r) + at(c + 1, r + 1)) - (at(c - 1, r - 1) + 2 * at(c - 1, r) + at(c - 1, r + 1));
        const gy = (at(c - 1, r + 1) + 2 * at(c, r + 1) + at(c + 1, r + 1)) - (at(c - 1, r - 1) + 2 * at(c, r - 1) + at(c + 1, r - 1));
        let a = Math.atan2(gx, -gy) / D2R;                    // the edge runs across the slope
        a = ((a % 180) + 180) % 180;
        chars[k] = a < 22.5 || a >= 157.5 ? '-' : a < 67.5 ? '\\' : a < 112.5 ? '|' : '/';
        rr[k] = Math.min(255, rr[k] * 1.15); gg[k] = Math.min(255, gg[k] * 1.15); bb[k] = Math.min(255, bb[k] * 1.15);
      } else {
        chars[k] = RAMP[Math.min(RAMP.length - 1, Math.floor(lum[k] * RAMP.length))];
      }
    }
  }
  return { cols, rows, chars, rr, gg, bb };
}

// Paint a grid onto a canvas the size of the picture
export function drawGrid(c, grid) {
  const cw = PIC_W / grid.cols, chh = PIC_H / grid.rows;
  c.fillStyle = nightBg(); c.fillRect(0, 0, PIC_W, PIC_H);
  c.font = `${Math.round(chh * 1.02)}px "DM Mono", ui-monospace, Menlo, monospace`;
  c.textBaseline = 'top'; c.textAlign = 'center';
  for (let k = 0; k < grid.chars.length; k++) {
    const chr = grid.chars[k];
    if (chr === ' ') continue;
    c.fillStyle = `rgb(${grid.rr[k] | 0},${grid.gg[k] | 0},${grid.bb[k] | 0})`;
    c.fillText(chr, (k % grid.cols) * cw + cw / 2, Math.floor(k / grid.cols) * chh);
  }
}

// The grid as plain text (for checking that the Python program matches)
export function gridText(grid) {
  let out = '';
  for (let r = 0; r < grid.rows; r++) out += grid.chars.slice(r * grid.cols, (r + 1) * grid.cols).join('').replace(/\s+$/, '') + '\n';
  return out;
}

// A gentle spring for things growing in
export function springOut(x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const c1 = 1.2, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

// When each part grows in, in seconds: stem, ring 1 (with the center), ring 2, ring 3, leaves.
// starts: when each paragraph's ring begins (story video); by default one after another.
export function growthAt(time, ringCount, starts = null) {
  const g = [0, 0, 0, 0, 0, 0];
  g[0] = Math.min(1, time / 0.9);
  let last = 0.9;
  for (let i = 0; i < ringCount; i++) {
    const begin = Math.max(starts ? (starts[i] || 0) : 0.9 + i * 1.6, i === 0 ? 0.9 : 0);
    g[i + 1] = springOut((time - begin) / 1.4);
    last = Math.max(last, begin + 1.4);
  }
  g[5] = g[1];
  g[4] = ringCount >= 3 ? springOut((time - last) / 1.0) : 0;
  return g;
}

// ─── The same flower as a terminal program ────────────────────────────────────
const pyNum = v => (Number.isInteger(v) ? v.toFixed(1) : String(v));
export function pythonProgram(rings, center) {
  const ringLines = rings.map((r, i) => {
    const sp = PETALS[r.mood] || PETALS.joyful;
    const n = sp.n(r.energy);
    return `    (${JSON.stringify(r.mood)}, (${glow(r.color).join(', ')}), ${n}, ${pyNum(ringLength(r, i))}, ` +
      `${pyNum(sp.wid)}, "${sp.shape}", ${pyNum(sp.lift + i * 18)}, ${pyNum(sp.curl)}, ${pyNum(sp.twist || 0)}, ${pyNum(sp.alt || 0)}, ${pyNum(sp.second || 0)}),`;
  });
  return `#!/usr/bin/env python3
# ${t('py3dTitle')}
# ${t('py3dHow')}
import math, os, shutil, sys, time

# ${t('py3dRings')}
RINGS = [
${ringLines.join('\n')}
]
CENTER = (${glow(center).join(', ')})
STEM = (${night.stem.join(', ')})
# ${t('py3dTheme')}
SHADE = (${night.shade.join(', ')})
BG = (${night.bg.join(', ')})

PIC_W, PIC_H = ${PIC_W}.0, ${PIC_H}.0
D2R = math.pi / 180
SCALE, HEAD_X, HEAD_Y, DIST, PITCH = ${SCALE}.0, ${HEAD_X}.0, ${HEAD_Y}.0, ${DIST}.0, 35 * D2R
STEM_H, STEM_R = ${STEM_H}, ${STEM_R}
NT, NS = ${NT}, ${NS}
RAMP = "${RAMP}"

SHAPES = {
    "round": lambda x: max(0.0, math.sin(math.pi * x)) ** 0.6,
    "point": lambda x: max(0.0, math.sin(math.pi * x)) ** 0.9 * (1 - 0.35 * x),
    "ruffle": lambda x: max(0.0, math.sin(math.pi * x)) ** 0.6 * (1 + 0.12 * math.sin(22 * x)),
    "heart": lambda x: max(0.0, math.sin(math.pi * x * 0.8)) ** 0.5,
    "square": lambda x: x / 0.15 if x < 0.15 else 1,
    "diamond": lambda x: 2 * x if x < 0.5 else 2 * (1 - x),
    "spike": lambda x: max(0.0, 1 - x) ** 1.5,
}

def petal_point(shape, wid, L, lift, curl, phi0, twist, r0, tt, s):
    b, c = lift * D2R, curl * D2R
    if abs(c) < 1e-6:
        r, h = L * tt * math.cos(b), L * tt * math.sin(b)
    else:
        r = L * (math.sin(b + c * tt) - math.sin(b)) / c
        h = L * (math.cos(b) - math.cos(b + c * tt)) / c
    r = r + r0
    w = SHAPES[shape](tt)
    hw = wid * L * w * s
    phi = phi0 + twist * D2R * tt
    cp, sp = math.cos(phi), math.sin(phi)
    spoon = 0.12 * wid * L * w * s * s
    return [cp * r - sp * hw, h + spoon, sp * r + cp * hw]

def normal_at(f, tt, s):
    p = f(tt, s)
    dt = 1e-3 if tt < 0.5 else -1e-3
    ds = 1e-3 if s < 0 else -1e-3
    a, b = f(tt + dt, s), f(tt, s + ds)
    ax, ay, az = a[0] - p[0], a[1] - p[1], a[2] - p[2]
    bx, by, bz = b[0] - p[0], b[1] - p[1], b[2] - p[2]
    nx, ny, nz = ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx
    n = math.sqrt(nx * nx + ny * ny + nz * nz)
    if n < 1e-12:
        return p, (0, 1, 0)
    return p, (nx / n, ny / n, nz / n)

def add_petal(pts, shape, wid, L, lift, curl, phi0, twist, r0, base, rgb, group):
    f = lambda tt, s: [q + o for q, o in zip(petal_point(shape, wid, L, lift, curl, phi0, twist, r0, tt, s), base)]
    for i in range(NT):
        tt = i / (NT - 1)
        for j in range(NS):
            s = -1 + 2 * j / (NS - 1)
            if shape == "heart" and tt > 1 - 0.25 * (1 - abs(s)) ** 1.5:
                continue
            p, n = normal_at(f, tt, s)
            pts.append((p[0], p[1], p[2], n[0], n[1], n[2], rgb, group, base))

def build_model():
    pts = []
    for i in range(48):
        y = -STEM_H * i / 47
        for j in range(8):
            a = 2 * math.pi * j / 8
            pts.append((STEM_R * math.cos(a), y, STEM_R * math.sin(a), math.cos(a), 0, math.sin(a), STEM, 0, (0, 0, 0)))
    for i, (mood, rgb, n, L, wid, shape, lift, curl, twist, alt, second) in enumerate(RINGS):
        off = i * 0.37
        layers = [(L, lift, off)]
        if second:
            layers.append((L * second, lift + 10, off + math.pi / n))
        for Ll, lf, of in layers:
            for k in range(n):
                Lk = Ll * alt if alt and k % 2 else Ll
                add_petal(pts, shape, wid, Lk, lf, curl, of + 2 * math.pi * k / n, twist, 0.06, (0, i * 0.1, 0), rgb, i + 1)
    if len(RINGS) >= 3:
        for y, phi in ((-0.8, 0), (-1.05, math.pi)):
            add_petal(pts, "point", 0.32, 0.6, 30, -25, phi, 0, 0.02, (0, y, 0), STEM, 4)
    for i in range(9):
        th = math.pi * i / 8
        for j in range(14):
            ph = 2 * math.pi * j / 14
            nx, ny, nz = math.sin(th) * math.cos(ph), math.cos(th), math.sin(th) * math.sin(ph)
            pts.append((0.11 * nx, 0.05 + 0.11 * ny, 0.11 * nz, nx, ny, nz, CENTER, 5, (0, 0, 0)))
    return pts

def render(pts, yaw, grow, cols, rows):
    cw, ch = PIC_W / cols, PIC_H / rows
    zb = [-1e9] * (cols * rows)
    lum, col_rgb = [0.0] * (cols * rows), [None] * (cols * rows)
    cy, sy, cp, sp = math.cos(yaw), math.sin(yaw), math.cos(PITCH), math.sin(PITCH)
    lx, ly, lz = -0.45, 0.75, 0.5
    ll = math.sqrt(lx * lx + ly * ly + lz * lz)
    Lx, Ly, Lz = lx / ll, ly / ll, lz / ll
    hx0, hy0, hz0 = Lx, Ly, Lz + 1
    hl = math.sqrt(hx0 * hx0 + hy0 * hy0 + hz0 * hz0)
    Hx, Hy, Hz = hx0 / hl, hy0 / hl, hz0 / hl
    for x, y, z, qnx, qny, qnz, rgb, group, base in pts:
        g = grow[group]
        if not g > 0:
            continue
        if group == 0:
            if y + STEM_H > g * STEM_H + 1e-9:
                continue
        else:
            x, y, z = base[0] + (x - base[0]) * g, base[1] + (y - base[1]) * g, base[2] + (z - base[2]) * g
        x1, z1 = x * cy + z * sy, -x * sy + z * cy
        y2, z2 = y * cp - z1 * sp, y * sp + z1 * cp
        nx = qnx * cy + qnz * sy
        nz1 = -qnx * sy + qnz * cy
        ny, nz = qny * cp - nz1 * sp, qny * sp + nz1 * cp
        f = DIST / (DIST - z2)
        col = math.floor((HEAD_X + x1 * f * SCALE) / cw)
        row = math.floor((HEAD_Y - y2 * f * SCALE) / ch)
        if col < 0 or col >= cols or row < 0 or row >= rows:
            continue
        k = row * cols + col
        if z2 <= zb[k]:
            continue
        back = nz < 0
        if back:
            nx, ny, nz = -nx, -ny, -nz
        diff = max(0, nx * Lx + ny * Ly + nz * Lz)
        spec = max(0, nx * Hx + ny * Hy + nz * Hz) ** 16
        v = 0.22 + 0.62 * diff + 0.30 * spec
        if back:
            v = v * 0.65
        v = min(1, v)
        zb[k], lum[k] = z2, v
        m = 0.55 + 0.95 * v
        tint = (1 - v) * 0.3
        col_rgb[k] = [min(255, rgb[i] * m * (1 - tint) + SHADE[i] * 0.8 * tint) for i in range(3)]
    def height(c, r):
        if c < 0 or c >= cols or r < 0 or r >= rows or zb[r * cols + c] <= -1e8:
            return 0
        return 1 + 0.5 * zb[r * cols + c]
    lines = []
    for r in range(rows):
        line = []
        for c in range(cols):
            k = r * cols + c
            if zb[k] <= -1e8:
                line.append(" ")
                continue
            edge = False
            for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                c2, r2 = c + dc, r + dr
                if c2 < 0 or c2 >= cols or r2 < 0 or r2 >= rows:
                    edge = True
                    break
                k2 = r2 * cols + c2
                if zb[k2] <= -1e8 or abs(zb[k2] - zb[k]) > 0.45:
                    edge = True
                    break
            rgb = col_rgb[k]
            if edge:
                gx = (height(c + 1, r - 1) + 2 * height(c + 1, r) + height(c + 1, r + 1)) - (height(c - 1, r - 1) + 2 * height(c - 1, r) + height(c - 1, r + 1))
                gy = (height(c - 1, r + 1) + 2 * height(c, r + 1) + height(c + 1, r + 1)) - (height(c - 1, r - 1) + 2 * height(c, r - 1) + height(c + 1, r - 1))
                a = math.atan2(gx, -gy) / D2R % 180
                chr_ = "-" if a < 22.5 or a >= 157.5 else "\\\\" if a < 67.5 else "|" if a < 112.5 else "/"
                rgb = [min(255, v * 1.15) for v in rgb]
            else:
                chr_ = RAMP[min(len(RAMP) - 1, math.floor(lum[k] * len(RAMP)))]
            line.append(chr_ if PLAIN else "\\x1b[38;2;%d;%d;%dm%s" % (int(rgb[0]), int(rgb[1]), int(rgb[2]), chr_))
        lines.append("".join(line).rstrip() if PLAIN else "".join(line))
    return "\\n".join(lines)

def spring(x):
    if x <= 0:
        return 0
    if x >= 1:
        return 1
    return 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2

def growth(tm):
    g = [min(1, tm / 0.9), 0, 0, 0, 0, 0]
    last = 0.9
    for i in range(len(RINGS)):
        begin = 0.9 + i * 1.6
        g[i + 1] = spring((tm - begin) / 1.4)
        last = max(last, begin + 1.4)
    g[5] = g[1]
    g[4] = spring((tm - last) / 1.0) if len(RINGS) >= 3 else 0
    return g

PLAIN = "--plain" in sys.argv
if __name__ == "__main__":
    pts = build_model()
    if "--once" in sys.argv:
        size = next((a.split("=")[1] for a in sys.argv if a.startswith("--size=")), "${COLS}x${ROWS}")
        cols, rows = (int(v) for v in size.split("x"))
        yaw = float(next((a.split("=")[1] for a in sys.argv if a.startswith("--yaw=")), "0.6"))
        print(render(pts, yaw, [1] * 6, cols, rows) + ("" if PLAIN else "\\x1b[0m"))
        sys.exit()
    # ${t('py3dSize')}
    term = shutil.get_terminal_size((80, 24))
    rows = max(20, min(term.lines - 1, 48))
    cols = min(term.columns, round(PIC_W / (PIC_H / rows / 2)))
    os.system("")                       # ${t('py3dWindows')}
    print("\\x1b[2J\\x1b[?25l", end="")
    start = time.time()
    try:
        while True:
            tm = time.time() - start
            frame = render(pts, 0.6 + tm * 0.35, growth(tm), cols, rows)
            print("\\x1b[H\\x1b[48;2;%d;%d;%dm" % BG + frame + "\\x1b[0m", end="", flush=True)
            time.sleep(1 / 15)
    except KeyboardInterrupt:
        print("\\x1b[0m\\x1b[?25h")
`;
}
