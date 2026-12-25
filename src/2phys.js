/* ============================================================
   2. FLIGHT PHYSICS: rigid bodies, air, engines, joints, crashes
   A design is {stack:[{id,c,lim,sg,rad:[{id,n,y,c,sg}]}]} from top to bottom.
   ============================================================ */
const SNAP = .2, q2 = y => Math.round(y / SNAP) * SNAP;
/* Side parts can only go where a brick has studs to hold them: on a hull wall, one of four faces, on the plate grid. */
const slotY = (d, y) => { const [lo, hi] = d.hull, a = lo + .3, b = hi - .3; return a + Math.round(clamp(((y || 0) + 1) / 2, 0, 1) * (b - a) / SNAP) * SNAP; };
const slotToY = (d, s) => { const [lo, hi] = d.hull, a = lo + .3, b = hi - .3; return b - a < .01 ? 0 : (s - a) / (b - a) * 2 - 1; };
const facesOf = r => { const a = Math.round((r.az || 0) / (Math.PI / 2)); const h = PARTS[r.id]?.boost ? .5 : 0; return Array.from({ length: r.n }, (_, i) => (a + h + i * 4 / r.n) % 4); }; // boosters hang on the diagonals, between the wings
const radY = (rd, slot) => rd.fin ? slot + .25 + .5 * rd.mu - rd.fin.rt / 2 : rd.boost ? slot + rd.off : slot;
const rowsOf = (rd, slot) => rd.fin && rd.fin.rt >= 1.5 && !rd.fin.ctl ? [slot, slot + 1] : [slot]; // long wings press on at two rows of studs
const rootFits = (rd, d, slot) => !rd.fin || slot - .25 + rd.fin.rt <= d.hull[1] + .2; // the whole wing root sits on the body, clear of the engine
function span(rd, y) { const f = rd.fin; return f ? [y + f.rt / 2 - Math.max(f.rt, f.sw + f.tp), y + f.rt / 2] : rd.boost ? [y - rd.h / 2, y + rd.h / 2] : rd.leg ? [y - .3, y + Math.hypot(rd.leg.l, rd.leg.o)] : rd.brace ? [y - 1.5, y + 1.5] : [y - .5, y + .5]; }
function layout(design) { // turn a design into placed parts; y = 0 is the lowest brick
  let H = 0; for (const s of design.stack) H += PARTS[s.id].h;
  const out = []; let y = H;
  design.stack.forEach((s, k) => {
    const d = PARTS[s.id], cy = y - d.h / 2, up = design.stack[k - 1] && PARTS[design.stack[k - 1].id]; y -= d.h; const mt = [];
    const host = { d, k, y: cy, x: 0, z: 0, az: 0, c: s.c, fuel: d.fuel || 0, lim: s.lim ?? 1, ref: s, sg: s.sg, temp: 0, v: { mt, cap: up?.nz || 0 } }; out.push(host);
    (s.rad || []).forEach((r, ri) => {
      const rd = PARTS[r.id]; if (!d.hull) return; const slot = slotY(d, r.y), fc = facesOf(r); for (const y0 of rowsOf(rd, slot)) if (y0 <= d.hull[1] - .29) mt.push({ y: y0, t: rd.boost ? 'boost' : rd.leg ? 'leg' : 'stud', f: fc });
      fc.forEach((f, i) => { const az = f * Math.PI / 2, hr = rd.boost ? d.r * 1.44 : d.r, rr = hr + (rd.boost ? rd.br : rd.fin ? rd.fin.sp * .45 : .3); out.push({ d: rd, k, rad: 1, ri, i, y: cy + radY(rd, slot), x: Math.cos(az) * rr, z: Math.sin(az) * rr, az, hr, c: r.c, fuel: rd.fuel || 0, lim: r.lim ?? 1, ref: r, sg: r.sg, temp: 0, v: rd.boost && (f | 0) % 2 ? { mt: [{ y: 0, t: '', f: [], odd: 1 }] } : undefined }); });
    });
  });
  let low = 0; for (const p of out) if (p.rad) low = Math.min(low, span(p.d, p.y)[0]); if (low < 0) for (const p of out) p.y -= low; // stand on the wing tips if they reach lowest
  return { parts: out, H: H - low, foot: -low };
}
/* find the nearest legal spot for a side part on stack part k, or null */
function settle(design, k, r, except) {
  const h = design.stack[k], d = h && PARTS[h.id], rd = PARTS[r.id]; if (!d?.hull) return null; let H = 0; for (const s of design.stack) H += PARTS[s.id].h; const cy = []; for (const s of design.stack) { cy.push(H - PARTS[s.id].h / 2); H -= PARTS[s.id].h; }
  const boxes = [], slots = []; design.stack.forEach((s, i) => { const sd = PARTS[s.id]; if (sd.hull) for (const o of s.rad || []) if (o !== except) { const od = PARTS[o.id], sl = slotY(sd, o.y); if (i === k) for (const y0 of rowsOf(od, sl)) slots.push({ y: y0, b: !!od.boost }); const [a, b] = span(od, cy[i] + radY(od, sl)); for (const f of facesOf(o)) boxes.push({ f, a, b }); } });
  const want = slotY(d, r.y), ys = []; for (let y = d.hull[0] + .3; y <= d.hull[1] - .3 + .01; y += SNAP) if (rootFits(rd, d, y)) ys.push(y); ys.sort((a, b) => Math.abs(a - want) - Math.abs(b - want)); const n0 = [1, 2, 4].includes(r.n) ? r.n : r.n > 2 ? 4 : 2, a0 = Math.round((r.az || 0) / (Math.PI / 2)) % 4;
  for (const n of [n0, ...[2, 1].filter(q => q < n0)]) { if (rd.boost && rd.br > d.r && n > 2) continue; for (const y of ys) { if (rowsOf(rd, y).some(y0 => slots.some(s => Math.abs(s.y - y0) < .59 && !(Math.abs(s.y - y0) < .01 && s.b === !!rd.boost)))) continue; const [a, b] = span(rd, cy[k] + radY(rd, y)); for (let t = 0; t < (n === 4 ? 1 : n === 2 ? 2 : 4); t++) { const c = { ...r, n, az: (n === 4 ? 0 : (a0 + t) % (4 / n)) * Math.PI / 2, y: slotToY(d, y) }; if (!facesOf(c).some(f => boxes.some(q => q.f === f && a < q.b - .02 && b > q.a + .02))) return c; } } }
  return null;
}
function tidy(design) { // older rockets: move side parts onto real studs
  const st = design.stack; st.forEach((s, k) => { delete s.sg; const l = s.rad || []; s.rad = []; for (const r of l) { delete r.sg; delete r.sgd; } for (const r of l) (s._r ||= []).push(r); });
  st.forEach((s, k) => { const l = s._r || []; delete s._r; for (const r of l) { const order = st.map((_, i) => i).sort((a, b) => Math.abs(a - k + .1) - Math.abs(b - k + .1)); for (const i of order) { const c = settle(design, i, r); if (c) { st[i].rad.push(c); break; } } } }); return design;
}
/* A rocket is always: nose, (parachute pack), pod, then for every stage a body with an engine under it.
   Returns every broken rule: {i: index of the lower part, m: why, c: code} */
