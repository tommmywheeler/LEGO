/* ============================================================
   1. CORE: maths helpers, noise, the two worlds, the parts list
   ============================================================ */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const G0 = 9.81;
const STUD = 0.5, BRICK = 0.6, PLATE = 0.2; // metres in the imagination, centimetres on the desk

const PERM = (() => {
  const p = new Uint8Array(512); let s = 1337;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const a = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
  for (let i = 0; i < 512; i++) p[i] = a[i & 255];
  return p;
})();
function noise3(x, y, z) { // smooth value noise, -1..1
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  x -= X; y -= Y; z -= Z;
  const u = x * x * (3 - 2 * x), v = y * y * (3 - 2 * y), w = z * z * (3 - 2 * z);
  const a = X & 255, b = Y & 255, c = Z & 255, a1 = (a + 1) & 255, b1 = (b + 1) & 255, c1 = (c + 1) & 255;
  const h = (i, j, k) => PERM[PERM[PERM[i] + j] + k];
  const l00 = lerp(h(a, b, c), h(a1, b, c), u), l10 = lerp(h(a, b1, c), h(a1, b1, c), u);
  const l01 = lerp(h(a, b, c1), h(a1, b, c1), u), l11 = lerp(h(a, b1, c1), h(a1, b1, c1), u);
  return lerp(lerp(l00, l10, v), lerp(l01, l11, v), w) / 127.5 - 1;
}
function fbm(x, y, z, o) { let s = 0, a = .5, n = 0; for (let i = 0; i < o; i++) { s += a * noise3(x, y, z); n += a; a *= .5; x = x * 2.03 + 11.3; y = y * 2.03 + 5.7; z = z * 2.03 + 3.1; } return s / n; }
const hash2 = (i, j) => PERM[(PERM[i & 255] + (j & 255)) & 511] / 255;

/* Each world is a cube-sphere of square brick cells; six faces, equal-angle grid. */
const FACES = [
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1] }, { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] }, { n: [-1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] }, { n: [0, 0, -1], u: [1, 0, 0], v: [0, 1, 0] }];
function faceOf(x, y, z) { const a = Math.abs(x), b = Math.abs(y), c = Math.abs(z); return b >= a && b >= c ? (y > 0 ? 0 : 1) : a >= c ? (x > 0 ? 2 : 3) : (z > 0 ? 4 : 5); }
function dirToCell(f, x, y, z, N) {
  const F = FACES[f], w = x * F.n[0] + y * F.n[1] + z * F.n[2], u = x * F.u[0] + y * F.u[1] + z * F.u[2], v = x * F.v[0] + y * F.v[1] + z * F.v[2];
  return [(Math.atan2(u, w) / (Math.PI / 2) + .5) * N, (Math.atan2(v, w) / (Math.PI / 2) + .5) * N];
}
function cellToDir(f, i, j, N, out) {
  const F = FACES[f], u = Math.tan((i / N - .5) * Math.PI / 2), v = Math.tan((j / N - .5) * Math.PI / 2), l = 1 / Math.sqrt(1 + u * u + v * v);
  out[0] = (F.n[0] + F.u[0] * u + F.v[0] * v) * l; out[1] = (F.n[1] + F.u[1] * u + F.v[1] * v) * l; out[2] = (F.n[2] + F.u[2] * u + F.v[2] * v) * l; return out;
}
const N0 = 16384; // finest grid per face, about 5.7 m a cell at home

