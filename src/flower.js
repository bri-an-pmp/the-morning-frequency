// The morning flower: a lo-fi, turtle-drawn flower that grows under the writing.
// Paragraph 1 plants the stem and draws the outer ring of petals, paragraph 2 the middle ring,
// paragraph 3 the inner ring and the leaves. Each ring's shape and color come from that
// paragraph's mood. The drawing works like Python's turtle module (forward, right, left,
// circle), so each mood's recipe reads like turtle code. The joyful one is the original:
//   for _ in range(12): pen.circle(50); pen.right(30)
// The canvas is small on purpose and shown scaled up with crisp pixels, for the lo-fi look.
// Two styles: "paper" (cream card, film grain) and "code" (dark terminal with scanlines, plus
// the real Python turtle program for the flower, which the writer can copy and run).
import { moodProfile } from './moods.js';
import { t, moodName, LOCALE } from './i18n.js';

const W = 180, H = 240;            // canvas pixels
const CX = 90, CY = 92;            // the flower's center
const PAPER = '#f4ecdf';
const STEM = '#4e8a3a';
const CODE_BG = '#0c110e', CODE_GRID = '#152019', CODE_STEM = '#5fd06c';
const GOAL = 3;
const RING_RADIUS = [58, 39, 21];  // outer, middle, inner ring (pixels, before the valence nudge)
const PY_SCALE = 2.5;              // canvas pixels → Python turtle steps, so the program draws a big flower

// ─── Style (paper or code), remembered between visits ─────────────────────────
const STYLE_KEY = 'tmf_flower_style';
let style = 'paper';
try { if (localStorage.getItem(STYLE_KEY) === 'code') style = 'code'; } catch (e) { /* default */ }
export function flowerStyle() { return style; }

function hexMix(a, b, amt) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = s => Math.round(((pa >> s) & 255) * (1 - amt) + ((pb >> s) & 255) * amt);
  return '#' + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0');
}
// On the dark terminal, colors glow: lighter, and the stem turns phosphor green
function tint(color) {
  if (style !== 'code') return color;
  return color === STEM ? CODE_STEM : hexMix(color, '#ffffff', 0.3);
}

// ─── A tiny turtle ────────────────────────────────────────────────────────────
// Works in turtle coordinates (y up, heading 0 = east, left = counter-clockwise) and records
// line segments; nothing is drawn until the strokes are placed on the canvas.
class Turtle {
  constructor() { this.x = 0; this.y = 0; this.h = 0; this.strokes = []; }
  left(a) { this.h += a; }
  right(a) { this.h -= a; }
  setheading(a) { this.h = a; }
  forward(d) {
    const r = this.h * Math.PI / 180;
    const nx = this.x + d * Math.cos(r), ny = this.y + d * Math.sin(r);
    this.strokes.push([this.x, this.y, nx, ny]);
    this.x = nx; this.y = ny;
  }
  back(d) { this.forward(-d); }
  // Same steps as Python's turtle.circle: the center is `radius` to the turtle's left
  // (to the right when radius is negative)
  circle(radius, extent = 360) {
    const steps = Math.max(8, Math.ceil(Math.abs(extent) / 8));
    let w = extent / steps, w2 = w / 2;
    let l = 2 * radius * Math.sin(w2 * Math.PI / 180);
    if (radius < 0) { l = -l; w = -w; w2 = -w2; }
    this.left(w2);
    for (let i = 0; i < steps; i++) { this.forward(l); this.left(w); }
    this.left(-w2);
  }
}

// A pointed petal (two arcs meeting at the tip), `len` long, wider as `open` grows
function petal(tt, len, open) {
  const r = len / (2 * Math.sin(open * Math.PI / 360));
  tt.circle(r, open); tt.left(180 - open);
  tt.circle(r, open); tt.left(180 - open);
}
function petals(tt, n, len, open) { for (let i = 0; i < n; i++) { petal(tt, len, open); tt.right(360 / n); } }
function rosette(tt, n, r) { for (let i = 0; i < n; i++) { tt.circle(r); tt.right(360 / n); } }
function polygons(tt, n, sides, len) {
  for (let i = 0; i < n; i++) {
    for (let s = 0; s < sides; s++) { tt.forward(len); tt.right(360 / sides); }
    tt.right(360 / n);
  }
}

