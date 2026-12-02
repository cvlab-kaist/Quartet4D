/* Quartet4D — relative trajectory on a tilted 3D ground plane (canvas + SVG), and the task radar */
(() => {
'use strict';
const NS = 'http://www.w3.org/2000/svg';
const FONT = 'Google Sans, Inter, sans-serif';
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const PAL = {
  ref: { fill: '#efe9fe', face: '#ddd1fb', stroke: '#9b84ec', dark: '#7a60d6' },
  tgt: { fill: '#fdece2', face: '#fbd6c2', stroke: '#f0956a', dark: '#d9774a' },
};
const ORANGE = '#f0956a', START = '#7bbeb0', END = '#e5a086', INK = '#9575bd';
/* ---------------- frustum style (shaded faces + image plane + up-tab) ---------------- */
const FST = {
  ref: { faces: ['#e0f3fa', '#bdd6f1', '#a8cde1', '#c7e9e7'], edge: '#6692a8', plane: '#d3eaf7', pstroke: '#64869d', tab: '#eef7fc', apex: '#597b92' },
  lav: { faces: ['#f1ecfe', '#ddd3fb', '#cdbff6', '#e8e1fd'], edge: '#8a78c4', plane: '#e6dcfc', pstroke: '#7a68b4', tab: '#f7f4ff', apex: '#6a58a4' },
  tgt: { faces: ['#fdeee4', '#f9d9c6', '#f5c7ad', '#fbe3d3'], edge: '#c98a6a', plane: '#fbe0d0', pstroke: '#b97a5c', tab: '#fff6f1', apex: '#a96b4e' },
  gray: { faces: ['#f3f1f7', '#e6e3ee', '#dcd8e6', '#ecebf2'], edge: '#a7a2b8', plane: '#ebe8f1', pstroke: '#9a95ad', tab: '#f8f7fb', apex: '#8f8aa3' },
};
function drawF(g, apex, c, tab, st = FST.ref, k = 1, alpha = 1) {
  // translucent faces so the whole wireframe (incl. hidden edges) stays visible → reads as a 3D solid
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  for (let i = 0; i < 4; i++) { g.fillStyle = st.faces[i]; g.globalAlpha = alpha * .19; g.beginPath(); g.moveTo(...apex); g.lineTo(...c[i]); g.lineTo(...c[(i + 1) % 4]); g.closePath(); g.fill(); }
  g.fillStyle = st.plane; g.globalAlpha = alpha * .22; g.beginPath(); c.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.fill();
  g.globalAlpha = alpha * .9; g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2.6 * k;
  g.beginPath(); c.forEach(p => { g.moveTo(...apex); g.lineTo(...p); }); c.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.stroke();
  g.globalAlpha = alpha; g.strokeStyle = st.edge; g.lineWidth = 1.4 * k;
  g.beginPath(); c.forEach(p => { g.moveTo(...apex); g.lineTo(...p); }); g.stroke();
  g.strokeStyle = st.pstroke; g.lineWidth = 1.6 * k; g.beginPath(); c.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.stroke();
  g.fillStyle = st.apex; g.beginPath(); g.arc(apex[0], apex[1], 2.4 * k, 0, 7); g.fill();
  g.restore();
}
function svgF(parent, apex, c, tab, st = FST.ref, k = 1, attrs = {}) {
  const grp = el('g', attrs, parent), pt = p => p.map(v => v.toFixed(1)).join(',');
  for (let i = 0; i < 4; i++) el('path', { d: `M${pt(apex)}L${pt(c[i])}L${pt(c[(i + 1) % 4])}Z`, fill: st.faces[i], 'fill-opacity': .19 }, grp);
  el('path', { d: `M${c.map(pt).join('L')}Z`, fill: st.plane, 'fill-opacity': .22 }, grp);
  const all = c.map(p => `M${pt(apex)}L${pt(p)}`).join('') + `M${c.map(pt).join('L')}Z`;
  el('path', { d: all, stroke: '#fff', 'stroke-opacity': .8, 'stroke-width': 2.6 * k, fill: 'none', 'stroke-linejoin': 'round' }, grp);
  el('path', { d: c.map(p => `M${pt(apex)}L${pt(p)}`).join(''), stroke: st.edge, 'stroke-width': 1.4 * k, fill: 'none', 'stroke-linecap': 'round' }, grp);
  el('path', { d: `M${c.map(pt).join('L')}Z`, fill: 'none', stroke: st.pstroke, 'stroke-width': 1.6 * k, 'stroke-linejoin': 'round' }, grp);
  el('circle', { cx: apex[0], cy: apex[1], r: 2.4 * k, fill: st.apex }, grp);
  return grp;
}


/* ---------------- projection ----------------
   points: [x (right), y (up), z (forward)].  The plane is y = 0.
   az rotates the plane (radians), el tilts it away from top-down (0 = top-down). */
function niceStep(r) { const p = Math.pow(10, Math.floor(Math.log10(r))); const m = r / p; return (m < 1.6 ? 1 : m < 3.5 ? 2 : m < 7 ? 5 : 10) * p / 2; }
function planeView(pts, box, o = {}) {
  const az = o.az ?? -.5, el = o.el ?? .92, persp = o.persp ?? .28;
  const origin = o.includeOrigin === false ? [] : [0];
  const xs = pts.map(p => p[0]).concat(origin), zs = pts.map(p => p[2]).concat(origin);
  let X0 = Math.min(...xs), X1 = Math.max(...xs), Z0 = Math.min(...zs), Z1 = Math.max(...zs);
  const span = Math.max(X1 - X0, Z1 - Z0, .6);
  const pad = span * (o.pad ?? .22);
  X0 -= pad; X1 += pad; Z0 -= pad; Z1 += pad;
  // keep the plane from becoming a thin strip
  const minW = span * .7;
  if (X1 - X0 < minW) { const c = (X0 + X1) / 2; X0 = c - minW / 2; X1 = c + minW / 2; }
  if (Z1 - Z0 < minW) { const c = (Z0 + Z1) / 2; Z0 = c - minW / 2; Z1 = c + minW / 2; }
  const S0 = Math.max(X1 - X0, Z1 - Z0), cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
  const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
  const raw = (x, y, z) => {
    const u = (x - cx) / S0, v = (z - cz) / S0, h = y / S0;
    const xr = u * ca - v * sa, zr = u * sa + v * ca;
    const depth = zr * se - h * ce;
    const k = 1 / (1 + depth * persp);
    return [xr * k, (-zr * ce - h * se) * k];
  };
  const corners3 = [[X0, 0, Z0], [X1, 0, Z0], [X1, 0, Z1], [X0, 0, Z1]];
  const probe = corners3.map(c => raw(...c)).concat(pts.map(p => raw(...p)), origin.map(() => raw(0, span * .25, 0)));
  const px = probe.map(p => p[0]), py = probe.map(p => p[1]);
  const bx0 = Math.min(...px), bx1 = Math.max(...px), by0 = Math.min(...py), by1 = Math.max(...py);
  const k = Math.min((box[2] - box[0]) / (bx1 - bx0), (box[3] - box[1]) / (by1 - by0));
  const ox = (box[0] + box[2]) / 2 - (bx0 + bx1) / 2 * k, oy = (box[1] + box[3]) / 2 - (by0 + by1) / 2 * k;
  const P = (x, y, z) => { const r = raw(x, y, z); return [ox + r[0] * k, oy + r[1] * k]; };
  const step = niceStep(S0 / 3);
  const grid = [];
  for (let x = Math.ceil(X0 / step) * step; x <= X1 + 1e-9; x += step) grid.push([P(x, 0, Z0), P(x, 0, Z1)]);
  for (let z = Math.ceil(Z0 / step) * step; z <= Z1 + 1e-9; z += step) grid.push([P(X0, 0, z), P(X1, 0, z)]);
  return { P, corners: corners3.map(c => P(...c)), grid, span, X0, X1, Z0, Z1 };
}
function frustum3(V, pos, yaw, s) {
  const f = [Math.sin(yaw), 0, Math.cos(yaw)], r = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const at = (a, b, c) => V.P(pos[0] + f[0] * c + r[0] * a, pos[1] + b, pos[2] + f[2] * c + r[2] * a);
  const apex = at(0, 0, 0);
  const c = [[.62, .44], [.62, -.44], [-.62, -.44], [-.62, .44]].map(([a, b]) => at(a * s, b * s, s));
  const tab = [at(.22 * s, .44 * s, s), at(0, .7 * s, s), at(-.22 * s, .44 * s, s)];
  return { apex, c, tab, top: [c[0], c[3]] };
}

/* ---------------- canvas renderer ---------------- */
function drawRelPlane(g, w, h, curve, prog, o = {}) {
  const mini = !!o.mini;
  const padX = mini ? 10 : 22, padT = mini ? 10 : 18, padB = mini ? 10 : 22;
  const V = planeView(curve.concat(o.extra || []), [padX, padT, w - padX, h - padB], o);
  // plane
  const C = V.corners;
  const gr = g.createLinearGradient(C[0][0], C[0][1], C[2][0], C[2][1]);
  if (o.tint === 'gray') { gr.addColorStop(0, '#f8f8fa'); gr.addColorStop(1, '#eeeef3'); } else { gr.addColorStop(0, '#fbf9ff'); gr.addColorStop(1, '#f1ecfd'); }
  g.fillStyle = gr; g.beginPath(); C.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.fill();
  g.strokeStyle = '#e6def8'; g.lineWidth = 1; g.stroke();
  g.strokeStyle = o.tint === 'gray' ? '#e6e6ec' : '#ece6fa'; g.lineWidth = .9;
  V.grid.forEach(([a, b]) => { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); });
  // angular regions around the reference (angle 0 = Front, -90 = Left)
  const BOX = [], AXL = [];  // occupied label rectangles; axis labels drawn last
  const fits = b => b[0] >= 2 && b[2] <= w - 2 && b[1] >= 2 && b[3] <= h - 2 && BOX.every(q => b[2] < q[0] - 3 || q[2] < b[0] - 3 || b[3] < q[1] - 2 || q[3] < b[1] - 2);
  if (o.regions) {
    const rr = Math.max(...curve.map(q => Math.hypot(q[0], q[2]))) * 1.18;
    o.regions.forEach(R => {
      const pts = [V.P(0, 0, 0)];
      for (let a = R.a0; a <= R.a1 + 1e-6; a += 5) { const r = a * Math.PI / 180; pts.push(V.P(Math.sin(r) * rr, 0, Math.cos(r) * rr)); }
      g.fillStyle = R.col; g.globalAlpha = .75; g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.closePath(); g.fill(); g.globalAlpha = 1;
      g.strokeStyle = R.edge || 'rgba(255,255,255,.9)'; g.lineWidth = 1; g.stroke();
      const am = (R.a0 + R.a1) / 2 * Math.PI / 180, lp = V.P(Math.sin(am) * rr * .82, 0, Math.cos(am) * rr * .82);
      g.font = `700 ${mini ? 10.5 : 12}px ${FONT}`; g.textAlign = 'center';
      g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.95)'; g.strokeText(R.label, lp[0], lp[1] + 4);
      g.fillStyle = R.ink || '#46677d'; g.fillText(R.label, lp[0], lp[1] + 4);
    });
  }
  // reference frustum + axes at the origin
  const fs = V.span * (mini ? .2 : .16);
  const F = frustum3(V, [0, 0, 0], 0, fs);
  const O = V.P(0, 0, 0);
  if (o.axes ?? !mini) {
    const front = V.P(0, 0, V.span * .32), right = V.P(V.span * .26, 0, 0);
    [[front, 'Front'], [right, 'Right']].forEach(([p, lab]) => {
      g.strokeStyle = '#8490a6'; g.fillStyle = '#8490a6'; g.lineWidth = 1.4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(...O); g.lineTo(...p); g.stroke();
      const a = Math.atan2(p[1] - O[1], p[0] - O[0]);
      g.beginPath(); g.moveTo(p[0] + Math.cos(a) * 2, p[1] + Math.sin(a) * 2); g.lineTo(p[0] - 7 * Math.cos(a - .45), p[1] - 7 * Math.sin(a - .45)); g.lineTo(p[0] - 7 * Math.cos(a + .45), p[1] - 7 * Math.sin(a + .45)); g.closePath(); g.fill();
      if (!mini) { g.font = `600 11.5px ${FONT}`; g.fillStyle = '#5f687e'; g.textAlign = 'left'; const lx = p[0] + Math.cos(a) * 8 + (lab === 'Front' ? 4 : 2), ly = p[1] + Math.sin(a) * 8 + 4; AXL.push([lab, lx, ly]); BOX.push([lx, ly - 10, lx + g.measureText(lab).width, ly + 3]); }
    });
  }
  drawF(g, F.apex, F.c, F.tab, o.refStyle || FST.ref, mini ? .8 : 1);
  if (o.frusta) o.frusta.forEach(fr => { const G = frustum3(V, [fr.pos[0], 0, fr.pos[2]], fr.yaw, fs * (fr.scale || .8)); drawF(g, G.apex, G.c, null, FST[fr.style || 'tgt'], mini ? .75 : .95, fr.alpha ?? 1); });
  const refLabelLater = o.refLabel && !mini ? () => {
    g.font = `600 10.5px ${FONT}`; const tw = g.measureText(o.refLabel).width, A = F.apex;
    const cands = [[A[0] - 12 - tw, A[1] + 16], [A[0] - 12 - tw, A[1] - 2], [A[0] - tw / 2, A[1] + 22], [A[0] + 12, A[1] + 20], [A[0] - tw / 2, A[1] - fs * 0 - 30], [A[0] + 14, A[1] - 8]];
    let pick = cands.find(([x, y]) => fits([x, y - 10, x + tw, y + 3])) || cands[0];
    pick = [Math.max(4, Math.min(w - tw - 4, pick[0])), pick[1]];
    BOX.push([pick[0], pick[1] - 10, pick[0] + tw, pick[1] + 3]);
    g.textAlign = 'left'; g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.95)'; g.strokeText(o.refLabel, ...pick); g.fillStyle = '#46677d'; g.fillText(o.refLabel, ...pick);
  } : null;
  // frustum body counts as occupied
  { const xs = [F.apex[0], ...F.c.map(q => q[0])], ys = [F.apex[1], ...F.c.map(q => q[1])]; BOX.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]); }
  // trajectory
  const pts = curve.map(p => V.P(...p));
  const n = Math.max(0, Math.min(pts.length - 1, Math.round(clamp(prog) * (pts.length - 1))));
  g.strokeStyle = '#e2d9ef'; g.lineWidth = mini ? 4 : 5.2;
  g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke();
  if (n > 0) {
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = mini ? 5 : 7;
    g.beginPath(); for (let i = 0; i <= n; i++) i ? g.lineTo(...pts[i]) : g.moveTo(...pts[i]); g.stroke();
    g.strokeStyle = o.ink || INK; g.lineWidth = mini ? 3 : 4.2;
    g.beginPath(); for (let i = 0; i <= n; i++) i ? g.lineTo(...pts[i]) : g.moveTo(...pts[i]); g.stroke();
  }
  if (o.samples && !mini) o.samples.forEach((q, i, a) => {
    const p = V.P(...q), on = i / (a.length - 1) <= prog + 1e-3;
    g.fillStyle = on ? '#dfd3ed' : '#f3eff8'; g.strokeStyle = on ? '#a089b2' : '#d8cfe6'; g.lineWidth = 1;
    g.beginPath(); g.arc(p[0], p[1], 2.7, 0, 7); g.fill(); g.stroke();
  });
  // start / end
  const dot = (p, col, r) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(p[0], p[1], r + 2.2, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); };
  const s0 = pts[0], s1 = pts[pts.length - 1];
  if (!o.noEnds) dot(s0, START, mini ? 3.6 : 5.2);
  if (!o.noEnds) dot(s1, END, mini ? 3.6 : 5.2);
  if (!mini) {
    g.font = `700 11.5px ${FONT}`; g.textAlign = 'left';
    const lab = (t, p) => { const tw = g.measureText(t).width; const c = [[p[0] + 10, p[1] + 4], [p[0] - 10 - tw, p[1] + 4], [p[0] - tw / 2, p[1] + 18], [p[0] - tw / 2, p[1] - 10]];
      const q = c.find(([x, y]) => fits([x, y - 10, x + tw, y + 3])) || c[0]; BOX.push([q[0], q[1] - 10, q[0] + tw, q[1] + 3]);
      g.textAlign = 'left'; g.lineWidth = 3; g.strokeStyle = '#faf8fc'; g.strokeText(t, ...q); g.fillStyle = '#46395f'; g.fillText(t, ...q); };
    g.font = `600 12px ${FONT}`; if (!o.noEnds) { lab('Start', s0); lab('End', s1); }
  }
  g.font = `600 11.5px ${FONT}`; g.textAlign = 'left'; AXL.forEach(([t, x, y]) => { g.lineWidth = 3.5; g.strokeStyle = 'rgba(255,255,255,.95)'; g.strokeText(t, x, y); g.fillStyle = '#5f687e'; g.fillText(t, x, y); });
  if (refLabelLater) refLabelLater();
  // cursor
  const c = pts[n];
  g.fillStyle = '#d2bbed'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(c[0], c[1], mini ? 6 : 8.5, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#805d9d'; g.beginPath(); g.arc(c[0], c[1], mini ? 2.6 : 3.6, 0, 7); g.fill();
  return V;
}

