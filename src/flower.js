// The morning flower: a lo-fi, turtle-drawn flower that grows under the writing.
// Paragraph 1 plants the stem and draws the outer ring of petals, paragraph 2 the middle ring,
// paragraph 3 the inner ring and the leaves. Each ring's shape and color come from that
// paragraph's mood. The drawing works like Python's turtle module (forward, right, left,
// circle), so each mood's recipe reads like turtle code. The joyful one is the original:
//   for _ in range(12): pen.circle(50); pen.right(30)
// The canvas is small on purpose and shown scaled up with crisp pixels, for the lo-fi look.
import { moodProfile } from './moods.js';
import { t, moodName, LOCALE } from './i18n.js';

const W = 180, H = 240;            // canvas pixels
const CX = 90, CY = 92;            // the flower's center
const PAPER = '#f4ecdf';
const STEM = '#4e8a3a';
const GOAL = 3;
const RING_RADIUS = [58, 39, 21];  // outer, middle, inner ring (pixels, before the valence nudge)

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
const RECIPES = {
  joyful:      (tt, e) => rosette(tt, Math.round(8 + e * 5), 50),                 // your original: 12 circles, 30° apart
  celebratory: tt => { rosette(tt, 16, 50); for (let i = 0; i < 24; i++) { tt.forward(110); tt.back(110); tt.right(15); } },
  'alegría':   tt => { rosette(tt, 10, 50); rosette(tt, 10, 25); },               // flamenco ruffles
  groovy:      tt => { for (let i = 0; i < 14; i++) { tt.circle(i % 2 ? 50 : 30); tt.right(360 / 14); } },
  hopeful:     (tt, e) => petals(tt, Math.round(6 + e * 4), 100, 50),
  grateful:    tt => { petals(tt, 9, 100, 60); tt.right(20); petals(tt, 9, 70, 60); },
  loving:      tt => {                                                            // a ring of hearts
    for (let i = 0; i < 6; i++) {
      tt.setheading(i * 60 - 90); tt.left(140); tt.forward(113);
      tt.circle(-57.3, 200); tt.left(120); tt.circle(-57.3, 200); tt.forward(112);
    }
  },
  ternura:     tt => petals(tt, 6, 80, 100),                                      // soft, round petals
  nostalgic:   tt => { petals(tt, 7, 100, 60); tt.right(6); petals(tt, 7, 92, 60); },  // a faded double image
  dreamy:      tt => { for (let i = 0; i < 12; i++) { tt.circle(12 + i * 4); tt.right(30); } },  // a drifting spiral
  reflective:  tt => polygons(tt, 10, 4, 70),
  analytical:  tt => polygons(tt, 12, 6, 45),
  melancholic: tt => { tt.setheading(170); for (let i = 0; i < 5; i++) { petal(tt, 100, 40); tt.left(40); } },  // petals hanging down
  tense:       tt => { for (let i = 0; i < 17; i++) { tt.forward(100); tt.right(180 - 180 / 17); } },            // a spiky star
  duende:      tt => { for (let i = 0; i < 6; i++) { for (let s = 0; s < 5; s++) { tt.forward(100); tt.right(144); } tt.right(60); } },  // six five-pointed stars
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

// A ring of petals for one paragraph, as pixel segments around the flower's center (y up)
function ringStrokes(mood, energy, valence, index) {
  const tt = new Turtle();
  (RECIPES[mood] || RECIPES.joyful)(tt, energy);
  let segs = tt.strokes;
  if (!KEEP_ORIGIN.has(mood)) {
    const xs = segs.flatMap(s => [s[0], s[2]]), ys = segs.flatMap(s => [s[1], s[3]]);
    const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
    segs = segs.map(([a, b, c, d]) => [a - mx, b - my, c - mx, d - my]);
  }
  const far = Math.max(...segs.flatMap(([a, b, c, d]) => [Math.hypot(a, b), Math.hypot(c, d)])) || 1;
  const scale = RING_RADIUS[index] * (0.9 + 0.15 * valence) / far;
  // Each ring is turned a little so the petals interleave (hanging petals stay pointing down)
  const deg = KEEP_ORIGIN.has(mood) ? (index - 1) * 6 : index * 13 + seeded(hash(mood + index))() * 10;
  const turn = deg * Math.PI / 180;
  const cos = Math.cos(turn), sin = Math.sin(turn);
  const place = (x, y) => [(x * cos - y * sin) * scale, (x * sin + y * cos) * scale];
  return segs.map(([a, b, c, d]) => [...place(a, b), ...place(c, d)]);
}

function stemStrokes() {
  const tt = new Turtle();
  tt.setheading(-90); tt.forward(90);   // your original: pen.right(90); pen.forward(150), scaled to fit
  return tt.strokes;
}
function leafStrokes() {
  const tt = new Turtle();
  tt.x = 0; tt.y = -62; tt.setheading(150); petal(tt, 26, 70);
  tt.x = 0; tt.y = -74; tt.setheading(30); petal(tt, 22, 70);
  return tt.strokes;
}

function mixHex(colors) {
  const rgb = colors.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
  return '#' + [0, 1, 2].map(k => Math.round(rgb.reduce((s, c) => s + c[k], 0) / rgb.length).toString(16).padStart(2, '0')).join('');
}

// Everything the flower needs for these paragraphs, in drawing order. `sig` says whether a
// layer is unchanged since last time, so only new or edited parts are drawn again.
function layersFor(tracks) {
  const rings = tracks.slice(0, GOAL).filter(Boolean).map(tr => {
    const p = moodProfile(tr.profile ? tr.profile.label : tr.moodData?.mood);
    return { mood: p.label, color: p.color, energy: clamp01(tr.moodData?.energy ?? p.energy), valence: clamp01(tr.moodData?.valence ?? p.valence) };
  });
  if (!rings.length) return { layers: [], rings };
  const layers = [{ sig: 'stem', color: STEM, width: 3, ms: 900, segs: stemStrokes() }];
  rings.forEach((r, i) => layers.push({
    sig: `ring${i}:${r.mood}:${r.energy.toFixed(2)}:${r.valence.toFixed(2)}`,
    // finer lines for the small inner ring
    color: r.color, width: i === 2 ? 0.75 : 1, ms: 2600, segs: ringStrokes(r.mood, r.energy, r.valence, i),
  }));
  if (rings.length >= GOAL) layers.push({ sig: 'leaves', color: STEM, width: 1.5, ms: 1200, segs: leafStrokes() });
  const center = mixHex(rings.map(r => r.color));
  layers.push({ sig: 'center:' + center, dot: center, ms: 0, segs: [] });
  return { layers, rings };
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
  c.strokeStyle = layer.color; c.lineWidth = layer.width;
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
}
function drawDot(c, color) {
  c.fillStyle = color; c.strokeStyle = '#3a2f26'; c.lineWidth = 1;
  c.beginPath(); c.arc(CX, CY, 4, 0, Math.PI * 2); c.fill(); c.stroke();
}

function makeCanvas() { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }

// The paper: a pixel sun, the ground and a few blades of grass (always the same)
function drawPaper(c) {
  c.fillStyle = PAPER; c.fillRect(0, 0, W, H);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const sun = new Turtle(); sun.x = 68; sun.y = 60; sun.circle(10);
  c.fillStyle = '#f6d58a';
  c.beginPath(); c.arc(...px(68, 70), 10, 0, Math.PI * 2); c.fill();
  sun.strokes.forEach(s => drawSeg(c, { color: '#e0a43a', width: 1 }, s));
  const ground = { color: '#a8946f', width: 1 };
  drawSeg(c, ground, [-88, -108, 88, -108]);
  const rand = seeded(7);
  for (let i = 0; i < 22; i++) {
    const x = -84 + rand() * 168, hgt = 2 + rand() * 5, lean = (rand() - 0.5) * 3;
    drawSeg(c, { color: STEM, width: 1 }, [x, -108, x + lean, -108 + hgt]);
  }
}
// Film grain on top of everything
function makeGrain() {
  const g = makeCanvas(), c = g.getContext('2d'), img = c.createImageData(W, H), rand = seeded(42);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = rand() < 0.5 ? 0 : 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = Math.round(rand() * 22);
  }
  c.putImageData(img, 0, 0);
  return g;
}