// ─── One recipe per mood (e = energy 0–1: livelier moods get more petals) ─────
// Each has a drawing version (draw) and the same steps written as Python (py). In py, k scales
// every length and h is the ring's starting heading.
const num = v => String(Math.round(v * 10) / 10);
const pyLoop = (n, body) => [`for _ in range(${n}):`, ...body.map(l => '    ' + l)];
const pyRosette = (n, r) => pyLoop(n, [`pen.circle(${num(r)})`, `pen.right(${num(360 / n)})`]);
const pyPetals = (n, len, open) => pyLoop(n, [`petal(pen, ${num(len)}, ${open})`, `pen.right(${num(360 / n)})`]);
const pyPolygons = (n, sides, len) => pyLoop(n, [...pyLoop(sides, [`pen.forward(${num(len)})`, `pen.right(${num(360 / sides)})`]), `pen.right(${num(360 / n)})`]);

const RECIPES = {
  joyful: {                                                                      // your original: 12 circles, 30° apart
    draw: (tt, e) => rosette(tt, Math.round(8 + e * 5), 50),
    py: (k, e) => pyRosette(Math.round(8 + e * 5), 50 * k),
  },
  celebratory: {
    draw: tt => { rosette(tt, 16, 50); for (let i = 0; i < 24; i++) { tt.forward(110); tt.back(110); tt.right(15); } },
    py: k => [...pyRosette(16, 50 * k), ...pyLoop(24, [`pen.forward(${num(110 * k)})`, `pen.back(${num(110 * k)})`, 'pen.right(15)'])],
  },
  'alegría': {                                                                   // flamenco ruffles
    draw: tt => { rosette(tt, 10, 50); rosette(tt, 10, 25); },
    py: k => [...pyRosette(10, 50 * k), ...pyRosette(10, 25 * k)],
  },
  groovy: {
    draw: tt => { for (let i = 0; i < 14; i++) { tt.circle(i % 2 ? 50 : 30); tt.right(360 / 14); } },
    py: k => ['for i in range(14):', `    pen.circle(${num(50 * k)} if i % 2 else ${num(30 * k)})`, `    pen.right(${num(360 / 14)})`],
  },
  hopeful: {
    draw: (tt, e) => petals(tt, Math.round(6 + e * 4), 100, 50),
    py: (k, e) => pyPetals(Math.round(6 + e * 4), 100 * k, 50),
  },
  grateful: {
    draw: tt => { petals(tt, 9, 100, 60); tt.right(20); petals(tt, 9, 70, 60); },
    py: k => [...pyPetals(9, 100 * k, 60), 'pen.right(20)', ...pyPetals(9, 70 * k, 60)],
  },
  loving: {                                                                      // a ring of hearts
    draw: tt => {
      for (let i = 0; i < 6; i++) {
        tt.setheading(i * 60 - 90); tt.left(140); tt.forward(113);
        tt.circle(-57.3, 200); tt.left(120); tt.circle(-57.3, 200); tt.forward(112);
      }
    },
    py: (k, e, h) => ['for i in range(6):', `    pen.setheading(${num(h - 90)} + i * 60)`, '    pen.left(140)', `    pen.forward(${num(113 * k)})`,
      `    pen.circle(${num(-57.3 * k)}, 200)`, '    pen.left(120)', `    pen.circle(${num(-57.3 * k)}, 200)`, `    pen.forward(${num(112 * k)})`],
  },
  ternura: {                                                                     // soft, round petals
    draw: tt => petals(tt, 6, 80, 100),
    py: k => pyPetals(6, 80 * k, 100),
  },
  nostalgic: {                                                                   // a faded double image
    draw: tt => { petals(tt, 7, 100, 60); tt.right(6); petals(tt, 7, 92, 60); },
    py: k => [...pyPetals(7, 100 * k, 60), 'pen.right(6)', ...pyPetals(7, 92 * k, 60)],
  },
  dreamy: {                                                                      // a drifting spiral
    draw: tt => { for (let i = 0; i < 12; i++) { tt.circle(12 + i * 4); tt.right(30); } },
    py: k => ['for i in range(12):', `    pen.circle(${num(12 * k)} + i * ${num(4 * k)})`, '    pen.right(30)'],
  },
  reflective: { draw: tt => polygons(tt, 10, 4, 70), py: k => pyPolygons(10, 4, 70 * k) },
  analytical: { draw: tt => polygons(tt, 12, 6, 45), py: k => pyPolygons(12, 6, 45 * k) },
  melancholic: {                                                                 // petals hanging down
    draw: tt => { tt.setheading(170); for (let i = 0; i < 5; i++) { petal(tt, 100, 40); tt.left(40); } },
    py: (k, e, h) => [`pen.setheading(${num(h + 170)})`, ...pyLoop(5, [`petal(pen, ${num(100 * k)}, 40)`, 'pen.left(40)'])],
  },
  tense: {                                                                       // a spiky star
    draw: tt => { for (let i = 0; i < 17; i++) { tt.forward(100); tt.right(180 - 180 / 17); } },
    py: k => pyLoop(17, [`pen.forward(${num(100 * k)})`, `pen.right(${num(180 - 180 / 17)})`]),
  },
  duende: {                                                                      // six five-pointed stars
    draw: tt => { for (let i = 0; i < 6; i++) { for (let j = 0; j < 5; j++) { tt.forward(100); tt.right(144); } tt.right(60); } },
    py: k => pyLoop(6, [...pyLoop(5, [`pen.forward(${num(100 * k)})`, 'pen.right(144)']), 'pen.right(60)']),
  },
};
// Shapes that should stay where the turtle started instead of being centered
const KEEP_ORIGIN = new Set(['melancholic']);

