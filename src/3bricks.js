/* ============================================================
   3. BRICKS: every part is a pile of separate bricks, so it can fall apart into them
   ============================================================ */
const SR = .15, SH = .1, GAP = .005; // stud radius, stud height, seam
const geoCache = new Map();
/* Real proportions: 8 mm stud pitch = .5, brick 9.6 mm = .6, plate 3.2 mm = .2, stud 4.8 x 1.7 mm, tube 6.5 mm */
const WALL = .075, TUBE = .203;
function lathe(pts, seg) { return new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg); }
const bare = g => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); return g; };
function studGeo() { return bare(lathe([[SR, 0], [SR, SH - .007], [SR - .007, SH], [0, SH]], 16)); }
function withStuds(g, spots, top) { const l = [bare(g)]; for (const [x, z] of spots) { const s = studGeo(); s.translate(x, top, z); l.push(s); } return l.length > 1 ? BGU.mergeGeometries(l) : l[0]; }
function extr(shape, h, seg = 6, b = .005) { const g = new THREE.ExtrudeGeometry(shape, { depth: h - 2 * b - GAP, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b - GAP / 2, bevelSegments: 1, curveSegments: seg }); g.translate(0, 0, -(h - 2 * b - GAP) / 2); return g; }
const rectS = (W, D) => { const s = new THREE.Shape(); s.moveTo(-W, -D); s.lineTo(W, -D); s.lineTo(W, D); s.lineTo(-W, D); s.closePath(); return s; };
const arcS = (ro, ri, t) => { const s = new THREE.Shape(); s.absarc(0, 0, ro, -t, t, false); s.absarc(0, 0, ri, t, -t, true); s.closePath(); return s; };
/* a moulded brick: solid outside, hollow underneath, with tubes that grip the studs below */
function hollow(shape, rim, hole, h, tubes, seg) {
  let g = bare(extr(shape, h, seg).rotateX(-Math.PI / 2)); const P = g.attributes.position, out = [], B = -h / 2 + GAP / 2 + .001; // drop the flat bottom
  for (let i = 0; i < P.count; i += 3) { if (P.getY(i) < B && P.getY(i + 1) < B && P.getY(i + 2) < B) continue; for (let k = 0; k < 3; k++) out.push(P.getX(i + k), P.getY(i + k), P.getZ(i + k)); }
  const y0 = -h / 2 + GAP / 2, y1 = h / 2 - Math.min(.09, h * .4), pts = hole.getPoints(seg); if (THREE.ShapeUtils.isClockWise(pts)) pts.reverse();
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if (a.distanceTo(b) < 1e-5) continue; const A = [a.x, y0, -a.y], C = [b.x, y0, -b.y], D = [b.x, y1, -b.y], E = [a.x, y1, -a.y]; out.push(...A, ...D, ...C, ...A, ...E, ...D); }
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); g.computeVertexNormals(); const L = [g]; rim.holes = [hole];
  const r = bare(new THREE.ShapeGeometry(rim, seg)); r.rotateX(Math.PI / 2); r.translate(0, y0, 0); const c = bare(new THREE.ShapeGeometry(hole, seg)); c.rotateX(Math.PI / 2); c.translate(0, y1, 0); L.push(r, c);
  for (const [x, z, R] of tubes) { const t = bare(R < .15 ? lathe([[0, y0], [R, y0], [R, y1]], 10) : lathe([[SR, y1], [SR, y0], [R, y0], [R, y1]], 14)); t.translate(x, 0, z); L.push(t); }
  return BGU.mergeGeometries(L);
}
const grid = n => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * STUD);
/* keys (sizes in studs, heights in metres). flags: n = no studs, s = solid, no underside
   b,w,d,h brick or plate   j,w,d,h jumper: studs only down the middle   c,dia,h round   m,h quarter of a 4x4 round
   k,r0,r1,h cone   y,h pyramid   d,r,h dome   n,r0,r1,h nozzle   p,r,h quarter-cylinder panel   z side stud
   f,b0,t0,b1,t1 one-stud-wide wing brick lying on its side, sloped to order */