// ─── The panel ────────────────────────────────────────────────────────────────
let els = null, view = null, ink = null, inkCtx = null, grain = null;
let drawn = [];          // layers already on (or queued for) the ink canvas
let queue = [];          // [{ layer, seg index, ms }] still to animate
let frame = null, layerStart = 0, cursor = null;
const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initFlower() {
  els = {
    panel: document.getElementById('flower-panel'),
    canvas: document.getElementById('flower-canvas'),
    caption: document.getElementById('flower-caption'),
  };
  if (!els.panel) return;
  els.canvas.width = W; els.canvas.height = H;
  view = els.canvas.getContext('2d');
  ink = makeCanvas(); inkCtx = ink.getContext('2d');
  grain = makeGrain();
  clearInk();
}

function clearInk() {
  inkCtx.clearRect(0, 0, W, H);
  drawPaper(inkCtx);
}
function drawLayerNow(layer) {
  if (layer.dot) drawDot(inkCtx, layer.dot); else layer.segs.forEach(s => drawSeg(inkCtx, layer, s));
}

// The turtle itself: a small arrow pointing the way it's drawing
function drawTurtle(c, pen) {
  const [x, y] = px(pen.x, pen.y), a = -pen.a;
  c.fillStyle = '#2b2b2b';
  c.beginPath();
  c.moveTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4);
  c.lineTo(x + Math.cos(a + 2.5) * 3, y + Math.sin(a + 2.5) * 3);
  c.lineTo(x + Math.cos(a - 2.5) * 3, y + Math.sin(a - 2.5) * 3);
  c.fill();
}