// ─── Building the picture ─────────────────────────────────────────────────────
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x ^= x + Math.imul(x ^ (x >>> 7), 61 | x); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
const clamp01 = v => (Number.isFinite(+v) ? Math.min(1, Math.max(0, +v)) : 0.5);

// A ring of petals for one paragraph, as pixel segments around the flower's center (y up).
// Also returns where the turtle starts (x, y, heading) and how much the recipe was scaled,
// so the Python version draws exactly the same ring.
function buildRing(mood, energy, valence, index) {
  const recipe = RECIPES[mood] || RECIPES.joyful;
  const tt = new Turtle();
  recipe.draw(tt, energy);
  let segs = tt.strokes, mx = 0, my = 0;
  if (!KEEP_ORIGIN.has(mood)) {
    const xs = segs.flatMap(s => [s[0], s[2]]), ys = segs.flatMap(s => [s[1], s[3]]);
    mx = (Math.min(...xs) + Math.max(...xs)) / 2; my = (Math.min(...ys) + Math.max(...ys)) / 2;
    segs = segs.map(([a, b, c, d]) => [a - mx, b - my, c - mx, d - my]);
  }
  const far = Math.max(...segs.flatMap(([a, b, c, d]) => [Math.hypot(a, b), Math.hypot(c, d)])) || 1;
  const scale = RING_RADIUS[index] * (0.9 + 0.15 * valence) / far;
  // Each ring is turned a little so the petals interleave (hanging petals stay pointing down)
  const deg = KEEP_ORIGIN.has(mood) ? (index - 1) * 6 : index * 13 + seeded(hash(mood + index))() * 10;
  const turn = deg * Math.PI / 180;
  const cos = Math.cos(turn), sin = Math.sin(turn);
  const place = (x, y) => [(x * cos - y * sin) * scale, (x * sin + y * cos) * scale];
  return {
    segs: segs.map(([a, b, c, d]) => [...place(a, b), ...place(c, d)]),
    start: place(-mx, -my), heading: deg, scale, recipe,
  };
}

function stemStrokes() {
  const tt = new Turtle();
  tt.setheading(-90); tt.forward(90);   // your original: pen.right(90); pen.forward(150), scaled to fit
  return tt.strokes;
}
const LEAVES = [[-62, 150, 26], [-74, 30, 22]];   // [height on the stem, heading, length]
function leafStrokes() {
  const tt = new Turtle();
  LEAVES.forEach(([y, h, len]) => { tt.x = 0; tt.y = y; tt.setheading(h); petal(tt, len, 70); });
  return tt.strokes;
}