function geo(key) {
  let g = geoCache.get(key); if (g) return g; const a = key.split(','), f = a.slice(1).filter(x => x !== 'n' && x !== 's').map(Number), plain = a.includes('n', 1), solid = a.includes('s', 1);
  if (a[0] === 'b' || a[0] === 'j') {
    const [w, d, h] = f, W = w * STUD / 2, D = d * STUD / 2, sp = [], tb = []; if (solid || w < 1 || d < 1) g = extr(rectS(W, D), h).rotateX(-Math.PI / 2);
    else { if (w > 1 && d > 1) for (const x of grid(w - 1)) for (const z of grid(d - 1)) tb.push([x, z, TUBE]); else if (w > 1) for (const x of grid(w - 1)) tb.push([x, 0, .1]); else for (const z of grid(d - 1)) tb.push([0, z, .1]); const e = .005 + GAP / 2; g = hollow(rectS(W, D), rectS(W - e, D - e), rectS(W - WALL, D - WALL), h, tb, 4); }
    if (!plain) for (const x of grid(w)) for (const z of a[0] === 'j' ? [0] : grid(d)) sp.push([x, z]); g = withStuds(g, sp, h / 2 - .008);
  } else if (a[0] === 'c') {
    const [dia, h] = f, r = dia * STUD / 2 - GAP, b = Math.min(.006, h * .1), H = h / 2 - GAP / 2, sg = dia > 2 ? 48 : dia > 1 ? 32 : 18, up = [[r - b, -H], [r, -H + b], [r, H - b], [r - b, H], [0, H]], c = H - Math.min(.09, h * .4); g = lathe(solid || dia < 1 ? [[0, -H], ...up] : [[0, c], [r - WALL, c], [r - WALL, -H], ...up], sg); const L = [BGU.toCreasedNormals(bare(g), .5)];
    if (!solid && dia > 1) for (const x of grid(dia - 1)) for (const z of grid(dia - 1)) if (Math.hypot(x, z) + TUBE < r) { const t = bare(lathe([[SR, c], [SR, -H], [TUBE, -H], [TUBE, c]], 14)); t.translate(x, 0, z); L.push(t); }
    g = BGU.mergeGeometries(L); const sp = []; if (!plain) for (const x of grid(dia)) for (const z of grid(dia)) if (Math.hypot(x, z) + SR < r + .01) sp.push([x, z]); g = withStuds(g, sp, H - .006);
  } else if (a[0] === 'm') { const h = f[0], t = Math.PI / 4, q = .46365; const at = [-q, q].map(v => [Math.cos(v) * .79057, Math.sin(v) * .79057]); g = hollow(arcS(1, .5, t - .003), arcS(.983, .517, t - .02), arcS(1 - WALL, .5 + WALL, t - .1), h, [[.7071 * 1, 0, .12]], 14); g = withStuds(BGU.toCreasedNormals(g, .4), at, h / 2 - .008); }
  else if (a[0] === 'k') { const [r0, r1, h] = f, b = .006, H = h / 2 - GAP / 2, c = -H + h * .55; g = lathe([[0, c], [lerp(r0, r1, .55) - WALL - .02, c], [r0 - WALL, -H], [r0 - b, -H], [r0 - GAP, -H + b], [r0 - GAP, -H + .05], [r1 + .004, H - b], [Math.max(0, r1 - b), H], [0, H]], r0 > .6 ? 48 : 32); g = BGU.toCreasedNormals(bare(g), .4); const sp = []; if (!plain) { if (r1 >= .45) for (const x of [-.25, .25]) for (const z of [-.25, .25]) sp.push([x, z]); else if (r1 >= .15) sp.push([0, 0]); } g = withStuds(g, sp, H - .006); }
  else if (a[0] === 'y') { const H = f[0] / 2 - GAP / 2, W = .497, T = .06, lip = -H + .1, P = [], q = (r, y) => [[-r, y, r], [r, y, r], [r, y, -r], [-r, y, -r]], ring = (A, B) => { for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; P.push(...A[i], ...A[j], ...B[j], ...A[i], ...B[j], ...B[i]); } }; ring(q(W, -H), q(W, lip)); ring(q(W, lip), q(T, H)); const t = q(T, H); P.push(...t[0], ...t[1], ...t[2], ...t[0], ...t[2], ...t[3]); const u = q(W, -H); P.push(...u[0], ...u[2], ...u[1], ...u[0], ...u[3], ...u[2]); g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); }
  else if (a[0] === 'o') { // turned nose shapes: 0 cone, 1 tangent ogive, 2 Von Karman, 3 dome
    const [kind, r, h] = f, H = h / 2, rr = r - GAP, n = 36, p = [[0, -H]], rad = x => { if (kind === 0) return rr * x; if (kind === 3) return rr * Math.sqrt(Math.max(0, 1 - (1 - x) ** 2)); if (kind === 1) { const q = (r * r + h * h) / (2 * r); return (Math.sqrt(q * q - (h * (1 - x)) ** 2) + r - q) * rr / r; } const t = Math.acos(1 - 2 * x); return rr * Math.sqrt(Math.max(0, (t - Math.sin(2 * t) / 2) / Math.PI)); };
    for (let i = n; i >= 0; i--) { const x = (i / n) ** (kind === 0 ? 1 : 1.7); p.push([Math.max(i ? .012 : 0, rad(x)), H - x * h]); } g = lathe(p, 48); g = BGU.toCreasedNormals(bare(g), .7); }
  else if (a[0] === 't') { const [R0, r, deg] = f; g = bare(new THREE.TorusGeometry(R0, r, 8, deg > 300 ? 48 : 20, deg * Math.PI / 180)); }
  else if (a[0] === 'D') { const [r, h] = f; g = new THREE.CylinderGeometry(r, r, h, 48, 1, true); g = g.toNonIndexed(); }
  else if (a[0] === 'd') { const [r, h] = f; g = new THREE.SphereGeometry(r - GAP, 32, 14, 0, 6.2832, 0, Math.PI / 2); g.scale(1, h / r, 1); g.translate(0, -h / 2, 0); g = bare(g); }
  else if (a[0] === 'n') { const [r0, r1, h] = f, H = h / 2, o = []; for (let i = 0; i <= 16; i++) { const t = i / 16; o.push([lerp(r1, r0, Math.pow(t, .62)) + (i % 2 && i < 12 ? .009 : 0), -H + t * h]); } g = lathe([[0, H - .05], ...[...o].reverse().map(q => [Math.max(.02, q[0] - .035), Math.min(q[1], H - .05)]), ...o, [0, H]], 32); g = BGU.toCreasedNormals(bare(g), .6); }
  else if (a[0] === 'p') { const [r, h] = f; g = BGU.toCreasedNormals(bare(extr(arcS(r, r - .055, Math.PI / 4 - .003), h, 14, .01).rotateX(-Math.PI / 2)), .4); }
  else if (a[0] === 'z') { g = studGeo(); }
  else if (a[0] === 'f') { const [b0, t0, b1, t1] = f, s = new THREE.Shape(); s.moveTo(-.3, b0); s.lineTo(.3, b1); s.lineTo(.3, t1); s.lineTo(-.3, t0); s.closePath(); const L = [bare(extr(s, .5))], n = Math.round((t1 - b1) / STUD); for (let i = 0; i < n; i++) { const q = studGeo(); q.rotateZ(-Math.PI / 2); q.translate(.292, b1 + .25 + i * .5, 0); L.push(q); } g = BGU.mergeGeometries(L); }
  else if (a[0] === 'j2') { const q = a[1] === 'b' ? geo('b,2,2,.2,n') : geo('c,2,.2,n'); g = withStuds(q.clone(), [[0, 0]], .092); }
  g.computeBoundingBox(); const bb = g.boundingBox; g.userData = { h: V((bb.max.x - bb.min.x) / 2, (bb.max.y - bb.min.y) / 2, (bb.max.z - bb.min.z) / 2) }; geoCache.set(key, g); return g;
}