const HOME = {
  id: 'home', name: 'Homeworld', R: 60000, mu: G0 * 60000 * 60000, atmH: 1800, atmTop: 14000, rho0: 1.225, soi: Infinity, step: 1.2,
  height(x, y, z) {
    const c = fbm(x * 1.9 + 7.1, y * 1.9 + 2.2, z * 1.9 + 9.4, 5) + .04;
    let h = c * 1500;
    if (c > .1) { const r = 1 - Math.abs(noise3(x * 9, y * 9, z * 9)); h += smooth(.1, .3, c) * r * r * 900; }
    if (y > .97) { // the coast around the launch pad
      const X = x * 60000, Z = z * 60000, d = Math.hypot(X, Z), w = smooth(13000, 7500, d);
      if (w > 0) {
        const n = fbm(X * .0011 + 3, 5.5, Z * .0011, 3), hill = smooth(230, 1100, d);
        const shore = smooth(900 + n * 500, 1700 + n * 500, X);
        const mtn = smooth(-1700, -4800, Z + n * 900) * smooth(3200, 200, X);
        const rr = 1 - Math.abs(noise3(X * .0006, 9, Z * .0006 + 4));
        let l = 5 + hill * (16 + n * 40 + Math.max(0, n) * 60) + mtn * (120 + rr * rr * 640);
        l = lerp(l, -60, shore);
        h = lerp(h, l, w);
      }
    }
    return h;
  },
  color(h, x, y, z, r) { // seen from far away: sea, shore, grass, rock, snow
    const mix = (a, b, t) => { t = clamp(t, 0, 1); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }; const hex = c => (Math.round(c[0]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[2]);
    if (h <= 0) return hex(mix([36, 96, 118], [12, 40, 78], -h / 220)); const n = fbm(x * 14 + 40, y * 14, z * 14, 3), cold = Math.abs(z) + h / 5000;
    let c = mix([76, 92, 44], [48, 70, 34], n * 1.4 + .5); c = mix(c, [150, 128, 84], smooth(.12, .4, noise3(x * 6 + 40, y * 6, z * 6)) * .8); c = mix([186, 168, 124], c, h / 14); c = mix(c, [112, 104, 94], smooth(220, 420, h + n * 120)); return hex(mix(c, [238, 242, 246], Math.max(smooth(560, 700, h + n * 90), smooth(.82, .9, cold + n * .06)))); }
};
const MOON = {
  id: 'moon', name: 'Pebble', R: 12000, mu: 1.62 * 12000 * 12000, atmH: 1, atmTop: 0, rho0: 0, soi: 80000, step: 1.2,
  dist: 600000, get w() { return Math.sqrt(HOME.mu / this.dist ** 3); }, phase: 1.1,
  height(x, y, z) {
    let h = 160 + fbm(x * 4, y * 4, z * 4, 4) * 260;
    for (const [s, k] of [[3.2, 260], [8, 110], [21, 38]]) {
      const X = x * s + 20, Y = y * s + 20, Z = z * s + 20, i = Math.floor(X), j = Math.floor(Y), l = Math.floor(Z); let m = 9;
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) {
        const q = PERM[PERM[PERM[(i + a) & 255] + ((j + b) & 255)] + ((l + c) & 255)], q2 = PERM[q + 7], q3 = PERM[q + 91];
        const d = Math.hypot(i + a + q / 255 - X, j + b + q2 / 255 - Y, l + c + q3 / 255 - Z); if (d < m) m = d;
      }
      const t = m / .42; if (t < 1.35) h += t < 1 ? (t * t - .8) * k : (.2 * (1.35 - t) / .35) * k;
    }
    return Math.max(4, h);
  },
  color(h, x, y, z, r) { const t = clamp(h / 420 + (r - .5) * .05, 0, 1); { const k = Math.round(lerp(92, 186, t)); return (k << 16) | (k << 8) | Math.round(k * .98); } return t < .25 ? 0x6c7078 : t < .45 ? 0x878c94 : t < .65 ? 0xa0a5ad : t < .85 ? 0xb9bec5 : 0xd3d7dc; }
};
const BODIES = [HOME, MOON];
function moonState(t, p, v) { const a = MOON.phase + MOON.w * t, D = MOON.dist; p.set(Math.sin(a) * D, Math.cos(a) * D, 0); if (v) v.set(Math.cos(a), -Math.sin(a), 0).multiplyScalar(D * MOON.w); return p; }
const quantH = (h, st) => h <= 0 ? 0 : Math.max(1, Math.round(h / st)) * st;
const _cd = [0, 0, 0], _gc = new Map();
function vertexH(B, f, i, j) { const key = (B === HOME ? 0 : 6) + f + 12 * (i + 20000 * j); let h = _gc.get(key); if (h === undefined) { cellToDir(f, i, j, N0, _cd); h = B.height(_cd[0], _cd[1], _cd[2]); if (_gc.size > 9e4) _gc.clear(); _gc.set(key, h); } return h; }
function groundAt(B, x, y, z) { // height of the ground under a point, on the same grid that is drawn; exactly 0 means water
  const f = faceOf(x, y, z), c = dirToCell(f, x, y, z, N0), i = Math.floor(c[0]), j = Math.floor(c[1]), u = c[0] - i, v = c[1] - j;
  const h = lerp(lerp(vertexH(B, f, i, j), vertexH(B, f, i + 1, j), u), lerp(vertexH(B, f, i, j + 1), vertexH(B, f, i + 1, j + 1), u), v);
  if (B === HOME && y > .9999 && Math.abs(x) * 60000 < 12 && Math.abs(z) * 60000 < 12) return h + .4; // the concrete pad
  return Math.max(0, h);
}
const airDensity = (B, alt) => alt >= B.atmTop ? 0 : B.rho0 * Math.exp(-Math.max(0, alt) / B.atmH);
const SUN = V(-.52, .6, .61).normalize();