function mixHex(colors) {
  const rgb = colors.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
  return '#' + [0, 1, 2].map(k => Math.round(rgb.reduce((s, c) => s + c[k], 0) / rgb.length).toString(16).padStart(2, '0')).join('');
}

// Everything the flower needs for these paragraphs, in drawing order. `sig` says whether a
// layer is unchanged since last time, so only new or edited parts are drawn again.
function layersFor(tracks) {
  const rings = tracks.slice(0, GOAL).filter(Boolean).map((tr, i) => {
    const p = moodProfile(tr.profile ? tr.profile.label : tr.moodData?.mood);
    const r = { mood: p.label, color: p.color, energy: clamp01(tr.moodData?.energy ?? p.energy), valence: clamp01(tr.moodData?.valence ?? p.valence) };
    return { ...r, ...buildRing(r.mood, r.energy, r.valence, i) };
  });
  if (!rings.length) return { layers: [], rings };
  const layers = [{ sig: 'stem', color: STEM, width: 3, ms: 900, segs: stemStrokes() }];
  rings.forEach((r, i) => layers.push({
    sig: `ring${i}:${r.mood}:${r.energy.toFixed(2)}:${r.valence.toFixed(2)}`,
    // finer lines for the small inner ring
    color: r.color, width: i === 2 ? 0.75 : 1, ms: 2600, segs: r.segs,
  }));
  if (rings.length >= GOAL) layers.push({ sig: 'leaves', color: STEM, width: 1.5, ms: 1200, segs: leafStrokes() });
  const center = mixHex(rings.map(r => r.color));
  layers.push({ sig: 'center:' + center, dot: center, ms: 0, segs: [] });
  return { layers, rings, center };
}

// ─── The same flower as a Python program ──────────────────────────────────────
// Runs with plain Python 3 (turtle comes with it) and draws the flower on screen.
export function pythonFor(tracks) {
  const { rings, center } = layersFor(tracks || []);
  if (!rings.length) return '';
  const Z = PY_SCALE;
  const at = (x, y, h) => `move(${num(x * Z)}, ${num(y * Z)}, ${num(h)})`;
  const lines = [
    'import math', 'import turtle', '',
    'pen = turtle.Turtle()', 'pen.speed(0)',
    `turtle.bgcolor("${style === 'code' ? CODE_BG : PAPER}")`, '',
    'def petal(pen, length, opening):',
    `    # ${t('pyPetal')}`,
    '    radius = length / (2 * math.sin(math.radians(opening / 2)))',
    '    for _ in range(2):', '        pen.circle(radius, opening)', '        pen.left(180 - opening)', '',
    'def move(x, y, heading):',
    `    # ${t('pyMove')}`,
    '    pen.penup()', '    pen.goto(x, y)', '    pen.setheading(heading)', '    pen.pendown()', '',
    `# ${t('pyStem')}`,
    `pen.color("${tint(STEM)}")`, 'pen.pensize(5)', at(0, 0, -90), `pen.forward(${num(90 * Z)})`, 'pen.pensize(1)',
  ];
  rings.forEach((r, i) => {
    lines.push('', `# ${t('pyPara', { n: i + 1, mood: moodName(r.mood) })}`, `pen.color("${tint(r.color)}")`,
      at(r.start[0], r.start[1], r.heading), ...r.recipe.py(r.scale * Z, r.energy, r.heading));
  });
  if (rings.length >= GOAL) {
    lines.push('', `# ${t('pyLeaves')}`, `pen.color("${tint(STEM)}")`, 'pen.pensize(2)');
    LEAVES.forEach(([y, h, len]) => lines.push(at(0, y, h), `petal(pen, ${num(len * Z)}, 70)`));
  }
  lines.push('', `# ${t('pyCenter')}`, at(0, 0, 0), `pen.dot(20, "${tint(center)}")`, 'pen.hideturtle()', 'turtle.done()');
  return lines.join('\n');
}