const joins = d => d.id === 'adapt' || d.id === 'adapt_r', isBody = d => d.cat === 'Body' && !joins(d);
function rules(stack) {
  const e = [], D = stack.map(s => PARTS[s.id]), L = D.length - 1, pi = D.findIndex(d => d.pod); let pods = 0, body = false, eng = false, sat = false;
  if (!D[0] || D[0].cat !== 'Noses') e.push({ i: 0, c: 'nonose', m: 'Every rocket has a nose.' });
  D.forEach((b, i) => {
    const a = D[i - 1], no = (c, m) => e.push({ i, m, c }); if (b.pod && ++pods > 1) no('pod', 'One pod is enough for Pip.');
    if (b.cat === 'Noses' && i) no('nose', `${b.n} is a nose, so it only fits at the very top.`);
    if (b.pack && !(D[i + 1]?.pod)) no('pack', `${b.n} goes between the nose and the pod.`);
    if (i < pi && b.cat !== 'Noses' && !b.pack) no('above', `Pip rides at the top. ${b.n} goes somewhere below the pod.`);
    if (b.dec) { body = eng = sat = false; } if (isBody(b)) body = true; if (b.T) eng = true; if (b.sat) sat = true;
    if ((i === L || D[i + 1].dec) && !eng && !sat && (body || i === L) && !b.dec && !joins(b)) no('noeng', 'Every stage ends in an engine.');
    if (i === L && i && (b.dec || joins(b) || b.sat)) no('end', `${b.n} needs something underneath it.`);
    if (!a) return;
    if (a.T && !b.dec) no('eng', `Only a Popper can go under the ${a.n}, or the flame has nowhere to go.`);
    if (a.dec && b.dec) no('two', 'Two Poppers in a row do nothing.');
    if (joins(a) && joins(b)) no('pair', 'Two Shoulders cancel out.');
    if (b.shield && !a.pod) no('shield', `${b.n} goes right under the pod.`);
    if (a.shield && !b.dec) no('eng', 'A Popper goes under the heat plate, so it can face the heat.');
    if (b.sat && !a.dec) no('sat', 'A Satellite needs a Popper above it to let it go.'); if (a.sat && !b.dec) no('eng', 'A Satellite needs a Popper below it.');
    if (a.rb !== b.rt) no('width', `${a.n} and ${b.n} are different widths.`);
    if (b.T) { let j = i - 1; while (j >= 0 && (joins(D[j]) || D[j].id.startsWith('ring'))) j--; if (!(j >= 0 && isBody(D[j]) && (b.solid || D[j].fuel))) no('body', `${b.n} goes at the bottom of a body.`); }
  });
  return e;
}
/* The same body holds nothing for a solid motor and liquid fuel for a liquid engine */
const FILL = { tube_s: 'tank_s1', tube_l: 'tank_s2' }, DRY = { tank_s1: 'tube_s', tank_s2: 'tube_l', tank_s3: 'tube_l' };
function fillBodies(st) { let from = 0; for (let i = 0; i <= st.length; i++) if (i === st.length || PARTS[st[i].id].dec) { let m = from; while (m < i && !PARTS[st[m].id].T) m++; const e = m < i ? PARTS[st[m].id] : null; if (e) for (let k = from; k < m; k++) { const to = (e.solid ? DRY : FILL)[st[k].id]; if (to) st[k] = { ...st[k], id: to }; } from = i + 1; } }
/* Put a stack right: add whatever is missing, or (when taking apart) let go of what no longer holds. */
function mend(stack, has, build) {
  const added = [], gone = []; for (let g = 0; g < 60; g++) {
    fillBodies(stack); const e = rules(stack)[0]; if (!e) break; const A = PARTS[stack[e.i - 1]?.id], B = PARTS[stack[e.i]?.id]; let ins = null, at = e.i;
    if (e.c === 'nonose') { ins = 'nose_s'; stack.splice(0, 0, { id: ins }); added.push(ins); continue; }
    if (e.c === 'width' && B.dec) { stack[e.i] = { ...stack[e.i], id: A.rb > .6 ? 'dec_m' : 'dec_s' }; continue; } // a Popper always takes the width of what it holds
    if (e.c === 'noeng') { ins = B.rb > .6 ? 'eng_m1' : 'motor_s'; at = e.i + 1; } else if (e.c === 'body') ins = B.rt > .6 ? 'tank_m1' : B.solid ? 'tube_s' : 'tank_s1';
    else if (e.c === 'width') ins = A.rb < B.rt ? 'adapt' : 'adapt_r'; else if ((build || A?.shield || A?.sat) && (e.c === 'eng' || e.c === 'sat')) ins = A.rb > .6 ? 'dec_m' : 'dec_s';
    if (ins && has(ins)) { stack.splice(at, 0, { id: ins }); added.push(ins); } else gone.push(...stack.splice(e.c === 'pair' ? e.i - 1 : e.i, e.c === 'pair' ? 2 : 1));
  } return { added, gone };
}
/* ---------- the rocket as the builder sees it: one part in every slot ---------- */
const TOP = ['nose', 'pod', 'chute', 'extra'], LOW = ['body', 'engine', 'wings', 'boost', 'legs'], FREE = ['chute', 'extra', 'wings', 'boost', 'legs'], MAXST = 4, WIDER = { ring_s: 'ring_m', shield_s: 'shield_m' };
const slotOf = d => d.cat === 'Noses' ? 'nose' : d.pod ? 'pod' : d.chute ? 'chute' : /^(ring|shield)/.test(d.id) ? 'extra' : isBody(d) ? 'body' : d.boost ? 'boost' : d.T ? 'engine' : d.fin ? 'wings' : d.leg ? 'legs' : null;
const bodySize = d => (d.s > 1 ? 10 : 0) + d.h;
function parse(design) { // any stack, however it was built, read back into slots
  const b = { stages: [] }; let cur = { h: 0 }; const pick = s => s && { id: s.id, ...(s.c ? { c: s.c } : {}) }, close = () => { if (cur.body && cur.engine) { const { h, ...o } = cur; if (o.body && h > PARTS[o.body.id].h + .1) { const big = ['tank_s3', 'tank_m2', 'tank_m3'].find(k => PARTS[k] && PARTS[k].s === PARTS[o.body.id].s && !PARTS[o.engine.id].solid && PARTS[k].h > PARTS[o.body.id].h && PARTS[k].h <= h + .1); if (big) o.body = { ...o.body, id: big }; } b.stages.push(o); } cur = { h: 0 }; };
  for (const s of design.stack) { const d = PARTS[s.id]; if (!d) continue; if (d.dec) { close(); continue; } const k = slotOf(d); if (k === 'body') { if (!cur.body || bodySize(d) > bodySize(PARTS[cur.body.id])) cur.body = pick(s); cur.h += d.h; } else if (k === 'engine') cur.engine = pick(s); else if (k && !b[k]) b[k] = pick(s); for (const r of s.rad || []) { const q = slotOf(PARTS[r.id]); if (q === 'chute') b.chute ||= pick(r); else if (q) cur[q] ||= pick(r); } }
  close(); b.nose ||= { id: 'nose_c' }; b.pod ||= { id: 'pod_s' }; if (!b.stages.length) b.stages.push({ body: { id: 'tube_s' }, engine: { id: 'motor_s' }, wings: { id: 'fin_m' } }); while (b.stages.length > MAXST) b.stages.splice(1, 1); return b;
}
function compose(b, has = () => true) { // slots back into a finished rocket, or the reason it cannot be one
  const it = o => ({ ...o }), st = [it(b.nose)], wide = PARTS[b.pod.id].rb > .6; if (b.chute && PARTS[b.chute.id].pack) st.push(it(b.chute)); st.push(it(b.pod)); let sh = false;
  if (b.extra) { let id = b.extra.id; for (const k in WIDER) if (id === k || id === WIDER[k]) id = wide ? WIDER[k] : k; st.push({ ...b.extra, id }); sh = !!PARTS[id].shield; }
  b.stages.forEach((q, i) => { if (i || sh) st.push({ id: 'dec_s' }); st.push({ ...q.body, _s: i }, { ...q.engine }); if (PARTS[q.engine.id].solid && PARTS[q.body.id].s > 1) st.bad = 'Wide bodies only take liquid engines'; if (PARTS[q.engine.id].solid && q.body.id === 'tank_s3') st.bad = 'Extra long bodies only take liquid engines'; });
  if (st.bad) return { err: st.bad }; const { added, gone } = mend(st, has, true); if (gone.length || rules(st).length || !added.every(a => /^adapt/.test(a))) return { err: 'Needs the shoulder part to join two widths' };
  const D = { stack: st }, at = i => st.findIndex(s => s._s === i), put = (k, r, min) => { const c = settle(D, k, r); if (!c || c.n < min) return false; (st[k].rad ||= []).push(c); return true; };
  for (let i = 0; i < b.stages.length; i++) { const k = at(i), { wings: W, boost: B, legs: L } = b.stages[i]; st[k].rad = [];
    if (W && !put(k, { ...W, n: 4, az: 0, y: -1 }, 4)) return { err: `${PARTS[W.id].n} need a longer body` };
    if (B && !put(k, { ...B, n: 2, az: 0, y: .3 }, 2)) return { err: `${PARTS[B.id].n}s need a longer body` };
    if (L && !put(k, { ...L, n: 4, y: -1 }, 4) && !put(k, { ...L, n: 2, az: Math.PI / 2, y: -1 }, 2)) return { err: 'No room for legs beside those wings' }; }
  if (b.chute && !PARTS[b.chute.id].pack && !put(at(0), { ...b.chute, n: 2, y: 1 }, 2)) return { err: 'No room for side chutes' };
  for (const s of st) { delete s._s; delete s._n; } return { D };
}
/* Put one part in one slot. Whatever was there is replaced; anything that no longer fits gives way. */
function fit(design, slot, i, id, has = () => true, c) {
  const b = parse(design), t = TOP.includes(slot) ? b : b.stages[i]; if (!t) return { err: 'No such stage' }; const old = t[slot]; if (id) t[slot] = { id, ...(c || old?.c ? { c: c || old.c } : {}) }; else delete t[slot]; const note = []; const own = l => l.filter(has);
  if (slot === 'engine' || slot === 'body') { const E = PARTS[t.engine.id], B = PARTS[t.body.id]; if (E.solid && (B.s > 1 || B.id === 'tank_s3')) { if (slot === 'engine') t.body = { ...t.body, id: 'tube_l' }; else { const e = own(B.s > 1 ? ['eng_m1', 'eng_s2', 'eng_s1'] : ['eng_s2', 'eng_s1'])[0]; if (!e) return { err: 'Needs a liquid engine' }; t.engine = { ...t.engine, id: e }; } note.push(slot === 'engine' ? 'body' : 'engine'); } else if (slot === 'engine' && E.s > 1 && B.s < 2 && has('tank_m1')) { t.body = { ...t.body, id: 'tank_m1' }; note.push('body'); } else if (slot === 'body' && B.s > 1 && E.s < 2 && has('eng_m1')) { t.engine = { ...t.engine, id: 'eng_m1' }; note.push('engine'); } else if (slot === 'body' && B.s < 2 && E.s > 1) { const e = own(['eng_s2', 'eng_s1', 'motor_m'])[0]; if (e) { t.engine = { ...t.engine, id: e }; note.push('engine'); } } }
  let r = compose(b, has); if (r.D) return { ...r, note }; const q = TOP.includes(slot) ? b.stages[0] : t;
  if (slot !== 'wings' && q.wings) { const w0 = q.wings; for (const f of own(['fin_m', 'fin_w', 'fin_s'])) { if (f === w0.id) continue; q.wings = { ...w0, id: f }; const x = compose(b, has); if (x.D) return { ...x, note: [...note, 'wings'] }; } q.wings = w0; }
  for (const k of ['legs', 'boost']) if (k !== slot && q[k]) { delete q[k]; const x = compose(b, has); if (x.D) return { ...x, note: [...note, k] }; } return r;
}
function tidyUp(design) { const x = parse(design); let r = compose(x); if (!r.D) { for (const s of x.stages) { delete s.legs; delete s.boost; if (s.wings) s.wings.id = 'fin_s'; } r = compose(x); } return r.D || { stack: [{ id: 'nose_c' }, { id: 'pod_s' }, { id: 'tube_s', rad: [{ id: 'fin_m', n: 4, y: -1 }] }, { id: 'motor_s' }] }; }
function moreStages(design, has = () => true) { // a new first stage under the rocket
  const b = parse(design); if (b.stages.length >= MAXST) return { err: `${MAXST} stages is the most` }; const low = b.stages.at(-1), wide = PARTS[low.engine.id].rb > .6 || PARTS[low.body.id].s > 1; let best = null;
  for (const e of (wide ? ['eng_m9', 'eng_m1'] : ['eng_m1', 'eng_s2', 'eng_s1', 'motor_m', 'motor_l', 'motor_s']).filter(has)) for (const y of (PARTS[e].solid ? ['tube_s'] : PARTS[e].s > 1 ? ['tank_m1'] : ['tank_s2', 'tank_s1']).filter(has)) for (const w of ['fin_l', 'fin_m', 'fin_s'].filter(has)) { const t = clone0(b); t.stages.push({ body: { id: y, ...(low.body.c ? { c: low.body.c } : {}) }, engine: { id: e, ...(low.engine.c ? { c: low.engine.c } : {}) }, wings: { id: w, ...(low.wings?.c ? { c: low.wings.c } : {}) } }); const r = compose(t, has); if (!r.D) continue; const a = analyse(r.D), f = a.info.find(i => i.eng), score = Math.min(f.twr, 1.6) * 10 + Math.min(f.cal, .8) * 4; if (!best || score > best.score) best = { D: r.D, score }; break; }
  return best || { err: 'Nothing here can lift this rocket' };
}
const clone0 = o => JSON.parse(JSON.stringify(o));
/* Five marks out of ten. All of them come from the same numbers the flight uses. */
function rate(design) {
  const a = analyse(design), en = a.info.filter(i => i.eng), f = en[0], tw = f?.twr || 0; let cal = 9, gone = 0; for (const i of en) { if (gone < 900) cal = Math.min(cal, gone && i.sas && i.gim ? Math.max(i.cal, .1) : i.cal + (i.sas ? .15 : 0)); gone += i.dv; } // only stages that burn in thick air need to be steady in it
  const v = a.v; let cd = 0, area = 0, extra = 0; for (const p of v.parts) { cd += p.d.fin ? p.d.fin.S * .028 : p.cdUp * (1 + .45 * (p.d.wv ?? 1)) + p.skin; if (p.d.boost) extra += Math.PI * p.d.br ** 2; else if (!p.rad) area = Math.max(area, Math.PI * p.d.r ** 2); }
  area += extra; const S = x => clamp(Math.round(x), 0, 10), k = { thrust: S(tw < 1 ? 0 : 1 + (tw - 1) * 4), fuel: S(Math.sqrt(a.dv / 2600) * 10), stab: S(4 + cal * 6.5), aero: S(10 - (cd / area - .55) * 6), light: S(10 - 3 * Math.log10(a.mass / 160)) };
  return { k, a, tw, cal, cda: cd / area };
}
const isEngine = p => p.d.T > 0;
/* Stages: numbered from 0 (first press). Automatic unless a part carries its own sg. */
function autoStages(design) {
  const st = design.stack, stages = [[]]; let cur = stages[0];
  let boost = null;
  for (let k = st.length - 1; k >= 0; k--) {
    const d = PARTS[st[k].id];
    if (d.dec) {
      cur = []; stages.push(cur); cur.push({ ref: st[k], act: 'split', id: st[k].id });
    } else if (d.T) {
      if (d.solid && cur.some(a => PARTS[a.id].T && a.ref !== st[k] && !a.rad)) { cur = []; stages.push(cur); }
      cur.push({ ref: st[k], act: 'fire', id: st[k].id });
    }
    (st[k].rad || []).forEach(r => { if (PARTS[r.id].boost) { stages[0].push({ ref: r, act: 'fire', id: r.id, rad: 1 }); (boost ||= []).push({ ref: r, act: 'drop', id: r.id, rad: 1 }); } });
  }
  if (boost) stages.splice(1, 0, boost);
  const ch = []; st.forEach(s => { if (PARTS[s.id].chute) ch.push({ ref: s, act: 'chute', id: s.id }); (s.rad || []).forEach(r => PARTS[r.id].chute && ch.push({ ref: r, act: 'chute', id: r.id, rad: 1 })); });
  if (ch.length) stages.push(ch);
  // personal overrides
  const all = stages.flatMap((s, i) => s.map(a => ({ ...a, i: a.act === 'drop' ? (a.ref.sgd ?? i) : (a.ref.sg ?? i) })));
  const res = []; for (const a of all) (res[Math.max(0, a.i)] ||= []).push(a);
  return [...res].map(x => x || []).filter(x => x.length);
}