function compose() {
  view.drawImage(ink, 0, 0);
  if (cursor) drawTurtle(view, cursor);
  view.drawImage(grain, 0, 0);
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
  const built = layersFor(tracks || []);
  if (!built.layers.length) { resetFlower(); return; }
  const { layers, rings } = built;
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
  drawn = [];
  clearInk();
  compose();
  els.panel.classList.remove('show');
}

// ─── For the story video ──────────────────────────────────────────────────────
// Returns frame(t): the flower as it stands t seconds into the video, on its own small canvas
// (paper, grain and all), to be drawn scaled up. The stem comes first, each ring of petals is
// drawn while its paragraph's music starts (starts[i] seconds in), then the leaves and center.
// frame(Infinity) is the finished flower.
export function makeFlowerFrames(tracks, starts) {
  const { layers } = layersFor(tracks || []);
  const off = makeCanvas(), c = off.getContext('2d');
  const film = makeGrain();
  let ring = 0, end = 0;
  const timed = layers.map(layer => {
    let begin, dur = layer.ms / 1000;
    if (layer.sig === 'stem') begin = 0;
    else if (layer.sig.startsWith('ring')) { begin = Math.max(starts[ring] || 0, ring === 0 ? 0.9 : 0); ring++; }
    else begin = end;                                   // leaves and center follow the last ring
    end = Math.max(end, begin + dur);
    return { layer, begin, dur };
  });
  return function frame(t) {
    c.clearRect(0, 0, W, H);
    drawPaper(c);
    let pen = null;
    for (const { layer, begin, dur } of timed) {
      if (t < begin) continue;
      if (layer.dot) { drawDot(c, layer.dot); continue; }
      const share = dur ? Math.min(1, (t - begin) / dur) : 1;
      const n = Math.ceil(share * layer.segs.length);
      for (let i = 0; i < n; i++) drawSeg(c, layer, layer.segs[i]);
      if (share < 1 && n) { const s = layer.segs[n - 1]; pen = { x: s[2], y: s[3], a: Math.atan2(s[3] - s[1], s[2] - s[0]) }; }
    }
    if (pen) drawTurtle(c, pen);
    c.drawImage(film, 0, 0);
    return off;
  };
}