/* ---------- parts ----------
 s: size (1 = two studs wide, 2 = four studs)   h: height m   m: dry mass kg   fuel kg
 T: vacuum thrust N   isp / ispA: vacuum and sea level   gim: gimbal deg
 cd: drag of the top face   tol: survivable bump m/s   hot: melt point rise in degrees   rad: sticks to the side */
const PARTS = {
  pod_s: { n: 'Pip pod', cat: 'Pilot', s: 1, h: 1.6, m: 90, pod: 1, cd: .85, tol: 11, hot: 900, d: 'Pip the robot sits in here. No steering: it goes wherever you point it.' },
  pod_g: { n: 'Gyro pod', cat: 'Pilot', s: 1, h: 1.6, m: 115, pod: 1, torque: 2000, sas: 1, cd: .6, tol: 11, hot: 900, d: 'A round pod with a spinning gyro inside, so you can steer and hold steady.' },
  pod_m: { n: 'Explorer capsule', cat: 'Pilot', s: 2, st: 1, h: 1.8, m: 420, pod: 1, torque: 12000, sas: 1, cd: .4, tol: 11, hot: 950, d: 'Room for snacks. Wide base, narrow top, made for coming home.' },
  ring_s: { n: 'Gyro ring', cat: 'Pilot', s: 1, h: .4, m: 45, torque: 2200, sas: 1, cd: .9, tol: 10, hot: 900, d: 'Adds steering to any rocket. Stack more for heavier builds.' },
  ring_m: { n: 'Big gyro ring', cat: 'Pilot', s: 2, h: .4, m: 150, torque: 18000, sas: 1, cd: .9, tol: 10, hot: 900, d: 'Turns big rockets without burning fuel.' },
  nose_s: { n: 'Pyramid', cat: 'Noses', s: 1, h: .8, m: 12, cd: .5, wv: 1.1, tol: 9, hot: 1000, d: 'Four flat slopes. The air has to turn sharp corners to get round it.' },
  nose_f: { n: 'Flat top', cat: 'Noses', s: 1, h: .2, m: 5, cd: .85, wv: 1.3, tol: 11, hot: 1000, d: 'No nose at all. Air piles up in front like a hand out of a car window.' },
  nose_c: { n: 'Cone', cat: 'Noses', s: 1, h: 1.4, m: 14, cd: .3, wv: .75, tol: 8, hot: 1100, d: 'A straight cone. Simple, light and a big step up from anything flat.' },
  nose_r: { n: 'Dome', cat: 'Noses', s: 1, h: .8, m: 14, cd: .38, wv: 1.25, tol: 12, hot: 1700, d: 'Good when slow, poor near the speed of sound. A blunt shape pushes hot air away, so it survives heat best.' },
  nose_o: { n: 'Ogive', cat: 'Noses', s: 1, h: 1.8, m: 17, cd: .17, wv: .5, tol: 8, hot: 1300, d: 'A curved point that meets the body smoothly, so the air never has to turn a corner.' },
  nose_k: { n: 'Von Karman', cat: 'Noses', s: 1, h: 2.2, m: 20, cd: .13, wv: .28, tol: 8, hot: 1300, d: 'The shape maths says makes the least drag near the speed of sound. Used on real space launchers.' },
  nose_p: { n: 'Aerospike', cat: 'Noses', s: 1, h: 2, m: 24, cd: .28, wv: .1, tol: 9, hot: 1900, d: 'A thin rod makes its own shock wave ahead of a blunt dome. Only average when slow, superb when supersonic.' },
  chute_s: { n: 'Parachute pack', cat: 'Chute', pack: 1, s: 1, h: .4, m: 28, chute: 48, cd: .85, tol: 9, hot: 1100, d: 'Packed between the nose and the pod. Brings about 250 kg down softly.' },
  chute_m: { n: 'Big parachute pack', cat: 'Chute', pack: 1, s: 1, h: .6, m: 80, chute: 210, cd: .85, tol: 9, hot: 1100, d: 'Four times the cloth. Brings about a tonne down softly.' },
  tube_s: { n: 'Short body', cat: 'Body', s: 1, h: 1.8, hull: [-.9, .9], m: 24, cd: .95, tol: 9, hot: 1000, d: 'The airframe. Everything else fixes to this.' },
  tube_l: { n: 'Long body', cat: 'Body', s: 1, h: 3, hull: [-1.5, 1.5], m: 40, cd: .95, tol: 9, hot: 1000, d: 'A longer airframe puts the weight further from the wings, so it flies straighter. Holds twice the liquid fuel.' },
  tank_s1: { n: 'Short body', cat: 'Body', s: 1, h: 1.8, hull: [-.9, .9], m: 42, fuel: 200, cd: .9, tol: 8, hot: 1000, d: 'The airframe, filled with liquid fuel for the engine below.' },
  tank_s2: { n: 'Long body', cat: 'Body', s: 1, h: 3, hull: [-1.5, 1.5], m: 78, fuel: 410, cd: .9, tol: 8, hot: 1000, d: 'A long airframe filled with liquid fuel for the engine below.' },
  tank_s3: { n: 'Extra long body', cat: 'Body', s: 1, h: 4.2, hull: [-2.1, 2.1], m: 112, fuel: 625, cd: .9, tol: 8, hot: 1000, d: 'The most fuel for its weight at this width, but it bends more easily. Liquid engines only.' },
  tank_m1: { n: 'Wide body', cat: 'Body', s: 2, h: 2.4, hull: [-1.2, 1.2], m: 240, fuel: 1500, cd: .9, tol: 8, hot: 900, d: 'Four studs across, full of liquid fuel.' },
  tank_m2: { n: 'Wide long body', cat: 'Body', s: 2, h: 4.8, hull: [-2.4, 2.4], m: 430, fuel: 3100, cd: .9, tol: 8, hot: 900, d: 'The most fuel you can carry in one piece.' },
  adapt: { n: 'Shoulder', cat: 'Body', s: 2, st: 1, h: 1, m: 60, cd: .3, tol: 9, hot: 900, d: 'Joins two-stud parts on top to four-stud parts below.' },
  adapt_r: { n: 'Upside-down shoulder', cat: 'Body', s: 2, sb: 1, h: 1, m: 60, cd: .9, tol: 9, hot: 900, d: 'Four studs on top, two below.' },
  motor_s: { n: 'Fizzer', cat: 'Engines', s: 1, h: 1, nz: .4, m: 35, fuel: 55, solid: 1, T: 5600, isp: 84, ispA: 80, cd: .95, tol: 9, hot: 1500, d: 'Solid motor. Once lit it burns to the end, about eight seconds.' },
  motor_l: { n: 'Slow burner', cat: 'Engines', s: 1, h: 1.6, nz: .4, m: 50, fuel: 125, solid: 1, T: 5800, isp: 92, ispA: 86, cd: .95, tol: 9, hot: 1500, d: 'Solid motor with a gentle push that lasts and lasts. Keep the rocket light.' },
  motor_m: { n: 'Banger', cat: 'Engines', s: 1, h: 1.4, nz: .4, m: 70, fuel: 230, solid: 1, T: 13500, isp: 92, ispA: 86, cd: .95, tol: 9, hot: 1500, d: 'A serious solid motor. Triple the fuel of the Fizzer.' },
  eng_s1: { n: 'Candle', cat: 'Engines', s: 1, h: .8, nz: .6, m: 66, T: 16000, isp: 112, ispA: 100, gim: 7, cd: .95, tol: 8, hot: 1500, d: 'Your first liquid engine. Throttles, restarts, and swivels to steer.' },
  eng_s2: { n: 'Torch', cat: 'Engines', s: 1, h: 1, nz: .6, m: 120, T: 33000, isp: 110, ispA: 101, gim: 7, cd: .95, tol: 8, hot: 1500, d: 'Double the push of the Candle, for lower stages.' },
  eng_sv: { n: 'Lantern', cat: 'Engines', s: 1, h: 1, nz: .8, m: 46, T: 7500, isp: 152, ispA: 60, gim: 6, cd: .95, tol: 7, hot: 1500, d: 'Wide bell for empty space. Hopeless at sea level, superb above the air.' },
  eng_m1: { n: 'Bonfire', cat: 'Engines', s: 2, h: 1.6, nz: 1.4, m: 420, T: 125000, isp: 122, ispA: 112, gim: 6, cd: .95, tol: 8, hot: 1500, d: 'Four-stud lifting engine.' },
  eng_m9: { n: 'Birthday cake', cat: 'Engines', s: 2, h: 1.2, nz: .8, m: 880, T: 250000, isp: 123, ispA: 114, gim: 6, cd: .95, tol: 8, hot: 1500, d: 'Nine Candles on one plate. Everything shakes.' },
  eng_mv: { n: 'Comet', cat: 'Engines', s: 2, h: 1.6, nz: 1.4, m: 250, T: 36000, isp: 168, ispA: 70, gim: 6, cd: .95, tol: 7, hot: 1500, d: 'The most efficient engine you can build. Space only.' },
  dec_s: { n: 'Popper', cat: 'Couplers', s: 1, h: .2, m: 12, dec: 1, cd: .95, tol: 9, hot: 900, d: 'Splits the rocket in two, dropping everything below it.' },
  dec_m: { n: 'Big popper', cat: 'Couplers', s: 2, h: .2, m: 50, dec: 1, cd: .95, tol: 9, hot: 900, d: 'A stage splitter for four-stud rockets.' },
  shield_s: { n: 'Heat plate', cat: 'Couplers', s: 1, h: .2, m: 45, shield: 1, cd: 1, tol: 9, hot: 5200, d: 'Keeps the pod from melting on the way back. Put it right under the pod.' },
  shield_m: { n: 'Big heat plate', cat: 'Couplers', s: 2, h: .4, m: 190, shield: 1, cd: 1, tol: 9, hot: 5200, d: 'Four-stud heat protection.' },
  sat: { n: 'Satellite', cat: 'Couplers', s: 1, h: 1.2, m: 80, sat: 1, cd: .8, tol: 6, hot: 900, d: 'Beeps. Pop it loose while in orbit. Needs a Popper on each side.' },
  fin_s: { n: 'Little wings', cat: 'Wings', rad: 1, fin: { sp: 1, rt: 1, tp: 1, sw: .5, T: [0, -1], B: [-2, -3] }, mu: 1, m: 7, tol: 8, hot: 900, brk: 9000, d: 'Sloped bricks turned sideways and pressed onto side studs. Keep the pointy end forwards.' },
  fin_w: { n: 'Broad wings', cat: 'Wings', rad: 1, fin: { sp: 1.6, rt: 1.5, tp: 1.5, sw: 0, T: [0, 0, 0], B: [-3, -3, -3] }, mu: 2, m: 12, tol: 8, hot: 900, brk: 14000, d: 'Big square paddles. Lots of grip on the air for a short rocket.' },
  fin_m: { n: 'Swept wings', cat: 'Wings', rad: 1, fin: { sp: 1.6, rt: 1.5, tp: 1, sw: 1, T: [0, -1, -2], B: [-3, -3, -4] }, mu: 2, m: 14, tol: 8, hot: 900, brk: 14000, d: 'Double the area, swept back so it sits further down the rocket.' },
  fin_l: { n: 'Delta wings', cat: 'Wings', rad: 1, fin: { sp: 2.2, rt: 2.5, tp: 1, sw: 2, T: [0, -2, -3, -4], B: [-5, -5, -6, -6] }, mu: 4, m: 38, tol: 8, hot: 1000, brk: 26000, d: 'Big, strong and draggy.' },
  fin_c: { n: 'Steering wings', cat: 'Wings', rad: 1, fin: { sp: 1.6, rt: 1, tp: 1, sw: .5, ctl: 1, T: [0, 0, -1], B: [-2, -3, -3] }, mu: 1, m: 20, tol: 8, hot: 1000, brk: 16000, d: 'They pivot to steer, as long as there is air rushing past.' },
  fin_x: { n: 'Grand wings', cat: 'Wings', rad: 1, fin: { sp: 2.8, rt: 4, tp: 1.5, sw: 3, T: [0, -2, -4, -5, -6], B: [-8, -8, -8, -9, -9] }, mu: 7, m: 130, tol: 8, hot: 1100, brk: 70000, d: 'For four-stud rockets that insist on tipping over.' },
  boost_s: { n: 'Sparkler booster', cat: 'Boosters', rad: 1, boost: 1, br: .5, off: -.3, h: 2.4, m: 55, fuel: 200, solid: 1, T: 13000, isp: 90, ispA: 85, cd: .3, tol: 8, hot: 1200, brk: 40000, d: 'Side booster. Lights at launch, drops when you say so.' },
  boost_l: { n: 'Thumper booster', cat: 'Boosters', rad: 1, boost: 1, br: 1, off: -.9, h: 6, m: 420, fuel: 2300, solid: 1, T: 105000, isp: 98, ispA: 93, cd: .3, tol: 8, hot: 1200, brk: 260000, d: 'A rocket on the side of your rocket.' },
  leg_s: { n: 'Landing legs', cat: 'Landing', rad: 1, leg: { l: 1.5, o: 1.0 }, m: 18, tol: 14, hot: 1000, brk: 60000, d: 'Fold out with G. Soak up a harder bump than bare bricks.' },
  leg_m: { n: 'Big landing legs', cat: 'Landing', rad: 1, leg: { l: 2.6, o: 1.73 }, m: 70, tol: 14, hot: 1000, brk: 260000, d: 'For heavy landers.' },
  chute_r: { n: 'Side chute', cat: 'Landing', rad: 1, chute: 75, m: 32, tol: 9, hot: 900, brk: 90000, d: 'A strap-on parachute. Use two or more, evenly spaced.' },
  brace: { n: 'Cross brace', cat: 'Extras', rad: 1, brace: 1, m: 8, tol: 9, hot: 900, brk: 60000, d: 'A long plate pressed across the seams. Makes the joints above and below this part far stronger.' },
  jar: { n: 'Science jar', cat: 'Extras', rad: 1, jar: 1, m: 14, tol: 9, hot: 1000, brk: 30000, d: 'Collects a sample in every new place. Each one is worth studs.' }
};
for (const k in PARTS) { const p = PARTS[k]; p.id = k; if (p.s) { p.r = p.s * .5; p.rt = (p.st || p.s) * .5; p.rb = (p.sb || p.s) * .5; } if (p.fin) { const f = p.fin; p.h = f.rt; f.S = f.sp * (f.rt + f.tp) / 2; f.AR = 2 * f.sp * f.sp / f.S; f.cla = 1.8 * 2 * Math.PI * f.AR / (2 + Math.sqrt(4 + f.AR * f.AR)); } if (p.rad && !p.h) p.h = p.leg ? p.leg.l * .7 : .6; }
const CATS = ['Pilot', 'Noses', 'Chute', 'Body', 'Engines', 'Couplers', 'Wings', 'Boosters', 'Landing', 'Extras'];