let _vid = 1;
class Vessel {
  constructor(parts, H) {
    this.id = _vid++; this.parts = parts; this.H = H;
    this.pos = V(); this.vel = V(); this.q = Q(); this.w = V(); // pos is the centre of mass, w in body axes
    this.com = V(); this.cut = new Set(); this.body = HOME;
    this.ctrl = V(); this.thr = 0; this.legs = 0; this.legsOut = false; this.landT = 0; this.asleep = false; this.held = false;
    this.warn = 0; this.auth = 0; this.thrust = 0; this.load = 0; this.age = 0; this.q_ = 0; this.gForce = 1; this.rebuild(true);
  }
  mass(p) { return p.d.m * mods.dry + p.fuel; }
  rebuild(first) { // after any change of shape
    this.stack = this.parts.filter(p => !p.rad).sort((a, b) => a.k - b.k);
    const st = this.stack; let rp = 0;
    for (let i = 0; i < st.length; i++) { // which faces does the wind see
      const p = st[i], d = p.d, A = p => Math.PI * p * p * (d.sq ? 1.27 : 1);
      const above = st[i - 1], below = st[i + 1], ra = above ? above.d.rb : 0, rb = below ? below.d.rt : 0;
      const topA = Math.max(0, A(d.rt) - A(ra)), flare = Math.max(0, A(d.rb) - A(d.rt));
      p.cdUp = topA * (above ? .8 : d.cd) + flare * .28 + Math.max(0, A(d.rb) - A(rb)) * .13;
      p.cdDn = Math.max(0, A(d.rb) - A(rb)) * (d.shield ? 1.1 : .95) + Math.max(0, A(d.rt) - A(ra)) * .13 + Math.max(0, A(d.rt) - A(d.rb)) * .3;
      p.skin = .011 * 2 * Math.PI * d.r * d.h * (d.sq ? 1.6 : 1);
      p.cn = 2 * (topA * (above ? .5 : 1) + flare); p.side = 2 * d.r * d.h * 1.05; p.A = A(d.r);
    }
    for (const p of this.parts) if (p.rad) { const d = p.d; if (d.boost) { p.cdUp = Math.PI * d.br * d.br * (d.cd + .15); p.cdDn = Math.PI * d.br * d.br; p.skin = .011 * 2 * Math.PI * d.br * d.h; p.cn = 2 * Math.PI * d.br * d.br; p.side = 2 * d.br * d.h * .8; } else if (!d.fin) { p.cdUp = p.cdDn = .06; p.skin = 0; p.cn = .02; p.side = .1; } }
    // fuel sections: tanks feed engines that share a run of parts without a Popper or heat plate
    let sec = 0; for (const p of st) { if (p.d.dec || p.d.shield) sec++; p.sec = sec; if (p.d.dec) sec++; }
    const byK = {}; for (const p of st) byK[p.k] = p; for (const p of this.parts) if (p.rad) p.host = byK[p.k];
    this.pod = this.parts.find(p => p.d.pod);
    this.torque = 0; this.sas = false; for (const p of this.parts) { this.torque += p.d.torque || 0; if (p.d.sas) this.sas = true; }
    this.len = st.length ? (st[0].y + st[0].d.h / 2) - (st[st.length - 1].y - st[st.length - 1].d.h / 2) : 1;
    this.contacts(); this.massProps(first);
  }
  contacts() {
    const c = []; const add = (p, x, y, z) => c.push({ p, x, y, z });
    this.stack.forEach((p, i) => {
      const d = p.d, n = d.r > .8 ? 6 : 4;
      for (let a = 0; a < n; a++) {
        const t = a / n * 6.2832 + .785, e = d.sq ? 1.3 : 1;
        add(p, Math.cos(t) * d.rb * e, p.y - d.h / 2, Math.sin(t) * d.rb * e);
        if (i === 0 || d.h > 1) add(p, Math.cos(t) * d.rt * e * (d.cat === 'Noses' ? .35 : 1), p.y + d.h / 2, Math.sin(t) * d.rt * e * (d.cat === 'Noses' ? .35 : 1));
      }
    });
    for (const p of this.parts) if (p.rad) {
      const d = p.d, cx = Math.cos(p.az), cz = Math.sin(p.az);
      if (d.fin) { const R = p.hr + d.fin.sp, f = d.fin; add(p, cx * R, p.y + f.rt / 2 - f.sw, cz * R); add(p, cx * R, p.y + f.rt / 2 - f.sw - f.tp, cz * R); }
      else if (d.boost) { const R = p.hr + d.br * 2; add(p, cx * R, p.y - d.h / 2, cz * R); add(p, cx * R, p.y + d.h / 2, cz * R); }
      else if (d.leg) { if (this.legs > .6) add(p, cx * (p.hr + d.leg.o), p.y - d.leg.l, cz * (p.hr + d.leg.o)); else add(p, cx * (p.hr + .3), p.y - .4, cz * (p.hr + .3)); }
    }
    this.cp = c;
  }
  massProps(first) {
    let m = 0, x = 0, y = 0, z = 0; for (const p of this.parts) { const k = this.mass(p); m += k; x += k * p.x; y += k * p.y; z += k * p.z; }
    x /= m; y /= m; z /= m; let I = 0, J = 0;
    for (const p of this.parts) { const k = this.mass(p), dy = p.y - y, r2 = (p.x - x) ** 2 + (p.z - z) ** 2, r = p.d.r || p.d.br || .3; I += k * (dy * dy + r2 * .5 + p.d.h * p.d.h / 12 + r * r / 4); J += k * (r2 + r * r / 2); }
    if (!first) { const o = V(x - this.com.x, y - this.com.y, z - this.com.z).applyQuaternion(this.q); this.pos.add(o); }
    this.com.set(x, y, z); this.m = m; this.I = Math.max(I, 1); this.J = Math.max(J, 1);
  }
  toWorld(x, y, z, out) { return out.set(x - this.com.x, y - this.com.y, z - this.com.z).applyQuaternion(this.q).add(this.pos); }
  alt() { return this.pos.length() - this.body.R; }
  nose(out = V()) { return out.set(0, 1, 0).applyQuaternion(this.q); }
  fuelFor(p) { if (p.d.solid) return p.fuel; let f = 0; for (const t of this.stack) if (t.sec === p.sec && t.d.fuel && !t.d.solid) f += t.fuel; return f; }
  burn(p, kg) { if (p.d.solid) { p.fuel = Math.max(0, p.fuel - kg); return; } const f = this.fuelFor(p); if (f > 0) for (const t of this.stack) if (t.sec === p.sec && t.d.fuel && !t.d.solid) t.fuel = Math.max(0, t.fuel - kg * t.fuel / f); }
}

