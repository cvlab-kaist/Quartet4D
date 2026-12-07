/* Quartet4D project page — interactions & figures */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const GEO = window.GEO || {};
const DPR = Math.min(2, window.devicePixelRatio || 1);
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const NS = 'http://www.w3.org/2000/svg';
const COL = {
  violet: '#8b72e0', violetD: '#5f48b8', violetM: '#a993ef', violetS: '#ddd2fb', lav: '#f4effe',
  orange: '#f0956a', orangeS: '#f8c6a6', blue: '#6f9fe6', blueD: '#6f9fe6', teal: '#6cc3b4',
  ink: '#1a1730', ink2: '#3c3852', muted: '#6b6782', faint: '#9a96ad', line: '#e8e4f1', bg: '#fbfafd',
  ours: '#9b84ec', gsm: '#f5b38f', geosr: '#8fd3c5', zs: '#c3cee0', sft: '#d3d6df', world: '#eeb0c8',
  zero: '#e4e1ec', mllm4d: '#bfdcc6',
};
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const svg = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
};
function fitCanvas(cv) {
  const r = cv.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
  if (cv.width !== w * DPR || cv.height !== h * DPR) { cv.width = w * DPR; cv.height = h * DPR; }
  const g = cv.getContext('2d');
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  return { g, w, h };
}
// run fn once when el enters viewport
function onVisible(el, fn, threshold = .25) {
  if (!el) return;
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { fn(); io.disconnect(); } }), { threshold });
  io.observe(el);
}
// track visibility (for pausing animation loops)
function visibility(el) {
  const st = { on: false };
  new IntersectionObserver(es => es.forEach(e => { st.on = e.isIntersecting; }), { threshold: 0 }).observe(el);
  return st;
}

/* ---------------- tooltip ---------------- */
const tip = $('#tip');
function showTip(html, x, y) {
  tip.innerHTML = html; tip.style.opacity = 1;
  const r = tip.getBoundingClientRect();
  let tx = x + 14, ty = y - r.height - 10;
  if (tx + r.width > innerWidth - 8) tx = x - r.width - 14;
  if (ty < 8) ty = y + 16;
  tip.style.left = tx + 'px'; tip.style.top = ty + 'px';
}
const hideTip = () => { tip.style.opacity = 0; };
function bindTip(el, html) {
  el.addEventListener('mousemove', e => showTip(typeof html === 'function' ? html() : html, e.clientX, e.clientY));
  el.addEventListener('mouseleave', hideTip);
}

/* ---------------- nav + reveal + counters ---------------- */
const nav = $('#nav');
addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 8), { passive: true });
const links = $$('.nav-links a');
const secIO = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) links.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id));
}), { rootMargin: '-45% 0px -50% 0px' });
$$('main section[id]').forEach(s => secIO.observe(s));

const revIO = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); revIO.unobserve(e.target); }
}), { threshold: .12, rootMargin: '0px 0px -40px 0px' });
$$('.reveal').forEach((el, i) => { el.style.transitionDelay = (i % 4) * 60 + 'ms'; revIO.observe(el); });

$$('[data-count]').forEach(el => onVisible(el, () => {
  const to = +el.dataset.count, t0 = performance.now(), dur = 1200;
  const step = now => {
    const p = clamp((now - t0) / dur);
    el.textContent = (to * ease(p)).toFixed(1);
    if (p < 1) requestAnimationFrame(step);
  };
  if (REDUCED) el.textContent = to.toFixed(1); else requestAnimationFrame(step);
}, .6));

$$('.stat[data-o]').forEach(el => onVisible(el, () => {
  const [o, b, mx] = [+el.dataset.o, +el.dataset.b, +el.dataset.max];
  const [io, ib] = $$('.cmp i', el);
  io.style.setProperty('--w', (o / mx * 100).toFixed(1)); ib.style.setProperty('--w', (b / mx * 100).toFixed(1));
}, .5));

/* =========================================================
   HERO — 4D point cloud of the forest runner (three.js)
   ========================================================= */