// ─── Drawing ──────────────────────────────────────────────────────────────────
const px = (x, y) => [CX + x, CY - y];
// A slight hand-drawn wobble. It depends only on the point, so joined segments stay joined.
function wobble(x, y) {
  const h = hash(`${Math.round(x * 50)},${Math.round(y * 50)}`);
  return [x + ((h & 255) / 255 - 0.5) * 0.7, y + (((h >> 8) & 255) / 255 - 0.5) * 0.7];
}

function drawSeg(c, layer, s) {
  const [x1, y1] = wobble(...px(s[0], s[1])), [x2, y2] = wobble(...px(s[2], s[3]));
  c.strokeStyle = tint(layer.color); c.lineWidth = layer.width;
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
}
function drawDot(c, color) {
  c.fillStyle = tint(color); c.strokeStyle = style === 'code' ? '#d8e6dc' : '#3a2f26'; c.lineWidth = 1;
  c.beginPath(); c.arc(CX, CY, 4, 0, Math.PI * 2); c.fill(); c.stroke();
}
// The turtle itself: a small arrow pointing the way it's drawing
function drawTurtle(c, pen) {
  const [x, y] = px(pen.x, pen.y), a = -pen.a;
  c.fillStyle = style === 'code' ? '#e8fbe9' : '#2b2b2b';
  c.beginPath();
  c.moveTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4);
  c.lineTo(x + Math.cos(a + 2.5) * 3, y + Math.sin(a + 2.5) * 3);
  c.lineTo(x + Math.cos(a - 2.5) * 3, y + Math.sin(a - 2.5) * 3);
  c.fill();
}

function makeCanvas() { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }

// The background: paper with a pixel sun, or a terminal grid with an outlined sun; then the
// ground and a few blades of grass (always the same)
function drawPaper(c) {
  const code = style === 'code';
  c.fillStyle = code ? CODE_BG : PAPER; c.fillRect(0, 0, W, H);
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (code) {
    c.strokeStyle = CODE_GRID; c.lineWidth = 1;
    for (let x = 6; x < W; x += 12) { c.beginPath(); c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, H); c.stroke(); }
    for (let y = 8; y < H; y += 12) { c.beginPath(); c.moveTo(0, y + 0.5); c.lineTo(W, y + 0.5); c.stroke(); }
  }
  const sun = new Turtle(); sun.x = 68; sun.y = 60; sun.circle(10);
  if (!code) { c.fillStyle = '#f6d58a'; c.beginPath(); c.arc(...px(68, 70), 10, 0, Math.PI * 2); c.fill(); }
  sun.strokes.forEach(s => drawSeg(c, { color: code ? '#c99a3a' : '#e0a43a', width: 1 }, s));
  drawSeg(c, { color: code ? '#2f5a3c' : '#a8946f', width: 1 }, [-88, -108, 88, -108]);
  const rand = seeded(7);
  for (let i = 0; i < 22; i++) {
    const x = -84 + rand() * 168, hgt = 2 + rand() * 5, lean = (rand() - 0.5) * 3;
    drawSeg(c, { color: STEM, width: 1 }, [x, -108, x + lean, -108 + hgt]);
  }
}
// On top of everything: film grain on paper, scanlines on the terminal
function makeOverlay() {
  const g = makeCanvas(), c = g.getContext('2d'), img = c.createImageData(W, H), rand = seeded(42);
  const code = style === 'code';
  for (let i = 0; i < img.data.length; i += 4) {
    const row = Math.floor(i / 4 / W);
    if (code) {
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 0;
      img.data[i + 3] = (row % 2 ? 46 : 0) + Math.round(rand() * 14);
    } else {
      const v = rand() < 0.5 ? 0 : 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = Math.round(rand() * 22);
    }
  }
  c.putImageData(img, 0, 0);
  return g;
}