/* Centre of pressure for small wobbles, the way model rocketeers do it (Barrowman) */
function centreOfPressure(v) {
  let worst = -1e9; for (const ax of [0, 1]) { // side to side and front to back; the weaker direction counts
    let s = 0, m = 0; for (const p of v.parts) { let cn = p.cn || 0; if (p.d.fin) cn = p.d.fin.S * p.d.fin.cla * (ax ? Math.cos(p.az) ** 2 : Math.sin(p.az) ** 2); s += cn; m += cn * p.y; } worst = Math.max(worst, s > 0 ? m / s : v.com.y); }
  return worst;
}
function machDrag(M) { return M < .8 ? 1 : M < 1.05 ? 1 + (M - .8) / .25 * .9 : 1 + .9 * Math.exp(-(M - 1.05) * .9); }

const _vb = V(), _F = V(), _T = V(), _g = V(), _up = V(), _qi = Q(), _t = V(), _t2 = V(), _t3 = V(), _dq = Q();
/* All air and engine forces in body axes. Fills part.f, returns totals in _F and _T. */
function forces(v, rho, vb, wb, dt, sim) {
  _F.set(0, 0, 0); _T.set(0, 0, 0); const cx = v.com.x, cy = v.com.y, cz = v.com.z, c = v.ctrl, sp = vb.length(), md = machDrag(sp / 340) * mods.drag;
  let authF = 0, thrust = 0;
  const press = rho / 1.225;
  for (const p of v.parts) {
    const d = p.d, rx = p.x - cx, ry = p.y - cy, rz = p.z - cz; let fx = 0, fy = 0, fz = 0;
    if (rho > 0) {
      const lx = vb.x + wb.y * rz - wb.z * ry, ly = vb.y + wb.z * rx - wb.x * rz, lz = vb.z + wb.x * ry - wb.y * rx, s = Math.sqrt(lx * lx + ly * ly + lz * lz), k = .5 * rho;
      if (d.fin) {
        const f = d.fin, nx = -Math.sin(p.az), nz = Math.cos(p.az), vn = lx * nx + lz * nz, vv = vn * vn + ly * ly;
        let al = Math.atan2(vn, Math.abs(ly) + 1e-3), S = f.S;
        const q = k * vv * S;
        if (f.ctl) { const tx = ry * nz, ty = rz * nx - rx * nz, tz = -ry * nx, tl = Math.hypot(tx, ty, tz) || 1; p.dfl = clamp((c.x * tx + c.y * ty + c.z * tz) / tl, -1, 1) * .28 * (ly >= 0 ? 1 : -1); al -= p.dfl * (ly >= 0 ? 1 : -1); authF += q * f.cla * .28 * Math.abs(ry) * .5; }
        const a = Math.abs(al), cl = (a < .27 ? f.cla * al : Math.sign(al) * Math.max(1.0 * Math.sin(Math.min(2 * a, Math.PI)), 1.15 * Math.sin(a)));
        const N = -q * cl * clamp(f.cla ? 1 : 1, 0, 1); fx = nx * N; fz = nz * N;
        const D = k * s * S * (.014 + .04 * a) * 2 * md; fx -= D * lx; fy -= D * ly; fz -= D * lz; p.nf = Math.abs(N);
      } else {
        const lat = Math.sqrt(lx * lx + lz * lz), cda = (ly >= 0 ? p.cdUp : p.cdDn) + p.skin;
        const cn = p.cn * (ly >= 0 ? 1 : .6) * s * (s > 0 ? Math.min(1, Math.abs(ly) / s + .1) : 0) + p.side * lat;
        fx = -k * cn * lx; fz = -k * cn * lz; fy = -k * cda * (1 + (md - 1) * (ly >= 0 && d.wv !== undefined ? d.wv : 1)) * s * ly;
      }
      if (p.open > 0) { // parachute: pulls from its strings, along the wind
        const A = d.chute * p.open, D = Math.min(k * s * A * 1.3, v.m * G0 * 6 / Math.max(s, 1)); // the cloth opens in stages, so the snatch stays under 6 g
        fx -= D * lx; fy -= D * ly; fz -= D * lz;
      }
    }
    if (p.on) {
      const lim = d.solid ? 1 : v.thr * p.lim, fuel = v.fuelFor(p);
      if (fuel > 0 && lim > 0) {
        const mdot = d.T * mods.thrust / (d.isp * G0) * lim, T = mdot * lerp(d.isp, d.ispA, press) * mods.isp * G0;
        const L = -ry, gm = (d.gim || 0) * .01745, gx = clamp(c.z * Math.sign(L || 1), -1, 1) * gm, gz = clamp(-c.x * Math.sign(L || 1), -1, 1) * gm;
        fx += T * gx; fy += T; fz += T * gz; authF += T * gm * Math.abs(L); p.gx = gx; p.gz = gz; p.out = lim; thrust += T; if (dt) v.burn(p, mdot * dt);
      } else p.out = 0;
    } else p.out = 0;
    p.fx = fx; p.fy = fy; p.fz = fz;
    _F.x += fx; _F.y += fy; _F.z += fz;
    _T.x += ry * fz - rz * fy; _T.y += rz * fx - rx * fz; _T.z += rx * fy - ry * fx;
  }
  _T.x += c.x * v.torque; _T.y += c.y * v.torque; _T.z += c.z * v.torque;
  v.auth = v.torque + authF; v.thrust = thrust;
}
/* bending and pulling at each stud joint, from the parts above it */
function jointLoads(v, out) {
  const st = v.stack, m = v.m, ax = _F.x / m, ay = _F.y / m, az = _F.z / m, wx = _T.x / v.I, wz = _T.z / v.I; let worst = 0, at = -1;
  for (let i = 0; i < st.length - 1; i++) {
    const jy = st[i].y - st[i].d.h / 2, K = st[i].k; let Mx = 0, Mz = 0, Fy = 0;
    for (const p of v.parts) if (p.k <= K) {
      const k = v.mass(p), ry = p.y - v.com.y, rx = p.x - v.com.x, rz = p.z - v.com.z;
      const ix = p.fx - k * (ax - wz * ry), iy = p.fy - k * ay, iz = p.fz - k * (az + wx * ry), dy = p.y - jy;
      Mx += dy * iz - rz * iy; Mz += rx * iy - dy * ix; Fy += iy;
    }
    const s = Math.min(st[i].d.rb, st[i + 1].d.rt) * 2; let S = 21000 * s ** 2.7 * mods.clutch, Ten = 48000 * s * s * mods.clutch;
    if (v.parts.some(p => p.d.brace && (p.k === K || p.k === st[i + 1].k))) { S *= 2.6; Ten *= 2; }
    const l = Math.hypot(Mx, Mz) / S + Math.max(0, Fy) / Ten; if (l > worst) { worst = l; at = i; }
    if (out) out.push(l);
  }
  v.load = worst; v.loadAt = at; return worst;
}