function initHero() {
  const host = $('#hero-gl'), ov = $('#hero-ov'), stage = $('#hero-stage');
  const F = GEO.forest;
  const fallback = () => {
    host.innerHTML = '<img src="static/img/forest_poster.jpg" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:24px">';
    ['#hero-q', '#hero-a'].forEach(s => $(s).classList.add('on'));
  };
  if (!window.THREE || !window.FOREST_B64 || !F) return fallback();
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: false }); }
  catch (e) { return fallback(); }
  renderer.setPixelRatio(DPR);
  host.appendChild(renderer.domElement);

  // decode quantized cloud
  const bin = atob(window.FOREST_B64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const dv = new DataView(u8.buffer);
  const n = dv.getUint32(0, true);
  const mn = [0, 1, 2].map(i => dv.getFloat32(4 + i * 4, true));
  const mx = [0, 1, 2].map(i => dv.getFloat32(16 + i * 4, true));
  const q = new Uint16Array(u8.buffer.slice(28, 28 + n * 6));
  const rgb = new Uint8Array(u8.buffer, 28 + n * 6, n * 3);
  const xyz = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) { const a = i % 3; xyz[i] = mn[a] + (q[i] / 65535) * (mx[a] - mn[a]); }

  const scene = new THREE.Scene(), sceneDyn = new THREE.Scene();
  renderer.autoClear = false;
  const cam = new THREE.PerspectiveCamera(21, 1, .05, 100);
  cam.up.set(0, -1, 0);
  const vs = 'attribute vec3 col;varying vec3 vc;uniform float size,H,mn,mx;void main(){vc=col;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(size*H/-p.z,mn,mx);}';
  const fs = 'varying vec3 vc;uniform float fade,ta,alpha;uniform vec3 tint;void main(){vec2 d=gl_PointCoord-.5;if(dot(d,d)>.25)discard;vec3 c=mix(vc,tint,ta);c=mix(c,vec3(1.),fade);gl_FragColor=vec4(c,alpha);}';
  const mats = {};
  for (const gr of F.groups) {
    const ge = new THREE.BufferGeometry();
    ge.setAttribute('position', new THREE.BufferAttribute(xyz.subarray(gr.o * 3, (gr.o + gr.n) * 3), 3));
    ge.setAttribute('col', new THREE.BufferAttribute(rgb.subarray(gr.o * 3, (gr.o + gr.n) * 3), 3, true));
    const m = new THREE.ShaderMaterial({
      uniforms: { size: { value: .03 }, fade: { value: 0 }, tint: { value: new THREE.Color('#fff') }, ta: { value: 0 }, alpha: { value: 1 }, H: { value: 600 }, mn: { value: 1.5 }, mx: { value: 8 } },
      vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: true,
    });
    const pt = new THREE.Points(ge, m); pt.frustumCulled = false; (gr.t == null ? scene : sceneDyn).add(pt);
    mats[gr.t == null ? 'bg' : gr.t] = m;
  }
  const RUN = [1, 4, 7, 9, 11, 13, 16];
  const TINT = ['#f2a982', '#eab79c', '#a7d6c9', '#86cfc4', '#93b8ec', '#a8a4ee', '#9b7fe6'];

  // smooth centroid path
  const cent = F.centroids;
  const curve = new THREE.CatmullRomCurve3(cent.map(p => new THREE.Vector3(...p)), false, 'centripetal');
  const path = curve.getPoints(200).map(v => [v.x, v.y, v.z]);
  const at = u => { const v = curve.getPoint(clamp(u)); return [v.x, v.y, v.z]; };
  const yawAt = k => { const u = clamp((k - 1) / 15, .12, .74); const a = at(u - .12), b = at(u + .12); return Math.atan2(b[0] - a[0], b[2] - a[2]); }; // running direction, as in the video teaser
  const CY = F.cambasis.map(B => Math.atan2(B[0][2], B[2][2])); // observer heading per step

  // camera orbit state
  const cm = cent.reduce((a, p) => [a[0] + p[0] / cent.length, a[1] + p[1] / cent.length, a[2] + p[2] / cent.length], [0, 0, 0]);
  const target = new THREE.Vector3(cm[0] + .15, cm[1] + .05, cm[2] - .3);
  let az = 14, el = 22, dist = 10, dragAz = 0, dragEl = 0, dragging = false, lx = 0, ly = 0, lastInteract = -1e9;
  stage.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; ly = e.clientY; stage.setPointerCapture(e.pointerId); stage.style.cursor = 'grabbing'; });
  stage.addEventListener('pointermove', e => {
    if (!dragging) return;
    dragAz += (e.clientX - lx) * .35; dragEl = clamp(dragEl + (e.clientY - ly) * .25, -18, 40);
    lx = e.clientX; ly = e.clientY; lastInteract = performance.now();
  });
  const up = () => { dragging = false; stage.style.cursor = 'grab'; };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.style.cursor = 'grab'; stage.style.touchAction = 'pan-y';

  let W = 0, H = 0, og;
  function resize() {
    const r = stage.getBoundingClientRect(); W = r.width; H = r.height;
    renderer.setSize(W, H, false);
    renderer.domElement.style.width = W + 'px'; renderer.domElement.style.height = H + 'px';
    cam.aspect = W / H; cam.updateProjectionMatrix();
    for (const k in mats) mats[k].uniforms.H.value = H * DPR;
    og = fitCanvas(ov).g;
  }
  resize(); addEventListener('resize', resize);

  const v3 = new THREE.Vector3();
  const proj = p => { v3.set(p[0], p[1], p[2]).project(cam); if (v3.z > 1) return null; return [(v3.x * .5 + .5) * W, (.5 - v3.y * .5) * H]; };
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  function frustum(g, pos, yaw, s, col, alpha) {
    const f = [Math.sin(yaw), 0, Math.cos(yaw)], r = [Math.cos(yaw), 0, -Math.sin(yaw)], d = [0, 1, 0];
    const at = (a, b, c) => add(pos, add(mul(f, c * s), add(mul(r, a * s), mul(d, b * s))));
    const P = proj(pos), Q = [[.62, -.42], [.62, .42], [-.62, .42], [-.62, -.42]].map(([a, b]) => proj(at(a, b, 1)));
    const T = [proj(at(.22, -.42, 1)), proj(at(0, -.68, 1)), proj(at(-.22, -.42, 1))];
    if (!P || Q.some(x => !x) || T.some(x => !x) || !window.Q4DStyle) return;
    const S = window.Q4DStyle;
    S.drawF(g, P, Q, T, col === '#f0956a' ? S.FST.tgt : S.FST.ref, 1, alpha);
  }

  const vis = visibility(stage);
  const qEl = $('#hero-q'), aEl = $('#hero-a');
  const T0 = performance.now(), LOOP = 11000;
  const HERO_T = new URLSearchParams(location.search).has('heroT') ? +new URLSearchParams(location.search).get('heroT') : null; // still frame for previews
  function frame(now) {
    requestAnimationFrame(frame);
    if (!vis.on && now - T0 > 500) return;
    const t = HERO_T != null ? HERO_T : REDUCED ? .85 : ((now - T0) % LOOP) / LOOP;
    // gentle auto-orbit, relaxed toward drag offsets
    const idle = now - lastInteract > 2500;
    if (idle && !dragging) { dragAz *= .985; dragEl *= .985; }
    const A = (az + Math.sin(now / 5200) * 14 + dragAz) * Math.PI / 180, E = (el + Math.sin(now / 7000) * 3 + dragEl) * Math.PI / 180;
    cam.position.set(target.x + dist * Math.sin(A) * Math.cos(E), target.y - dist * Math.sin(E), target.z - dist * Math.cos(A) * Math.cos(E));
    cam.lookAt(target); cam.updateMatrixWorld();

    // point groups
    const bg = mats.bg.uniforms; bg.fade.value = .3; bg.size.value = .085; bg.mn.value = 2; bg.mx.value = 9;
    const reveal = clamp(t / .62);
    for (let k = 1; k <= 16; k++) {
      const m = mats[k]; if (!m) continue;
      const i = RUN.indexOf(k), u = m.uniforms;
      if (i < 0) { u.alpha.value = 0; m.visible = false; continue; }
      const p = clamp(reveal * (RUN.length + .6) - i);
      const fadeOut = t > .9 ? clamp((t - .9) / .1) : 0;
      u.alpha.value = p * (1 - fadeOut); u.fade.value = (1 - p) * .9; u.tint.value.set(TINT[i]); u.ta.value = .55;
      u.size.value = .09; u.mn.value = 2.6; u.mx.value = 12;
    }
    qEl.classList.toggle('on', t > .04 && t < .93); aEl.classList.toggle('on', t > .64 && t < .93);
    renderer.clear(); renderer.render(scene, cam); renderer.clearDepth(); renderer.render(sceneDyn, cam);

    // overlay: character path (reference), character frames, observer (target) + p_t − o_t vectors
    const g = og; g.clearRect(0, 0, W, H);
    const fadeOut = t > .9 ? 1 - clamp((t - .9) / .1) : 1;
    const nP = Math.floor(clamp(reveal * 1.05) * (path.length - 1));
    g.lineCap = 'round'; g.lineJoin = 'round';
    // observer = the question's target: its real per-frame pose (it barely translates but pans ~36° to follow the runner)
    const lerpA = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
    const OB = [[-.12, .42, .42], [-.55, .36, .5], [-.95, .42, .72]], OY = [14, 0, -14].map(d => d * Math.PI / 180);
    const camAt = u => { const x = clamp(u) * 2, i = Math.min(1, Math.floor(x)), f = x - i; return lerpA(OB[i], OB[i + 1], f); };
    const camYaw = u => { const x = clamp(u) * 2, i = Math.min(1, Math.floor(x)), f = x - i; return OY[i] + (OY[i + 1] - OY[i]) * f; };
    const lift = [0, -.05, 0];
    const visible = i => clamp((reveal * (RUN.length + .6) - i - .3) * 2);
    let last = -1;
    RUN.forEach((k, i) => { if (visible(i) > 0) last = i; });
    // p_t − o_t: character pose at step k  ↔  observer at the same step
    RUN.forEach((k, i) => {
      const p = visible(i); if (p <= 0) return;
      const A2 = proj(add(at((k - 1) / 15), [0, -.62, 0])), B2 = proj(add(camAt((k - 1) / 15), lift)); if (!A2 || !B2) return;
      const cur = i === last;
      g.globalAlpha = fadeOut * ease(p) * (cur ? 1 : .7);
      const lg = g.createLinearGradient(...A2, ...B2); lg.addColorStop(0, '#4f7f9c'); lg.addColorStop(1, '#d9673a');
      g.lineCap = 'round'; g.strokeStyle = lg; g.lineWidth = cur ? 1.5 : 1.1; g.setLineDash([3, 4]);
      g.beginPath(); g.moveTo(...A2); g.lineTo(...B2); g.stroke(); g.setLineDash([]);
      g.globalAlpha = 1;
    });
    RUN.forEach((k, i) => {
      const p = visible(i); if (p <= 0) return;
      frustum(g, add(at((k - 1) / 15), [0, -.62, 0]), yawAt(k), .22 * (0.6 + .4 * p), '#9b7fe6', p * fadeOut * .95);
    });
    // observer: faint ghosts at past steps, solid at the current step
    const uNow0 = clamp(reveal);
    RUN.forEach(k => { const u = (k - 1) / 15, a = ease(clamp((uNow0 - u) / .12)); if (a <= .01) return; frustum(g, add(camAt(u), lift), camYaw(u), .15, '#f0956a', fadeOut * a * .45); });
    const uNow = clamp(reveal);
    {
      const tr = []; for (let i = 0; i <= 30; i++) { const q = proj(add(camAt(i / 30 * uNow), [0, .12, 0])); if (q) tr.push(q); }
      if (tr.length > 2) { g.globalAlpha = fadeOut * .9; g.lineCap = 'round'; g.lineJoin = 'round';
        g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 4; g.beginPath(); tr.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.stroke();
        g.strokeStyle = '#f5b896'; g.lineWidth = 1.8; g.beginPath(); tr.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.stroke();
        const a = tr[tr.length - 2], b = tr[tr.length - 1], an = Math.atan2(b[1] - a[1], b[0] - a[0]);
        g.fillStyle = '#ec8f62'; g.beginPath(); g.moveTo(b[0] + Math.cos(an) * 7, b[1] + Math.sin(an) * 7); g.lineTo(b[0] + Math.cos(an + 2.5) * 6, b[1] + Math.sin(an + 2.5) * 6); g.lineTo(b[0] + Math.cos(an - 2.5) * 6, b[1] + Math.sin(an - 2.5) * 6); g.closePath(); g.fill(); g.globalAlpha = 1; }
    }
    const camNow = add(camAt(uNow), lift);
    frustum(g, camNow, camYaw(uNow), .2, '#f0956a', fadeOut);
    const C2 = proj(camNow);
    if (C2) {
      g.globalAlpha = fadeOut; g.font = '700 11px Google Sans, Inter, sans-serif'; g.textAlign = 'center';
      const tw = g.measureText('OBSERVER · TARGET').width + 16;
      const lx = Math.max(tw / 2 + 8, Math.min(W - tw / 2 - 8, C2[0] + 10)), ly = C2[1] - 46;
      g.fillStyle = 'rgba(255,255,255,.92)'; g.beginPath(); g.roundRect(lx - tw / 2, ly - 10, tw, 20, 10); g.fill();
      g.fillStyle = '#c9733f'; g.fillText('OBSERVER · TARGET', lx, ly + 4); g.globalAlpha = 1;
    }
    drawRelInset(reveal, fadeOut);
  }
  // relative trajectory of the observer in the character's frame: x_t = C_tᵀ(p_t − o_t)
  const relCv = $('#hero-rel');
  // relative trajectory of the observer in the character's frame (illustrative arc from the video teaser): front → left
  const ARC = (() => { const C = [[.12, 1.55], [-.75, 1.28], [-1.28, .62], [-1.38, -.02]], out = [];
    for (let i = 0; i < C.length - 1; i++) { const p0 = C[Math.max(0, i - 1)], p1 = C[i], p2 = C[i + 1], p3 = C[Math.min(C.length - 1, i + 2)];
      for (let k = 0; k < 20; k++) { const t = k / 20, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map(j => .5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3))); } }
    out.push(C[C.length - 1]); return out; })();
  const REL = ARC;
  function drawRelInset(prog, alpha) {
    if (!relCv || !window.Q4DPlane) return;
    const { g, w, h } = fitCanvas(relCv); g.clearRect(0, 0, w, h);
    const look = q => Math.atan2(-q[0], -q[1]); // observer frusta face the character
    const n = REL.length - 1, at3 = m => REL[Math.round(m * n)];
    const fr = [0, .5, 1].filter(m => m <= prog + 1e-3).map(m => ({ pos: [at3(m)[0], 0, at3(m)[1]], yaw: look(at3(m)), alpha: .45 }));
    const cur = at3(clamp(prog)); fr.push({ pos: [cur[0], 0, cur[1]], yaw: look(cur), scale: .9 });
    g.globalAlpha = alpha;
    window.Q4DPlane.draw(g, w, h, REL.map(([x, z]) => [x, 0, z]), prog, { mini: true, az: -.12, el: .7, pad: .1, frusta: fr, axes: true });
    g.globalAlpha = 1;
  }


  requestAnimationFrame(frame);
}

/* =========================================================
   MOTIVATION — same motion, different perspectives
   ========================================================= */