const RAW = { M1: 0xb9bdc2, M2: 0xb06a3c, M3: 0x4a4f55, M4: 0x2c2e31, M5: 0xc99a3a, K: 0x1d2124, G: 0x646c73, S: 0xa5adb4, W: 0xf0f0ea, Y: 0xf7bd12, R: 0xc4170f, T: 0x12a3a0, B: 0x0a55a6, C: 0xa8642c, E: 0x08090a };
const SIDE = [0, 0, -Math.PI / 2]; // studs pointing outwards
/* Parts are listed as layers from the top down. mt: side mounts [{y,t,faces}], cap: height of the tube round an engine above.
   Colours starting with M are bare metal; pieces with tx carry printed markings. */
function model(id, hr = .5, mt = [], cap = 0) {
  const d = PARTS[id], P = [], h = d.h; const add = (g, x, y, z, c, r, t, k) => P.push({ g, p: [x, y, z], r: r || [0, 0, 0], c, t, k });
  const face = (i, x, z) => { const c = Math.cos(i * Math.PI / 2), s = Math.sin(i * Math.PI / 2); return [x * c - z * s, x * s + z * c]; };
  const print = (R, y, H, art) => P.push({ g: `D,${(R + .0025).toFixed(4)},${H.toFixed(2)}`, p: [0, y, 0], r: [0, 0, 0], c: 'A', k: 1, tx: art + '|' + (R > .6 ? 2 : 1) + '|' + H.toFixed(1) });
  const mac = (y, c) => { for (let i = 0; i < 4; i++) add('m,.6', 0, y, 0, c, [0, Math.PI / 4 + i * Math.PI / 2, 0]); add('c,2,.6', 0, y, 0, 'G'); };
  const sides = (y, R, f, z = [-.25, .25]) => { for (const i of f) for (const t of z) { const [x, q] = face(i, R - .008, t); add('z', x, y, q, 'A', [0, -i * Math.PI / 2, -Math.PI / 2], 0, 1); } };
  let y = h / 2; const lay = (g, H, c, t) => { add(g, 0, y - H / 2, 0, c, 0, t); y -= H; };
  const pip = b => { add('b,1,1,.6', 0, b + .3, 0, 'T'); for (const f of [1, -1]) { for (const s of [-1, 1]) add('c,.26,.02,n,s', s * .1, b + .36, f * .252, 'E', [Math.PI / 2, 0, 0], 0, 1); add('b,.34,.05,.02,n,s', 0, b + .2, f * .252, 'E', [Math.PI / 2, 0, 0], 0, 1); } add('c,1,.2', 0, b + .7, 0, 'Y'); };
  if (d.hull) { // the airframe: always the same white tube, filled with bricks and plates around whatever is bolted on
    const [lo, hi] = d.hull, wide = d.s === 2, R = wide ? 1 : .5, art = d.fuel ? 'fuel' : 'body';
    const brick = yy => wide ? mac(yy, 'A') : add('c,2,.6', 0, yy, 0, 'A'), plate = yy => add(wide ? 'c,4,.2' : 'c,2,.2', 0, yy, 0, 'A'); let runs = [];
    const fill = (top, bot) => { let q = Math.round((top - bot) / .2); if (q <= 0) return; runs.push([top, bot]); let b = Math.floor(q / 3), p = q - b * 3; if (wide && p === 0 && b > 1) { b--; p = 3; } const n = b + p; let yy = top, used = 0; for (let i = 0; i < n; i++) { if (b < 1 || (p > 0 && used * n <= i * (used + p))) { plate(yy - .1); used++; p--; yy -= .2; } else { brick(yy - .3); b--; yy -= .6; } } };
    let top = hi; const slots = [...new Set(mt.map(m => m.y.toFixed(2)))].map(Number).sort((a, b) => b - a);
    for (const s of slots) { fill(top, s + .3); top = s - .3; const ms = mt.filter(m => Math.abs(m.y - s) < .01), f = [...new Set(ms.flatMap(m => m.f))];
      if (ms[0].t === 'boost') { for (const e of [.2, 0, -.2]) add(wide ? 'c,4,.2' : 'c,2,.2', 0, s + e, 0, 'G'); }
      else { if (wide) { add('b,2,2,.6', 0, s, 0, 'G'); for (let i = 0; i < 4; i++) { const [x, z] = face(i, .75, 0); add('b,1,2,.6', x, s, z, 'A', [0, -i * Math.PI / 2, 0]); } sides(s, 1, f); } else { for (const q of [-.25, .25]) add('b,1,2,.6', q, s, 0, 'A'); sides(s, .5, f); }
        for (const m of ms) if (m.t === 'leg') for (const i of m.f) { const [x, z] = face(i, d.r + .1, 0); add('b,1,2,.2', x, s, z, 'K', [0, -i * Math.PI / 2, -Math.PI / 2]); } } }
    fill(top, lo); y = lo; runs.sort((a, b) => (b[0] - b[1]) - (a[0] - a[1])); runs.forEach(([a, b], i) => { if (a - b > .55) print(R, (a + b) / 2, a - b - .02, i ? 'lines' : art); });
  }
  const nose = (kind, H) => { lay(`o,${kind},.5,${H}`, H, 'A'); lay('c,2,.2', .2, 'A'); };
  const bolts = (R, yy, n, c = 'M1') => { for (let i = 0; i < n; i++) { const q = i / n * 6.2832; add('c,.16,.05,n,s', Math.cos(q) * R, yy, Math.sin(q) * R, c, 0, 0, 1); } };
  const pump = (x, yy, z, r, L, c, turn = 0) => add(`c,${r * 4},${L},n,s`, x, yy, z, c, [Math.PI / 2, turn, 0]);
  const casing = (H, art) => { let q = Math.round(H / .2), yy = y; while (q > 0) { const w = q >= 3 ? 3 : 1; add(`c,2,${w * .2}`, 0, yy - w * .1, 0, 'A'); yy -= w * .2; q -= w; } print(.5, y - H / 2, H - .02, art); y -= H; };
  switch (id) {
    case 'pod_s': case 'pod_g': lay('c,2,.2', .2, 'A'); lay('c,2,1,s', 1, 'tb', 1); pip(y); for (let i = 0; i < 4; i++) { const q = i * 1.5708 + .785; add('b,.12,.2,1,n,s', Math.cos(q) * .485, y + .5, Math.sin(q) * .485, id === 'pod_g' ? 'M1' : 'A', [0, -q, 0], 0, 1); } lay('j2,c', .2, 'A'); lay('c,2,.2', .2, id === 'pod_g' ? 'M3' : 'A'); if (id === 'pod_g') bolts(.5, y + .1, 12); break;
    case 'pod_m': lay('c,2,.2', .2, 'A'); add('k,1,.5,1.2', 0, y - .6, 0, 'A'); for (let i = 0; i < 4; i++) { const q = i * 1.5708 + .785, a = .394; for (const [D, c, o] of [[.95, 'M1', 0], [.74, 'tw', .008]]) add(`c,${D},.03,n,s`, Math.cos(q) * (.755 + o), y - .6, Math.sin(q) * (.755 + o), c, [0, -q, -Math.PI / 2 + a], 0, 1); } y -= 1.2; lay('c,4,.2', .2, 'A'); lay('c,4,.2', .2, 'K'); bolts(1, y + .1, 20); break;
    case 'ring_s': lay('c,2,.2', .2, 'A'); lay('c,2,.2', .2, 'M3'); bolts(.5, y + .1, 10); break;
    case 'ring_m': lay('c,4,.2', .2, 'A'); lay('c,4,.2', .2, 'M3'); bolts(1, y + .1, 20); break;
    case 'nose_f': lay('c,2,.2,n', .2, 'A'); break;
    case 'nose_s': lay('y,.6', .6, 'A'); lay('b,2,2,.2', .2, 'A'); break;
    case 'nose_r': nose(3, .6); break; case 'nose_c': nose(0, 1.2); break; case 'nose_o': nose(1, 1.6); break; case 'nose_k': nose(2, 2); break;
    case 'nose_p': add('c,.7,.06,n,s', 0, y - .03, 0, 'M1'); add('c,.16,1.3,n,s', 0, y - .7, 0, 'M1'); y -= 1.2; add('o,3,.5,.6', 0, y - .3, 0, 'A'); y -= .6; lay('c,2,.2', .2, 'A'); break;
    case 'chute_s': casing(.4, 'chute'); break; case 'chute_m': casing(.6, 'chute'); break;
    case 'adapt': lay('c,2,.2', .2, 'A'); lay('k,1,.5,.6', .6, 'A'); lay('c,4,.2', .2, 'A'); break;
    case 'adapt_r': lay('c,4,.2', .2, 'A'); add('k,1,.5,.6,n', 0, y - .3, 0, 'A', [Math.PI, 0, 0]); y -= .6; lay('c,2,.2', .2, 'A'); break;
    case 'motor_s': case 'motor_l': case 'motor_m': casing(h - .4, 'solid'); add('c,1.5,.08,n,s', 0, y - .04, 0, 'M3'); lay('n,.2,.36,.4', .4, 'M4'); break;
    case 'eng_s1': case 'eng_s2': { const big = id === 'eng_s2', H = big ? .8 : .6; lay('c,2,.2', .2, 'M3'); add(`n,.13,${big ? .43 : .39},${H}`, 0, y - H / 2, 0, big ? 'M1' : 'M2'); add('c,.95,.16,n,s', 0, y - .08, 0, 'M1'); pump(.27, y - .15, 0, .11, .34, 'M1'); pump(-.27, y - .15, 0, .09, .28, 'M3'); if (big) { pump(0, y - .15, .27, .1, .26, 'M2', Math.PI / 2); } for (const s of [1, -1]) add('t,.13,.028,200', s * .23, y - .24, s * .1, s > 0 ? 'M2' : 'M1', [0, s > 0 ? 0 : Math.PI, .4]); add(`t,${big ? .3 : .28},.018,360`, 0, y - H * .52, 0, 'M1', [Math.PI / 2, 0, 0]); y -= H; bolts(.44, h / 2 - .2 - .02, 8); break; }
    case 'eng_sv': lay('c,2,.2', .2, 'M1'); add('n,.07,.44,.8', 0, y - .4, 0, 'M4'); add('c,.7,.14,n,s', 0, y - .07, 0, 'M2'); pump(.22, y - .1, 0, .08, .22, 'M1'); add('t,.33,.016,360', 0, y - .5, 0, 'M1', [Math.PI / 2, 0, 0]); add('t,.2,.016,360', 0, y - .26, 0, 'M1', [Math.PI / 2, 0, 0]); y -= .8; break;
    case 'eng_m1': case 'eng_mv': { const v = id === 'eng_mv'; lay('c,4,.2', .2, 'M3'); add(`n,${v ? .14 : .26},${v ? .93 : .84},1.4`, 0, y - .7, 0, v ? 'M4' : 'M1'); add('c,1.7,.24,n,s', 0, y - .12, 0, 'M3'); for (let i = 0; i < 4; i++) { const q = i * 1.5708 + .4, X = Math.cos(q) * .58, Z = Math.sin(q) * .58; add(`c,.9,${v ? .3 : .5},n,s`, X, y - (v ? .15 : .25), Z, i % 2 ? 'M1' : 'M2'); add('t,.2,.045,190', X * .72, y - .45, Z * .72, 'M1', [0, -q, .2]); } for (const [k, R] of v ? [[.5, .6], [.8, .74], [1.1, .85]] : [[.6, .56], [.95, .71]]) add(`t,${R},.03,360`, 0, y - k, 0, 'M1', [Math.PI / 2, 0, 0]); y -= 1.4; bolts(.92, h / 2 - .22, 16); break; }
    case 'eng_m9': lay('c,4,.2', .2, 'M1'); lay('c,4,.2', .2, 'M3'); for (let i = 0; i < 8; i++) { const q = i * .7854; add('n,.08,.25,.7', Math.cos(q) * .69, y - .35, Math.sin(q) * .69, i % 2 ? 'M1' : 'M2'); add('c,.5,.12,n,s', Math.cos(q) * .69, y - .06, Math.sin(q) * .69, 'M3'); } add('n,.08,.3,.8', 0, y - .4, 0, 'M4'); add('t,.69,.03,360', 0, y - .14, 0, 'M1', [Math.PI / 2, 0, 0]); break;
    case 'dec_s': lay('c,2,.2', .2, 'A'); print(.5, 0, .18, 'pop'); break; case 'dec_m': lay('c,4,.2', .2, 'A'); print(1, 0, .18, 'pop'); break;
    case 'shield_s': lay('c,2,.2', .2, 'C'); break; case 'shield_m': lay('c,4,.2', .2, 'K'); add('k,1,.6,.2,n', 0, y - .1, 0, 'C', [Math.PI, 0, 0]); break;
    case 'sat': lay('c,2,.2', .2, 'M1'); for (const q of [-.25, .25]) add('b,1,2,.6', q, y - .3, 0, 'M5'); sides(y - .3, .5, [0, 1, 2, 3]); for (const s of [1, -1]) { const r = s > 0 ? SIDE : [0, Math.PI, -Math.PI / 2]; add('b,1,2,.2', s * .6, y - .3, 0, 'K', r); add('b,1,2,.2,n', s * .8, y - .3, 0, 'tw', r); add('d,.4,.2', 0, y - .3, s * .6, 'W', [s * Math.PI / 2, 0, 0]); } y -= .6; lay('c,2,.2', .2, 'M1'); lay('c,2,.2', .2, 'K'); break;
    case 'fin_s': case 'fin_w': case 'fin_m': case 'fin_l': case 'fin_c': case 'fin_x': { // wing bricks laid sideways, pressed onto the side studs through a base plate and a jumper
      const { T, B } = d.fin, U = d.fin.rt / 2, m = d.mu, n0 = -B[0], cy = U - n0 * .25; if (d.fin.ctl) { add('c,2,.2', hr + .1, U - .5 * m - .25 + .25, 0, 'M3', SIDE); add('c,2,.2', hr + .3, U - .5 * m - .25 + .25, 0, 'M1', SIDE); } else { add(`b,${n0},2,.2`, hr + .1, cy, 0, 'K', SIDE); add(`j,${n0},2,.2`, hr + .3, cy, 0, 'A', SIDE); }
      for (let i = 0; i < T.length - 1; i++) { const x = hr + .7 + i * .6, c = i === T.length - 2 ? 'W' : 'A', t0 = T[i] / 2, t1 = T[i + 1] / 2, b0 = B[i] / 2, b1 = B[i + 1] / 2; let hiY = t0, loY = b0; const pc = (B0, T0, B1, T1) => { const c0 = (Math.max(T0, T1) + Math.min(B0, B1)) / 2; add('f,' + [B0 - c0, T0 - c0, B1 - c0, T1 - c0].map(v => +v.toFixed(3)).join(), x, U + c0, 0, c); };
        if (t0 !== t1) { hiY = t1 - .5; pc(hiY, t0, hiY, t1); } if (b0 !== b1) { loY = b0 + .5; pc(b0, loY, b1, loY); } let a = hiY; while (a - loY > .01) { const l = Math.min(a - loY, i % 2 ? 1.5 : 2); pc(a - l, a, a - l, a); a -= l; } } break; }
    case 'boost_s': case 'boost_l': { const R = d.br, x = hr + R, big = R > .6, D = big ? 4 : 2, odd = mt[0]?.odd ? 1 : 0; const L = (g, H, c) => { add(g, x, y - H / 2, 0, c); y -= H; };
      if (big) L('o,1,1,1.8', 1.8, 'A'); else L('o,1,.5,.6', .6, 'A');
      for (let i = 0; i < 3; i++) { if (i === odd * 2) { const w = (hr + 2 * R) / STUD; add(`b,${w},${D},.2`, w * STUD / 2, y - .1, 0, 'K'); } else add(`c,${D},.2`, x, y - .1, 0, 'A'); y -= .2; }
      const y0 = y; if (big) { L('c,4,.2', .2, 'A'); for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) add('m,.6', x, y - .3, 0, 'A', [0, Math.PI / 4 + j * Math.PI / 2, 0]); add('c,2,.6', x, y - .3, 0, 'G'); y -= .6; } } else { L('c,2,.6', .6, 'A'); L('c,2,.2', .2, 'A'); } print(R, (y0 + y) / 2, y0 - y - .02, 'solid'); P[P.length - 1].p[0] = x; if (big) { L('c,4,.2', .2, 'K'); L('n,.4,.85,.8', .8, 'M4'); } else L('n,.2,.38,.4', .4, 'M4'); break; }
    case 'leg_s': { const x = hr + .45; add('b,1,1,.6', x, -.3, 0, 'A'); add('c,.5,.9,n,s', x, -.85, 0, 'M1'); add('b,1,1,.2', x, -1.3, 0, 'K'); add('c,2,.2', x, -1.5, 0, 'M3'); break; }
    case 'leg_m': { const x = hr + .7; for (let i = 0; i < 2; i++) add('c,2,.6', x, -.3 - i * .6, 0, 'A'); add('c,1.1,1.3,n,s', x, -1.8, 0, 'M1'); add('c,2,.2', x, -2.5, 0, 'K'); add('c,2,.2', x, -2.7, 0, 'M3'); break; }
    case 'chute_r': add('b,2,2,.2', hr + .1, 0, 0, 'K', SIDE); add('b,2,2,.6', hr + .5, 0, 0, 'A', SIDE); add('c,2,.2,n', hr + .9, 0, 0, 'W', SIDE); break;
    case 'brace': add('b,6,2,.2', hr + .1, 0, 0, 'M3', SIDE); break;
    case 'jar': add('j,1,2,.2', hr + .1, 0, 0, 'K', SIDE); add('c,1,.6,s', hr + .5, 0, 0, 'tg', SIDE, 1); add('c,.5,.3,n,s', hr + .45, 0, 0, 'glow', SIDE, 2); add('c,1,.2', hr + .9, 0, 0, 'M1', SIDE); break;
  }
  if (cap) for (let i = 0; i < 4; i++) add(`p,${d.rt},${+cap.toFixed(2)}`, 0, h / 2 + cap / 2, 0, 'W', [0, Math.PI / 4 + i * Math.PI / 2, 0]);
  return P;
}
/* printed markings, drawn once per size: panel lines, rivets, roll bars and plain labels */
const _prints = new Map();
function printMat(key) {
  let m = _prints.get(key); if (m) return m; const [art, w, hs] = key.split('|'), H = +hs, C = 3.1416 * +w, W = 2048, K = W / C, c = document.createElement('canvas'); c.width = W; c.height = Math.max(32, Math.round(H * K)); const g = c.getContext('2d'), h = c.height; g.textAlign = 'center'; g.textBaseline = 'middle';
  const txt = (s, x, y, px, col, rot) => { g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.font = `700 ${px}px "Barlow Condensed","Arial Narrow",sans-serif`; g.fillStyle = col; g.fillText(s, 0, 0); g.restore(); }, rep = f => { const n = +w > 1 ? 4 : 2; for (let i = 0; i < n; i++) f(W * (i + .5) / n, W / n); };
  if (art === 'body' || art === 'fuel' || art === 'lines') {
    g.fillStyle = 'rgba(20,28,36,.34)'; for (let i = 0; i < 8; i++) g.fillRect(i * W / 8, 0, 2.4, h); g.fillRect(0, 10, W, 2.4); g.fillRect(0, h - 12, W, 2.4); g.fillStyle = 'rgba(20,28,36,.4)'; for (let i = 0; i < 96; i++) for (const y of [22, h - 24]) { g.beginPath(); g.arc((i + .5) * W / 96, y, 2.6, 0, 7); g.fill(); }
    if (art !== 'lines') { const n = +w > 1 ? 16 : 8; g.fillStyle = '#16191c'; for (let i = 0; i < n; i++) if (i % 2) g.fillRect(i * W / n, h * .04, W / n, h * .13); else g.fillRect(i * W / n, h * .17, W / n, h * .13); rep(x => { if (art === 'fuel') { g.fillStyle = '#c4170f'; g.fillRect(x - 175, h * .42, 350, Math.min(150, h * .22)); txt('LIQUID FUEL', x, h * .42 + Math.min(150, h * .22) / 2 + 5, Math.min(92, h * .15), '#fff'); g.strokeStyle = '#16191c'; g.lineWidth = 3; g.strokeRect(x + 235, h * .36, 34, h * .52); g.fillStyle = '#c4170f'; g.fillRect(x + 240, h * .44, 24, h * .44 - 5); for (let i = 1; i < 8; i++) { g.fillStyle = '#16191c'; g.fillRect(x + 235, h * (.36 + i * .065), i % 2 ? 12 : 20, 3); } } else { txt('ROCKET BOX', x, h * .52, Math.min(118, h * .2), '#16191c'); g.fillStyle = '#c4170f'; g.fillRect(x - 230, h * .66, 460, 9); } txt(art === 'fuel' ? 'KEEP AWAY FROM SPARKS' : 'AIRFRAME  RB-1', x, h * .77, 34, 'rgba(22,25,28,.8)'); }); }
  } else if (art === 'solid') { g.fillStyle = '#16191c'; const b = Math.min(70, h * .2); for (const y of [h - b]) { g.save(); g.beginPath(); g.rect(0, y, W, b); g.clip(); g.fillStyle = '#f7bd12'; g.fillRect(0, y, W, b); g.fillStyle = '#16191c'; for (let x = -b; x < W + b; x += 64) { g.beginPath(); g.moveTo(x, y + b); g.lineTo(x + b, y); g.lineTo(x + b + 32, y); g.lineTo(x + 32, y + b); g.fill(); } g.restore(); } rep(x => { txt('SOLID MOTOR', x, (h - b) * .5, Math.min(104, h * .34), '#fff'); }); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 6, W, 3); }
  else if (art === 'chute') { rep(x => { txt('PARACHUTE', x, h * .5, h * .5, '#fff'); }); g.setLineDash([22, 14]); g.strokeStyle = '#fff'; g.lineWidth = 5; for (const y of [h * .12, h * .88]) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } }
  else if (art === 'pop') { g.fillStyle = '#16191c'; for (let x = -h; x < W; x += 72) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.lineTo(x + h + 36, 0); g.lineTo(x + 36, h); g.fill(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; m = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .42, polygonOffset: true, polygonOffsetFactor: -2, envMapIntensity: .8 }); _prints.set(key, m); return m;
}
const _models = new Map(); const varKey = v => v ? (v.cap || 0) + '~' + (v.mt || []).map(m => m.y.toFixed(1) + m.t + m.f.join('') + (m.odd || '')).join('/') : '';
const pieces = (id, hr, v) => { const k = id + '|' + (PARTS[id].rad ? hr : '') + varKey(v); let m = _models.get(k); if (!m) _models.set(k, m = model(id, hr, v?.mt, v?.cap)); return m; };
/* a leg swings on its hinge: 0 folded up against the hull, 1 out and down */
function poseLeg(o, d, hr, k) { const px = hr + (d.id === 'leg_m' ? .7 : .45), a = lerp(Math.PI, Math.atan2(d.leg.o - (px - hr), d.leg.l), k), c = Math.cos(a), s = Math.sin(a); for (const m of o.children) { m.rotation.z = a; m.position.set(px - px * c, -px * s, 0); } }
const DEFCOL = { Pilot: 'yellow', Noses: 'red', Chute: 'orange', Body: 'white', Engines: 'red', Couplers: 'yellow', Wings: 'red', Boosters: 'white', Landing: 'orange', Extras: 'teal' };
function pieceColor(c, paint) { if (c === 'A') return PAINT[paint] ?? 0xffffff; if (c === 'W') return paint === 'white' ? 0xd5201c : RAW.W; if (c === 'tw') return 0x173a5e; if (c === 'tb') return 0x7fd0f5; if (c === 'tg') return 0xb9ffd2; if (c === 'glow') return PAINT.glow; return RAW[c] ?? 0xffffff; }
const MAT = {};
/* moulded plastic is never perfectly smooth: faint ripple, hairline scratches, uneven gloss */
let NOISE = null;
function noiseTex() { // tileable noise: soft cloud, fine grain, cracks, blotches
  if (NOISE) return NOISE; const N = 256, px = new Uint8Array(N * N * 4), per = (x, y, p, s) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, f = (a, b) => PERM[(PERM[((a % p) + p) % p + s] + ((b % p) + p) % p) & 511] / 255, U = u * u * (3 - 2 * u), W = v * v * (3 - 2 * v); return lerp(lerp(f(X, Y), f(X + 1, Y), U), lerp(f(X, Y + 1), f(X + 1, Y + 1), U), W); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = (j * N + i) * 4, x = i / N, y = j / N, sum = (p, o, s) => { let a = .5, t = 0, n = 0; for (let k = 0; k < o; k++) { t += a * per(x * p, y * p, p, s + k * 7); n += a; a *= .55; p *= 2; } return t / n; }; px[q] = 255 * sum(4, 6, 0); px[q + 1] = 255 * sum(32, 3, 40); px[q + 2] = 255 * Math.pow(1 - Math.abs(sum(6, 5, 80) * 2 - 1), 3); px[q + 3] = 255 * sum(3, 4, 120); }
  const t = new THREE.DataTexture(px, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return NOISE = t;
}
function wear(mat, bump = .05, rough = .22) {
  mat.onBeforeCompile = s => { s.uniforms.nzT = { value: noiseTex() }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOp;varying vec3 vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp=position;vOn=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOp;varying vec3 vOn;uniform sampler2D nzT;vec4 wTex(float k){vec3 a=abs(vOn);vec2 q=a.y>.6?vOp.xz:a.x>a.z?vOp.zy:vOp.xy;return texture2D(nzT,q*k);}').replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nvec4 w1=wTex(.53),w2=wTex(2.7);roughnessFactor=clamp(roughnessFactor+(w1.r-.5)*${rough.toFixed(2)}+smoothstep(.93,1.,w2.b)*.22,.05,1.);diffuseColor.rgb*=.97+.05*w1.a;`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal=normalize(normal+vec3(dFdx(w1.r),dFdy(w1.r),0.)*${(bump * 12).toFixed(2)}+vec3(w2.g-.5,w1.g-.5,0.)*${(bump * .35).toFixed(3)});`); }; return mat;
}
function makeMaterials() {
  MAT.brick = wear(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .3, envMapIntensity: .9, specularIntensity: .9 }));
  MAT.glass = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .05, transparent: true, opacity: .16, envMapIntensity: 1.5, depthWrite: false });
  MAT.glow = new THREE.MeshBasicMaterial({ vertexColors: true }); MAT.glow.color.setScalar(1.8);
  MAT.loose = wear(new THREE.MeshStandardMaterial({ roughness: .3, envMapIntensity: .9 }));
  MAT.metal = wear(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .34, metalness: .92, envMapIntensity: 1.3 }), .08, .3);
}
const _merged = new Map(), _m4 = new THREE.Matrix4(), _e = new THREE.Euler();
const pieceMatrix = (pc, out = new THREE.Matrix4()) => out.compose(_mp.set(...pc.p), _dq.setFromEuler(_e.set(...pc.r)), _mv.set(1, 1, 1));
function partGeos(id, hr, paint, v) { // one merged mesh per material
  const k = id + '|' + (PARTS[id].rad ? hr : 0) + '|' + paint + varKey(v); let m = _merged.get(k); if (m) return m; const by = {};
  let ix = 0; for (const pc of pieces(id, hr, v)) { if (pc.tx) { const g = geo(pc.g).clone(); g.applyMatrix4(pieceMatrix(pc)); (by['tx:' + pc.tx] ||= []).push(g); continue; } const src = geo(pc.g), g = src.clone(), hh = src.userData.h.y, sp = src.attributes.position; // no two bricks are quite the same shade, or pressed on perfectly square
    const jit = PERM[(ix * 7 + id.length * 31) & 255] / 255 - .5, sh = 1 + jit * .07; ix++; if (!pc.k && !pc.t && !/^[npkot]/.test(pc.g)) g.rotateY(jit * .009); g.applyMatrix4(pieceMatrix(pc)); const c = new THREE.Color(pieceColor(pc.c, paint)), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const y = sp.getY(i), low = pc.t ? 1 : y < -hh + .03 ? .62 : y < -hh + .1 ? .9 : 1, k = low * sh; a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); (by[/^M/.test(pc.c) ? 'metal' : pc.t === 1 ? 'glass' : pc.t === 2 ? 'glow' : pc.c === 'A' && (paint === 'gold' || paint === 'silver') ? 'metal' : pc.c === 'A' && paint === 'glow' ? 'glow' : 'brick'] ||= []).push(g); }
  m = Object.entries(by).map(([mat, l]) => ({ mat, g: BGU.mergeGeometries(l) })); _merged.set(k, m); return m;
}
function partMesh(id, hr, paint, v) { const g = new THREE.Group(); for (const { mat, g: q } of partGeos(id, hr, paint, v)) { const pt = mat.startsWith('tx:'), m = new THREE.Mesh(q, pt ? printMat(mat.slice(3)) : MAT[mat]); if (pt) m.renderOrder = 1; m.castShadow = mat !== 'glass' && !pt; m.receiveShadow = mat !== 'glass' && mat !== 'glow'; if (mat === 'glass') m.renderOrder = 2; g.add(m); } if (PARTS[id].leg) poseLeg(g, PARTS[id], hr, 0); return g; }
const paintOf = p => p.c || DEFCOL[(p.d || PARTS[p.id]).cat];
function placePart(o, p) { o.position.set(0, p.y, 0); o.rotation.set(0, p.rad ? -p.az : 0, 0); return o; }