class Sim {
  constructor() { this.vessels = []; this.t = 0; this.ev = []; this.wind = V(); this.active = null; }
  emit(k, o) { this.ev.push({ k, ...o }); }
  steer(v, input, target, dt) { // input: wanted turn in body axes; target: nose direction to hold
    const c = v.ctrl; if (v.held) { c.set(0, 0, 0); return; }
    if (!v.sas) { c.copy(input).clampScalar(-1, 1); return; }
    const A = Math.max(v.auth || 1, 1), aI = A / v.I, aJ = Math.max(v.torque + (v.auth - v.torque) * .3, 1) / v.J;
    let dx = 0, dz = 0;
    if (input.x || input.z) { const r = clamp(Math.sqrt(aI) * .8, .15, .9); dx = input.x * r; dz = input.z * r; }
    else if (target) {
      _qi.copy(v.q).invert(); _t.copy(target).applyQuaternion(_qi); // where the target sits in body axes; nose is +y
      const ang = Math.atan2(Math.hypot(_t.x, _t.z), _t.y), l = Math.hypot(_t.x, _t.z) || 1, rate = Math.min(ang * 1.6, Math.sqrt(ang * aI) * .9, 1);
      dx = _t.z / l * rate; dz = -_t.x / l * rate;
    }
    c.x = clamp((dx - v.w.x) * 4 / aI, -1, 1); c.z = clamp((dz - v.w.z) * 4 / aI, -1, 1); c.y = clamp((input.y * 1.2 - v.w.y) * 3 / aJ, -1, 1);
  }
  step(dt) {
    for (const v of [...this.vessels]) if (!v.asleep || v.on) this.stepVessel(v, dt);
    this.t += dt;
  }
  stepVessel(v, dt) {
    if (!v.parts.length) return; const B = v.body; v.age += dt;
    const r = v.pos.length(), alt = r - B.R, rho = airDensity(B, alt);
    _up.copy(v.pos).multiplyScalar(1 / r); _g.copy(_up).multiplyScalar(-B.mu / (r * r));
    if (v.legsOut !== v.legs > .99) { const o = v.legs; v.legs = clamp(v.legs + (v.legsOut ? dt : -dt), 0, 1); if ((o > .6) !== (v.legs > .6)) v.contacts(); }
    for (const p of v.parts) if (p.open > 0 && p.open < 1) p.open = Math.min(1, p.open + dt * .55);
    _qi.copy(v.q).invert(); _vb.copy(v.vel); if (rho > 0) _vb.addScaledVector(this.wind, -Math.exp(-alt / 3000) * smooth(0, 60, alt)); _vb.applyQuaternion(_qi);
    const sp = _vb.length(); v.q_ = .5 * rho * sp * sp; v.mach = rho > 0 ? sp / 340 : 0; v.aoa = sp > 3 ? Math.acos(clamp(_vb.y / sp, -1, 1)) : 0;
    forces(v, rho, _vb, v.w, dt, this);
    if (v.held) { v.gForce = 1; v.load = 0; return; }
    v.gForce = _F.length() / v.m / G0;
    // breaking: joints, then side parts, then heat
    if (v.q_ > 200 || v.gForce > 2) {
      jointLoads(v); v.warn = Math.max(v.load, v.warn * .98);
      if (v.load > 1 && v.age > .3) { const s = v.stack[v.loadAt], n = v.stack[v.loadAt + 1]; this.emit('snap', { v, p: s, why: 'bend' }); v.cut.add(s.k + '|' + n.k); this.split(v, 1.5); return; }
      for (const p of v.parts) if (p.rad && p.d.brk) { const f = Math.hypot(p.fx, p.d.boost ? 0 : p.fy, p.fz); if (f > p.d.brk * mods.clutch) { this.emit('snap', { v, p, why: 'rip' }); this.loosen(v, p); return; } }
    } else { v.load = 0; v.warn *= .98; }
    if (rho > 0) {
      const flux = Math.sqrt(rho) * sp ** 3 * 1.15e-5, fwd = _vb.y >= 0, lead = fwd ? v.stack[0] : v.stack[v.stack.length - 1]; v.flux = flux;
      for (const p of v.parts) {
        let e = p === lead ? 1 : p.d.fin || p.d.boost ? .38 : (Math.abs(_vb.y) / (sp + .1) < .7 ? .6 : .16);
        if (p.d.shield && !fwd) e *= .9;
        p.temp += (flux * e - p.temp * .14) * dt;
        if (p.temp > p.d.hot) { this.emit('melt', { v, p }); this.shatter(v, p, 4, _t3.set(0, 0, 0)); return; }
      }
    } else for (const p of v.parts) p.temp *= 1 - .05 * dt;
    for (const p of v.parts) if (p.open > .02 && v.q_ > 9000 * (p.open > .9 ? 1 : 1.6)) { p.open = 0; p.torn = true; this.emit('torn', { v, p }); }
    // move
    const a = _t.copy(_F).applyQuaternion(v.q).multiplyScalar(1 / v.m).add(_g);
    if (v.air === undefined) v.air = 0;
    v.vel.addScaledVector(a, dt);
    const w = v.w, Ix = v.I, Iy = v.J; // Euler's equations for a long thin body
    const wx = w.x + dt * (_T.x + (Ix - Iy) * w.y * w.z * -1 * -1) / Ix, wz = w.z + dt * (_T.z + (Iy - Ix) * w.x * w.y * -1 * -1) / Ix, wy = w.y + dt * _T.y / Iy;
    w.set(wx, wy, wz).multiplyScalar(rho > 0 ? 1 - dt * .02 : 1); if (w.length() > 14) w.setLength(14);
    v.pos.addScaledVector(v.vel, dt);
    _dq.set(w.x * dt / 2, w.y * dt / 2, w.z * dt / 2, 1).normalize(); v.q.multiply(_dq).normalize();
    if (v.thrust > 0) v.massProps();
    if (alt < 900 && B === HOME || alt < 1200) this.ground(v, dt);
  }
  ground(v, dt) {
    const B = v.body, rad = v.len + 4; const n = _up.copy(v.pos).normalize();
    const gh0 = groundAt(B, n.x, n.y, n.z); v.agl = v.pos.length() - B.R - gh0; v.touch = false;
    if (v.agl > rad + 14) { v.landT = 0; return; }
    const pw = V(), rw = V(), pv = V(), wW = V().copy(v.w).applyQuaternion(v.q), hits = []; let maxPen = 0;
    for (const c of v.cp) {
      rw.set(c.x - v.com.x, c.y - v.com.y, c.z - v.com.z).applyQuaternion(v.q); pw.copy(rw).add(v.pos);
      const l = pw.length(), h = groundAt(B, pw.x / l, pw.y / l, pw.z / l), pen = B.R + h - l;
      if (pen > -.02) { hits.push({ c, r: rw.clone(), pen, h, wet: B === HOME && h === 0 }); if (pen > maxPen) maxPen = pen; }
    }
    if (!hits.length) { v.landT = 0; return; }
    v.touch = true; v.wet = hits.some(h => h.wet);
    // the hardest-hit part gives way first, taking some speed with it: the rocket crumples brick by brick
    let bad = null, bs = 0;
    for (const h of hits) { pv.copy(wW).cross(h.r).add(v.vel); const s = -pv.dot(n), lat = pv.addScaledVector(n, s).length(), e = s + lat * .22, tol = h.c.p.d.tol * mods.tol * (h.wet ? 1.35 : 1) * (h.c.p.d.fin ? 1 : 1); if (s > 1 && e > tol && e / tol > bs) { bs = e / tol; bad = h; bad.s = e; } }
    if (bad) {
      const p = bad.c.p, share = p.rad && !p.d.boost ? .03 : clamp(v.mass(p) / v.m * 1.6 + .06, .08, .6), dv = _t2.copy(v.vel).multiplyScalar(-share);
      if (!v.hit0) { v.hit0 = bad.s; this.emit('impact', { v, s: bad.s, wet: bad.wet }); }
      v.vel.add(dv); v.w.x += (Math.random() - .5) * 1.4; v.w.z += (Math.random() - .5) * 1.4;
      this.shatter(v, p, bad.s, n, bad.wet); return;
    }
    const Iw = (r, j, out) => { // angular change from impulse j at r (world axes)
      out.copy(r).cross(j).applyQuaternion(_qi); out.x /= v.I; out.y /= v.J; out.z /= v.I; return out.applyQuaternion(v.q);
    };
    _qi.copy(v.q).invert(); const j = V(), dw = V(), k = V(), tan = V();
    for (let it = 0; it < 4; it++) for (const h of hits) {
      if (h.pen < 0) continue; pv.copy(wW).cross(h.r).add(v.vel); const vn = pv.dot(n);
      if (vn < 0) {
        Iw(h.r, n, dw); k.copy(dw).cross(h.r); const kn = 1 / v.m + k.dot(n), jn = -vn * (vn < -1 ? 1.12 : 1) / kn / (it ? 1 : 1.5);
        tan.copy(pv).addScaledVector(n, -vn); const ts = tan.length(); j.copy(n).multiplyScalar(jn);
        if (ts > .001) { tan.multiplyScalar(1 / ts); Iw(h.r, tan, dw); k.copy(dw).cross(h.r); const kt = 1 / v.m + k.dot(tan); j.addScaledVector(tan, -Math.min(ts / kt, .75 * jn)); }
        v.vel.addScaledVector(j, 1 / v.m); wW.add(Iw(h.r, j, dw));
      }
    }
    v.w.copy(wW).applyQuaternion(_qi).multiplyScalar(1 - 1.2 * dt);
    if (maxPen > .005) v.pos.addScaledVector(n, (maxPen - .005) * .25);
    const slow = v.vel.length() < .5 && v.w.length() < .25 && !(v.thrust > 0);
    v.landT = slow ? v.landT + dt : 0; if (v.landT > 1.2 && !v.asleep) { v.asleep = true; v.vel.set(0, 0, 0); v.w.set(0, 0, 0); this.emit('rest', { v }); }
  }
  partVel(v, p) { return V(p.x - v.com.x, p.y - v.com.y, p.z - v.com.z).applyQuaternion(v.q).cross(V().copy(v.w).applyQuaternion(v.q)).negate().add(v.vel); }
  shatter(v, p, s, n, wet) {
    this.emit('shatter', { v, p, s, wet, pos: v.toWorld(p.x, p.y, p.z, V()), q: v.q.clone(), vel: this.partVel(v, p), body: v.body, n: V().copy(n) });
    if (!p.rad) for (const r of v.parts.filter(r => r.rad && r.k === p.k)) this.emit('shatter', { v, p: r, s: s * .6, wet, pos: v.toWorld(r.x, r.y, r.z, V()), q: v.q.clone(), vel: this.partVel(v, r), body: v.body, n: V().copy(n) });
    v.parts = v.parts.filter(r => r !== p && !(r.rad && !p.rad && r.k === p.k)); v.dirty = true;
    if (!v.parts.length) { v.pod = null; this.vessels = this.vessels.filter(o => o !== v); return; }
    this.split(v, .4);
  }
  loosen(v, p) { // a side part comes off whole
    v.parts = v.parts.filter(r => r !== p); const n = this.spawn(v, [p], .5); v.rebuild(); v.dirty = true; return n;
  }
  spawn(v, parts, kick) {
    const n = new Vessel(parts.map(p => p), v.H); n.body = v.body; n.q.copy(v.q);
    n.pos.set(n.com.x - v.com.x, n.com.y - v.com.y, n.com.z - v.com.z); const r = n.pos.clone().applyQuaternion(v.q), wW = V().copy(v.w).applyQuaternion(v.q);
    n.pos.copy(r).add(v.pos); n.vel.copy(wW).cross(r).add(v.vel); n.w.copy(v.w); n.thr = v.thr; n.legsOut = v.legsOut; n.legs = v.legs; n.contacts(); n.hit0 = v.hit0; n.dirty = true;
    if (kick) { n.w.x += (Math.random() - .5) * kick * .35; n.w.z += (Math.random() - .5) * kick * .35; }
    this.vessels.push(n); return n;
  }
  split(v, kick = 0) { // separate whatever is no longer connected
    v.rebuild(); const st = v.stack, groups = []; let g = null;
    for (let i = 0; i < st.length; i++) { const a = st[i - 1], b = st[i]; if (!a || b.k !== a.k + 1 || v.cut.has(a.k + '|' + b.k)) groups.push(g = []); g.push(b.k); }
    if (groups.length < 2) return [v];
    const all = v.parts, made = []; let keep = groups.findIndex(g => all.some(p => p.d.pod && g.includes(p.k))); if (keep < 0) keep = 0;
    groups.forEach((g, i) => { if (i !== keep) made.push(this.spawn(v, all.filter(p => g.includes(p.k)), kick)); });
    v.parts = all.filter(p => groups[keep].includes(p.k)); v.rebuild(); v.dirty = true; return [v, ...made];
  }
  fire(v, acts) { // run one stage
    let lit = 0, drops = [];
    for (const a of acts) {
      for (const w of [...this.vessels]) for (const p of [...w.parts]) if (p.ref === a.ref) {
        if (a.act === 'fire' && w === v) { p.on = true; v.asleep = false; if (p.d.solid || p.d.T) lit = 1; this.emit('ignite', { v, p }); }
        else if (a.act === 'chute' && w === v && !p.torn) { p.open = p.open || .01; v.asleep = false; this.emit('chute', { v, p }); }
        else if (a.act === 'split' && w === v) {
          const i = v.stack.indexOf(p), above = v.stack[i - 1]; if (!above) continue; v.asleep = false;
          v.cut.add(above.k + '|' + p.k); const ax = v.nose(); const [, ...m] = this.split(v, .15); const me = v, oth = m[m.length - 1];
          if (oth) { const J = Math.min(2600, 3.2 * Math.min(me.m, oth.m)), below = me.stack[0].k < oth.stack[0].k ? -1 : 1; oth.vel.addScaledVector(ax, below * J / oth.m); me.vel.addScaledVector(ax, -below * J / me.m); drops.push(oth); }
          this.emit('pop', { v, p });
        } else if (a.act === 'drop' && w === v) { const n = this.loosen(v, p); n.vel.add(V(Math.cos(p.az), 0, Math.sin(p.az)).applyQuaternion(v.q).multiplyScalar(4.5)); n.w.set(Math.sin(p.az) * .35, 0, -Math.cos(p.az) * .35); drops.push(n); this.emit('pop', { v, p }); }
      }
    }
    for (const o of drops) for (const p of o.parts) { p.on = false; p.out = 0; } // a dropped stage shuts down, so it falls away instead of chasing the rocket
    return { lit, drops };
  }
}