function initPerspective() {
  const car = $('#car'), axes = $('#axes'), pans = $('#pans'), pname = $('#pname');
  const cA = $('#coneA'), cB = $('#coneB');
  let who = 'A';
  function drawAxes() {
    const A = who === 'A';
    const y0 = A ? 242 : 58, col = A ? '#7a60d6' : '#5f8fdc', mk = A ? 'url(#ah-a)' : 'url(#ah-b)';
    axes.innerHTML = '';
    // right-hand axis of the selected person
    const x1 = A ? 286 : 234, x2 = A ? 340 : 180;
    svg('line', { x1, y1: y0, x2, y2: y0, stroke: col, 'stroke-width': 3, 'stroke-linecap': 'round', 'marker-end': mk }, axes);
    const tr = svg('text', { x: x2 + (A ? 8 : -8), y: y0 + 4, 'font-size': 12, 'font-weight': 700, fill: col, 'text-anchor': A ? 'start' : 'end' }, axes);
    tr.textContent = (A ? 'A' : 'B') + '’s right';
    // speech bubble on the other side
    const bx = A ? 150 : 290, by = A ? 220 : 40, w = 80, h = 30;
    const g = svg('g', { class: 'bubble' }, axes);
    const tail = A ? `M${bx + w - 6} ${by + h - 8} L${bx + w + 12} ${by + h + 2} L${bx + w - 18} ${by + h}Z` : `M${bx + 6} ${by + 8} L${bx - 12} ${by - 2} L${bx + 18} ${by}Z`;
    svg('path', { d: tail, fill: '#fff', stroke: col, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }, g);
    svg('rect', { x: bx, y: by, width: w, height: h, rx: 13, fill: '#fff', stroke: col, 'stroke-width': 1.5 }, g);
    svg('rect', { x: bx + 2, y: by + 2, width: w - 4, height: h - 4, rx: 11, fill: '#fff' }, g);
    const bt = svg('text', { x: bx + w / 2, y: by + 20, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700, fill: col }, g);
    bt.textContent = A ? '“Right!”' : '“Left!”';
    cA.style.opacity = A ? 1 : .18; cB.style.opacity = A ? .18 : 1;
    $('#pA .halo').setAttribute('opacity', A ? .18 : 0);
    $('#pB .halo').setAttribute('opacity', A ? 0 : .18);
  }
  $$('.persp-card .seg button').forEach(b => b.addEventListener('click', () => {
    who = b.dataset.p;
    $$('.persp-card .seg button').forEach(x => x.setAttribute('aria-pressed', x === b));
    pname.textContent = who; pans.textContent = who === 'A' ? 'Right' : 'Left';
    pans.classList.remove('pop'); void pans.offsetWidth; pans.classList.add('pop');
    drawAxes();
  }));
  drawAxes();
  // auto toggle until the user interacts
  let auto = true;
  $$('.persp-card .seg button').forEach(b => b.addEventListener('pointerdown', () => { auto = false; }));
  const vis = visibility(car.ownerSVGElement);
  const t0 = performance.now();
  let lastFlip = 0;
  (function loop(now) {
    requestAnimationFrame(loop);
    if (!vis.on) return;
    const u = ((now - t0) % 3600) / 3600;
    const x = lerp(-40, 560, clamp(u / .92));
    car.setAttribute('transform', `translate(${x} 150)`);
    if (auto && now - lastFlip > 7200 && u > .95) {
      lastFlip = now;
      const nb = $(`.persp-card .seg button[data-p="${who === 'A' ? 'B' : 'A'}"]`); nb.click();
    }
  })(t0);
}

/* =========================================================
   CONTROLLED STUDY — line chart
   ========================================================= */
