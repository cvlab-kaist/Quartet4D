/* Quartet4D — illustrated figures (frusta, motivation scene, pipeline, grounding demo, finding minis) */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const NS = 'http://www.w3.org/2000/svg';
const DPR = Math.min(2, window.devicePixelRatio || 1);
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = t => t * t * (3 - 2 * t);
const FONT = 'Google Sans, Inter, sans-serif';
function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
function txt(parent, x, y, s, o = {}) {
  const t = el('text', { x, y, 'font-size': o.fs || 12, 'font-weight': o.fw || 500, fill: o.fill || '#6b6782', 'text-anchor': o.a || 'start', 'font-family': o.mono ? 'JetBrains Mono, monospace' : FONT, 'letter-spacing': o.ls, 'font-style': o.it ? 'italic' : null, opacity: o.op }, parent);
  t.innerHTML = s; return t;
}
function fitCanvas(cv) {
  const r = cv.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
  if (cv.width !== w * DPR || cv.height !== h * DPR) { cv.width = w * DPR; cv.height = h * DPR; }
  const g = cv.getContext('2d'); g.setTransform(DPR, 0, 0, DPR, 0, 0);
  return { g, w, h };
}
function visibility(node) {
  const st = { on: false };
  new IntersectionObserver(es => es.forEach(e => { st.on = e.isIntersecting; }), { threshold: 0 }).observe(node);
  return st;
}
function onVisible(node, fn, th = .25) {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { fn(); io.disconnect(); } }), { threshold: th });
  io.observe(node);
}

/* ---------------- palette ---------------- */
const PAL = {
  ref: { fill: '#e0f3fa', face: '#d3eaf7', stroke: '#8fb5c9', dark: '#46677d', st: 'ref' },
  refB: { fill: '#f1ecfe', face: '#e6dcfc', stroke: '#b6a2f3', dark: '#6a58a4', st: 'lav' },
  tgt: { fill: '#fdece2', face: '#fbd6c2', stroke: '#f0956a', dark: '#c0683a', st: 'tgt' },
  mint: { fill: '#e3f6f1', face: '#c8ece3', stroke: '#6cc3b4', dark: '#3e9a8a', st: 'ref' },
  gray: { fill: '#f1eff6', face: '#e2dfeb', stroke: '#b9b4c9', dark: '#8f8aa3', st: 'gray' },
};
const ORANGE = '#f0956a', ORANGE_S = '#f8c6a6', VIOLET = '#9b84ec', VIOLET_D = '#7a60d6';

/* ---------------- 3D frustum glyph (oblique projection) ----------------
   ang: screen angle of the forward axis (radians, -PI/2 = up). s: depth in px. */
function frustumGeom(x, y, ang, s) {
  const f = [Math.cos(ang), Math.sin(ang)], r = [Math.cos(ang + Math.PI / 2), Math.sin(ang + Math.PI / 2)];
  const U = [.16, -.6]; // "up" out of the ground plane, drawn obliquely
  const P = (a, b) => [x + f[0] * s + r[0] * a * s * .6 + U[0] * b * s * .62, y + f[1] * s + r[1] * a * s * .6 + U[1] * b * s * .62];
  return { apex: [x, y], c: [P(1, 1), P(1, -1), P(-1, -1), P(-1, 1)], tab: [P(.34, 1), [x + f[0] * s + U[0] * s * 1.02, y + f[1] * s + U[1] * s * 1.02], P(-.34, 1)] };
}
function drawFrustum(g, x, y, ang, s, pal = PAL.ref, alpha = 1, o = {}) {
  const { apex, c, tab } = frustumGeom(x, y, ang, s);
  const S = window.Q4DStyle; if (!S) return;
  S.drawF(g, apex, c, tab, S.FST[pal.st || 'ref'], o.k || Math.max(.7, Math.min(1.15, s / 40)), alpha);
}
function frustumSVG(parent, x, y, ang, s, pal = PAL.ref, o = {}) {
  const { apex, c, tab } = frustumGeom(x, y, ang, s);
  const S = window.Q4DStyle;
  return S.svgF(parent, apex, c, tab, S.FST[pal.st || 'ref'], o.k || Math.max(.7, Math.min(1.15, s / 40)), { class: o.cls || null, opacity: o.op });
}
window.Q4DFrustum = { drawFrustum, frustumSVG, PAL };

/* soft arrow in canvas */
function arrow(g, x0, y0, x1, y1, col, w = 2, head = 7) {
  g.strokeStyle = col; g.fillStyle = col; g.lineWidth = w; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  const a = Math.atan2(y1 - y0, x1 - x0);
  g.beginPath(); g.moveTo(x1 + Math.cos(a) * 1.5, y1 + Math.sin(a) * 1.5);
  g.lineTo(x1 - head * Math.cos(a - .42), y1 - head * Math.sin(a - .42)); g.lineTo(x1 - head * Math.cos(a + .42), y1 - head * Math.sin(a + .42)); g.closePath(); g.fill();
}
/* path with gradient + white halo */
function trail(g, pts, n, o = {}) {
  if (pts.length < 2) return;
  n = Math.max(1, Math.min(pts.length - 1, n));
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (o.ghost !== false) {
    g.strokeStyle = o.ghostCol || ORANGE_S; g.lineWidth = 1.6; g.setLineDash([2, 5]);
    g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); g.setLineDash([]);
  }
  g.strokeStyle = '#fff'; g.lineWidth = (o.w || 3.4) + 3;
  g.beginPath(); for (let i = 0; i <= n; i++) i ? g.lineTo(...pts[i]) : g.moveTo(...pts[i]); g.stroke();
  const gr = g.createLinearGradient(...pts[0], ...pts[n]); gr.addColorStop(0, o.c0 || '#f9cdb2'); gr.addColorStop(1, o.c1 || ORANGE);
  g.strokeStyle = gr; g.lineWidth = o.w || 3.4;
  g.beginPath(); for (let i = 0; i <= n; i++) i ? g.lineTo(...pts[i]) : g.moveTo(...pts[i]); g.stroke();
  const hd = pts[n];
  g.fillStyle = '#fff'; g.beginPath(); g.arc(hd[0], hd[1], (o.w || 3.4) + 2.6, 0, 7); g.fill();
  g.fillStyle = o.c1 || ORANGE; g.beginPath(); g.arc(hd[0], hd[1], (o.w || 3.4) + .6, 0, 7); g.fill();
}