/* ---------- orbits ---------- */
function orbitOf(r, v, mu) {
  const R = r.length(), v2 = v.lengthSq(), E = v2 / 2 - mu / R, h = V().crossVectors(r, v), a = -mu / (2 * E);
  const ev = V().crossVectors(v, h).multiplyScalar(1 / mu).addScaledVector(r, -1 / R), e = ev.length();
  const o = { a, e, ap: E < 0 ? a * (1 + e) : Infinity, pe: h.lengthSq() / mu / (1 + e), h, T: e < 1 ? 2 * Math.PI * Math.sqrt(a ** 3 / mu) : Infinity };
  if (e < 1) { const ca = clamp((1 - R / a) / (e || 1e-9), -1, 1); let EA = Math.acos(ca); if (r.dot(v) < 0) EA = 2 * Math.PI - EA; const M = EA - e * Math.sin(EA); o.tPe = (2 * Math.PI - M) / (2 * Math.PI) * o.T; o.tAp = ((Math.PI - M + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI) * o.T; }
  return o;
}
const _k1 = V(), _k2 = V(), _k3 = V(), _k4 = V(), _p2 = V(), _v2 = V(), _v3 = V(), _v4 = V(), _mp = V(), _mv = V();
function rk4(p, v, mu, h) {
  const acc = (x, o) => o.copy(x).multiplyScalar(-mu / x.length() ** 3);
  acc(p, _k1); _v2.copy(v).addScaledVector(_k1, h / 2); acc(_p2.copy(p).addScaledVector(v, h / 2), _k2); _v3.copy(v).addScaledVector(_k2, h / 2);
  acc(_p2.copy(p).addScaledVector(_v2, h / 2), _k3); _v4.copy(v).addScaledVector(_k3, h); acc(_p2.copy(p).addScaledVector(_v3, h), _k4);
  p.addScaledVector(v, h / 6).addScaledVector(_v2, h / 3).addScaledVector(_v3, h / 3).addScaledVector(_v4, h / 6);
  v.addScaledVector(_k1, h / 6).addScaledVector(_k2, h / 3).addScaledVector(_k3, h / 3).addScaledVector(_k4, h / 6);
}
function soiCheck(s) { // s: {body,pos,vel,t}
  if (s.body === HOME) { if (Math.abs(s.pos.length() - MOON.dist) > MOON.soi) return false; moonState(s.t, _mp, _mv); if (s.pos.distanceTo(_mp) < MOON.soi) { s.pos.sub(_mp); s.vel.sub(_mv); s.body = MOON; return true; } }
  else if (s.pos.length() > MOON.soi * 1.002) { moonState(s.t, _mp, _mv); s.pos.add(_mp); s.vel.add(_mv); s.body = HOME; return true; }
  return false;
}
/* Coast a point forward; returns path points tagged with their world, and what it meets */
function predict(b, p, v, t, maxT, maxN = 700) {
  const s = { body: b, pos: p.clone(), vel: v.clone(), t }, pts = [{ b, p: p.clone(), t }]; const r = { pts, end: 'open', minMoon: Infinity }; let changes = 0, turned = 0, last = p.clone().normalize();
  for (let i = 0; i < maxN; i++) {
    const R = s.pos.length(), T = 2 * Math.PI * Math.sqrt(R ** 3 / s.body.mu), h = Math.min(T * .012, s.body === MOON ? 60 : 40 + R / 4e3, t + maxT - s.t); if (h <= 0) break;
    rk4(s.pos, s.vel, s.body.mu, h); s.t += h;
    if (s.pos.length() < s.body.R) { r.end = 'hit'; pts.push({ b: s.body, p: s.pos.clone(), t: s.t }); break; }
    if (s.body === HOME) { moonState(s.t, _mp); r.minMoon = Math.min(r.minMoon, s.pos.distanceTo(_mp)); }
    if (soiCheck(s)) { pts.push({ b: s.body, p: s.pos.clone(), t: s.t, sw: 1 }); if (s.body === MOON) { r.moonT = s.t; const o = orbitOf(s.pos, s.vel, MOON.mu); r.moonPe = o.pe - MOON.R; const m2 = moonState(s.t, V()); r.moonAt = m2; r.sense = o.h.z; } last.copy(s.pos).normalize(); turned = 0; if (++changes > 1) break; continue; }
    const d = s.pos.clone().normalize(); turned += Math.acos(clamp(d.dot(last), -1, 1)); last = d;
    pts.push({ b: s.body, p: s.pos.clone(), t: s.t }); if (turned > Math.PI * 2) { r.end = 'loop'; break; }
  }
  return r;
}
function coast(b, p, v, t, dt) { const s = { body: b, pos: p.clone(), vel: v.clone(), t }; while (dt > 0) { const h = Math.min(dt, 1); rk4(s.pos, s.vel, s.body.mu, h); s.t += h; dt -= h; soiCheck(s); } return s; }
function findMoonBurn(v, t) { // search one orbit for the cheapest burn that meets Pebble
  const o = orbitOf(v.pos, v.vel, HOME.mu); if (v.body !== HOME || o.e > .6 || o.pe < HOME.R + 1000) return null; let best = null;
  const s = { body: HOME, pos: v.pos.clone(), vel: v.vel.clone(), t }; const n = 90, h = o.T / n;
  for (let i = 0; i < n * 1.1; i++) {
    const R = s.pos.length(), vt = Math.sqrt(HOME.mu * (2 / R - 2 / (R + MOON.dist))), base = vt - s.vel.length();
    if (i > 3) for (const k of [0, 4]) { const u = s.vel.clone().normalize(), r = predict(HOME, s.pos, s.vel.clone().addScaledVector(u, base + k), s.t, 6000, 400); if (r.moonPe !== undefined) { const c = Math.abs(r.moonPe - 6000); if (r.moonPe > 1500 && (!best || c < best.c)) best = { c, dt: s.t - t, dv: base + k, pe: r.moonPe }; } }
    for (let q = 0; q < 4; q++) rk4(s.pos, s.vel, HOME.mu, h / 4); s.t += h;
  }
  return best;
}

/* A quick straight-up flight on paper: how high should this go? */
function estimate(design) {
  const { parts, H } = layout(design), v = new Vessel(parts, H), sim = new Sim(); sim.vessels = [v]; const st = autoStages(design).filter(s => !s.every(a => a.act === 'chute')); let si = 0, h = 0, u = 0, t = 0, top = 0, fast = 0;
  const next = () => { for (const a of st[si++] || []) { if (a.act === 'fire') { for (const p of v.parts) if (p.ref === a.ref) p.on = true; } else if (a.act !== 'chute') sim.fire(v, [a]); } }; next();
  for (let n = 0; n < 9000; n++) {
    const rho = airDensity(HOME, h), pr = rho / 1.225; let T = 0; const dt = h > SPACE ? .4 : .05, md = machDrag(Math.abs(u) / 340); let burn = false;
    for (const p of v.parts) if (p.on && v.fuelFor(p) > 0) { const f = p.d.T * mods.thrust / (p.d.isp * G0) * (p.d.solid ? 1 : p.lim); T += f * lerp(p.d.isp, p.d.ispA, pr) * mods.isp * G0; v.burn(p, f * dt); burn = true; }
    const rad = v.parts.some(p => p.d.boost && p.on), radLit = v.parts.some(p => p.d.boost && p.on && p.fuel > 0); if (si < st.length && (!burn || (rad && !radLit && st[si].some(a => a.act === 'drop')))) { if (burn || st[si].some(a => a.act === 'fire') || st[si].some(a => a.act === 'drop')) next(); else si++; }
    if (burn && n % 4 === 0) v.massProps(true); let cd = 0; for (const p of v.parts) cd += p.d.fin ? p.d.fin.S * .028 * md : (p.cdUp * (1 + (md - 1) * (p.d.wv ?? 1)) + p.skin * md);
    const R = HOME.R + h; u += ((T - .5 * rho * u * Math.abs(u) * cd * mods.drag) / v.m - HOME.mu / R / R) * dt; h += u * dt; t += dt; if (h < 0) { h = 0; u = Math.max(0, u); if (t > 30) break; } if (h > top) top = h; if (u > fast) fast = u; if ((u < 0 && !burn && si >= st.length) || h > 2e5) break;
  }
  return { h: top, v: fast };
}
/* ---------- workshop numbers: mass, speed per stage, balance ---------- */
function analyse(design) {
  const { parts, H } = layout(design); if (!parts.length) return null;
  const v = new Vessel(parts, H), stages = autoStages(design), out = [], sim = new Sim(); sim.vessels = [v];
  const res = { v, H, mass: v.m, com: v.com.y, cop: centreOfPressure(v), stages, info: out, bricks: 0 };
  const wid = 2 * Math.max(...v.stack.map(p => p.d.r)); res.cal = (v.com.y - res.cop) / wid; res.width = wid; let first = true;
  for (const st of stages) {
    for (const a of st) if (a.act === 'split' || a.act === 'drop') sim.fire(v, [a]);
    const eng = []; for (const a of st) if (a.act === 'fire') for (const p of v.parts) if (p.ref === a.ref) p.on = true;
    for (const p of v.parts) if (p.on && v.fuelFor(p) > 0) eng.push(p);
    v.massProps(true); const r = { dv: 0, twr: 0, t: 0, m: v.m, eng: eng.length, cal: (v.com.y - centreOfPressure(v)) / wid, sas: v.sas, gim: v.parts.some(p => p.on && p.d.gim) }; out.push(r);
    if (!st.some(a => a.act === 'fire') && !eng.length) continue;
    const later = stages.slice(stages.indexOf(st) + 1).flat().some(a => a.act === 'drop');
    const solidsOnly = later; let guard = 0;
    while (guard++ < 4000) {
      let T = 0, md = 0, live = false; const g = first ? 1 : (v.m, out.length > 2 ? 0 : .35);
      for (const p of v.parts) if (p.on && v.fuelFor(p) > 0) { const f = p.d.T * mods.thrust / (p.d.isp * G0) * (p.d.solid ? 1 : p.lim); T += f * lerp(p.d.isp, p.d.ispA, g) * mods.isp * G0; md += f; live = live || (!solidsOnly || p.rad); v.burn(p, f * .1); }
      if (!T || !live) break; if (!r.twr) r.twr = T / (v.m * G0); r.dv += T / v.m * .1; r.t += .1; v.massProps(true);
    }
    first = false;
  }
  // restore fuel for display use
  for (const p of parts) { p.fuel = p.d.fuel || 0; p.on = false; }
  res.dv = out.reduce((a, b) => a + b.dv, 0); res.v = new Vessel(layout(design).parts, H); return res;
}