const STUDY = {
  steps: [80, 160, 240, 320, 400, 480, 560, 640, 720, 800],
  series: [
    { k: 'no', name: 'Video + Question', desc: 'video + question only (SFT)', col: '#cfd2dc', peak: 77.3, v: [73.3, 75.4, 75.5, 77.3, 76.7, 77, 76.6, 76.7, 75.9, 77.1] },
    { k: 'wo', name: 'World Trajectory', desc: 'target positions in first-camera coordinates', col: '#eeb0c8', peak: 78.3, v: [71.6, 76.4, 76.8, 78.3, 77.5, 77.2, 77.3, 77.2, 77.3, 76.7] },
    { k: 'wor', name: 'World Path + Origin + R', desc: '+ reference origin & rotation as extra inputs', col: '#9fc3e8', peak: 77.9, v: [72.7, 76.3, 75.2, 77.9, 77.8, 77.1, 77.5, 77, 76.8, 76.6] },
    { k: 'rel', name: 'Question-aligned Trajectory', desc: 'same motion, expressed in the question’s coordinate', col: '#c4a5ff', peak: 87.1, v: [75.9, 78, 81.8, 83.4, 83.8, 85.1, 84.6, 86, 86.7, 87.1] },
  ],
};
function initStudy() {
  const host = $('#study-chart');
  const W = 620, H = 300, m = { l: 40, r: 64, t: 14, b: 38 };
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, style: 'width:100%;height:auto;overflow:visible' }, host);
  const X = i => m.l + (i / 9) * (W - m.l - m.r), Y = v => m.t + (1 - (v - 70) / 20) * (H - m.t - m.b);
  [70, 75, 80, 85, 90].forEach(v => {
    svg('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), stroke: COL.line, 'stroke-width': 1 }, s);
    const t = svg('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 11, fill: COL.faint }, s); t.textContent = v;
  });
  STUDY.steps.forEach((st, i) => { if (i % 2 === 1) { const t = svg('text', { x: X(i), y: H - m.b + 18, 'text-anchor': 'middle', 'font-size': 11, fill: COL.faint }, s); t.textContent = st; } });
  const xl = svg('text', { x: (m.l + W - m.r) / 2, y: H - 4, 'text-anchor': 'middle', 'font-size': 11.5, fill: COL.muted }, s); xl.textContent = 'Training Updates';
  // fill between rel and wor
  const rel = STUDY.series[3], wor = STUDY.series[2];
  const area = svg('path', { d: 'M' + rel.v.map((v, i) => `${X(i)},${Y(v)}`).join('L') + 'L' + wor.v.map((v, i) => `${X(i)},${Y(v)}`).reverse().join('L') + 'Z', fill: '#c4a5ff', opacity: 0, style: 'transition:opacity 1s .9s' }, s);
  const lines = STUDY.series.map(se => {
    const p = svg('path', { d: 'M' + se.v.map((v, i) => `${X(i)},${Y(v)}`).join('L'), fill: 'none', stroke: se.col, 'stroke-width': se.k === 'rel' ? 3.2 : 2.2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, s);
    const L = p.getTotalLength ? p.getTotalLength() : 800;
    p.style.strokeDasharray = L; p.style.strokeDashoffset = L;
    p.style.transition = `stroke-dashoffset ${se.k === 'rel' ? 1.8 : 1.2}s cubic-bezier(.3,.7,.2,1) ${se.k === 'rel' ? .5 : 0}s`;
    const dots = se.v.map((v, i) => svg('circle', { cx: X(i), cy: Y(v), r: se.k === 'rel' ? 3.6 : 2.6, fill: se.col, stroke: '#fff', 'stroke-width': 1.5, opacity: 0, style: `transition:opacity .3s ${(se.k === 'rel' ? .5 : 0) + i * .12}s` }, s));
    return { p, dots };
  });
  const endLbl = svg('text', { x: X(9) + 10, y: Y(87.1) + 5, 'font-size': 18, 'font-weight': 700, fill: '#e2c9ff', opacity: 0, style: 'transition:opacity .5s 2s' }, s); endLbl.textContent = '87.1';
  const endLbl2 = svg('text', { x: X(9) + 10, y: Y(77) + 4, 'font-size': 11.5, fill: COL.muted, opacity: 0, style: 'transition:opacity .5s 1.4s' }, s); endLbl2.textContent = '≈ 77';
  onVisible(host, () => {
    lines.forEach(l => { l.p.style.strokeDashoffset = 0; l.dots.forEach(d => d.setAttribute('opacity', 1)); });
    area.setAttribute('opacity', .14); endLbl.setAttribute('opacity', 1); endLbl2.setAttribute('opacity', 1);
  }, .4);
  // hover crosshair
  const cross = svg('line', { y1: m.t, y2: H - m.b, stroke: COL.ink2, 'stroke-width': 1, 'stroke-dasharray': '3 3', opacity: 0 }, s);
  const hit = svg('rect', { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, fill: 'transparent' }, s);
  hit.addEventListener('mousemove', e => {
    const r = s.getBoundingClientRect(); const sx = (e.clientX - r.left) / r.width * W;
    const i = Math.round(clamp((sx - m.l) / (W - m.l - m.r)) * 9);
    cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('opacity', .5);
    const rows = [...STUDY.series].sort((a, b) => b.v[i] - a.v[i]).map(se => `<div style="display:flex;gap:8px;align-items:center"><i style="width:9px;height:9px;border-radius:3px;background:${se.col}"></i><span style="flex:1">${se.name}</span><b style="margin-left:12px">${se.v[i].toFixed(1)}</b></div>`).join('');
    showTip(`<div style="color:#b9b2d6;margin-bottom:4px">step ${STUDY.steps[i]}</div>${rows}`, e.clientX, e.clientY);
  });
  hit.addEventListener('mouseleave', () => { cross.setAttribute('opacity', 0); hideTip(); });
  if ($('#study-legend')) $('#study-legend').innerHTML = STUDY.series.map(se => `<span class="lg"><i style="background:${se.col}"></i>${se.name}</span>`).join('');
  const tb = $('#study-table');
  if (tb) tb.innerHTML = '<div class="mt-h"><span>Trajectory Input</span><span>Best</span></div>' +
    STUDY.series.map(se => `<div class="mt-r ${se.k === 'rel' ? 'best' : ''}"><span><i style="background:${se.col}"></i>${se.name}</span><b>${se.peak.toFixed(1)}</b></div>`).join('');
  if (false) $('#variant-list').innerHTML = [...STUDY.series].reverse().map(se => `<div class="variant ${se.k === 'rel' ? 'best' : ''}"><i style="background:${se.col}"></i><span>${se.name}<span class="d">${se.desc}</span></span><span class="n">${se.peak.toFixed(1)}</span></div>`).join('');
}

/* =========================================================
   METHOD — pipeline tabs + live bits inside the SVG
   ========================================================= */
function initPipeline() {
  const card = $('#pipe-card'), pipe = $('#pipe'), cap = $('#pipe-caption');
  const tabs = $$('.stage-tab', card);
  const order = ['all', 'a', 'b', 'c'];
  let cur = 0, timer = null, userPaused = false, tokT0 = performance.now();
  function set(i) {
    cur = i; const s = order[i];
    tabs.forEach((t, j) => t.setAttribute('aria-selected', j === i));
    pipe.dataset.focus = s; cap.innerHTML = PIPE_CAP[s];
    // restart draw animations
    $$('.draw', pipe).forEach(p => {
      const L = p.getTotalLength(); p.style.transition = 'none'; p.style.strokeDasharray = L; p.style.strokeDashoffset = L;
      void p.getBoundingClientRect(); p.style.transition = 'stroke-dashoffset 1.6s cubic-bezier(.3,.7,.2,1) .2s'; p.style.strokeDashoffset = 0;
    });
    tokT0 = performance.now();
  }
  function schedule() { clearInterval(timer); if (!userPaused) timer = setInterval(() => set((cur + 1) % 4), 7000); }
  tabs.forEach((t, i) => t.addEventListener('click', () => { userPaused = true; card.classList.add('paused'); clearInterval(timer); set(i); }));
  set(0);
  onVisible(card, schedule, .3);

  // feature columns + token sequence + spinning rotation gizmo
  const fc = $('#featcols'), ts = $('#tokseq');
  const FG = [COL.violet, COL.violet, COL.violet, COL.orange, COL.orange, COL.orange, '#f0a46e', '#f0a46e', '#f0a46e', COL.blue, COL.blue, COL.teal, COL.teal, '#b7b3c6', '#b7b3c6', '#b7b3c6'];
  const cells = [];
  for (let c = 0; c < 12; c++) for (let r = 0; r < 16; r++) {
    cells.push(svg('rect', { x: c * 17, y: r * 5.4, width: 13, height: 4.4, rx: 1.2, fill: FG[r] }, fc));
  }
  const toks = [];
  for (let i = 0; i < 18; i++) {
    const kind = i < 6 ? 'v' : i < 14 ? 't' : 'q';
    toks.push({ kind, el: svg('rect', { x: i * 11.3, y: 0, width: 9, height: 22, rx: 2.5, fill: kind === 'v' ? COL.violetM : kind === 't' ? COL.orange : '#c9c5d6' }, ts) });
  }
  const spin = $('.spin', pipe), sl = $$('line', spin);
  const vis = visibility(pipe);
  (function loop(now) {
    requestAnimationFrame(loop);
    if (!vis.on) return;
    const t = now / 1000;
    cells.forEach((c, i) => { const col = Math.floor(i / 16), r = i % 16; c.setAttribute('opacity', .35 + .65 * (.5 + .5 * Math.sin(t * 2.2 - col * .55 + r * .4))); });
    const k = (now - tokT0) / 1000;
    toks.forEach((o, i) => {
      if (o.kind !== 't') return;
      const p = clamp((k * 2.2 - (i - 6) * .35) % 6);
      o.el.setAttribute('y', -6 * Math.sin(Math.PI * clamp(p * 1.6)) );
    });
    // 3D-ish rotating axes
    const a = t * .9, b = .45;
    const proj = v => { const x = v[0] * Math.cos(a) + v[2] * Math.sin(a), z = -v[0] * Math.sin(a) + v[2] * Math.cos(a); const y = v[1] * Math.cos(b) - z * Math.sin(b); return [x * 26, y * 26]; };
    [[1, 0, 0], [0, -1, 0], [0, 0, 1]].forEach((v, i) => { const [x, y] = proj(v); sl[i].setAttribute('x2', x.toFixed(1)); sl[i].setAttribute('y2', y.toFixed(1)); });
  })(performance.now());
}

/* =========================================================
   STRUCTURED OUTPUT terminal
   ========================================================= */
const SCHEMA = [
  { tab: 'Car · own start', q: '“How does the car move relative to the car’s starting position and orientation?”',
    f: [['TARGET', '<SEG>', 'seg', 'car'], ['ORIGIN', 'TARGET'], ['ORIGIN_MODE', 'Static'], ['ORIGIN_T', '0'], null, ['ORIENTATION', 'TARGET'], ['ORIENTATION_MODE', 'Static'], ['ORIENTATION_T', '0'], null, ['Frame 0 … 15', '<R> × 16', 'cam']],
    a: 'Moving left, then forward' },
  { tab: 'Camera · woman', q: '“How does the camera’s position change relative to the woman’s own orientation?”',
    f: [['TARGET', 'CAM', 'cam'], ['ORIGIN', '<SEG>', 'seg', 'woman'], ['ORIGIN_MODE', 'Dynamic'], ['ORIGIN_T', '—'], null, ['ORIENTATION', 'ORIGIN'], ['ORIENTATION_MODE', 'Dynamic'], ['ORIENTATION_T', '—'], null, ['Frame 0 … 15', '<R> × 16', 'cam']],
    a: 'From front to right' },
  { tab: 'Woman · own start', q: '“How does the woman move relative to her starting position and orientation?”',
    f: [['TARGET', '<SEG>', 'seg', 'woman'], ['ORIGIN', 'TARGET'], ['ORIGIN_MODE', 'Static'], ['ORIGIN_T', '0'], null, ['ORIENTATION', 'TARGET'], ['ORIENTATION_MODE', 'Static'], ['ORIENTATION_T', '0'], null, ['Frame 0 … 15', '<R> × 16', 'cam']],
    a: 'Moving forward and turning left' },
  { tab: 'Distance', q: '“How does the distance between the person in the purple shirt and the camera compare at the start and end?”',
    f: [['TARGET', '<SEG>', 'seg', 'person'], ['ORIGIN', 'CAM', 'cam'], ['ORIGIN_MODE', 'Dynamic'], ['ORIGIN_T', '—'], null, ['ORIENTATION', 'not required'], null, ['', 'distance is axis-free → C_t = I']],
    a: 'Closer at the end' },
];
function initSchema() {
  const body = $('#schema-body'), qel = $('#schema-q'), tabs = $('#schema-tabs');
  let timers = [], cur = 0, auto = true;
  tabs.innerHTML = SCHEMA.map((s, i) => `<button type="button" aria-pressed="${i === 0}">${s.tab}</button>`).join('');
  const esc = s => s.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function show(i) {
    cur = i; timers.forEach(clearTimeout); timers = [];
    $$('button', tabs).forEach((b, j) => b.setAttribute('aria-pressed', j === i));
    const S = SCHEMA[i]; qel.textContent = S.q;
    body.innerHTML = S.f.map(r => r ? `<div class="row"><span class="k">${r[0]}</span><span class="v ${r[2] ? 'v' + r[2] : ''}">${esc(r[1])}${r[3] ? ` <span style="color:#8f88ad">· ${r[3]}</span>` : ''}</span></div>` : '<div class="grp-sep"></div>').join('') +
      `<div class="row" style="margin-top:10px;color:#8f88ad"><span class="k">→ QA answer</span><span class="v" style="color:#c8f0d6">“${S.a}”</span></div>`;
    $$('.row', body).forEach((r, j) => timers.push(setTimeout(() => r.classList.add('on'), 120 + j * (REDUCED ? 0 : 110))));
  }
  $$('button', tabs).forEach((b, i) => b.addEventListener('click', () => { auto = false; show(i); }));
  onVisible(body, () => {
    show(0);
    const it = setInterval(() => { if (!auto) return clearInterval(it); show((cur + 1) % SCHEMA.length); }, 6500);
  }, .4);
}

/* =========================================================
   RELATIVE-FRAME EXPLORER
   ========================================================= */
function initExplorer() {
  const cw = $('#ex-world'), cr = $('#ex-rel'), slider = $('#ex-t'), play = $('#ex-play');
  const ans = $('#ex-ans'), fields = $('#ex-fields');
  // world (top-down, y up = north). Camera at origin looking +y.
  const carP = t => [-3.1 + 6.2 * t, 2.5 + .55 * Math.sin(Math.PI * t) - .35 * t];
  const carH = t => { const a = carP(clamp(t - .01)), b = carP(clamp(t + .01)); return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  const perP = t => [-.9 + 1.7 * t, .1 + .55 * t];
  const perH = t => (95 - 85 * ease(t)) * Math.PI / 180; // turns clockwise from facing north-ish to east
  const REF = {
    pdyn: { o: perP, h: perH, f: 'ORIGIN=<SEG> · Dynamic · ORIENT=ORIGIN · Dynamic', kind: 'pos' },
    pstat: { o: () => perP(0), h: () => perH(0), f: 'ORIGIN=<SEG> · Static t=0 · ORIENT=ORIGIN · Static t=0', kind: 'pos' },
    self: { o: () => carP(0), h: () => carH(0), f: 'ORIGIN=TARGET · Static t=0 · ORIENT=TARGET · Static t=0', kind: 'disp' },
    world: { o: () => [0, -2.2], h: () => Math.PI / 2, f: 'ORIGIN=WORLD · ORIENT=WORLD', kind: 'disp' },
  };
  let mode = 'pdyn', t = 0, playing = !REDUCED, last = performance.now();
  const rel = (m, tt) => { const R = REF[m], o = R.o(tt), h = R.h(tt), p = carP(tt); const d = [p[0] - o[0], p[1] - o[1]]; const fwd = [Math.cos(h), Math.sin(h)], rgt = [Math.sin(h), -Math.cos(h)]; return [d[0] * rgt[0] + d[1] * rgt[1], d[0] * fwd[0] + d[1] * fwd[1]]; };
  const region = ([x, y]) => { const a = Math.atan2(x, y) * 180 / Math.PI; if (Math.abs(a) < 30) return 'front'; if (a >= 30 && a < 60) return 'front-right'; if (a >= 60 && a < 120) return 'right'; if (a >= 120 && a < 150) return 'back-right'; if (a <= -30 && a > -60) return 'front-left'; if (a <= -60 && a > -120) return 'left'; if (a <= -120 && a > -150) return 'back-left'; return 'back'; };
  const dir = ([x, y]) => { const s = []; if (Math.abs(y) > .35 * Math.hypot(x, y)) s.push(y > 0 ? 'forward' : 'backward'); if (Math.abs(x) > .35 * Math.hypot(x, y)) s.push(x > 0 ? 'right' : 'left'); return s.join(' and '); };
  function describe() {
    const a = rel(mode, 0), b = rel(mode, 1);
    if (mode === 'pdyn') return `In the person’s <b>current</b> frame, the car goes from her <b>${region(a)}</b> to her <b>${region(b)}</b>.`;
    if (mode === 'pstat') return `From where the person <b>stood at t=0</b>, the car goes from <b>${region(a)}</b> to <b>${region(b)}</b>.`;
    if (mode === 'self') return `Relative to its own starting pose, the car moves <b>${dir([b[0] - a[0], b[1] - a[1]])}</b>.`;
    return `In world (first-camera) axes, the car moves <b>${dir([b[0] - a[0], b[1] - a[1]])}</b>. No person-centric meaning.`;
  }
  $$('#ex-ref button').forEach(b => b.addEventListener('click', () => {
    mode = b.dataset.v; $$('#ex-ref button').forEach(x => x.setAttribute('aria-pressed', x === b));
    fields.textContent = REF[mode].f; ans.innerHTML = describe();
  }));
  fields.textContent = REF[mode].f; ans.innerHTML = describe();
  const pauseIcon = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
  const playIcon = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>';
  play.innerHTML = playing ? pauseIcon : playIcon;
  play.addEventListener('click', () => { playing = !playing; play.innerHTML = playing ? pauseIcon : playIcon; play.setAttribute('aria-label', playing ? 'Pause' : 'Play'); });
  slider.addEventListener('input', () => { t = slider.value / 1000; playing = false; play.innerHTML = playIcon; });

  function arrow(g, x0, y0, x1, y1, col, w = 2.2, head = 8) {
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = w; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    const a = Math.atan2(y1 - y0, x1 - x0);
    g.beginPath(); g.moveTo(x1 + Math.cos(a) * 2, y1 + Math.sin(a) * 2); g.lineTo(x1 - head * Math.cos(a - .45), y1 - head * Math.sin(a - .45)); g.lineTo(x1 - head * Math.cos(a + .45), y1 - head * Math.sin(a + .45)); g.closePath(); g.fill();
  }
  function grid(g, w, h, step) {
    g.strokeStyle = '#eeeaf6'; g.lineWidth = 1;
    for (let x = (w / 2) % step; x < w; x += step) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = (h / 2) % step; y < h; y += step) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  }
  function path(g, pts, col, w, upto = 1, dash) {
    const n = Math.max(1, Math.floor(upto * (pts.length - 1)));
    g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'round'; g.setLineDash(dash || []);
    g.beginPath(); for (let i = 0; i <= n; i++) i ? g.lineTo(...pts[i]) : g.moveTo(...pts[i]); g.stroke(); g.setLineDash([]);
  }
  function person(g, x, y, h, s, col, alpha = 1) {
    // h: heading (radians, math convention, y up). Drawn top-down like the illustration.
    g.save(); g.globalAlpha = alpha; g.translate(x, y); g.rotate(-h + Math.PI / 2);
    const grd = g.createLinearGradient(0, 0, 0, -s * 5); grd.addColorStop(0, col + '55'); grd.addColorStop(1, col + '00');
    g.fillStyle = grd; g.beginPath(); g.moveTo(0, 0); g.lineTo(-s * 2.6, -s * 5); g.quadraticCurveTo(0, -s * 5.8, s * 2.6, -s * 5); g.closePath(); g.fill();
    g.fillStyle = 'rgba(107,90,154,.16)'; g.beginPath(); g.ellipse(1.5, 3, s * 1.35, s * .85, 0, 0, 7); g.fill();
    g.fillStyle = '#f4d6c4'; [-1, 1].forEach(k => { g.beginPath(); g.ellipse(k * s * 1.1, 0, s * .32, s * .45, 0, 0, 7); g.fill(); });
    g.fillStyle = col; g.beginPath(); g.ellipse(0, 0, s * 1.15, s * .7, 0, 0, 7); g.fill();
    g.fillStyle = '#f4d6c4'; g.beginPath(); g.ellipse(0, -s * .58, s * .25, s * .17, 0, 0, 7); g.fill();
    g.fillStyle = '#6f5b82'; g.beginPath(); g.arc(0, -s * .05, s * .52, 0, 7); g.fill();
    g.restore();
  }
  function carIcon(g, x, y, h, col) {
    g.save(); g.translate(x, y); g.rotate(-h);
    g.fillStyle = 'rgba(107,90,154,.16)'; g.beginPath(); g.ellipse(1, 3, 14, 8, 0, 0, 7); g.fill();
    g.fillStyle = '#5d5672'; [[-9, -8.5], [4, -8.5], [-9, 6.5], [4, 6.5]].forEach(([a, b]) => { g.beginPath(); g.roundRect(a, b, 6, 2.4, 1); g.fill(); });
    const gr = g.createLinearGradient(0, -7, 0, 7); gr.addColorStop(0, '#f9c3a1'); gr.addColorStop(1, '#f0936b');
    g.fillStyle = gr; g.beginPath(); g.roundRect(-13, -7, 26, 14, 5); g.fill();
    g.fillStyle = '#dbe8fb'; g.beginPath(); g.roundRect(4, -5, 4.5, 10, 2); g.fill();
    g.fillStyle = '#fbd3bb'; g.beginPath(); g.roundRect(-6, -4.6, 9, 9.2, 2.5); g.fill();
    g.fillStyle = '#fff6cc'; g.fillRect(11.4, -5.5, 1.6, 3); g.fillRect(11.4, 2.5, 1.6, 3);
    g.restore();
  }
  const N = 120;
  const vis = visibility(cw);
  function draw() {
    // ---- world
    let { g, w, h } = fitCanvas(cw);
    g.clearRect(0, 0, w, h); grid(g, w, h, w / 9);
    const S = w / 7.6, cx = w / 2, cy = h * .6;
    const W2 = p => [cx + p[0] * S, cy - p[1] * S];
    // camera at origin
    const c0 = W2([0, -2.2]);
    g.fillStyle = COL.blueD; g.globalAlpha = .9; g.beginPath(); g.moveTo(c0[0], c0[1] - 10); g.lineTo(c0[0] - 9, c0[1] + 6); g.lineTo(c0[0] + 9, c0[1] + 6); g.closePath(); g.fill(); g.globalAlpha = 1;
    g.font = '600 10.5px Google Sans, Inter, sans-serif'; g.fillStyle = COL.blueD; g.textAlign = 'center'; g.fillText('camera', c0[0], c0[1] + 20);
    const cp = []; for (let i = 0; i <= N; i++) cp.push(W2(carP(i / N)));
    path(g, cp, COL.orangeS, 2, 1, [4, 5]);
    path(g, cp, COL.orange, 3.5, t);
    const pp = []; for (let i = 0; i <= N; i++) pp.push(W2(perP(i / N)));
    path(g, pp, COL.violetS, 2, 1, [3, 4]);
    // reference frame axes
    const R = REF[mode], o = W2(R.o(t)), hh = R.h(t), L = S * 1.1;
    if (mode === 'pstat' || mode === 'self') { const o0 = W2(R.o(0)); g.fillStyle = COL.violet; g.globalAlpha = .25; g.beginPath(); g.arc(o0[0], o0[1], 12, 0, 7); g.fill(); g.globalAlpha = 1; }
    if (mode === 'world') { const o0 = W2([0, -2.2]); g.strokeStyle = COL.violet; g.lineWidth = 1.5; g.beginPath(); g.arc(o0[0], o0[1], 4, 0, 7); g.stroke(); }
    person(g, ...W2(perP(t)), perH(t), 11, '#b6a2f3', mode === 'world' || mode === 'self' ? .55 : 1);
    carIcon(g, ...W2(carP(t)), carH(t), COL.orange);
    arrow(g, o[0], o[1], o[0] + Math.cos(hh) * L, o[1] - Math.sin(hh) * L, COL.violet, 2.6, 8);
    arrow(g, o[0], o[1], o[0] + Math.sin(hh) * L * .8, o[1] + Math.cos(hh) * L * .8, COL.violetM, 2.2, 7);
    g.fillStyle = COL.violetD; g.font = '700 10.5px Google Sans, Inter, sans-serif'; g.textAlign = 'center';
    g.fillText('fwd', o[0] + Math.cos(hh) * (L + 13), o[1] - Math.sin(hh) * (L + 13) + 4);
    g.fillText('right', o[0] + Math.sin(hh) * (L * .8 + 16), o[1] + Math.cos(hh) * (L * .8 + 16) + 4);

    // ---- relative
    ({ g, w, h } = fitCanvas(cr));
    g.clearRect(0, 0, w, h); grid(g, w, h, w / 9);
    const rp = []; let ext = 1; for (let i = 0; i <= N; i++) { const r = rel(mode, i / N); rp.push(r); ext = Math.max(ext, Math.abs(r[0]), Math.abs(r[1])); }
    const RS = (w * .36) / ext, rx = w / 2, ry = h / 2 + 6;
    const P = r => [rx + r[0] * RS, ry - r[1] * RS];
    g.strokeStyle = '#ddd6ef'; g.lineWidth = 1.2; g.setLineDash([3, 4]);
    g.beginPath(); g.moveTo(rx, 10); g.lineTo(rx, h - 10); g.moveTo(10, ry); g.lineTo(w - 10, ry); g.stroke(); g.setLineDash([]);
    g.fillStyle = COL.violetD; g.font = '600 10.5px Google Sans, Inter, sans-serif';
    g.textAlign = 'left'; g.fillText('front', rx + 6, 40); g.fillText('back', rx + 6, h - 12);
    g.textAlign = 'right'; g.fillText('right', w - 10, ry - 7); g.textAlign = 'left'; g.fillText('left', 10, ry - 7);
    const pts = rp.map(P);
    path(g, pts, COL.orangeS, 2, 1, [4, 5]);
    path(g, pts, COL.orange, 3.6, t);
    const cur = P(rel(mode, t));
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cur[0], cur[1], 7, 0, 7); g.fill();
    g.fillStyle = COL.orange; g.beginPath(); g.arc(cur[0], cur[1], 4.8, 0, 7); g.fill();
    // reference glyph — always at the origin, facing up
    if (mode === 'pdyn' || mode === 'pstat') person(g, rx, ry, Math.PI / 2, 11, '#b6a2f3');
    else { arrow(g, rx, ry, rx, ry - 24, COL.violet, 2.6, 8); arrow(g, rx, ry, rx + 20, ry, COL.violetM, 2.2, 7); g.fillStyle = COL.violet; g.beginPath(); g.arc(rx, ry, 4, 0, 7); g.fill(); }
  }
  (function loop(now) {
    requestAnimationFrame(loop);
    const dt = (now - last) / 1000; last = now;
    if (!vis.on) return;
    if (playing) { t = (t + dt / 6) % 1; slider.value = Math.round(t * 1000); }
    draw();
  })(performance.now());
}

/* =========================================================
   RESULTS — benchmark bars
   ========================================================= */
function initBench() {
  const grid = $('#board-grid'); if (!grid) return;
  const find = n => { for (const [, rows] of TABLE.groups) for (const [m, v] of rows) if (m === n) return v; return null; };
  const GROUPS = [
    ['Qwen3.5-9B', [['Qwen3.5-9B', 'Qwen3.5-9B', 'base'], ['GeoSR-4D (Qwen3.5-9B)', 'GeoSR-4D', 'b'], ['GSM (Qwen3.5-9B)', 'GSM', 'b'], ['Quartet4D (Qwen3.5-9B)', 'Quartet4D', 'ours']]],
    ['Qwen3.5-4B', [['Qwen3.5-4B', 'Qwen3.5-4B', 'base'], ['GeoSR-4D (Qwen3.5-4B)', 'GeoSR-4D', 'b'], ['GSM (Qwen3.5-4B)', 'GSM', 'b'], ['Quartet4D (Qwen3.5-4B)', 'Quartet4D', 'ours']]],
    ['Qwen3.5-2B', [['Qwen3.5-2B', 'Qwen3.5-2B', 'base'], ['Quartet4D (Qwen3.5-2B)', 'Quartet4D', 'ours']]],
    ['Qwen3-VL-8B', [['Qwen3-VL-8B', 'Qwen3-VL-8B', 'base'], ['MLLM-4D (Qwen3-VL-8B)', 'MLLM-4D', 'b'], ['Quartet4D (Qwen3-VL-8B)', 'Quartet4D', 'ours']]],
    ['Proprietary', [['Gemini-2.5-Pro', 'Gemini-2.5-Pro', 'prop'], ['GPT-5', 'GPT-5', 'prop'], ['GPT-5.6-Sol', 'GPT-5.6-Sol', 'prop']]],
  ];
  const COLS = [['DSI-Bench', 'Sample-wise', 6, 70], ['DSI-Bench', 'Group-wise', 7, 60], ['VLM4D', 'Overall', 10, 85]];
  grid.innerHTML = COLS.map(([t, sub, ci, mx]) => {
    const body = GROUPS.map(([gname, rows]) => `<div class="rc-g">${gname}</div>` + rows.map(([key, label, kind]) => {
      const v = (find(key) || [])[ci];
      return `<div class="rc-row ${kind}"><span class="rc-name">${label}</span><span class="rc-track"><i style="--w:${(v / mx * 100).toFixed(1)}%"></i></span><span class="rc-val">${v.toFixed(1)}</span></div>`;
    }).join('')).join('');
    return `<div class="card rc"><div class="rc-head"><b>${t}</b><span>${sub}</span></div>${body}</div>`;
  }).join('');
  onVisible(grid, () => grid.classList.add('in'), .2);
}

/* full table */
const TABLE = {
  cols: ['Fixed-Obs.', 'Dyn-Obs.', 'Static-Sce.', 'Dyn-Sce.', 'Distance', 'Orient.', 'DSI-S', 'DSI-G', 'Real', 'Synth.', 'VLM4D'],
  groups: [
    ['Proprietary models', [
      ['Gemini-2.5-Pro', [null, null, null, null, null, null, 46.9, 27.1, null, null, 62.0]],
      ['GPT-5', [null, null, null, null, null, null, 40.1, 21.9, null, null, 67.2]],
      ['GPT-5.6-Sol', [null, null, null, null, null, null, 58.8, 42.2, null, null, 79.3]],
    ], true],
    ['Open-source general models', [
      ['Qwen3-VL-8B', [45.0, 45.4, 38.4, 37.1, 64.5, 36.5, 42.9, 22.0, 56.2, 55.5, 56.0]],
      ['Qwen3.5-2B', [36.4, 38.3, 30.3, 34.7, 44.6, 30.3, 36.0, 13.4, 46.9, 41.6, 45.6]],
      ['Qwen3.5-4B', [36.8, 42.4, 31.3, 32.3, 60.9, 38.5, 38.5, 14.2, 59.3, 50.6, 57.2]],
      ['Qwen3.5-9B', [39.3, 44.0, 38.5, 39.9, 67.9, 43.5, 43.4, 22.0, 59.1, 62.9, 60.0]],
    ]],
    ['4D-specialized models', [
      ['MLLM-4D (Qwen3-VL-8B)', [41.2, 42.1, 36.7, 36.8, 74.1, 32.4, 41.7, 23.0, 59.9, 54.2, 58.5]],
      ['GSM (Qwen3.5-4B)', [48.4, 45.3, 36.4, 35.5, 86.8, 50.6, 44.9, 22.7, 60.9, 63.1, 61.4]],
      ['GSM (Qwen3.5-9B)', [50.4, 46.8, 51.0, 40.1, 88.0, 50.9, 49.0, 27.1, 63.0, 64.9, 63.5]],
      ['GeoSR-4D (Qwen3.5-4B)', [45.1, 42.2, 29.2, 31.4, 71.7, 46.2, 40.0, 15.7, 53.4, 52.6, 53.2]],
      ['GeoSR-4D (Qwen3.5-9B)', [46.4, 42.8, 34.1, 35.3, 81.5, 51.5, 43.2, 18.2, 58.6, 62.2, 59.5]],
    ]],
    ['Ours', [
      ['Quartet4D (Qwen3-VL-8B)', [53.6, 51.6, 57.8, 63.6, 80.6, 49.1, 58.5, 42.6, 58.4, 64.5, 59.9]],
      ['Quartet4D (Qwen3.5-2B)', [50.7, 49.3, 52.0, 58.8, 75.5, 50.9, 54.9, 41.0, 51.1, 53.3, 51.6]],
      ['Quartet4D (Qwen3.5-4B)', [55.5, 55.4, 53.3, 62.2, 87.0, 53.2, 59.6, 46.9, 63.5, 65.8, 64.0]],
      ['Quartet4D (Qwen3.5-9B)', [58.8, 56.5, 62.5, 67.8, 88.0, 52.4, 63.3, 51.9, 65.6, 66.7, 65.9]],
    ]],
  ],
};
function initTable() {
  const nonProp = TABLE.groups.filter(g => !g[2]).flatMap(g => g[1]);
  const rank = TABLE.cols.map((_, j) => { const v = [...new Set(nonProp.map(r => r[1][j]).filter(x => x != null))].sort((a, b) => b - a); return [v[0], v[1]]; });
  let h = '<table class="res"><thead><tr><th rowspan="2">Model</th><th colspan="2">Object–Scene</th><th colspan="2">Observer–Scene</th><th colspan="2">Observer–Object</th><th colspan="2">Overall</th><th colspan="3">VLM4D</th></tr><tr>' +
    TABLE.cols.map(c => `<th>${c}</th>`).join('') + '</tr></thead><tbody>';
  TABLE.groups.forEach(([name, rows, prop]) => {
    h += `<tr class="grp"><td colspan="12">${name}</td></tr>`;
    rows.forEach(([m, v]) => {
      const ours = m.startsWith('Quartet4D');
      h += `<tr class="${ours ? 'ours' : ''}"><td>${m}</td>` + v.map((x, j) => {
        if (x == null) return '<td class="muted">—</td>';
        const c = prop ? '' : x === rank[j][0] ? 'b' : x === rank[j][1] ? 'u' : '';
        return `<td class="${c}">${x.toFixed(1)}</td>`;
      }).join('') + '</tr>';
    });
  });
  h += '</tbody></table><p class="small" style="margin:10px 0 0">Bold / underline: best / second-best among non-proprietary models. GSM and GeoSR-4D with a Qwen3.5 backbone are trained on our dataset with the same backbone.</p>';
  $('#full-table').innerHTML = h;
}

/* =========================================================
   QUARTET4D-VAL — donut + dot plot
   ========================================================= */
const VAL = {
  cats: ['Object translation', 'Object rotation', 'Camera trans. & rot.', 'Relative position', 'Rel. position change', 'Distance change', 'Speed change'],
  methods: [['Zero-shot', 'zs'], ['SFT baseline', 'sft'], ['GeoSR-4D', 'geosr'], ['GSM', 'gsm'], ['Quartet4D', 'ours']],
  '4B': { zs: [43.2, 35.6, 44.8, 41.6, 31.2, 48.0, 60.4, 43.5], sft: [53.6, 45.2, 54.4, 51.6, 40.8, 57.6, 79.6, 54.7], gsm: [56.8, 50.0, 58.0, 56.4, 46.8, 62.0, 81.6, 58.8], geosr: [51.2, 46.0, 52.0, 49.6, 42.4, 56.8, 78.0, 53.7], ours: [65.2, 52.8, 64.4, 62.8, 53.6, 66.4, 86.4, 64.5] },
  '9B': { zs: [48.4, 44.4, 50.4, 50.4, 37.6, 57.6, 64.0, 50.4], sft: [60.8, 52.0, 60.4, 57.6, 50.0, 65.6, 79.6, 60.9], gsm: [64.0, 54.8, 63.2, 62.8, 52.4, 69.6, 82.0, 64.1], geosr: [57.6, 49.6, 58.0, 55.2, 48.0, 65.2, 79.6, 59.0], ours: [69.6, 58.0, 68.8, 66.0, 56.0, 74.8, 86.8, 68.6] },
};
const VAL_CATS = [
  { name: 'Object Translation', tint: '#fdf1e9', ink: '#c0683a', icon: 'trans' },
  { name: 'Object Rotation', tint: '#f4f0fe', ink: '#6a52c8', icon: 'rot' },
  { name: 'Camera Motion', tint: '#ebf3fc', ink: '#4f7fcf', icon: 'cam' },
  { name: 'Relative Position', tint: '#e9f6f1', ink: '#3e9a8a', icon: 'pos' },
  { name: 'Position Change', tint: '#f4f0fe', ink: '#6a52c8', icon: 'poschg' },
  { name: 'Distance Change', tint: '#fdf1e9', ink: '#c0683a', icon: 'dist' },
  { name: 'Speed Change', tint: '#ebf3fc', ink: '#4f7fcf', icon: 'speed' },
];
const VAL_M = [['SFT', 'sft', '#d3d6df'], ['GeoSR', 'geosr', '#a8ddd3'], ['GSM', 'gsm', '#f7c3a3'], ['Ours', 'ours', null]];
function valIcon(g, kind, w, h, t) {
  const F = window.Q4DFrustum; if (!F) return;
  const cx = w / 2, cy = h / 2 + 4;
  const car = (x, y, col, s = 1) => { g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = col; g.beginPath(); g.roundRect(-17, -8, 34, 10, 4); g.fill(); g.beginPath(); g.moveTo(-10, -7.5); g.lineTo(-5, -16); g.lineTo(6, -16); g.lineTo(11, -7.5); g.closePath(); g.fill(); [-9, 9].forEach(k => { g.fillStyle = '#4a4560'; g.beginPath(); g.arc(k, 2.5, 4, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(k, 2.5, 1.5, 0, 7); g.fill(); }); g.restore(); };
  const dot = (x, y, r, col) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r + 2, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const pal = F.PAL;
  if (kind === 'trans') { const u = (t * .45) % 1; g.strokeStyle = 'rgba(240,149,106,.45)'; g.lineWidth = 3; g.setLineDash([2, 6]); g.lineCap = 'round'; g.beginPath(); g.moveTo(cx - 50, cy + 10); g.lineTo(cx + 50, cy + 10); g.stroke(); g.setLineDash([]); g.globalAlpha = Math.sin(Math.PI * u) ** .5; car(cx - 40 + 80 * u, cy + 2, '#f3a17a'); g.globalAlpha = 1; }
  if (kind === 'rot') { g.strokeStyle = 'rgba(155,132,236,.4)'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(cx, cy + 4, 36, 11, 0, .3, 5.6); g.stroke(); F.drawFrustum(g, cx, cy + 6, -Math.PI / 2 + Math.sin(t * 1.4) * 1.2, 20, pal.refB); }
  if (kind === 'cam') { const k = Math.round((.5 + .5 * Math.sin(t * 1.5)) * 2); for (let i = 0; i < 3; i++) F.drawFrustum(g, cx - 34 + i * 34, cy + 12 - Math.sin(i * 1.57) * 6, -Math.PI / 2 + (-0.45 + i * .45), 17, pal.ref, i === k ? 1 : .35); }
  if (kind === 'pos') { F.drawFrustum(g, cx - 24, cy + 12, -Math.PI / 2 + .5, 18, pal.ref); const q = [cx + 30, cy - 10 + 3 * Math.sin(t * 2)]; g.setLineDash([4, 4]); g.strokeStyle = 'rgba(108,195,180,.8)'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 24, cy + 12); g.lineTo(...q); g.stroke(); g.setLineDash([]); dot(...q, 5.5, '#6cc3b4'); }
  if (kind === 'poschg') { F.drawFrustum(g, cx + 8, cy + 14, -Math.PI / 2, 17, pal.ref); const pts = []; for (let i = 0; i <= 24; i++) { const a = -2.8 + 2.2 * i / 24; pts.push([cx + 8 + 46 * Math.cos(a), cy + 14 + 26 * Math.sin(a)]); } g.strokeStyle = 'rgba(155,132,236,.4)'; g.lineWidth = 3; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); const u = (t * .4) % 1, q = pts[Math.round(u * 24)]; dot(...q, 5, '#9b84ec'); }
  if (kind === 'dist') { const d = 26 + 12 * Math.sin(t * 1.7); g.strokeStyle = '#f0956a'; g.fillStyle = '#f0956a'; g.lineWidth = 2.4; g.lineCap = 'round'; [[-1], [1]].forEach(([sg]) => { g.beginPath(); g.moveTo(cx + sg * 5, cy + 2); g.lineTo(cx + sg * (d - 4), cy + 2); g.stroke(); g.beginPath(); g.moveTo(cx + sg * d, cy + 2); g.lineTo(cx + sg * (d - 7), cy - 2); g.lineTo(cx + sg * (d - 7), cy + 6); g.closePath(); g.fill(); }); dot(cx - d - 10, cy + 2, 6, '#9b84ec'); dot(cx + d + 10, cy + 2, 6, '#6cc3b4'); }
  if (kind === 'speed') { const u = (t * .5) % 1; for (let i = 0; i < 6; i++) { const x = cx - 40 + i * i * 3.2; g.fillStyle = 'rgba(111,159,230,.45)'; g.beginPath(); g.arc(x, cy + 10, 2.2, 0, 7); g.fill(); } car(cx - 40 + 80 * u * u, cy + 2, '#8db3ea', .9); }
}
function initVal() {
  const grid = $('#val-grid'); if (!grid) return;
  let bb = '9B', shown = false;
  const rows = i => VAL_M.map(([n, k]) => `<div class="vr ${k === 'ours' ? 'ours' : ''}" data-k="${k}"><span>${n}</span><span class="tr"><i></i></span><b></b></div>`).join('');
  grid.innerHTML = `<div class="v-overall"><div class="vo-title">Overall</div><div class="vo-ring"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="80" fill="none" stroke="#efe9fe" stroke-width="16"/><circle class="vo-arc" cx="100" cy="100" r="80" fill="none" stroke="url(#vo-g)" stroke-width="16" stroke-linecap="round" transform="rotate(-90 100 100)" stroke-dasharray="0 600"/><defs><linearGradient id="vo-g" x1="0" x2="1"><stop offset="0" stop-color="#c7b5f6"/><stop offset="1" stop-color="#9b84ec"/></linearGradient></defs></svg><div class="vo-num"><b>0</b><span>Quartet4D</span></div></div>
      <div class="vo-rows">${['SFT Baseline', 'GeoSR-4D', 'GSM', 'Quartet4D'].map((n, j) => `<div class="vo-r ${j === 3 ? 'ours' : ''}" data-k="${VAL_M[j][1]}"><span>${n}</span><b></b><span class="tr"><i></i></span></div>`).join('')}</div></div>
    <div class="v-cats">${VAL_CATS.map((c, i) => `<div class="v-cat ${i >= 4 ? 'wide' : ''}" data-i="${i}" style="--tint:${c.tint};--ink:${c.ink}"><div class="vc-head"><canvas></canvas></div><div class="vc-t">${c.name}</div>${rows(i)}</div>`).join('')}</div>`;
  const C = 2 * Math.PI * 80;
  function render() {
    const D = VAL[bb];
    $$('.v-cat', grid).forEach(card => { const i = +card.dataset.i; $$('.vr', card).forEach(r => { const v = D[r.dataset.k][i]; r.querySelector('b').textContent = v.toFixed(1); r.querySelector('i').style.width = shown ? v + '%' : '0%'; }); });
    $$('.vo-r', grid).forEach(r => { const v = D[r.dataset.k][7]; r.querySelector('b').textContent = v.toFixed(1); r.querySelector('i').style.width = shown ? v + '%' : '0%'; });
    if (!shown) return;
    $('.vo-arc', grid).setAttribute('stroke-dasharray', `${C * D.ours[7] / 100} ${C}`);
    const nb = $('.vo-num b', grid), from = +nb.textContent, t0 = performance.now();
    const st = now => { const p = clamp((now - t0) / 900); nb.textContent = lerp(from, D.ours[7], ease(p)).toFixed(1); if (p < 1) requestAnimationFrame(st); };
    requestAnimationFrame(st);
  }
  $$('#val-seg button').forEach(b => b.addEventListener('click', () => { bb = b.dataset.b; $$('#val-seg button').forEach(x => x.setAttribute('aria-pressed', x === b)); render(); }));
  render();
  onVisible(grid, () => { shown = true; render(); }, .2);
  const cvs = $$('.vc-head canvas', grid), vis = visibility(grid);
  (function loop(now) {
    requestAnimationFrame(loop); if (!vis.on) return;
    cvs.forEach((cv, i) => { const r = cv.getBoundingClientRect(), w = r.width, h = r.height; if (cv.width !== Math.round(w * DPR)) { cv.width = Math.round(w * DPR); cv.height = Math.round(h * DPR); } const g = cv.getContext('2d'); g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, w, h); valIcon(g, VAL_CATS[i].icon, w, h, now / 1000 + i * .7); });
  })(performance.now());
}