/* top-down person (canvas). h: screen heading angle (rad), s: size */
function personTD(g, x, y, h, s, shirt = '#b6a2f3', hair = '#6f5b82', alpha = 1) {
  g.save(); g.globalAlpha = alpha; g.translate(x, y); g.rotate(h + Math.PI / 2);
  g.fillStyle = 'rgba(107,90,154,.16)'; g.beginPath(); g.ellipse(1.5, 3, s * 1.4, s * .9, 0, 0, 7); g.fill();
  g.fillStyle = '#f4d6c4'; [-1, 1].forEach(k => { g.beginPath(); g.ellipse(k * s * 1.12, .5, s * .32, s * .46, 0, 0, 7); g.fill(); });
  g.fillStyle = shirt; g.beginPath(); g.ellipse(0, 0, s * 1.15, s * .7, 0, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(0, -s * .18, s * .8, s * .32, 0, 0, 7); g.fill();
  g.fillStyle = '#f4d6c4'; g.beginPath(); g.ellipse(0, -s * .6, s * .26, s * .17, 0, 0, 7); g.fill();
  g.fillStyle = hair; g.beginPath(); g.arc(0, -s * .05, s * .52, 0, 7); g.fill();
  g.restore();
}
function carTD(g, x, y, h, s = 1) {
  g.save(); g.translate(x, y); g.rotate(h); g.scale(s, s);
  g.fillStyle = 'rgba(107,90,154,.16)'; g.beginPath(); g.ellipse(1, 3, 16, 9, 0, 0, 7); g.fill();
  g.fillStyle = '#5d5672'; [[-10, -9], [4, -9], [-10, 6.6], [4, 6.6]].forEach(([a, b]) => { g.beginPath(); g.roundRect(a, b, 6.5, 2.6, 1); g.fill(); });
  const gr = g.createLinearGradient(0, -8, 0, 8); gr.addColorStop(0, '#f9c3a1'); gr.addColorStop(1, '#f0936b');
  g.fillStyle = gr; g.beginPath(); g.roundRect(-14, -7.6, 28, 15.2, 5.5); g.fill();
  g.fillStyle = '#dbe8fb'; g.beginPath(); g.roundRect(4.5, -5.4, 5, 10.8, 2); g.fill();
  g.fillStyle = '#fbd3bb'; g.beginPath(); g.roundRect(-6.5, -5, 10, 10, 2.6); g.fill();
  g.fillStyle = '#fff6cc'; g.fillRect(12.4, -6, 1.6, 3.2); g.fillRect(12.4, 2.8, 1.6, 3.2);
  g.restore();
}
function treeTD(g, x, y, r) {
  g.fillStyle = 'rgba(95,138,116,.16)'; g.beginPath(); g.ellipse(x + r * .25, y + r * .35, r * 1.15, r * .9, 0, 0, 7); g.fill();
  [[-.35, .1, .62], [.35, -.05, .66], [0, -.42, .58], [.05, .38, .6]].forEach(([a, b, k]) => {
    const gr = g.createRadialGradient(x + a * r - r * .2, y + b * r - r * .2, 1, x + a * r, y + b * r, r * k);
    gr.addColorStop(0, '#dcf1e3'); gr.addColorStop(1, '#a6d6b9');
    g.fillStyle = gr; g.beginPath(); g.arc(x + a * r, y + b * r, r * k, 0, 7); g.fill();
  });
  g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(x - r * .25, y - r * .45, r * .18, 0, 7); g.fill();
}

/* =========================================================
   MOTIVATION — one car, two observers (SVG)
   ========================================================= */
function personSVG(parent, x, y, rot, shirt, hair) {
  const g = el('g', { transform: `translate(${x} ${y}) rotate(${rot})` }, parent);
  el('ellipse', { cx: 2, cy: 5, rx: 27, ry: 16, fill: '#6b5a9a', opacity: .14, filter: 'url(#m-soft)' }, g);
  el('ellipse', { cx: -23, cy: 1, rx: 6.5, ry: 9.5, fill: '#f4d6c4' }, g); el('ellipse', { cx: 23, cy: 1, rx: 6.5, ry: 9.5, fill: '#f4d6c4' }, g);
  el('ellipse', { rx: 24, ry: 14.5, fill: shirt }, g);
  el('ellipse', { cy: -4, rx: 17, ry: 6.5, fill: '#fff', opacity: .35 }, g);
  el('ellipse', { cy: -12, rx: 5, ry: 3.4, fill: '#f4d6c4' }, g);
  el('circle', { cy: -1, r: 11, fill: hair }, g);
  el('path', { d: 'M-7 -7 Q0 -10.5 7 -7', stroke: '#fff', 'stroke-opacity': .25, 'stroke-width': 2.2, fill: 'none', 'stroke-linecap': 'round' }, g);
  return g;
}
function initMotivation() {
  const host = $('#motiv-svg'); if (!host) return;
  const s = el('svg', { viewBox: '0 0 500 246', role: 'img', 'aria-label': 'A car passes two observers facing each other on opposite sides of a road.' }, host);
  const defs = el('defs', {}, s);
  defs.innerHTML = `<pattern id="road-grid" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M25 0H0V25" fill="none" stroke="#e4e1ed"/></pattern>
    <g id="road-car"><rect x="-25" y="-12" width="50" height="24" rx="8" fill="#eea07b" stroke="#bd7656"/>
    <path d="M-14 -8H9L15 -5V5L9 8H-14Z" fill="#bd7c69"/><path d="M6 -8L13 -5V5L6 8Q9 0 6 -8M-13 -7H-9V7H-13Z" fill="#f2dede"/>
    <path d="M22 -7v3m0 8v3" stroke="#fff6d6" stroke-width="2.5" stroke-linecap="round"/></g>`;
  el('rect', { width: 500, height: 246, fill: '#faf9fd' }, s);
  el('rect', { width: 500, height: 246, fill: 'url(#road-grid)' }, s);
  const scene = el('g', { transform: 'rotate(-10 250 123)' }, s);
  el('rect', { x: -30, y: 95, width: 560, height: 56, fill: '#dedbe8' }, scene);
  el('path', { d: 'M-30 100H530 M-30 146H530', stroke: '#fff', 'stroke-width': 2 }, scene);
  el('path', { d: 'M-30 123H530', stroke: '#fff', 'stroke-dasharray': '16 14', 'stroke-width': 2 }, scene);
  [90, 185, 280].forEach((x, i) => el('use', { href: '#road-car', x, y: 123, opacity: .12 + i * .05 }, scene));
  const movingCar = el('use', { href: '#road-car', x: 90, y: 123 }, scene);
  el('path', { d: 'M409 123h27m-7-6 7 6-7 6', fill: 'none', stroke: '#b7795c', 'stroke-width': 2, 'stroke-linejoin': 'round' }, scene);
  const observers = [
    ['A', 206, -Math.PI / 2, 0, PAL.ref],
    ['B', 40, Math.PI / 2, 180, PAL.refB],
  ].map(([name, y, angle, rotation, palette]) => {
    const observer = el('g', { class: 'road-observer' }, scene);
    frustumSVG(observer, 250, y, angle, 46, palette);
    personSVG(observer, 250, y, rotation, palette.stroke, '#63586b');
    txt(observer, 278, y + 5, 'Person ' + name, { fs: 13, fw: 700, fill: palette.dark });
    return observer;
  });
  const buttons = $$('#motiv-seg button');
  let observer = 'A', elapsed = 0, lastTime = null;
  function select(who) {
    observer = who;
    elapsed = 0;
    buttons.forEach((button, i) => {
      const active = button.dataset.p === who;
      button.setAttribute('aria-pressed', active);
      observers[i].setAttribute('opacity', active ? 1 : .54);
    });
    $('#motiv-who').textContent = who;
    $('#motiv-ans').textContent = who === 'A' ? 'Moving right' : 'Moving left';
    $('#motiv-ans').className = 'big-ans ' + who.toLowerCase();
  }
  buttons.forEach(button => button.addEventListener('click', () => select(button.dataset.p)));
  select('A');
  const visible = visibility(host);
  const period = 5200;
  function animate(now) {
    requestAnimationFrame(animate);
    if (!visible.on || document.hidden) { lastTime = null; return; }
    if (lastTime !== null) elapsed += now - lastTime;
    lastTime = now;
    if (elapsed >= period) select(observer === 'A' ? 'B' : 'A');
    const progress = clamp((elapsed - 350) / 3950);
    movingCar.setAttribute('x', REDUCED ? 375 : lerp(90, 375, ss(progress)));
    movingCar.setAttribute('opacity', REDUCED ? 1 : Math.min(1, elapsed / 250, (period - elapsed) / 350));
  }
  requestAnimationFrame(animate);

}

/* =========================================================
   FINDING — what each study variant receives
   ========================================================= */
const VARIANTS = [
  { k: 'rel', name: 'Question-aligned Trajectory', v: 87.1, col: '#9b84ec', chips: [['Video', 'v'], ['Question', 'q'], ['x<sub>t</sub> = C<sub>t</sub><sup>⊤</sup>(p<sub>t</sub> − o<sub>t</sub>)', 't']], note: 'motion already in the question’s frame' },
  { k: 'wor', name: 'World Path + Origin + R', v: 77.9, col: '#f7c29b', chips: [['Video', 'v'], ['Question', 'q'], ['p<sub>t</sub> (world)', 'w'], ['o<sub>t</sub>', 'r'], ['R<sub>t</sub>', 'r']], note: 'reference given separately' },
  { k: 'wo', name: 'World Trajectory', v: 78.3, col: '#eeb0c8', chips: [['Video', 'v'], ['Question', 'q'], ['p<sub>t</sub> (world)', 'w']], note: 'first-camera coordinates' },
  { k: 'no', name: 'Video + Question', v: 77.3, col: '#c9c4d8', chips: [['Video', 'v'], ['Question', 'q']], note: 'SFT baseline' },
];
// one 3D vocabulary for the study cards: the SAME motion; world = rotated/shifted copy, reference = a separate frustum
function plane3(sv, curve, o) {
  const V = window.Q4DPlane.view(curve.concat(o.extra || []), o.box, { az: o.az ?? -.55, el: .95, persp: .25, pad: .16, includeOrigin: !o.gray });
  const C = V.corners, pt = q => q.map(v => v.toFixed(1)).join(' ');
  el('path', { d: `M${C.map(pt).join('L')}Z`, fill: o.gray ? '#f4f4f7' : '#f5f1ff', stroke: o.gray ? '#e3e3ea' : '#e2d8fa' }, sv);
  el('path', { d: V.grid.map(([a, b]) => `M${pt(a)}L${pt(b)}`).join(''), stroke: o.gray ? '#e8e8ee' : '#ebe4fa', 'stroke-width': .8, fill: 'none' }, sv);
  const pts = curve.map(q => V.P(...q));
  const ink = o.gray ? '#a6a2b8' : window.Q4DStyle.trajectory;
  const path = curvePath(pts);
  const markerId = 'path-tip-' + o.id;
  const marker = el('marker', { id: markerId, viewBox: '0 0 9 8', refX: 2, refY: 4, markerWidth: 9, markerHeight: 8, markerUnits: 'userSpaceOnUse', orient: 'auto' }, el('defs', {}, sv));
  el('path', { d: 'M0 0L9 4L0 8L2 4Z', fill: ink }, marker);
  el('path', { d: path, stroke: '#fff', 'stroke-width': 5, fill: 'none', 'stroke-linecap': 'round' }, sv);
  el('path', { d: path, stroke: ink, 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round', 'marker-end': 'url(#' + markerId + ')' }, sv);
  if (o.study) el('circle', { cx: pts[0][0], cy: pts[0][1], r: 3, stroke: ink, 'stroke-width': 1.6, fill: '#fff' }, sv);
  return V;
}
function refFrustum(sv, V, pos, yaw, size, o = {}) {
  const F = window.Q4DPlane.frustum3(V, [pos[0], 0, pos[2]], yaw, V.span * size);
  window.Q4DStyle.svgF(sv, F.apex, F.c, null, window.Q4DStyle.FST.ref, .8);
  if (o.axes) {
    const O = F.apex, L = V.span * .3, f = [Math.sin(yaw), Math.cos(yaw)], r = [Math.cos(yaw), -Math.sin(yaw)];
    const planar = o.axes === 'ground';
    const ax = (q, col, label, dx, dy) => {
      el('line', { x1: O[0], y1: O[1], x2: q[0], y2: q[1], stroke: col, 'stroke-width': 1.4, 'stroke-linecap': 'round' }, sv);
      el('circle', { cx: q[0], cy: q[1], r: 1.8, fill: col }, sv);
      txt(sv, q[0] + dx, q[1] + dy, label, { fs: planar ? 10 : 8, fw: 700, fill: col });
    };
    ax(V.P(pos[0] + f[0] * L, 0, pos[2] + f[1] * L), '#6f8fd6', planar ? 'Front' : '+z forward', 3, -3);
    ax(V.P(pos[0] + r[0] * L * .8, 0, pos[2] + r[1] * L * .8), '#a77a9b', planar ? 'Right' : '+x right', 3, planar ? 13 : 4);
    if (!planar) ax(V.P(pos[0], -L * .45, pos[2]), '#b89a5f', '+y down', -36, 8);
  }
  if (o.label) {
    const [x, y] = F.apex;
    const elbow = Math.max(14, x - 12);
    el('path', { d: `M${x} ${y + 3} L${elbow} 105 V111`, fill: 'none', stroke: '#8fb5c9', 'stroke-width': 1 }, sv);
    txt(sv, clamp(elbow, 36, 184), 123, 'Reference Pose', { fs: 9.5, fw: 600, fill: '#46677d', a: 'middle' });
  }
}
function miniSVG(k) {
  const sv = el('svg', { viewBox: '0 0 220 130', class: 'mini' });
  el('rect', { x: .5, y: .5, width: 219, height: 129, rx: 14, fill: k === 'rel' ? '#fbf9ff' : '#fbfbfc', stroke: k === 'rel' ? '#ddd1fb' : '#ececf1' }, sv);
  if (k === 'no') {
    el('rect', { x: 78, y: 38, width: 64, height: 46, rx: 9, fill: '#ece9f3' }, sv);
    el('path', { d: 'M104 50 L120 61 L104 72Z', fill: '#bdb7cf' }, sv);
    txt(sv, 152, 46, '?', { fs: 22, fw: 700, fill: '#c9c4d8' });
    return sv;
  }
  // A short move along +x (right) rounds into a longer move along +z (front).
  const REL = [
    [0, 0, 0], [.26, 0, 0], [.51, 0, .01], [.71, 0, .07],
    [.83, 0, .2], [.88, 0, .42], [.89, 0, .77], [.89, 0, 1.22], [.89, 0, 1.69],
  ];
  const th = .95, OW = [1.4, 0, -.2];   // reference pose in the world
  const toW = q => [OW[0] + q[0] * Math.cos(th) + q[2] * Math.sin(th), q[1], OW[2] - q[0] * Math.sin(th) + q[2] * Math.cos(th)];
  if (k === 'rel') {
    const V = plane3(sv, REL, { id: k, study: true, box: [17, 11, 203, 102], az: -.5, extra: [[.65, 0, 0]] });
    refFrustum(sv, V, [0, 0, 0], 0, .17, { axes: 'ground', label: true });
    return sv;
  }
  const W = REL.map(toW);
  const V = plane3(sv, W, { id: k, study: true, box: [17, 11, 203, 102], az: -.5, gray: true, extra: [OW] });
  if (k === 'wor') refFrustum(sv, V, OW, th, .17, { label: true });
  return sv;
}
function initFinding() {
  const host = $('#variant-list'); if (!host) return;
  host.innerHTML = '';
  [...VARIANTS].reverse().forEach(V => {
    const row = document.createElement('div'); row.className = 'vrow vcol' + (V.k === 'rel' ? ' best' : '');
    row.appendChild(miniSVG(V.k));
    const mid = document.createElement('div'); mid.className = 'vmid';
    mid.innerHTML = `<div class="vname">${V.name}</div><div class="vchips">${V.chips.map(([c, t]) => `<span class="ic ${t}">${c}</span>`).join('')}</div>`;
    row.appendChild(mid);
    const val = document.createElement('div'); val.className = 'vval'; val.innerHTML = `${V.v.toFixed(1)}`;
    row.appendChild(val);
    host.appendChild(row);
  });
}

/* =========================================================
   METHOD — pipeline figure (SVG, built from one shared example)
   ========================================================= */
// The architecture uses one clip clock and the same 16 reconstructed positions in both views.
const car = window.Q4DCar;
// Illustrated camera-space headings at the sampled frames, aligned to the visible front of the drifting car.
const headings = [174, 177, 180, 184, 191, 199, 207, 216, 225, 219, 206, 184, 153, 128, 111, 102];
const mixPoint = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
// Use time-weighted tangents so angular velocity stays continuous across unevenly spaced samples.
const yawRates = headings.map((_, i) => {
  const prev = Math.max(0, i - 1), next = Math.min(headings.length - 1, i + 1);
  return (headings[next] - headings[prev]) / (car.frames[next] - car.frames[prev]);
});
function headingAt(lo, hi, t) {
  const dt = car.frames[hi] - car.frames[lo], u = 1 - t;
  return (1 + 2*t)*u*u*headings[lo] + t*u*u*dt*yawRates[lo]
    + t*t*(3 - 2*t)*headings[hi] - t*t*u*dt*yawRates[hi];
}
// Average nearby mask centers to suppress segmentation jitter above the roof.
const roofTrack = car.roofs.map((roof, i) => {
  const prev = car.roofs[Math.max(0, i - 1)], next = car.roofs[Math.min(car.roofs.length - 1, i + 1)];
  return roof.map((v, k) => (prev[k] + 2*v + next[k]) / 4);
});
const toWorldDirection = (rotation, v) => rotation.map(row => row.reduce((sum, value, i) => sum + value * v[i], 0));
function carAxes(yaw) {
  const a = yaw * Math.PI / 180;
  return [[Math.cos(a), 0, -Math.sin(a)], [0, 1, 0], [Math.sin(a), 0, Math.cos(a)]];
}
const startAxes = carAxes(headings[0]).map(axis => toWorldDirection(car.cameraRotations[0], axis));
const carRelative = car.world.map(position => {
  const displacement = position.map((v, i) => v - car.world[0][i]);
  const [right, down, forward] = startAxes.map(axis => axis.reduce((sum, v, i) => sum + v * displacement[i], 0));
  return [right, -down, forward]; // the plotting plane uses +y up
});
function curvePath(pts) {
  // Catmull-Rom → cubic Bézier
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)},${c2[0].toFixed(1)} ${c2[1].toFixed(1)},${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}
function connector(parent, d, col, grp, o = {}) {
  // calm, static arrows: one soft colour, thin stroke, small rounded head
  const g = el('g', { class: 'grp ' + grp }, parent);
  el('path', { d, fill: 'none', stroke: '#c3b8e4', 'stroke-width': o.w || 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'marker-end': 'url(#p-ah)' }, g);
  return g;
}
function card(parent, x, y, w, h, o = {}) {
  return el('rect', { x, y, width: w, height: h, rx: o.rx || 12, fill: o.fill || '#fff', stroke: o.stroke || '#ebe6f4', 'stroke-width': o.sw || 1, filter: o.shadow === false ? null : 'url(#p-sh)' }, parent);
}
function fVideo(parent, x, y, w, h, src, r = 10) {
  const fo = el('foreignObject', { x, y, width: w, height: h }, parent);
  const v = document.createElement('video');
  Object.assign(v, { src, muted: true, loop: true, autoplay: true, playsInline: true }); v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
  v.style.cssText = `width:100%;height:100%;object-fit:cover;border-radius:${r}px;display:block;background:#ece8f5`;
  fo.appendChild(v); v.play && v.play().catch(() => {});
  return v;
}
function buildPipeline() {
  const s = $('#pipe'); if (!s) return null;
  s.innerHTML = '';
  s.setAttribute('viewBox', '0 0 1120 443');
  const defs = el('defs', {}, s);
  defs.innerHTML = `<filter id="p-sh" x="-10%" y="-10%" width="120%" height="135%"><feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#4a3a8a" flood-opacity=".07"/></filter>
    <linearGradient id="p-gm" x1="0" x2="1"><stop offset="0" stop-color="#b9a6f6"/><stop offset="1" stop-color="#9b84ec"/></linearGradient>
    <linearGradient id="p-qa" x1="0" x2="1"><stop offset="0" stop-color="#9fc0f0"/><stop offset="1" stop-color="#b9a6f6"/></linearGradient>
    <clipPath id="p-rec"><rect x="546" y="88" width="232" height="130.5" rx="10"/></clipPath>
    <marker id="p-ah" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M1.5 1.5 L8 5 L1.5 8.5" fill="none" stroke="#a798d6" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></marker>`;
  const LBL = { fs: 9.5, fw: 700, fill: '#9a96ad', ls: '.08em' };
  const panel = (x, w, title, fill, stroke, col, grp) => { const g = el('g', { class: 'grp ' + grp }, s); el('rect', { x, y: 16, width: w, height: 412, rx: 20, fill, stroke }, g); txt(g, x + 18, 44, title, { fs: 13.5, fw: 700, fill: col }); return g; };
  const gIn = el('g', { class: 'grp ga' }, s);
  const gA = panel(204, 304, '① Perspective Grounding', '#f7f3ff', '#ebe4fc', '#6a52c8', 'ga');
  const gB = panel(528, 268, '② Relative Trajectory Construction', '#fff8f3', '#f8e4d6', '#c0683a', 'gb');
  const gC = panel(816, 288, '③ Trajectory-guided QA', '#f4f8fe', '#dfe9f8', '#4f7fcf', 'gc');
  const outputTop = 277, contentBottom = 416;
  const VY = outputTop + 35, VW = 124, VH = 70;

  // ---------- input
  txt(gIn, 16, 44, 'INPUT', LBL);
  card(gIn, 16, 58, 172, contentBottom - 58, { rx: 16 });
  txt(gIn, 30, 80, 'QUESTION', { fs: 9.5, fw: 700, fill: '#c0683a', ls: '.08em' });
  ['“How does the car move', 'relative to its starting', 'position and orientation?”'].forEach((l, i) => txt(gIn, 30, 102 + i * 16, l, { fs: 12, fill: '#3c3852', it: true }));
  txt(gIn, 40, outputTop + 20, 'VIDEO', { fs: 9.5, fw: 700, fill: '#7a60d6', ls: '.08em' });
  const rawV = fVideo(gIn, 40, VY, VW, VH, 'static/video/car_raw.mp4', 8);

  // ---------- (a) grounding
  el('rect', { x: 220, y: 58, width: 272, height: 46, rx: 14, fill: 'url(#p-gm)' }, gA);
  txt(gA, 356, 87, 'Grounding Module', { fs: 15, fw: 700, fill: '#fff', a: 'middle' });
  el('rect', { x: 220, y: 114, width: 272, height: 138, rx: 14, fill: '#2a2446' }, gA);
  [['TARGET', '&lt;SEG&gt;', '#ffbf98'], ['ORIGIN', 'TARGET · Static · t=0', '#fff'], ['ORIENTATION', 'TARGET · Static · t=0', '#fff']].forEach(([kk, v, c], i) => {
    txt(gA, 238, 136 + i * 22, kk, { fs: 12, fill: '#a99be0', mono: true }); txt(gA, 332, 136 + i * 22, v, { fs: 10, fill: c, mono: true });
  });
  txt(gA, 238, 209, 'Orientation<tspan x="238" dy="13">(per frame)</tspan>', { fs: 10, fill: '#8f88ad', mono: true });
  for (let i = 0; i < 8; i++) el('rect', { x: 332 + i * 18, y: 202, width: 14, height: 16, rx: 4, fill: '#9fc0f0', opacity: .55 + .45 * (i / 7) }, gA);
  txt(gA, 332, 237, '&lt;R&gt; × 16', { fs: 10, fill: '#9fc0f0', mono: true });
  // one card holding both outputs
  card(gA, 220, outputTop, 272, contentBottom - outputTop, { rx: 16 });
  txt(gA, 290, outputTop + 20, 'Orientation R<tspan font-size="8" dy="2">t</tspan>', { fs: 12, fw: 700, fill: '#46677d', a: 'middle' });
  txt(gA, 422, outputTop + 20, 'Target Mask M<tspan font-size="8" dy="2">t</tspan>', { fs: 12, fw: 700, fill: '#c0683a', a: 'middle' });
  const ofo = el('foreignObject', { x: 228, y: VY, width: VW, height: VH }, gA);
  const ocv = document.createElement('canvas'); ocv.style.cssText = 'width:100%;height:100%;display:block;border-radius:8px;background:#f1f6fa'; ofo.appendChild(ocv);
  // txt(gA, 290, 388, 'Illustrated heading', { fs: 9, fill: '#566477', a: 'middle' });
  const maskV = fVideo(gA, 360, VY, VW, VH, 'static/video/car_maskonly.mp4', 8);
  const atlas = new Image();
  atlas.src = 'static/img/car_d4rt_masked.webp';

  // ---------- (b) D4RT reconstruction, aligned with the RGB view
  card(gB, 540, 58, 244, 171, { rx: 14 });
  txt(gB, 556, 78, 'D4RT · World trajectory', { fs: 13, fw: 700, fill: '#3c3852' });
  const dfo = el('foreignObject', { x: 546, y: 88, width: 232, height: 130.5 }, gB);
  const dcv = document.createElement('canvas'); dcv.style.cssText = 'width:100%;height:100%;display:block;border-radius:10px'; dfo.appendChild(dcv);
  const drec = new Image(); drec.src = 'static/img/car_d4rt_view.webp';
  el('rect', { x: 562, y: 239, width: 200, height: 28, rx: 17, fill: '#fff', stroke: '#ebe4fc' }, gB);
  txt(gB, 662, 258, '<tspan font-style="italic">x</tspan><tspan font-size="9" dy="3">t</tspan><tspan dy="-3"> = </tspan><tspan fill="#46677d" font-style="italic">C</tspan><tspan font-size="9" dy="3" fill="#46677d">t</tspan><tspan font-size="9" dy="-9" fill="#46677d">⊤</tspan><tspan dy="6">(</tspan><tspan fill="#9575bd" font-style="italic">p</tspan><tspan font-size="9" dy="3" fill="#9575bd">t</tspan><tspan dy="-3"> − </tspan><tspan fill="#46677d" font-style="italic">o</tspan><tspan font-size="9" dy="3" fill="#46677d">t</tspan><tspan dy="-3">)</tspan>', { fs: 15, fill: '#1a1730', a: 'middle' }).setAttribute('font-family', 'Latin Modern Math, STIX Two Math, Cambria Math, Georgia, serif');
  card(gB, 540, outputTop, 244, contentBottom - outputTop, { rx: 14 });
  txt(gB, 556, outputTop + 20, 'Question-aligned Relative Trajectory', { fs: 11, fw: 700, fill: '#6a52c8' });
  const view = plane3(gB, carRelative, { id: 'architecture', box: [558, 305, 764, 405], az: -.88 });
  refFrustum(gB, view, [0, 0, 0], 0, .16, { axes: true });
  const relativePixels = carRelative.map(point => view.P(...point));
  [[4, 'Left', -8, 15], [12, 'Front', -9, -6]].forEach(([index, label, dx, dy]) => {
    const [x, y] = relativePixels[index];
    const text = txt(gB, x + dx, y + dy, label, { fs: 12, fw: 700, fill: '#71518a', a: 'end' });
    text.setAttribute('style', 'paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round');
  });
  const cursor = el('circle', { r: 4.5, fill: window.Q4DStyle.trajectory, stroke: '#fff', 'stroke-width': 1.5 }, gB);

  // ---------- (c) QA: feature composition → shared MLP → MLLM → answer
  txt(gC, 834, 78, 'Per-timestep feature f<tspan font-size="8" dy="2">t</tspan><tspan dy="-2"> (16-D, ×16 steps)</tspan>', { fs: 11, fw: 700, fill: '#3c3852' });
  const FEAT = [['XYZ', 3, '#b9a6f6'], ['Motion', 6, '#f5b38f'], ['UV', 2, '#a8cde1'], ['Time', 2, '#8fd3c5'], ['Valid', 3, '#d3d6df']];
  let fx = 834; const U = (252 + 2.4) / 16, cells = [];
  FEAT.forEach(([n, d, c]) => {
    for (let i = 0; i < d; i++) cells.push(el('rect', { x: fx + i * U, y: 86, width: U - 2.4, height: 22, rx: 4, fill: c }, gC));
    txt(gC, fx + d * U / 2 - 1.2, 124, n, { fs: 9.5, fw: 700, fill: '#6b6782', a: 'middle' });
    txt(gC, fx + d * U / 2 - 1.2, 136, String(d), { fs: 9, fill: '#9a96ad', a: 'middle' });
    fx += d * U;
  });
  card(gC, 974, 160, 112, 30, { rx: 12 });
  txt(gC, 1030, 179, 'Shared MLP φ', { fs: 12, fw: 700, fill: '#6a52c8', a: 'middle' });
  const inputs = [[834, 62, 'Video'], [902, 66, 'Question'], [974, 112, 'Trajectory tokens']];
  inputs.forEach(([x, width, label]) => {
    card(gC, x, 220, width, 30, { rx: 9 });
    txt(gC, x + width / 2, 239, label, { fs: 11, fw: 700, fill: '#49405f', a: 'middle' });
    connector(s, `M${x + width / 2} 250 V ${outputTop - 2}`, '', 'gc');
  });
  el('rect', { x: 834, y: outputTop, width: 252, height: 62, rx: 16, fill: 'url(#p-qa)' }, gC);
  txt(gC, 960, outputTop + 37, 'Trajectory-QA MLLM', { fs: 16, fw: 700, fill: '#26203c', a: 'middle' });
  el('rect', { x: 850, y: contentBottom - 48, width: 220, height: 48, rx: 20, fill: '#fff', stroke: '#c9dcf6' }, gC);
  txt(gC, 960, contentBottom - 19, '“Moving left, then forward”', { fs: 15, fw: 700, fill: '#1a1730', a: 'middle', it: true });

  // ---------- arrows: one clean route per hand-off
  connector(s, 'M188 81 H 218', '', 'ga');
  connector(s, 'M356 104 V 112', '', 'ga');
  connector(s, `M356 252 V ${outputTop - 2}`, '', 'ga');
  const merge = el('g', { class: 'grp gb' }, s);
  el('path', { d: 'M492 151H505Q512 151 512 158V174 M492 347H505Q512 347 512 340V174', stroke: '#afa2d0', 'stroke-width': 1.6, fill: 'none' }, merge);
  el('circle', { cx: 512, cy: 174, r: 2.8, fill: '#a294c3' }, merge);
  connector(s, 'M512 174H538', '', 'gb');
  connector(s, 'M662 229 V 237', '', 'gb');
  connector(s, 'M662 267 V 275', '', 'gb');
  connector(s, 'M784 347 H 796 Q 804 347 804 339 V 105 Q 804 97 812 97 H 830', '', 'gc');
  connector(s, 'M1030 139 V 158', '', 'gc');
  connector(s, 'M1030 192 V 211', '', 'gc');
  connector(s, `M960 ${outputTop + 62} V ${contentBottom - 50}`, '', 'gc');
  return { cells, rawV, maskV, ocv, dcv, drec, atlas, cursor, relativePixels };
}
// Project the body-fixed axes first, then lift the entire glyph clear of the roof.
function drawCarHeading(g, axes, project, roof, scale) {
  const [right, down, forward] = axes;
  const apex = project([0, 0, 0]);
  const corners = [[.56, -.36], [.56, .36], [-.56, .36], [-.56, -.36]].map(([a, b]) =>
    project(forward.map((v, i) => v + a * right[i] + b * down[i])));
  const shift = roof - Math.max(apex[1], ...corners.map(p => p[1])) - 3 * scale;
  const lift = ([x, y]) => [x, y + shift];
  window.Q4DStyle.drawF(g, lift(apex), corners.map(lift), null, window.Q4DStyle.FST.ref, scale);
  const vertices = [apex, ...corners], xs = vertices.map(p => p[0]);
  return { centerX: (Math.min(...xs) + Math.max(...xs)) / 2, top: Math.min(...vertices.map(p => p[1])) + shift };
}
function initPipeline() {
  const parts = buildPipeline(); if (!parts) return;
  const card = $('#pipe-card'), pipe = $('#pipe');
  const tabs = $$('.stage-tab', card);
  const order = ['all', 'a', 'b', 'c'];
  let cur = 0, timer = null, replay = null;
  const drawAnim = () => $$('.draw', pipe).forEach(p => {
    const L = p.getTotalLength(); p.style.transition = 'none'; p.style.strokeDasharray = L; p.style.strokeDashoffset = L;
    void p.getBoundingClientRect(); p.style.transition = 'stroke-dashoffset 1.6s cubic-bezier(.3,.7,.2,1) .15s'; p.style.strokeDashoffset = 0;
  });
  function set(i) {
    cur = i; tabs.forEach((t, j) => { t.setAttribute('aria-selected', j === i); const b = t.querySelector('.bar'); if (b) { b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; } });
    pipe.dataset.focus = order[i];
    drawAnim(); clearInterval(replay); replay = setInterval(drawAnim, 2600);   // keep animating inside the section
  }
  const start = () => { clearInterval(timer); timer = setInterval(() => set((cur + 1) % 4), 7000); };
  tabs.forEach((t, i) => t.addEventListener('click', () => { set(i); start(); }));
  set(0);
  onVisible(card, start, .3);
  // live bits: feature shimmer, token pulse, rotating frustum + axes
  const vis = visibility(pipe);
  (function loop(now) {
    requestAnimationFrame(loop);
    if (!vis.on) return;
    const t = now / 1000;
    parts.cells.forEach((c, i) => c.setAttribute('opacity', (.55 + .45 * (.5 + .5 * Math.sin(t * 2.4 - i * .45))).toFixed(2)));
    const video = parts.rawV;
    if (video.readyState < 2 || !video.duration) return;
    if (parts.maskV.readyState >= 2 && Math.abs(parts.maskV.currentTime - video.currentTime) > .05) {
      parts.maskV.currentTime = video.currentTime;
    }
    const frame = Math.min(car.roofs.length - 1, video.currentTime / video.duration * car.roofs.length);
    const next = car.frames.findIndex(f => f > frame);
    const lo = next < 0 ? car.frames.length - 1 : next - 1;
    const hi = next < 0 ? lo : next;
    const fraction = hi === lo ? 0 : (frame - car.frames[lo]) / (car.frames[hi] - car.frames[lo]);
    const position = mixPoint(car.world[lo], car.world[hi], fraction);

    const { g, w, h } = fitCanvas(parts.ocv);
    g.drawImage(video, 0, 0, w, h);
    const rgb = Math.floor(frame);
    const [cx, roof] = mixPoint(roofTrack[rgb], roofTrack[Math.min(rgb + 1, roofTrack.length - 1)], frame - rgb);
    const cameraAxes = carAxes(headingAt(lo, hi, fraction));
    const pinhole = ([x, y, z]) => [w * cx + h * .52 * x / (2.5 + z), h * roof + h * .52 * y / (2.5 + z)];
    drawCarHeading(g, cameraAxes, pinhole, h * roof, .7);

    const pixel = mixPoint(parts.relativePixels[lo], parts.relativePixels[hi], fraction);
    parts.cursor.setAttribute('cx', pixel[0]);
    parts.cursor.setAttribute('cy', pixel[1]);
    if (!parts.drec.naturalWidth || !parts.atlas.naturalWidth) return;
    const target = fitCanvas(parts.dcv);
    const ctx = target.g;
    ctx.save();
    ctx.scale(target.w / 480, target.h / 270);
    ctx.drawImage(parts.drec, 0, 0, 480, 270);
    // Match the upward shift of the D4RT background projection in source pixels.
    ctx.translate(0, -32);
    const project = position => {
      const delta = position.map((v, i) => v - car.view.eye[i]);
      const [x, y, z] = [0, 1, 2].map(i => delta.reduce((sum, v, j) => sum + v * car.view.rotation[j][i], 0));
      return [240 + car.view.focal[0] * x / z, 135 + car.view.focal[1] * y / z];
    };
    ctx.beginPath();
    car.world.slice(0, lo + 1).concat([position]).map(project).forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.stroke();
    ctx.strokeStyle = '#79768d'; ctx.lineWidth = 3; ctx.stroke();
    const box = mixPoint(car.tiles[lo], car.tiles[hi], fraction);
    const [cw, ch] = car.cell;
    const paintCar = (sample, alpha) => {
      const [, , width, height] = car.tiles[sample];
      ctx.globalAlpha = alpha;
      ctx.drawImage(parts.atlas, (sample % 4) * cw, Math.floor(sample / 4) * ch,
        width * 2, height * 2, ...box);
    };
    paintCar(fraction < .5 ? lo : hi, 1);
    paintCar(fraction < .5 ? hi : lo, Math.min(fraction, 1 - fraction));
    ctx.globalAlpha = 1;
    const fromStart = offset => project(car.world[0].map((v, i) => v + .56 * offset[i]));
    const roofY = car.tiles[0][1];
    const frustum = drawCarHeading(ctx, startAxes, fromStart, roofY, 1.7);
    ctx.font = '700 21px ' + FONT;
    const label = 't = 0', pad = 7, labelWidth = ctx.measureText(label).width + 2 * pad;
    const labelX = frustum.centerX - labelWidth / 2, labelY = frustum.top - 8 - 27;
    ctx.fillStyle = 'rgba(250,253,255,.94)';
    ctx.beginPath(); ctx.roundRect(labelX, labelY, labelWidth, 27, 7); ctx.fill();
    ctx.fillStyle = '#365d73'; ctx.textAlign = 'left';
    ctx.fillText(label, labelX + pad, labelY + 20);
    ctx.restore();
  })(performance.now());
}

/* =========================================================
   GROUNDING DEMO — question → grounding → relative trajectory → answer
   ========================================================= */
// world: x right, y up (metres). Camera at (0,-3) facing +y.
const N = 160;
const CAM = { p: [0, -3], h: Math.PI / 2 };
const CAR = Array.from({ length: N + 1 }, (_, i) => [-3.6 + 7.2 * i / N, 1.5]);
const WOMAN = (() => { const out = []; let x = .4, y = -.1; for (let i = 0; i <= N; i++) { const u = i / N, h = (180 + 120 * ss(clamp((u - .3) / .7))) * Math.PI / 180; if (i) { x += Math.cos(h) * 2.4 / N; y += Math.sin(h) * 2.4 / N; } out.push([x, y, h]); } return out; })();
const relTo = (p, o, h) => { const d = [p[0] - o[0], p[1] - o[1]]; return [d[0] * Math.sin(h) - d[1] * Math.cos(h), d[0] * Math.cos(h) + d[1] * Math.sin(h)]; }; // [right, forward]
const GQ = [
  { q: 'From the camera’s view, which way does the <span class="t">car</span> move?', target: 'car', ref: 'cam', mode: 'Dynamic',
    f: [['TARGET', '&lt;SEG&gt; · car', 't'], ['ORIGIN', 'CAM', 'r', 'Dynamic'], ['ORIENTATION', 'CAM', 'r', 'Static · t=0']],
    rel: i => relTo(CAR[i], CAM.p, CAM.h), ans: 'Moving from left to right', why: 'crosses the camera’s view from left to right' },
  { q: 'Relative to where <span class="r">the woman</span> stood and faced at the start, how does the <span class="t">car</span> move?', target: 'car', ref: 'woman0', mode: 'Static',
    f: [['TARGET', '&lt;SEG&gt; · car', 't'], ['ORIGIN', '&lt;SEG&gt; · woman', 'r', 'Static · t=0'], ['ORIENTATION', 'ORIGIN', 'r', 'Static · t=0']],
    rel: i => relTo(CAR[i], WOMAN[0], WOMAN[0][2]), ans: 'From her front to her back', why: 'passes along her right side' },
  { q: 'How does <span class="t">the woman</span> move relative to her own starting pose?', target: 'woman', ref: 'woman0', mode: 'Static',
    f: [['TARGET', '&lt;SEG&gt; · woman', 't'], ['ORIGIN', 'TARGET', 'r', 'Static · t=0'], ['ORIENTATION', 'TARGET', 'r', 'Static · t=0']],
    rel: i => relTo(WOMAN[i], WOMAN[0], WOMAN[0][2]), ans: 'Moving forward, then turning left', why: 'straight ahead, then curving to her left' },
  { q: 'As <span class="r">the woman</span> walks and turns, where is <span class="t">the camera</span> relative to her?', target: 'cam', ref: 'woman', mode: 'Dynamic',
    f: [['TARGET', 'CAM', 't'], ['ORIGIN', '&lt;SEG&gt; · woman', 'r', 'Dynamic'], ['ORIENTATION', 'ORIGIN', 'r', 'Dynamic']],
    rel: i => relTo(CAM.p, WOMAN[i], WOMAN[i][2]), ans: 'From her left to her front', why: 'the camera stays put; she turns toward it' },
];
function initGroundDemo() {
  const root = $('#gd'); if (!root) return;
  const tabs = $('#gd-tabs'), fields = $('#gd-fields'), ans = $('#gd-ans'), why = $('#gd-why');
  const cw = $('#gd-world'), cr = $('#gd-rel'), play = $('#gd-play'), slider = $('#gd-t');
  let qi = 0, t = 0, playing = !REDUCED, user = false, last = performance.now(), loops = 0;
  tabs.innerHTML = GQ.map((Q, i) => `<button type="button" class="gd-tab" aria-pressed="${i === 0}"><span class="n">Q${i + 1}</span><span class="tx">${Q.q}</span></button>`).join('');
  function setQ(i) {
    qi = i; const Q = GQ[i];
    $$('.gd-tab', tabs).forEach((b, j) => b.setAttribute('aria-pressed', j === i));
    fields.innerHTML = Q.f.map(([k, v, c, m], j) => `<div class="gf" style="--d:${j * 90}ms"><span class="k">${k}</span><span class="pill ${c}">${v}</span>${m ? `<span class="pill m">${m}</span>` : ''}</div>`).join('');
    ans.textContent = Q.ans; why.textContent = Q.why;
    root.classList.remove('swap'); void root.offsetWidth; root.classList.add('swap');
    t = 0;
  }
  $$('.gd-tab', tabs).forEach((b, i) => b.addEventListener('click', () => setQ(i)));
  setQ(0);
  const pauseI = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
  const playI = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>';
  play.innerHTML = playing ? pauseI : playI;
  play.addEventListener('click', () => { playing = !playing; play.innerHTML = playing ? pauseI : playI; });
  slider.addEventListener('input', () => { t = slider.value / 1000; playing = false; play.innerHTML = playI; });

  function drawWorld() {
    const { g, w, h } = fitCanvas(cw); g.clearRect(0, 0, w, h);
    const S = Math.min(w / 8.6, h / 7), cx = w / 2, cy = h * .42;
    const P = p => [cx + p[0] * S, cy - p[1] * S];
    // ground
    g.fillStyle = '#eef7f1'; g.fillRect(0, 0, w, h);
    const ry0 = P([0, 2.05])[1], ry1 = P([0, .95])[1];
    g.fillStyle = '#f8f2ec'; g.fillRect(0, ry0 - S * .25, w, S * .25); g.fillRect(0, ry1, w, S * .25);
    g.fillStyle = '#ebe7f2'; g.fillRect(0, ry0, w, ry1 - ry0);
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.setLineDash([12, 10]); g.beginPath(); g.moveTo(0, (ry0 + ry1) / 2); g.lineTo(w, (ry0 + ry1) / 2); g.stroke(); g.setLineDash([]);
    treeTD(g, ...P([-3.4, -2.2]), S * .42); treeTD(g, ...P([3.3, -1.9]), S * .5); treeTD(g, ...P([3.6, 2.6]), S * .34); treeTD(g, ...P([-3.6, 2.6]), S * .3);
    const Q = GQ[qi], n = Math.round(t * N);
    const isT = k => Q.target === k;
    // trails of moving entities
    const trailOf = (arr, col, k) => {
      const pts = arr.map(p => P(p));
      if (isT(k)) trail(g, pts, n, { w: 3 }); else { g.strokeStyle = col; g.lineWidth = 1.4; g.setLineDash([2, 5]); g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); g.setLineDash([]); }
    };
    trailOf(CAR, '#e6c2ad', 'car'); trailOf(WOMAN, '#d6cbf6', 'woman');
    // reference viewpoint (blue-teal glow + label) and target (peach glow + label); everything else dimmed
    const scr = a => -a; // world heading (y up) → screen angle (y down)
    const fz = S * .62, wm = WOMAN[n];
    const glow = (p, r, col) => { const gr = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], r); gr.addColorStop(0, col); gr.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); g.fillStyle = gr; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); };
    const pill = (x, y, text, bg, fg) => { g.font = `700 10px ${FONT}`; const tw = g.measureText(text).width + 14; g.fillStyle = bg; g.beginPath(); g.roundRect(x - tw / 2, y - 9, tw, 18, 9); g.fill(); g.fillStyle = fg; g.textAlign = 'center'; g.fillText(text, x, y + 3.5); };
    const refPose = Q.ref === 'cam' ? [CAM.p, CAM.h] : Q.ref === 'woman0' ? [WOMAN[0], WOMAN[0][2]] : [wm, wm[2]];
    const RP = P(refPose[0]);
    glow(RP, S * .95, 'rgba(143,181,201,.45)');
    // camera (as an entity)
    const camRole = Q.ref === 'cam' ? 'ref' : isT('cam') ? 'tgt' : 'none';
    if (camRole === 'tgt') glow(P(CAM.p), S * .8, 'rgba(240,149,106,.4)');
    drawFrustum(g, ...P(CAM.p), scr(CAM.h), fz * (camRole === 'none' ? .75 : 1), camRole === 'ref' ? PAL.ref : camRole === 'tgt' ? PAL.tgt : PAL.gray, camRole === 'none' ? .45 : 1);
    if (Q.ref === 'woman0') drawFrustum(g, ...P(WOMAN[0]), scr(WOMAN[0][2]), fz, PAL.ref);
    if (Q.ref === 'woman') drawFrustum(g, ...P(wm), scr(wm[2]), fz, PAL.ref);
    // moving entities
    const involved = k => isT(k) || (k === 'woman' && (Q.ref === 'woman' || isT('woman')));
    if (isT('car')) glow(P(CAR[n]), S * .75, 'rgba(240,149,106,.45)');
    if (isT('woman')) glow(P(wm), S * .7, 'rgba(240,149,106,.45)');
    g.save(); g.globalAlpha = involved('car') ? 1 : .4; carTD(g, ...P(CAR[n]), 0, S / 34); g.restore();
    personTD(g, ...P(wm), scr(wm[2]), S * .26, '#c3b2f6', '#6f5b82', involved('woman') ? 1 : .4);
    // labels
    // labels: try above/below first, fall back to the sides so they never overlap each other or the entities
    const tp = isT('car') ? P(CAR[n]) : isT('woman') ? P(wm) : P(CAM.p);
    const rTxt = Q.mode === 'Static' ? 'REFERENCE · t=0' : 'REFERENCE';
    g.font = `700 10px ${FONT}`;
    const box = (x, y, t) => { const w2 = (g.measureText(t).width + 14) / 2; return [x - w2, y - 9, x + w2, y + 9]; };
    const hit = (a, b) => !(a[2] < b[0] - 4 || b[2] < a[0] - 4 || a[3] < b[1] - 4 || b[3] < a[1] - 4);
    const near = (b, p, r) => p[0] > b[0] - r && p[0] < b[2] + r && p[1] > b[1] - r && p[1] < b[3] + r;
    const fwdPt = (p, hh, L) => [p[0] + Math.cos(-hh) * L, p[1] + Math.sin(-hh) * L];
    const OBS = [P(CAM.p), fwdPt(P(CAM.p), CAM.h, fz * .6), fwdPt(P(CAM.p), CAM.h, fz), RP, fwdPt(RP, refPose[1], fz * .6), fwdPt(RP, refPose[1], fz), tp, P(CAR[n]), P(wm)];
    const clear = b => OBS.every(o => !near(b, o, 12));
    const off = S * .7;
    const cands = (p, t) => [[p[0], p[1] - off], [p[0], p[1] + off], [p[0] - off - 40, p[1]], [p[0] + off + 40, p[1]], [p[0] - off - 40, p[1] - off], [p[0] + off + 40, p[1] + off], [p[0], p[1] + off * 1.7], [p[0], p[1] - off * 1.7]].map(([x, y]) => [Math.max(46, Math.min(w - 46, x)), Math.max(14, Math.min(h - 14, y))]);
    const tC = cands(tp, 'TARGET'), rC = cands(RP, rTxt);
    let best = null;
    for (const a of tC) { for (const b of rC) { const A = box(...a, 'TARGET'), B = box(...b, rTxt); if (hit(A, B) || !clear(A) || !clear(B)) continue; best = [a, b]; break; } if (best) break; }
    if (!best) best = [tC[0], rC[1]];
    pill(...best[0], 'TARGET', '#f0956a', '#fff');
    pill(...best[1], rTxt, '#5f8fa8', '#fff');
  }
  const REFLAB = ['Camera', 'woman · t=0', 'woman · t=0', 'woman (moving)'];
  function drawRel() {
    const { g, w, h } = fitCanvas(cr); g.clearRect(0, 0, w, h);
    const Q = GQ[qi], R = []; for (let i = 0; i <= N; i += 4) R.push(Q.rel(i));
    window.Q4DPlane.draw(g, w, h, R.map(([r, f]) => [r, 0, f]), t, { noEnds: true, refLabel: REFLAB[qi], samples: R.filter((_, i) => i > 0 && i < R.length - 1 && i % 4 === 0).map(([r, f]) => [r, 0, f]) });
  }
  const vis = visibility(root);
  (function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    if (!vis.on) return;
    if (playing) {
      t += dt / 4.2;
      if (t >= 1.25) { t = 0; loops++; if (!user) setQ((qi + 1) % GQ.length); }
      slider.value = Math.round(Math.min(1, t) * 1000);
    }
    const keep = t; t = Math.min(1, t); drawWorld(); drawRel(); t = keep;
  })(performance.now());
}