/* ---------------- SVG renderer (static figures) ---------------- */
function el(tag, attrs = {}, parent) { const e = document.createElementNS(NS, tag); for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
function smooth(pts) {
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    d += `C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)},${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)},${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}
function planeSVG(parent, curve, box, o = {}) {
  const g = el('g', {}, parent);
  const V = planeView(curve.concat(o.extra || []), box, o);
  const C = V.corners;
  el('path', { d: `M${C.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}Z`, fill: o.planeFill || '#f7f3ff', stroke: '#e6def8' }, g);
  el('path', { d: V.grid.map(([a, b]) => `M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`).join(''), stroke: '#ebe4fa', 'stroke-width': .9, fill: 'none' }, g);
  const pts = curve.map(p => V.P(...p));
  el('path', { d: smooth(pts), stroke: '#e2d9ef', 'stroke-width': 4.6, fill: 'none', 'stroke-linecap': 'round' }, g);
  el('path', { class: 'draw', d: smooth(pts), stroke: INK, 'stroke-width': 3.4, fill: 'none', 'stroke-linecap': 'round' }, g);
  pts.forEach((p, i) => { if (i % 3 === 0 && i && i < pts.length - 1) el('circle', { cx: p[0], cy: p[1], r: 2.3, fill: '#dfd3ed', stroke: '#a089b2', 'stroke-width': 1 }, g); });
  const ref = o.ref || { pos: [0, 0, 0], yaw: 0 };
  const fsz = V.span * (o.fs || .2);
  const F = frustum3(V, [ref.pos[0], 0, ref.pos[2]], ref.yaw, fsz);
  svgF(g, F.apex, F.c, F.tab, FST.ref, .9);
  if (o.axes) {
    const O = V.P(ref.pos[0], 0, ref.pos[2]);
    const fw = [Math.sin(ref.yaw), Math.cos(ref.yaw)], rt = [Math.cos(ref.yaw), -Math.sin(ref.yaw)];
    [[fw, o.axes[0]], [rt, o.axes[1]]].forEach(([d, lab]) => {
      const p = V.P(ref.pos[0] + d[0] * V.span * .3, 0, ref.pos[2] + d[1] * V.span * .3);
      el('line', { x1: O[0], y1: O[1], x2: p[0], y2: p[1], stroke: '#8490a6', 'stroke-width': 1.2, 'stroke-linecap': 'round' }, g);
      const t = el('text', { x: p[0] + 4, y: p[1] + (lab === o.axes[0] ? -3 : 9), 'font-size': 9.5, 'font-weight': 600, fill: '#5f687e', 'font-family': FONT }, g); t.textContent = lab;
    });
  }
  const dot = (p, col) => el('circle', { cx: p[0], cy: p[1], r: 4.6, fill: col, stroke: '#fff', 'stroke-width': 1.8 }, g);
  dot(pts[0], START); dot(pts[pts.length - 1], END);
  if (o.labels !== false) {
    const t0 = el('text', { x: pts[0][0] + 7, y: pts[0][1] + 12, 'font-size': 9.5, 'font-weight': 600, fill: '#46395f', 'font-family': FONT }, g); t0.textContent = 'Start';
    const t1 = el('text', { x: pts[pts.length - 1][0] + 7, y: pts[pts.length - 1][1] + 4, 'font-size': 9.5, 'font-weight': 600, fill: '#46395f', 'font-family': FONT }, g); t1.textContent = o.endLabel || 'End';
  }
  return { g, V };
}

window.Q4DPlane = { view: planeView, draw: drawRelPlane, svg: planeSVG, frustum3 };
window.Q4DStyle = { FST, drawF, svgF, trajectory: INK };

/* =========================================================
   RESULTS AT A GLANCE — radar (DSI-Bench / VLM4D rim) + accuracy bars, Qwen3.5-4B / 9B
   ========================================================= */
const AXES = [
  ['DSI-S|Overall', 'DSI-Bench · Overall (Sample-wise)', 'dsi'], ['Dyn-Sce.', 'Observer–Scene · Dynamic Scene', 'dsi'], ['Distance', 'Observer–Object · Distance', 'dsi'],
  ['Orient.', 'Observer–Object · Orientation', 'dsi'], ['Real', 'VLM4D · Real', 'vlm'], ['VLM4D|Overall', 'VLM4D · Overall', 'vlm'], ['Synthetic', 'VLM4D · Synthetic', 'vlm'],
  ['Fixed-Obs.', 'Object–Scene · Fixed Observer', 'dsi'], ['Dyn-Obs.', 'Object–Scene · Dynamic Observer', 'dsi'], ['Static-Sce.', 'Observer–Scene · Static Scene', 'dsi'],
];
// per backbone: [DSI-S, Dyn-Sce, Distance, Orient, VLM real, VLM overall, VLM synth, Fixed-Obs, Dyn-Obs, Static-Sce]
const RAD = {
  '9B': { ours: [63.3, 67.8, 88.0, 52.4, 65.6, 65.9, 66.7, 58.8, 56.5, 62.5], gsm: [49.0, 40.1, 88.0, 50.9, 63.0, 63.5, 64.9, 50.4, 46.8, 51.0], geo: [43.2, 35.3, 81.5, 51.5, 58.6, 59.5, 62.2, 46.4, 42.8, 34.1], base: [43.4, 39.9, 67.9, 43.5, 59.1, 60.0, 62.9, 39.3, 44.0, 38.5] },
  '4B': { ours: [59.6, 62.2, 87.0, 53.2, 63.5, 64.0, 65.8, 55.5, 55.4, 53.3], gsm: [44.9, 35.5, 86.8, 50.6, 60.9, 61.4, 63.1, 48.4, 45.3, 36.4], geo: [40.0, 31.4, 71.7, 46.2, 53.4, 53.2, 52.6, 45.1, 42.2, 29.2], base: [38.5, 32.3, 60.9, 38.5, 59.3, 57.2, 50.6, 36.8, 42.4, 31.3] },
};
const BARS = {  // DSI-S, DSI-G, VLM4D, Quartet4D-Val
  '9B': { base: [43.4, 22.0, 60.0, 50.4], geo: [43.2, 18.2, 59.5, 59.0], gsm: [49.0, 27.1, 63.5, 64.1], ours: [63.3, 51.9, 65.9, 68.6] },
  '4B': { base: [38.5, 14.2, 57.2, 43.5], geo: [40.0, 15.7, 53.2, 53.7], gsm: [44.9, 22.7, 61.4, 58.8], ours: [59.6, 46.9, 64.0, 64.5] },
};
const GPT = [58.8, 42.2, 79.3, null];
const SER = [
  { k: 'ours', name: () => 'Quartet4D', col: '#d2afff' },
  { k: 'gsm', name: () => 'GSM', col: '#ffa77d' },
  { k: 'geo', name: () => 'GeoSR-4D', col: '#75dfca' },
  { k: 'base', name: bb => 'Qwen3.5-' + bb, col: '#a1b4d4', dash: true },
];
let BB = '9B';
const hidden = new Set();
function initRadar() {
  const host = document.querySelector('#radar'); if (!host) return;
  const cx = 270, cy = 176, R = 112, LO = .35;          // LO: radius 0 = 35% of the best score → baselines read smaller
  const s = el('svg', { viewBox: '40 -16 460 404', class: 'radar-svg', role: 'img', 'aria-label': 'Radar chart of accuracy per task' }, host);
  const defs = el('defs', {}, s);
  const ang = j => -Math.PI / 2 + 2 * Math.PI * j / AXES.length;
  const XY = (r, j) => [cx + r * Math.cos(ang(j)), cy + r * Math.sin(ang(j))];
  // benchmark rim: DSI-Bench arc (7 axes) and VLM4D arc (3 axes)
  const RIM = R + 52, half = Math.PI / AXES.length;
  const arc = (a0, a1, rr) => `M${(cx + rr * Math.cos(a0)).toFixed(1)} ${(cy + rr * Math.sin(a0)).toFixed(1)} A${rr} ${rr} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${(cx + rr * Math.cos(a1)).toFixed(1)} ${(cy + rr * Math.sin(a1)).toFixed(1)}`;
  const vA0 = ang(4) - half + .03, vA1 = ang(6) + half - .03, dA0 = ang(7) - half + .03, dA1 = ang(3) + half - .03 + 2 * Math.PI;
  el('path', { d: arc(dA0, dA1, RIM), fill: 'none', stroke: '#b99cf4', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: .85 }, s);
  el('path', { d: arc(vA0, vA1, RIM), fill: 'none', stroke: '#8fb5d9', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: .9 }, s);
  el('path', { id: 'rim-dsi', d: arc(ang(0) - 1.1, ang(0) + 1.1, RIM + 8), fill: 'none' }, defs);
  el('path', { id: 'rim-vlm', d: `M${(cx - (RIM + 18)).toFixed(1)} ${cy} A${RIM + 18} ${RIM + 18} 0 0 0 ${(cx + RIM + 18).toFixed(1)} ${cy}`, fill: 'none' }, defs);
  const t1 = el('text', { 'font-size': 15, 'font-weight': 700, fill: '#d6c2ff', 'font-family': FONT, 'text-anchor': 'middle' }, s); const tp1 = el('textPath', { href: '#rim-dsi', startOffset: '50%' }, t1); tp1.textContent = 'DSI-Bench';
  const t2 = el('text', { 'font-size': 15, 'font-weight': 700, fill: '#a9cbee', 'font-family': FONT, 'text-anchor': 'middle', dy: 10 }, s); const tp2 = el('textPath', { href: '#rim-vlm', startOffset: '50%' }, t2); tp2.textContent = 'VLM4D';
  const grid = el('g', {}, s);
  [.25, .5, .75, 1].forEach(k => el('circle', { cx, cy, r: R * k, fill: 'none', stroke: '#9b8aaa', 'stroke-opacity': .32 }, grid));
  AXES.forEach((_, j) => { const p = XY(R, j); el('path', { d: `M${cx} ${cy}L${p[0].toFixed(2)} ${p[1].toFixed(2)}`, stroke: '#9b8aaa', 'stroke-opacity': .26 }, grid); });
  const traces = el('g', { class: 'radar-traces' }, s);
  const axesG = el('g', {}, s), choices = [];
  AXES.forEach(([lab], j) => {
    const g = el('g', { class: 'axis-choice', role: 'button', tabindex: 0, 'aria-label': AXES[j][1] }, axesG);
    const a0 = ang(j) - half, a1 = ang(j) + half, RR = R + 40;
    el('path', { class: 'axis-sector', d: `M${cx} ${cy}L${(cx + RR * Math.cos(a0)).toFixed(2)} ${(cy + RR * Math.sin(a0)).toFixed(2)}A${RR} ${RR} 0 0 1 ${(cx + RR * Math.cos(a1)).toFixed(2)} ${(cy + RR * Math.sin(a1)).toFixed(2)}Z` }, g);
    const p = XY(R + 20, j), c = Math.cos(ang(j)), sn = Math.sin(ang(j));
    const t = el('text', { x: p[0].toFixed(2), y: (p[1] + (sn < -.5 ? -6 : sn > .5 ? 10 : 4)).toFixed(2), 'text-anchor': Math.abs(c) < .2 ? 'middle' : c > 0 ? 'start' : 'end' }, g);
    lab.split('|').forEach((ln, i) => { const ts = el('tspan', { x: p[0].toFixed(2), dy: i ? 14 : 0 }, t); ts.textContent = ln; });
    choices.push(g);
  });
  const out = document.querySelector('#radar-readout');
  let cur = 0, shownPts = null, tw = null;
  const target = () => { const D = RAD[BB], best = AXES.map((_, j) => Math.max(...SER.map(S => D[S.k][j]))); const rad = (v, j) => R * Math.max(0, (v / best[j] - LO) / (1 - LO)); const o = {}; SER.forEach(S => { o[S.k] = D[S.k].map((v, j) => XY(rad(v, j), j)); }); return o; };
  function paint(P) {
    traces.innerHTML = '';
    [...SER].reverse().forEach(S => {
      if (hidden.has(S.k)) return;
      const g = el('g', { class: 'radar-series' }, traces), pts = P[S.k];
      el('path', { d: 'M' + pts.map(p => p.map(v => v.toFixed(2)).join(' ')).join('L') + 'Z', stroke: S.col, 'stroke-width': S.k === 'ours' ? 3 : 2, fill: S.col, 'fill-opacity': S.k === 'ours' ? .2 : .05, 'stroke-linejoin': 'round', 'stroke-dasharray': S.dash ? '3 3' : null }, g);
      pts.forEach(p => el('circle', { cx: p[0].toFixed(2), cy: p[1].toFixed(2), r: 2.6, fill: S.col }, g));
    });
  }
  function draw() {
    const to = target();
    if (!shownPts) { shownPts = to; paint(to); inspect(cur); return; }
    const from = shownPts, t0 = performance.now(); cancelAnimationFrame(tw);
    const step = now => { const u = Math.min(1, (now - t0) / 650), e = u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; const P = {}; SER.forEach(S => { P[S.k] = to[S.k].map((q, j) => [from[S.k][j][0] + (q[0] - from[S.k][j][0]) * e, from[S.k][j][1] + (q[1] - from[S.k][j][1]) * e]); }); paint(P); shownPts = P; if (u < 1) tw = requestAnimationFrame(step); };
    tw = requestAnimationFrame(step); inspect(cur);
  }
  function inspect(j) {
    cur = j; choices.forEach((c, i) => c.setAttribute('aria-pressed', i === j));
    const D = RAD[BB];
    out.innerHTML = `<strong>${AXES[j][1]}</strong><div>${SER.filter(S => !hidden.has(S.k)).map(S => `<span style="--trace:${S.col}"><i></i>${S.name(BB)} <b>${D[S.k][j].toFixed(1)}</b></span>`).join('')}</div>`;
  }
  choices.forEach((c, j) => ['pointerenter', 'focus', 'click'].forEach(ev => c.addEventListener(ev, () => inspect(j))));
  const leg = document.querySelector('#radar-legend');
  const drawLeg = () => { leg.innerHTML = SER.map(S => `<button type="button" aria-pressed="${!hidden.has(S.k)}" data-k="${S.k}" style="--trace:${S.col}"><i></i>${S.name(BB)}</button>`).join('');
    leg.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { const k = b.dataset.k; if (hidden.has(k)) hidden.delete(k); else if (hidden.size < SER.length - 1) hidden.add(k); drawLeg(); draw(); })); };
  drawLeg(); draw();
  window.__setRadarBB = () => { drawLeg(); draw(); };
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { traces.classList.add('in-view'); io.disconnect(); } }), { threshold: .3 });
  io.observe(host);
}
function initDarkBars() {
  const host = document.querySelector('#dk-bars'); if (!host) return;
  const NAMES = ['DSI-Bench|Sample-wise', 'DSI-Bench|Group-wise', 'VLM4D|Overall', 'Quartet4D-Val|Overall'];
  const gpt = { k: 'gpt', name: () => 'GPT-5.6-Sol', col: '#9f96ad' };
  const series = [...SER, gpt];
  const keyEl = document.querySelector('#dk-key');
  const drawKey = () => {
    keyEl.innerHTML = series.map(s => `<span class="key-${s.k}" style="--c:${s.col}">${s.name(BB)}</span>`).join('');
  };
  host.innerHTML = NAMES.map((name, j) => {
    const [benchmark, metric] = name.split('|');
    const rows = (GPT[j] == null ? SER : series).map(s =>
      `<span class="b-${s.k}" data-k="${s.k}" data-j="${j}"><i style="background:${s.col}"></i><b></b></span>`).join('');
    return `<div class="dk-row"><div class="dk-name">${benchmark}<small>${metric}</small></div><div class="dk-stack">${rows}</div></div>`;
  }).join('');
  let shown = false;
  function update() {
    const D = BARS[BB]; drawKey();
    NAMES.forEach((_, j) => {
      host.querySelectorAll(`span[data-j="${j}"]`).forEach(sp => { const k = sp.dataset.k, v = k === 'gpt' ? GPT[j] : D[k][j];
        sp.querySelector('i').style.width = shown ? v.toFixed(1) + '%' : '0%'; sp.querySelector('b').textContent = v.toFixed(1); });
    });
  }
  update();
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { shown = true; update(); io.disconnect(); } }), { threshold: .3 });
  io.observe(host);
  document.querySelectorAll('#dk-seg button').forEach(b => b.addEventListener('click', () => {
    BB = b.dataset.b; document.querySelectorAll('#dk-seg button').forEach(x => x.setAttribute('aria-pressed', x === b));
    update(); window.__setRadarBB && window.__setRadarBB();
  }));
}
try { initDarkBars(); } catch (e) { console.error('[darkbars]', e); }
try { initRadar(); } catch (e) { console.error('[radar]', e); }
})();