// ─── The panel ────────────────────────────────────────────────────────────────
let els = null, view = null, ink = null, inkCtx = null, overlay = null;
let drawn = [];          // layers already on (or queued for) the ink canvas
let queue = [];          // [{ layer, next segment, ms }] still to animate
let frame = null, layerStart = 0, cursor = null, lastTracks = [];
const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initFlower() {
  els = {
    panel: document.getElementById('flower-panel'),
    canvas: document.getElementById('flower-canvas'),
    caption: document.getElementById('flower-caption'),
    code: document.getElementById('flower-code'),
    codeText: document.getElementById('flower-code-text'),
    copy: document.getElementById('flower-copy'),
    styleBtns: [...document.querySelectorAll('.flower-style-btn')],
  };
  if (!els.panel) return;
  els.canvas.width = W; els.canvas.height = H;
  view = els.canvas.getContext('2d');
  ink = makeCanvas(); inkCtx = ink.getContext('2d');
  els.styleBtns.forEach(b => b.addEventListener('click', () => setFlowerStyle(b.dataset.style)));
  if (els.copy) els.copy.addEventListener('click', copyPython);
  applyStyle();
}

// Switch between paper and code; the flower is redrawn at once in the new style
export function setFlowerStyle(next) {
  style = next === 'code' ? 'code' : 'paper';
  try { localStorage.setItem(STYLE_KEY, style); } catch (e) { /* not essential */ }
  applyStyle();
  if (drawn.length) { drawn = []; updateFlower(lastTracks, { instant: true }); }
}
function applyStyle() {
  overlay = makeOverlay();
  els.panel.classList.toggle('code', style === 'code');
  els.styleBtns.forEach(b => b.setAttribute('aria-pressed', b.dataset.style === style ? 'true' : 'false'));
  if (els.code) els.code.hidden = style !== 'code';
  finishQueue();
  clearInk();
  drawn.forEach(drawLayerNow);
  compose();
}

async function copyPython() {
  const label = els.copy.dataset.label || (els.copy.dataset.label = els.copy.textContent);
  try {
    await navigator.clipboard.writeText(pythonFor(lastTracks));
    els.copy.textContent = t('codeCopied');
  } catch (e) {
    els.copy.textContent = t('codeCopyFailed');
  }
  setTimeout(() => { els.copy.textContent = label; }, 2500);
}

