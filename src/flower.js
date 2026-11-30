// The morning flower: a turning 3D flower made of text characters, under the writing.
// Paragraph 1 plants the stem and opens the outer ring of petals, paragraph 2 the middle ring,
// paragraph 3 the inner ring and the leaves. Each ring's shape and color come from that
// paragraph's mood (the 3D model and drawing are in flower3d.js). The panel's colors are a night
// shade of the page's color theme, and it shows the Python program that prints the same flower
// in a terminal.
import { moodProfile } from './moods.js';
import { t, moodName, LOCALE } from './i18n.js';
import { buildModel, renderGrid, drawGrid, growthAt, springOut, pythonProgram, setNight, nightBg, PIC_W, PIC_H } from './flower3d.js';
import { currentAccent, mixHex, contrastRatio } from './theme.js';

const GOAL = 3;
// Parts grow in when they first appear (or change): stem, rings 1–3, leaves, center
const GROW_MS = [900, 1400, 1400, 1400, 1000, 1400];

// An earlier version offered a second "paper" style; its saved choice is no longer used
try { localStorage.removeItem('tmf_flower_style'); } catch (e) { /* not essential */ }

const clamp01 = v => (Number.isFinite(+v) ? Math.min(1, Math.max(0, +v)) : 0.5);
function averageHex(colors) {
  const rgb = colors.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
  return '#' + [0, 1, 2].map(k => Math.round(rgb.reduce((s, c) => s + c[k], 0) / rgb.length).toString(16).padStart(2, '0')).join('');
}

// The first 3 paragraphs as rings (mood checked, numbers clamped), and the center's color
function ringsFor(tracks) {
  const rings = tracks.slice(0, GOAL).filter(Boolean).map(tr => {
    const p = moodProfile(tr.profile ? tr.profile.label : tr.moodData?.mood);
    return { mood: p.label, color: p.color, energy: clamp01(tr.moodData?.energy ?? p.energy), valence: clamp01(tr.moodData?.valence ?? p.valence) };
  });
  return { rings, center: rings.length ? averageHex(rings.map(r => r.color)) : null };
}

// ─── The panel ────────────────────────────────────────────────────────────────
let els = null, view = null, lastTracks = [], onScreen = true;
const g3 = { model: null, starts: [null, null, null, null, null, null], sigs: [], loop: null, last: 0, t0: performance.now() };
const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initFlower() {
  els = {
    panel: document.getElementById('flower-panel'),
    canvas: document.getElementById('flower-canvas'),
    caption: document.getElementById('flower-caption'),
    codeText: document.getElementById('flower-code-text'),
    copy: document.getElementById('flower-copy'),
  };
  if (!els.panel) return;
  els.canvas.width = PIC_W; els.canvas.height = PIC_H;
  view = els.canvas.getContext('2d');
  if (els.copy) els.copy.addEventListener('click', copyPython);
  // The flower only turns while it's on screen and the page is open
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => { onScreen = entries[0].isIntersecting; wake(); }).observe(els.panel);
  }
  document.addEventListener('visibilitychange', wake);
  document.addEventListener('tmf-theme', onTheme);
  applyNight();
}

// ─── Colors follow the page's color theme ─────────────────────────────────────
// Lighten a color until it reads well on `bg` (at least 4.5:1)
function legible(color, bg) {
  let c = color;
  for (let i = 0; i < 20 && contrastRatio(c, bg) < 4.5; i++) c = mixHex(c, '#ffffff', 0.12);
  return c;
}
function applyNight() {
  const a = currentAccent();
  setNight(a);
  const bg = nightBg();
  const panel = mixHex(bg, a, 0.05), pre = mixHex(bg, '#000000', 0.35);
  let btn = mixHex(a, '#ffffff', 0.4);
  for (let i = 0; i < 20 && contrastRatio(btn, bg) < 4.5; i++) btn = mixHex(btn, '#ffffff', 0.12);
  const [r, g, b] = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16));
  const vars = {
    '--fl-bg': bg, '--fl-panel': panel, '--fl-pre': pre,
    '--fl-line': mixHex(bg, a, 0.3),
    '--fl-ink': legible(mixHex(a, '#ffffff', 0.82), panel),
    '--fl-soft': legible(mixHex(a, '#ffffff', 0.6), panel),
    '--fl-comment': legible(mixHex(a, '#ffffff', 0.5), pre),
    '--fl-key': legible(mixHex(a, '#ffffff', 0.45), pre),
    '--fl-btn': btn,
    '--fl-glow': `rgba(${r}, ${g}, ${b}, 0.22)`,
  };
  Object.entries(vars).forEach(([k, v]) => els.panel.style.setProperty(k, v));
}
function onTheme() {
  applyNight();
  if (!lastTracks.length) return;
  const { rings, center } = ringsFor(lastTracks);
  g3.model = buildModel(rings, center);          // the stem's color comes from the theme
  render(performance.now());
  showPython(pythonProgram(rings, center));
}