/* workshop upgrades, bought with studs */
const UPGRADES = [
  { k: 'thrust', n: 'Hotter burn', d: 'More push from every engine', per: 5, cost: [60, 140, 300, 600] },
  { k: 'isp', n: 'Cleaner fuel', d: 'More speed from every kilo of fuel', per: 4, cost: [80, 180, 380, 750] },
  { k: 'clutch', n: 'Tighter clutch', d: 'Studs grip harder, so joints take more bending', per: 25, cost: [40, 100, 220, 450] },
  { k: 'dry', n: 'Thinner walls', d: 'Lighter empty bricks', per: 4, cost: [70, 160, 340, 700] },
  { k: 'drag', n: 'Polished bricks', d: 'Less air drag', per: 6, cost: [50, 120, 260, 520] },
  { k: 'tol', n: 'Rubber corners', d: 'Survive harder landings', per: 12, cost: [40, 100, 220, 450] }];
const mods = { thrust: 1, isp: 1, clutch: 1, dry: 1, drag: 1, tol: 1 };
function applyUpgrades(up) { for (const u of UPGRADES) { const l = up[u.k] || 0; mods[u.k] = u.k === 'dry' || u.k === 'drag' ? 1 - l * u.per / 100 : 1 + l * u.per / 100; } }

/* career: each milestone is checked against the flight record */
const SPACE = 14000;
const GOALS = [
  { k: 'lift', ch: 0, n: 'Leave the ground', d: 'Fly higher than 50 metres.', t: f => f.maxAlt > 50, u: ['motor_m'], s: 20, alt: 50 },
  { k: 'soft', ch: 0, n: 'Bring Pip home', d: 'Fly above 50 metres and land with the pod in one piece.', t: f => f.landed && f.maxAlt > 50 && f.lb === HOME, u: ['nose_o', 'brace'], s: 30, tip: 'Fit a parachute pack and open it when you start to fall.' },
  { k: 'trees', ch: 0, n: 'Over the hills', d: 'Reach 500 metres.', t: f => f.maxAlt > 500, u: ['boost_s', 'chute_r'], s: 40, alt: 500, tip: 'Less weight and a smoother nose both help.' },
  { k: 'stage', ch: 1, n: 'Two in one', d: 'Light two stages in one flight and pass 1,800 metres.', t: f => f.maxAlt > 1800 && f.lit >= 2, u: ['eng_s1'], s: 60, alt: 1800, tip: 'Press Add a stage. Each stage flies better with its own wings.' },
  { k: 'cloud', ch: 1, n: 'Above the clouds', d: 'Reach 3.5 kilometres.', t: f => f.maxAlt > 3500, u: ['pod_g', 'fin_l'], s: 70, alt: 3500 },
  { k: 'liquid', ch: 1, n: 'Light the Candle', d: 'Fly a liquid engine past 1,500 metres.', t: f => f.maxAlt > 1500 && f.liquid, u: ['ring_s', 'fin_c'], s: 80, alt: 1500 },
  { k: 'mach', ch: 2, n: 'Faster than sound', d: 'Pass 343 metres a second.', t: f => f.maxSpeed > 343, u: ['eng_s2', 'nose_k'], s: 90 },
  { k: 'range', ch: 2, n: 'Down the coast', d: 'Land safely more than 4 km from the pad.', t: f => f.landed && f.lb === HOME && f.dist > 4000, u: ['tank_s3', 'eng_sv'], s: 100, tip: 'Use a gyro. Lean over early and let the arc carry you.' },
  { k: 'space', ch: 2, n: 'Touch space', d: 'Reach 14 kilometres, where the air runs out.', t: f => f.maxAlt > SPACE, u: ['shield_s', 'chute_m', 'nose_p'], s: 150, alt: SPACE },
  { k: 'return', ch: 3, n: 'There and back', d: 'Reach space and land the pod safely.', t: f => f.landed && f.lb === HOME && f.maxAlt > SPACE, u: ['adapt', 'adapt_r', 'tank_m1', 'eng_m1', 'dec_m'], s: 180, tip: 'Heat plate right under the pod, chute on top. Wait until you are slow before opening it.' },
  { k: 'orbit', ch: 3, n: 'Round and round', d: 'Reach orbit: lowest point above 14 km.', t: f => f.orbit, u: ['pod_m', 'shield_m', 'sat', 'ring_m', 'tank_m2'], s: 300, tip: 'Lean east from about 500 m. Coast to the top of the arc in space, then burn sideways until the low point rises.' },
  { k: 'deorbit', ch: 3, n: 'Home from orbit', d: 'Orbit, then land the pod safely.', t: f => f.landed && f.lb === HOME && f.orbit, u: ['boost_l', 'fin_x', 'eng_mv'], s: 300 },
  { k: 'sat', ch: 4, n: 'Something that beeps', d: 'Leave a Satellite in orbit.', t: f => f.satOrbit, u: ['eng_m9', 'leg_m'], s: 350 },
  { k: 'soi', ch: 4, n: 'Hello, Pebble', d: 'Fly into the moon’s gravity.', t: f => f.moonSoi, u: [], paint: ['silver'], s: 500, tip: 'From orbit, open the map and use Plan a burn, then Aim for Pebble.' },
  { k: 'moon', ch: 5, n: 'Studs on the moon', d: 'Land on Pebble in one piece.', t: f => f.landed && f.lb === MOON, u: [], paint: ['gold'], s: 900 },
  { k: 'hero', ch: 5, n: 'The long way home', d: 'Land on Pebble, then bring Pip back home.', t: f => f.landed && f.lb === HOME && f.moonLand, u: [], paint: ['glow'], s: 2000 }];