/* ---------- loose bricks: real tumbling boxes that bounce, clatter and settle ---------- */
class Loose {
  constructor(scene, max = 900) { this.scene = scene; this.max = max; this.b = []; this.meshes = new Map(); this.hits = 0; this.floor = null; this.g = 9.81; }
  mesh(key, trans) { const k = key + (trans ? 't' : ''); let m = this.meshes.get(k); if (!m) { const mat = trans ? this.gm ||= new THREE.MeshStandardMaterial({ roughness: .06, transparent: true, opacity: .55, envMapIntensity: 1.5 }) : MAT.loose; m = new THREE.InstancedMesh(geo(key), mat, 96); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.setColorAt(0, new THREE.Color(1, 1, 1)); this.meshes.set(k, m); this.scene.add(m); } return m; }
  add(key, color, trans, pos, q, vel, w) { if (this.b.length >= this.max) this.b.shift(); const h = geo(key).userData.h; this.b.push({ key, trans, c: new THREE.Color(color), p: pos.clone(), q: q.clone(), v: vel.clone(), w: w.clone(), h, r: Math.max(.12, (h.x + h.y + h.z) / 3 * .85), still: 0, age: 0 }); }
  clear() { this.b.length = 0; }
  burst(ev, power) { // turn one part into its bricks. ev.pos is the part position in world terms
    const p = ev.p, base = new THREE.Matrix4(), L = pieces(p.d.id, p.hr || .5, p.v), up = ev.n, pw = V(), q = Q(), s = V(), hubW = V(p.rad ? Math.cos(p.az) * (p.hr + .5) : 0, 0, p.rad ? Math.sin(p.az) * (p.hr + .5) : 0);
    const local = new THREE.Matrix4().makeRotationY(p.rad ? -p.az : 0), centre = V(p.x, 0, p.z);
    for (const pc of L) {
      if (pc.k) continue; // printed faces and moulded side studs stay with their brick
      base.multiplyMatrices(local, pieceMatrix(pc)); base.decompose(pw, q, s); pw.sub(centre).applyQuaternion(ev.q); const out = pw.clone(); pw.add(ev.pos); q.premultiply(ev.q);
      const k = Math.min(power, 26), v = ev.vel.clone().multiplyScalar(.5).addScaledVector(out.normalize(), k * (.12 + Math.random() * .3)).add(V((Math.random() - .5), (Math.random() - .5), (Math.random() - .5)).multiplyScalar(k * .3));
      const vn = v.dot(up); if (vn < 0) v.addScaledVector(up, -vn * (1.15 + Math.random() * .35)); v.addScaledVector(up, k * (.05 + Math.random() * .16));
      const paint = paintOf(p); this.add(pc.g, pieceColor(pc.c, paint), pc.t === 1, pw, q, v, V((Math.random() - .5), (Math.random() - .5), (Math.random() - .5)).multiplyScalar(4 + k * .6));
    }
  }
  step(dt, focus) { // floor: {h(p) -> height above ground reference, up(p) -> normal}
    const F = this.floor, c = V(), n = V(), pv = V(), cr = V(), im = V(), cell = new Map(); this.hits = 0;
    const bs = this.b; 
    for (const b of bs) {
      b.age += dt; if (b.still > .7) continue; F.up(b.p, n); b.v.addScaledVector(n, -this.g * dt); const sp = b.v.length(); if (this.air) b.v.multiplyScalar(1 - Math.min(.5, sp * .012 * dt));
      b.p.addScaledVector(b.v, dt); _dq.set(b.w.x * dt / 2, b.w.y * dt / 2, b.w.z * dt / 2, 1); b.q.premultiply(_dq).normalize();
      if (F.h(b.p) > b.h.length() + .1) { b.still = 0; continue; }
      let pen = 0, cnt = 0; const I = (b.h.x ** 2 + b.h.y ** 2 + b.h.z ** 2) / 3 * 1.0 + .004;
      for (let i = 0; i < 8; i++) {
        c.set(i & 1 ? b.h.x : -b.h.x, i & 2 ? b.h.y : -b.h.y, i & 4 ? b.h.z : -b.h.z).applyQuaternion(b.q); const r = cr.copy(c); c.add(b.p); const d = F.h(c); if (d > 0) continue; cnt++; if (-d > pen) pen = -d;
        pv.copy(b.w).cross(r).add(b.v); const vn = pv.dot(n); if (vn > 0) continue; if (vn < -2.2) { this.hits += Math.min(1, -vn * .07); }
        const rn = im.copy(r).cross(n).lengthSq(), j = -(1 + (vn < -.8 ? .38 : 0)) * vn / (1 + rn / I) * .6; im.copy(pv).addScaledVector(n, -vn); const tl = im.length(); if (tl > 1e-4) im.multiplyScalar(-Math.min(.45 * j, tl * .4) / tl); im.addScaledVector(n, j);
        b.v.add(im); b.w.addScaledVector(pv.copy(r).cross(im), 1 / I); if (b.w.lengthSq() > 900) b.w.setLength(30);
      }
      if (cnt) { b.p.addScaledVector(n, Math.min(pen, .5) * .5); b.v.multiplyScalar(1 - 1.6 * dt); b.w.multiplyScalar(1 - 3 * dt); }
      if (cnt > 1 && b.v.lengthSq() < .12 && b.w.lengthSq() < .5) b.still += dt; else b.still = 0;
    }
    // bricks push each other apart, so they pile up instead of overlapping
    const o = focus; for (let i = 0; i < bs.length; i++) { const b = bs[i], k = Math.floor((b.p.x - o.x) * 1.4) * 73856093 ^ Math.floor((b.p.y - o.y) * 1.4) * 19349663 ^ Math.floor((b.p.z - o.z) * 1.4) * 83492791; let l = cell.get(k); if (!l) cell.set(k, l = []); for (const a of l) { if (a.still > .7 && b.still > .7) continue; pv.copy(b.p).sub(a.p); const d = pv.length(), R = a.r + b.r; if (d < R && d > 1e-4) { pv.multiplyScalar(1 / d); const push = (R - d) * .22; a.p.addScaledVector(pv, -push); b.p.addScaledVector(pv, push); const rv = b.v.dot(pv) - a.v.dot(pv); if (rv < 0) { a.v.addScaledVector(pv, rv * .6); b.v.addScaledVector(pv, -rv * .6); if (rv < -1.5) { a.still = b.still = 0; } } } } l.push(b); }
  }
  draw(focus) {
    for (const m of this.meshes.values()) m.count = 0;
    const s = V(1, 1, 1), p = V(); for (const b of this.b) { const m = this.mesh(b.key, b.trans); if (m.count >= 96) continue; m.setMatrixAt(m.count, _m4.compose(p.copy(b.p).sub(focus), b.q, s)); m.setColorAt(m.count, b.c); m.count++; }
    for (const m of this.meshes.values()) { m.visible = m.count > 0; if (m.count) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
  }
}