// The Python, lightly colored: comments, numbers, quoted colors and keywords
function showPython(code) {
  if (!els.codeText) return;
  els.codeText.textContent = '';
  const token = /(#.*$)|("[^"]*")|\b(for|in|range|def|import|if|else)\b|(-?\b\d+(?:\.\d+)?\b)/gm;
  let last = 0, m;
  while ((m = token.exec(code))) {
    if (m.index > last) els.codeText.append(code.slice(last, m.index));
    const span = document.createElement('span');
    span.className = m[1] ? 'py-c' : m[2] ? 'py-s' : m[3] ? 'py-k' : 'py-n';
    span.textContent = m[0];
    els.codeText.append(span);
    last = m.index + m[0].length;
  }
  els.codeText.append(code.slice(last));
}

function clearInk() {
  inkCtx.clearRect(0, 0, W, H);
  drawPaper(inkCtx);
}
function drawLayerNow(layer) {
  if (layer.dot) drawDot(inkCtx, layer.dot); else layer.segs.forEach(s => drawSeg(inkCtx, layer, s));
}

function compose() {
  view.drawImage(ink, 0, 0);
  if (cursor) drawTurtle(view, cursor);
  view.drawImage(overlay, 0, 0);
}

function finishQueue() {
  if (frame) cancelAnimationFrame(frame);
  frame = null;
  queue.forEach(q => { for (let i = q.next; i < q.layer.segs.length; i++) drawSeg(inkCtx, q.layer, q.layer.segs[i]); if (q.layer.dot) drawDot(inkCtx, q.layer.dot); });
  queue = []; cursor = null;
}

function tick(now) {
  const q = queue[0];
  if (!q) { cursor = null; frame = null; compose(); return; }
  if (!layerStart) layerStart = now;
  if (q.layer.dot) { drawDot(inkCtx, q.layer.dot); queue.shift(); layerStart = 0; }
  else {
    const want = q.ms ? Math.min(q.layer.segs.length, Math.ceil((now - layerStart) / q.ms * q.layer.segs.length)) : q.layer.segs.length;
    for (; q.next < want; q.next++) drawSeg(inkCtx, q.layer, q.layer.segs[q.next]);
    const last = q.layer.segs[Math.max(0, q.next - 1)];
    if (last) cursor = { x: last[2], y: last[3], a: Math.atan2(last[3] - last[1], last[2] - last[0]) };
    if (q.next >= q.layer.segs.length) { queue.shift(); layerStart = 0; }
  }
  compose();
  frame = requestAnimationFrame(tick);
}

// Show the flower for these paragraphs. New or changed parts are drawn stroke by stroke,
// like the turtle drawing them; `instant` (opening a saved entry) draws it all at once.
export function updateFlower(tracks, { instant = false } = {}) {
  if (!els || !els.panel) return;
  lastTracks = tracks || [];
  const { layers, rings } = layersFor(lastTracks);
  if (!layers.length) { resetFlower(); return; }
  finishQueue();
  // Keep what's already drawn up to the first layer that differs; redraw from there
  let k = 0;
  while (k < drawn.length && k < layers.length && drawn[k].sig === layers[k].sig) k++;
  if (k < drawn.length) { clearInk(); layers.slice(0, k).forEach(drawLayerNow); }
  const before = new Set(drawn.map(l => l.sig));
  const rest = layers.slice(k);
  if (instant || reduceMotion()) rest.forEach(drawLayerNow);
  else {
    // Parts that were already there before come back quickly; new ones take their time
    queue = rest.map(layer => ({ layer, next: 0, ms: before.has(layer.sig) ? layer.ms / 4 : layer.ms }));
    layerStart = 0;
    frame = requestAnimationFrame(tick);
  }
  drawn = layers;
  compose();
  showPython(pythonFor(lastTracks));

  const names = rings.map(r => moodName(r.mood));
  let list = names.join(', ');
  try { list = new Intl.ListFormat(LOCALE, { style: 'long', type: 'conjunction' }).format(names); } catch (e) { /* plain commas */ }
  els.canvas.setAttribute('aria-label', t('flowerAria', { moods: list }));
  els.caption.textContent = names.join(' · ') + ' — ' + (rings.length >= GOAL ? t('flowerBloom') : t('flowerGrowing', { n: rings.length }));
  els.panel.classList.add('show');
}

export function resetFlower() {
  if (!els || !els.panel) return;
  finishQueue();
  drawn = []; lastTracks = [];
  clearInk();
  compose();
  if (els.codeText) els.codeText.textContent = '';
  els.panel.classList.remove('show');
}

// ─── For the story video ──────────────────────────────────────────────────────
// Returns frame(t): the flower as it stands t seconds into the video, on its own small canvas
// (background and overlay included, in the chosen style), to be drawn scaled up. The stem comes
// first, each ring of petals is drawn while its paragraph's music starts (starts[i] seconds in),
// then the leaves and center. frame(Infinity) is the finished flower.
export function makeFlowerFrames(tracks, starts) {
  const { layers } = layersFor(tracks || []);
  const off = makeCanvas(), c = off.getContext('2d');
  const film = makeOverlay();
  let ring = 0, end = 0;
  const timed = layers.map(layer => {
    let begin;
    const dur = layer.ms / 1000;
    if (layer.sig === 'stem') begin = 0;
    else if (layer.sig.startsWith('ring')) { begin = Math.max(starts[ring] || 0, ring === 0 ? 0.9 : 0); ring++; }
    else begin = end;                                   // leaves and center follow the last ring
    end = Math.max(end, begin + dur);
    return { layer, begin, dur };
  });
  return function frame(time) {
    c.clearRect(0, 0, W, H);
    drawPaper(c);
    let pen = null;
    for (const { layer, begin, dur } of timed) {
      if (time < begin) continue;
      if (layer.dot) { drawDot(c, layer.dot); continue; }
      const share = dur ? Math.min(1, (time - begin) / dur) : 1;
      const n = Math.ceil(share * layer.segs.length);
      for (let i = 0; i < n; i++) drawSeg(c, layer, layer.segs[i]);
      if (share < 1 && n) { const s = layer.segs[n - 1]; pen = { x: s[2], y: s[3], a: Math.atan2(s[3] - s[1], s[2] - s[0]) }; }
    }
    if (pen) drawTurtle(c, pen);
    c.drawImage(film, 0, 0);
    return off;
  };
}