const BONUS = [ // optional, any order
  { k: 'b_up', n: 'Still standing', d: 'Land upright after flying above 100 m.', s: 50, t: f => f.landed && f.maxAlt > 100 && f.upright },
  { k: 'b_near', n: 'Bullseye', d: 'Fly above 200 m and land within 40 m of the pad.', s: 50, t: f => f.landed && f.lb === HOME && f.maxAlt > 200 && f.dist < 40 },
  { k: 'b_all', n: 'Nothing lost', d: 'Pass 400 m and bring every single part home.', s: 60, t: f => f.landed && f.lb === HOME && f.maxAlt > 400 && f.whole },
  { k: 'b_light', n: 'Pocket rocket', d: 'Pass 400 m with 30 bricks or fewer.', s: 50, t: f => f.maxAlt > 400 && f.bricks <= 30 },
  { k: 'b_three', n: 'Triple decker', d: 'Light three stages in one flight.', s: 80, t: f => f.lit >= 3 },
  { k: 'b_far', n: 'Over the fence', d: 'Land safely more than 1 km away.', s: 60, t: f => f.landed && f.lb === HOME && f.dist > 1000 },
  { k: 'b_fast', n: 'Low and loud', d: 'Hit 200 m/s below 1 km.', s: 70, t: f => f.lowFast > 200 },
  { k: 'b_big', n: 'Giant', d: 'Get a rocket with 150 bricks past 1 km.', s: 100, t: f => f.maxAlt > 1000 && f.bricks >= 150 }];