// ─── The Python program under the flower ──────────────────────────────────────
async function copyPython() {
  const label = els.copy.dataset.label || (els.copy.dataset.label = els.copy.textContent);
  const { rings, center } = ringsFor(lastTracks);
  try {
    await navigator.clipboard.writeText(rings.length ? pythonProgram(rings, center) : '');
    els.copy.textContent = t('codeCopied');
  } catch (e) {
    els.copy.textContent = t('codeCopyFailed');
  }
  setTimeout(() => { els.copy.textContent = label; }, 2500);
}

// The Python, lightly colored: comments, quoted text, keywords and numbers
function showPython(code) {
  if (!els.codeText) return;
  els.codeText.textContent = '';
  const token = /(#.*$)|("[^"\n]*")|\b(for|in|range|def|import|if|else|elif|return|while|try|except|lambda|not|and|or|True|False|None)\b|(-?\b\d+(?:\.\d+)?\b)/gm;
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

// ─── Growing and turning ──────────────────────────────────────────────────────
function growth(now) {
  return g3.starts.map((s, i) => {
    if (s === null) return 0;
    const x = (now - s) / GROW_MS[i];
    return i === 0 ? Math.max(0, Math.min(1, x)) : springOut(x);
  });
}
function render(now) {
  if (!g3.model) return;
  const yaw = reduceMotion() ? 0.6 : 0.6 + (now - g3.t0) / 1000 * 0.35;
  drawGrid(view, renderGrid(g3.model, yaw, growth(now)));
}
function wake() {
  const run = g3.model && onScreen && !document.hidden && !reduceMotion() && els.panel.classList.contains('show');
  if (run && !g3.loop) {
    const step = now => {
      // About 24 frames a second is plenty for text, and easy on phone batteries
      if (now - g3.last > 40) { g3.last = now; render(now); }
      g3.loop = requestAnimationFrame(step);
    };
    g3.loop = requestAnimationFrame(step);
  } else if (!run) stop();
}
function stop() { if (g3.loop) cancelAnimationFrame(g3.loop); g3.loop = null; }

// Show the flower for these paragraphs. New or changed parts grow in; `instant` (opening a
// saved entry) shows it fully grown.
export function updateFlower(tracks, { instant = false } = {}) {
  if (!els || !els.panel) return;
  lastTracks = tracks || [];
  const { rings, center } = ringsFor(lastTracks);
  if (!rings.length) { resetFlower(); return; }
  els.panel.classList.add('show');

  const now = performance.now();
  const sigs = rings.map(r => `${r.mood}:${r.energy.toFixed(2)}:${r.valence.toFixed(2)}`);
  const quick = instant || reduceMotion();
  const begin = (group, at) => { g3.starts[group] = quick ? -1e9 : at; };
  let at = now;
  if (g3.starts[0] === null) { begin(0, at); at += GROW_MS[0]; }
  rings.forEach((r, i) => {
    if (g3.sigs[i] !== sigs[i]) { begin(i + 1, at); if (i === 0) begin(5, at); at += 400; }
  });
  for (let i = rings.length; i < GOAL; i++) g3.starts[i + 1] = null;
  if (rings.length >= GOAL && (g3.starts[4] === null || g3.sigs.length < GOAL)) begin(4, at + GROW_MS[3]);
  if (rings.length < GOAL) g3.starts[4] = null;
  g3.sigs = sigs;
  g3.model = buildModel(rings, center);
  render(now);
  wake();
  showPython(pythonProgram(rings, center));

  const names = rings.map(r => moodName(r.mood));
  let list = names.join(', ');
  try { list = new Intl.ListFormat(LOCALE, { style: 'long', type: 'conjunction' }).format(names); } catch (e) { /* plain commas */ }
  els.canvas.setAttribute('aria-label', t('flowerAria3d', { moods: list }));
  els.caption.textContent = names.join(' · ') + ' — ' + (rings.length >= GOAL ? t('flowerBloom') : t('flowerGrowing', { n: rings.length }));
}

export function resetFlower() {
  if (!els || !els.panel) return;
  stop();
  lastTracks = [];
  g3.model = null; g3.starts = [null, null, null, null, null, null]; g3.sigs = [];
  if (els.codeText) els.codeText.textContent = '';
  els.panel.classList.remove('show');
}

// ─── For the story video ──────────────────────────────────────────────────────
// Returns frame(t): the flower as it stands t seconds into the video. The stem comes first, then
// each ring of petals grows in as its paragraph's music starts (starts[i] seconds in), then the
// leaves, while the flower turns. frame(Infinity) is the finished flower (for a still picture).
export function makeFlowerFrames(tracks, starts) {
  const { rings, center } = ringsFor(tracks || []);
  const model = buildModel(rings, center);
  const off = document.createElement('canvas'); off.width = PIC_W; off.height = PIC_H;
  const c = off.getContext('2d');
  return function frame(time) {
    const done = !Number.isFinite(time);
    drawGrid(c, renderGrid(model, done ? 0.6 : 0.6 + time * 0.35, done ? [1, 1, 1, 1, 1, 1] : growthAt(time, rings.length, starts)));
    return off;
  };
}