/* =========================================================
   MOTIVATION — real tennis clip, two reference frames
   ========================================================= */
// Rcam(t=0): rows are the camera's axes in the player's starting frame (from the reconstruction)
const RCAM0 = [[-0.0163, -0.0741, -0.9971], [-0.2431, 0.9676, -0.0679], [0.9699, 0.2413, -0.0338]];
function initTennis() {
  const root = $('#tennis'); const D = window.GEO && window.GEO.tennis; if (!root || !D || !window.Q4DPlane) return;
  const vid = $('#tn-video'), cv = $('#tn-plot'), ans = $('#tn-ans'), q = $('#tn-q'), fr = $('#tn-fr');
  const toCam = p => RCAM0.map(r => r[0] * p[0] + r[1] * p[1] + r[2] * p[2]);
  const up = p => [p[0], -p[1] * .6, p[2]];
  const CUT = .82; // the last ~18% of the clip turns back on itself; keep the clear backward motion
  const cutC = arr => arr.slice(0, Math.round(CUT * (arr.length - 1)) + 1);
  const cutQ = arr => arr.filter((_, i) => i / (arr.length - 1) <= CUT + 1e-6);
  const F = {
    player: { curve: cutC(D.curve).map(up), samples: cutQ(D.q).map(up), ans: 'Backwards.', q: 'Player’s Starting Coordinate', lab: 'Player · t=0' },
    cam: { curve: cutC(D.curve).map(toCam).map(up), samples: cutQ(D.q).map(toCam).map(up), ans: 'To the right.', q: 'Camera’s Starting Coordinate', lab: 'Camera · t=0' },
  };
  let mode = 'player', auto = true;
  const btns = $$('#tn-seg button');
  function set(m) {
    mode = m; btns.forEach(b => b.setAttribute('aria-pressed', b.dataset.f === m));
    ans.textContent = F[m].ans; q.textContent = F[m].q; q.classList.toggle('cam', m === 'cam');
    ans.classList.remove('pop'); void ans.offsetWidth; ans.classList.add('pop');
  }
  btns.forEach(b => b.addEventListener('click', () => { set(b.dataset.f); prev = 99; vid.currentTime = 0; vid.play().catch(() => {}); }));
  let loops = 0, prev = 0;
  let holding = false;
  vid.addEventListener('timeupdate', () => { if (!holding && vid.duration && vid.currentTime > CUT * vid.duration) { holding = true; vid.pause(); setTimeout(() => { holding = false; prev = 99; vid.currentTime = 0; if (auto) set(mode === 'player' ? 'cam' : 'player'); vid.play().catch(() => {}); }, 800); return; }
    if (vid.currentTime + .05 < prev) { loops++; }
    prev = vid.currentTime;
  });
  vid.defaultPlaybackRate = vid.playbackRate = .6;
  vid.addEventListener('play', () => { vid.playbackRate = .6; });
  new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) vid.play().catch(() => {}); else vid.pause(); }), { threshold: .2 }).observe(root);
  const vis = visibility(root);
  (function loop() {
    requestAnimationFrame(loop);
    if (!vis.on) return;
    const p = holding ? 1 : vid.duration ? Math.min(1, vid.currentTime / (vid.duration * CUT)) : 0;
    fr.textContent = `frame ${Math.min(75, 1 + Math.floor(p * CUT * 75))} / 75`;
    const { g, w, h } = fitCanvas(cv); g.clearRect(0, 0, w, h);
    window.Q4DPlane.draw(g, w, h, F[mode].curve, p, { refLabel: F[mode].lab, samples: F[mode].samples, noEnds: true });
    // world view: camera at the origin, player starting ~3 m in front; both reference poses shown, the chosen one highlighted
    const wv = fitCanvas($('#tn-world')); wv.g.clearRect(0, 0, wv.w, wv.h);
    const P0 = [0, 0, 3], pf = toCam([0, 0, 1]), pyaw = Math.atan2(pf[0], pf[2]);
    const S = window.Q4DStyle.FST, worldC = cutC(D.curve).map(toCam).map(q => up([q[0] + P0[0], q[1], q[2] + P0[2]]));
    window.Q4DPlane.draw(wv.g, wv.w, wv.h, worldC, p, { refLabel: 'Camera', refStyle: mode === 'cam' ? S.ref : S.gray, axes: false, samples: null, frusta: [{ pos: P0, yaw: pyaw, style: mode === 'player' ? 'ref' : 'gray', scale: .85 }], ink: '#a6a2b8', tint: 'gray', noEnds: true });
  })();
}

/* ---------------- boot ---------------- */
const safe = (name, fn) => { try { fn(); } catch (e) { console.error('[' + name + ']', e); } };
safe('tennis', initTennis);
safe('motivation', initMotivation);
safe('finding', initFinding);
safe('pipeline', initPipeline);
safe('ground', initGroundDemo);
})();