/* =========================================================
   ANALYSIS
   ========================================================= */
function renderNecessityChart() {
  const methods = [
    { name: 'SFT Baseline', color: COL.sft },
    { name: 'World Trajectory', color: COL.world },
    { name: 'Relative Trajectory', color: COL.ours },
  ];
  const levels = [
    { name: 'Mid-Low', scores: [48.6, 48.7, 51.2] },
    { name: 'Mid-High', scores: [48.9, 50.3, 66.1] },
    { name: 'High', scores: [47.7, 48.8, 72.4] },
  ];
  $('#nec-leg').innerHTML = methods.map(m => `<span class="lg"><i style="background:${m.color}"></i>${m.name}</span>`).join('');
  $('#nec-x').innerHTML = levels.map(level => `<span>${level.name}</span>`).join('');
  const host = $('#nec-bars');
  for (const level of levels) {
    const group = document.createElement('div');
    group.className = 'gbar-cols';
    for (const [i, method] of methods.entries()) {
      const value = level.scores[i].toFixed(1);
      const bar = document.createElement('div');
      bar.className = 'gcol';
      bar.style.backgroundColor = method.color;
      bar.style.height = (level.scores[i] / 80 * 100) + '%';
      bar.setAttribute('role', 'img');
      bar.setAttribute('aria-label', `${level.name}, ${method.name}, ${value}%`);
      bar.innerHTML = `<span class="lv">${value}</span>`;
      bindTip(bar, `<b>${method.name}</b> · ${level.name} · <b>${value}%</b>`);
      group.append(bar);
    }
    host.append(group);
  }
}
function initAnalysis() {
  const inputs = [
    ['SFT Baseline', COL.sft, [40.7, 44.6, 48.2]],
    ['World Trajectory', COL.world, [46.5, 48.5, 49.0]],
    ['No Trajectory at Inference', COL.zero, [39.9, 44.1, 47.1]],
    ['Relative Trajectory', COL.ours, [54.9, 59.6, 63.3]],
  ];
  $('#abl-rows').innerHTML = inputs.map(([name, color, scores]) =>
    `<tr><th scope="row"><span class="an-method"><i style="background:${color}"></i>${name}</span></th>${scores.map(v => `<td>${v.toFixed(1)}</td>`).join('')}</tr>`
  ).join('');

  renderNecessityChart();

  const quality = [['Predicted', [80.4, 82.3]], ['Ground truth', [83.9, 87.0]]];
  const shade = v => { const t = (v - 78) / 10; return `rgb(${Math.round(lerp(244, 132, t))},${Math.round(lerp(239, 108, t))},${Math.round(lerp(254, 222, t))})`; };
  $('#matrix').innerHTML = quality.map(([name, scores]) =>
    `<tr><th scope="row">${name}</th>${scores.map(v => `<td style="background:${shade(v)}">${v.toFixed(1)}</td>`).join('')}</tr>`
  ).join('');

  const encodings = [['No Trajectory', 44.6, COL.sft], ['Rule-based Summary', 51.7, COL.world], ['Trajectory-QA MLLM', 56.7, COL.ours]];
  const ticks = [40, 50, 60];
  const position = score => 100 * (score - ticks[0]) / (ticks[ticks.length - 1] - ticks[0]);
  $('#formul').innerHTML = encodings.map(([name, score, color]) =>
    `<div class="hbar"><span>${name}</span><div class="tr"><div class="fl" style="background:${color}" data-w="${position(score)}"></div></div><span class="vv">${score.toFixed(1)}</span></div>`
  ).join('') + `<div class="hbar scale"><div class="ticks">${ticks.map(value => `<span style="left:${position(value)}%">${value}%</span>`).join('')}</div></div>`;
  onVisible($('#formul'), () => $$('#formul .fl').forEach(f => { f.style.width = f.dataset.w + '%'; }), .4);
}