const CHAPTERS = [
  { n: 'The bedroom floor', age: 7, x: 'One box of bricks, one robot called Pip, and a plan: go to the moon. The first rocket is six bricks tall.' },
  { n: 'The back garden', age: 9, x: 'The neighbours have started watching over the fence. Time to learn what happens when a rocket is really two rockets.' },
  { n: 'The science fair', age: 12, x: 'The notebook is full of arrows and sums. A liquid engine sits on the desk, and steering finally works. Mostly.' },
  { n: 'The edge of space', age: 16, x: 'Up there the sky goes black at lunchtime. Getting high is easy now. Staying up is about going sideways.' },
  { n: 'Mission control', age: 21, x: 'Same bricks, bigger table. The first letter from a real rocket company is pinned above the desk.' },
  { n: 'The moon', age: 29, x: 'Every rocket so far was practice for this one. Pip has packed a flag.' }];
const START_PARTS = ['pod_s', 'nose_f', 'nose_s', 'nose_r', 'nose_c', 'chute_s', 'tube_s', 'tube_l', 'tank_s1', 'tank_s2', 'dec_s', 'motor_s', 'motor_l', 'fin_s', 'fin_w', 'fin_m', 'leg_s', 'jar'];
const OLD_UNLOCKS = { lift: ['chute_s'], soft: ['fin_m', 'jar'], trees: ['motor_m', 'dec_s'], stage: ['nose_o', 'boost_s'], cloud: ['tank_s1', 'eng_s1', 'brace'], liquid: ['ring_s', 'pod_g', 'fin_c'], mach: ['tank_s2', 'eng_s2', 'fin_l'], range: ['leg_s', 'chute_r'] }; // so older saves keep what they earned
const PAINT = { red: 0xd5201c, yellow: 0xffc91a, blue: 0x0b62b8, white: 0xf2f3f0, black: 0x1f2326, green: 0x1f9a43, orange: 0xf77f1b, teal: 0x10a0a6, pink: 0xf46fa4, purple: 0x6a3fa0, grey: 0x98a0a6, tan: 0xe0c68c, silver: 0xc3ccd6, gold: 0xe0a82e, glow: 0x9dff5a };
const BASE_PAINT = ['red', 'yellow', 'blue', 'white', 'black', 'green', 'orange', 'teal', 'pink', 'purple', 'grey', 'tan'];