/* =========================================================
   QUALITATIVE — video + synced relative trajectory
   ========================================================= */
const QUAL = [
  { id: 'q_std_187', chip: 'Walking Backward', ent: { '<SEG>': 'man' }, rate: 1 },
  { id: 'char', chip: 'Observer around a Character', ent: { '<SEG>': 'character' }, rate: 1.8 },
  { id: 'q_std_1451', chip: 'Rising Camera', ent: {}, rate: 1 },
  { id: 'q_std_1707', chip: 'Hockey Stop', ent: { '<SEG>': 'man' }, rate: 1 },
];
const MODE = { current: 'Dynamic', fixed: 'Static' };
function drawTraj(cv, D, prog, opt = {}) {
  const { g, w, h } = fitCanvas(cv);
  g.clearRect(0, 0, w, h);
  if (!window.Q4DPlane) return;
  const curve = D.curve.map(p => [p[0], -p[1] * .6, p[2]]); // x right, y up (scaled), z forward
  const samples = D.q ? D.q.map(p => [p[0], -p[1] * .6, p[2]]) : null;
  window.Q4DPlane.draw(g, w, h, curve, prog, { mini: !!opt.mini, samples, refLabel: opt.ref, pad: opt.mini ? .16 : .2 });
}
// Keys are the 16 predicted rotations in current-camera coordinates, stored as unit quaternions (x,y,z,w).
function rotationAt(keys, time) {
  const hi = keys.findIndex(key => key[0] > time);
  if (hi < 0) return keys[keys.length - 1][1];
  if (!hi) return keys[0][1];
  const [t0, a] = keys[hi - 1], [t1, b] = keys[hi];
  const t = (time - t0) / (t1 - t0);
  if (t === 0) return a;
  const dot = a.reduce((sum, v, i) => sum + v * b[i], 0);
  const angle = Math.acos(Math.min(1, Math.abs(dot)));
  const weight = u => angle < 1e-6 ? u : Math.sin(u * angle) / Math.sin(angle);
  const wa = weight(1 - t), wb = (dot < 0 ? -1 : 1) * weight(t);
  return a.map((v, i) => wa * v + wb * b[i]);
}
function drawOri(cv, q) {
  const { g, w, h } = fitCanvas(cv); g.clearRect(0, 0, w, h);
  if (!window.Q4DStyle) return;
  const [x, y, z, wq] = q;
  const at = (a, b, c) => {
    // Apply q to a local frustum vertex. Camera axes are right, down, forward.
    const tx = 2 * (y*c - z*b), ty = 2 * (z*a - x*c), tz = 2 * (x*b - y*a);
    const px = a + wq*tx + y*tz - z*ty;
    const py = b + wq*ty + z*tx - x*tz;
    const depth = 3.2 + c + wq*tz + x*ty - y*tx;
    return [w / 2 + h * 1.6 * px / depth, h / 2 + h * 1.6 * py / depth];
  };
  const A = at(0, 0, -.5), C = [[.6, -.42, .5], [.6, .42, .5], [-.6, .42, .5], [-.6, -.42, .5]].map(v => at(...v));
  window.Q4DStyle.drawF(g, A, C, null, window.Q4DStyle.FST.ref, .95, 1);
}
function initQual() {
  const tabs = $('#qual-tabs'), vid = $('#qual-video'), cv = $('#qual-traj');
  const qq = $('#qual-q'), fl = $('#qual-fields'), ch = $('#qual-choices'), fr = $('#qual-fr');
  let cur = null, D = null;
  tabs.innerHTML = QUAL.map((e, i) => `<button class="chip" type="button" aria-pressed="${i === 0}" data-i="${i}"><img src="static/img/${e.id}_poster.jpg" alt="">${e.chip}</button>`).join('');
  const nameOf = (v, e) => v === '<SEG>' ? `&lt;SEG&gt; · ${e.ent['<SEG>']}` : v === 'CAM' ? 'CAM · camera' : v;
  function set(i) {
    const e = QUAL[i]; cur = e; D = GEO[e.id];
    $$('.chip', tabs).forEach((b, j) => b.setAttribute('aria-pressed', j === i));
    vid.src = `static/video/${D.video || e.id}.mp4`; vid.poster = `static/img/${e.id}_poster.jpg`; vid.playbackRate = e.rate; vid.defaultPlaybackRate = e.rate; vid.play().catch(() => {});
    $('#qual-ori-box').hidden = !D.rotationKeys;
    qq.innerHTML = D.question;
    const F = D.fields;
    const row = (k, v, cls, mode, t) => `<span class="gk">${k}</span><span class="gpill ${cls}">${nameOf(v, e)}</span>${mode ? `<span class="gpill">${MODE[mode] || mode}${t != null ? ` · t=${t}` : ''}</span>` : '<span></span>'}`;
    fl.innerHTML = row('TARGET', F.TARGET, 't') + row('ORIGIN', F.ORIGIN, 'r', F.ORIGIN_MODE, F.ORIGIN_T) + row('ORIENTATION', F.ORIENTATION, 'r', F.ORIENTATION_MODE, F.ORIENTATION_T);
    const gold = D.options ? D.options[D.gold] : D.answers.Ours, cap = x => x.charAt(0).toUpperCase() + x.slice(1);
    const who = D.answers.GSM ? [['GSM', 'GSM'], ['GeoSR', 'GeoSR-4D'], ['Ours', 'Quartet4D']] : D.options ? [['GT', 'Ground Truth'], ['Ours', 'Quartet4D']] : [['Ours', 'Quartet4D']];
    if (!D.answers.GSM) D.answers.GT = gold;
    ch.classList.toggle('two', !D.answers.GSM && !!D.options); ch.classList.toggle('one', !D.options);
    ch.innerHTML = who.map(([k, n]) => {
      const a = D.answers[k], ok = a === gold;
      return `<div class="vd ${k === 'Ours' ? 'ours' : ''} ${ok ? 'ok' : 'no'}"><span class="m">${n}${k === 'GT' || !D.options ? '' : `<em>${ok ? 'Correct' : 'Incorrect'}</em>`}</span><b>${cap(a)}.</b></div>`;
    }).join('');
  }
  $$('.chip', tabs).forEach(b => b.addEventListener('click', () => set(+b.dataset.i)));
  set(0);
  const refLabel = () => { const F = D.fields; const o = F.ORIGIN === 'TARGET' ? 'target @ t=0' : F.ORIGIN === 'CAM' ? 'camera @ t=0' : cur.ent['<SEG>']; return o; };
  const vis = visibility(cv);
  (function loop() {
    requestAnimationFrame(loop);
    if (!vis.on || !D) return;
    let p = vid.duration ? vid.currentTime / vid.duration : 0;
    if (D.frames16) p = Math.min(1, p * 16 / 15);
    fr.textContent = `t = ${(p * 15).toFixed(1)} / 15`;
    drawTraj(cv, D, p, { ref: refLabel() });
    if (D.rotationKeys) drawOri($('#qual-ori'), rotationAt(D.rotationKeys, vid.currentTime));
  })();
  // only play when visible
  new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) vid.play().catch(() => {}); else vid.pause(); })).observe(vid);
}

function initFlip() {
  const grid = $('#flip-grid');
  const V = [['sk_std', 'Original'], ['sk_hflip', 'Horizontal Flip'], ['sk_rev', 'Time Reversal'], ['sk_revhflip', 'Reversal + Flip']];
  grid.innerHTML = V.map(([k, n]) => `<div class="flip reveal in"><div class="fm"><video src="static/video/${k}.mp4" poster="static/img/${k}_poster.jpg" muted playsinline loop preload="auto"></video></div><div class="ft"><canvas></canvas></div><div class="fl"><div class="n">${n}</div><div class="a"><span>${GEO[k].answer}</span><span class="ok">✓</span></div></div></div>`).join('');
  const vids = $$('video', grid), cvs = $$('canvas', grid);
  let playing = false;
  new IntersectionObserver(es => es.forEach(en => {
    if (en.isIntersecting && !playing) { playing = true; vids.forEach(v => { v.currentTime = 0; v.playbackRate = 1.6; v.play().catch(() => {}); }); }
    else if (!en.isIntersecting && playing) { playing = false; vids.forEach(v => v.pause()); }
  }), { threshold: .2 }).observe(grid);
  // keep the four clips in lock-step
  setInterval(() => { if (!playing) return; const t = vids[0].currentTime; vids.slice(1).forEach(v => { if (Math.abs(v.currentTime - t) > .15) v.currentTime = t; }); }, 1000);
  (function loop() {
    requestAnimationFrame(loop);
    if (!playing) { cvs.forEach((c, i) => { if (!c._drawn) { drawTraj(c, GEO[V[i][0]], 1, { mini: true, pad: 20 }); c._drawn = true; } }); return; }
    vids.forEach((v, i) => drawTraj(cvs[i], GEO[V[i][0]], v.duration ? v.currentTime / v.duration : 0, { mini: true, pad: 20 }));
  })();
}

function initBib() {
  const button = $('#copy-bib');
  const label = $('span', button);
  const citation = $('#bibtex');
  let resetLabel;
  button.addEventListener('click', async () => {
    clearTimeout(resetLabel);
    let copied = true;
    try {
      await navigator.clipboard.writeText(citation.textContent);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(citation);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      copied = document.execCommand('copy');
      if (copied) selection.removeAllRanges();
    }
    button.toggleAttribute('data-copied', copied);
    label.textContent = copied ? 'Copied' : 'Selected for copying';
    resetLabel = setTimeout(() => {
      button.removeAttribute('data-copied');
      label.textContent = 'Copy';
    }, 2000);
  });
}

/* ---------------- boot ---------------- */
const safe = (name, fn) => { try { fn(); } catch (e) { console.error('[' + name + ']', e); } };
safe('hero', initHero);
safe('study', initStudy);
safe('bench', initBench);
safe('table', initTable);
safe('val', initVal);
safe('analysis', initAnalysis);
safe('qual', initQual);
safe('flip', initFlip);
safe('bib', initBib);
})();
