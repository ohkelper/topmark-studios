// FlatReels director: turns a screenplay + recorded voices into a timeline, then draws any moment of it.
// Characters animate ON TWOS (a new drawing every 2 frames = 12/s); fast action (runs, jumps, falls, meme punches,
// impacts) switches to ON ONES (24/s). The camera always moves at the full 24 fps.
import { W, H, sx, sy, depthScale as K, cl, seg, lerp, eio, eout, eback, hash, hs, onTwos, onOnes, dots, paperTex, INK } from './core.js';
import { SETS, BOUNDS, VIEW } from './sets.js';
import { makeCharacter } from './characters.js';
import { getProp } from './props.js';
import { drawVisual } from './visuals.js';
import { drawScene, inherit } from './drawn.js';
import { focusLines, impactWord, speedLines, titleBox, wipe, IMPACT, drawWords } from './fx.js';

const SPEED = { walk: 2.4, run: 5.2, tiptoe: 1.3, sneak: 1.6 };
const SPACE_X = 1.75, SPACE_Z = 0.85; // two standing people closer than this (in x and in depth) would overlap
const BODY_X = 0.55, BODY_Z = 0.22;

export function compile(sp, voice, ui) {
  const film = { sp, scenes: [], beats: [], actors: {}, props: {}, total: 0 };
  for (const [id, c] of Object.entries(sp.cast || {})) film.actors[id] = { id, ch: makeCharacter(id, c.preset || 'man', c.outfit || {}, c.role || null), moves: [], vis: [], post: [], face: [], gest: [], emo: [], hold: [], jumps: [], falls: [], keys: [], blinkSeed: hs(id) };
  let t = 0, lineIdx = 0; let carry = {}; // props still in hands from the scene before (only when the next scene continues in the same place)
  for (let si = 0; si < sp.scenes.length; si++) {
    const S = sp.scenes[si]; const st = { time: S.time || 'day', t: 0, doors: {}, lights: 'on' };
    const set = (SETS[S.set] || SETS.livingRoom)(st);
    const sc = { i: si, def: S, set, st, start: t, doorTrack: { door: [], fridge: [] }, effects: [], lightsTrack: [], cast: new Set() };
    film.scenes.push(sc); if (S.draw) sc.drawn = inherit(S.draw, film.scenes[si - 1]?.drawn); // a drawn picture instead of a set
    // who speaks or acts here, and who enters (an actor who only talks is simply there from the start)
    const enters = new Set(), involved = new Set(Object.keys(S.start || {}));
    for (const B of S.beats || []) { if (B.line) involved.add(B.line.who); for (const A of B.do || []) { involved.add(A.who); if (A.action === 'enter') enters.add(A.who); if (A.to && typeof A.to === 'string' && film.actors[A.to]) involved.add(A.to); } }
    const state = {};
    for (const who of involved) { const a = film.actors[who]; if (!a) continue; sc.cast.add(who);
      let where = (S.start || {})[who]; if (!where || (where === 'offstage' && !enters.has(who))) where = freeStandSpot(set, state);
      const s = state[who] = { x: 0, z: 2, posture: 'stand', seat: null, holding: carry[who] || null, visible: where !== 'offstage', emotion: 'neutral' };
      if (where === 'offstage') { const d = set.door || { x: -9, z: 2 }; s.x = d.x; s.z = d.z; }
      else { const p = set.spots[where] || set.spots.center; if (p.type === 'sit' || p.type === 'lie') { s.x = p.x; s.z = p.z; s.posture = p.type; s.seat = p; } else { const q = clearSpot(set, state, who, p.x, p.z); s.x = q[0]; s.z = q[1]; s.spotFacing = p.facing; } }
      key(a, t, si, s);
    }
    // props in this scene
    for (const [name, where] of Object.entries(S.props || {})) { const p = film.props[name] || (film.props[name] = { name, def: getProp(name), track: [] });
      if (state[where]) { state[where].holding = name; p.track.push({ t, scene: si, holder: where }); film.actors[where].hold.push({ t, prop: name }); }
      else if (set.surfaces[where]) p.track.push({ t, scene: si, surface: where }); }
    for (const [who, s] of Object.entries(state)) if (s.holding && !(S.props || {})[s.holding]) { const p = film.props[s.holding]; if (p) p.track.push({ t, scene: si, holder: who }); film.actors[who].hold.push({ t, prop: s.holding }); }
    for (const [who, s] of Object.entries(state)) if (!s.holding) film.actors[who].hold.push({ t, prop: null }); // empty hands in a new place
    // beats
    for (let bi = 0; bi < (S.beats || []).length; bi++) {
      const B = S.beats[bi]; const beat = { scene: si, def: B, start: t, idx: film.beats.length, first: bi === 0 };
      let lineDur = 0;
      if (B.line) { const v = voice.lines[lineIdx] || { dur: 1.5, env: [] }; beat.line = { ...B.line, idx: lineIdx, start: t + (B.line.delay || 0), dur: v.dur, env: v.env || [] }; lineIdx++;
        const narr = B.line.who === 'narrator'; beat.line.words = wordTimes(beat.line.caption || B.line.text, v.env || [], v.dur);
        lineDur = (B.line.delay || 0) + v.dur + (B.gap ?? (voice.engine === 'own' ? 0.08 : narr ? 0.3 : 0.5)); if (state[B.line.who] && B.line.emotion) { state[B.line.who].emotion = B.line.emotion; film.actors[B.line.who].emo.push({ t: beat.line.start, e: B.line.emotion }); } }
      let end = t;
      for (const A of B.do || []) { if (!state[A.who]) continue; end = Math.max(end, act(A, t + (A.delay || 0), state, sc, film, bi === S.beats.length - 1)); }
      const dur = Math.max(lineDur, end - t + 0.25, B.dur || 0, B.visual ? 3.2 : 0.6);
      beat.end = t + dur; film.beats.push(beat); t = beat.end;
    }
    sc.end = t; carry = Object.fromEntries(Object.entries(state).filter(([, s]) => s.holding && sp.scenes[si + 1]?.set === S.set).map(([w, s]) => [w, s.holding]));
  }
  film.total = t + (sp.tail ?? 1.6); film.scenes.at(-1).end = film.total;
  for (const b of film.beats) b.shot = planShot(film, b);
  film.renderAt = (ctx, time) => renderAt(film, ctx, time, ui);
  film.sample = time => sampleAll(film, time); // for the clipping check
  return film;
}

/* ================= placement + paths ================= */
function freeStandSpot(set, state) { const taken = Object.values(state); const names = Object.keys(set.spots).filter(n => set.spots[n].type === 'stand' && n !== 'door' && n !== 'far');
  return names.find(n => taken.every(s => Math.abs(s.x - set.spots[n].x) > SPACE_X || Math.abs(s.z - set.spots[n].z) > SPACE_Z)) || 'center'; }
const inBox = (x, z, o, mx = BODY_X, mz = BODY_Z) => x > o.x0 - mx && x < o.x1 + mx && z > o.z0 - mz && z < o.z1 + mz;
// Nobody stands just behind (or on) a chair: its back would hide their face. Walking past is fine; only standing places avoid it.
const chairZones = set => set._chairs || (set._chairs = (set.items || []).filter(i => i.chair).map(i => ({ x0: i.x - 0.35, x1: i.x + 0.35, z0: i.z - 0.75, z1: i.z + 0.05 })));
function blockedAt(set, x, z) { if (x < BOUNDS.x0 || x > BOUNDS.x1 || z < BOUNDS.z0 || z > BOUNDS.z1) return true; return set.obstacles.some(o => inBox(x, z, o)) || chairZones(set).some(o => inBox(x, z, o)); }
function crowded(state, who, x, z) { return Object.entries(state).some(([w, s]) => w !== who && s.visible && Math.abs(s.x - x) < SPACE_X && Math.abs(s.z - z) < SPACE_Z); }
// nearest free point to (x,z): not in furniture and not inside another person
function clearSpot(set, state, who, x, z) {
  if (!blockedAt(set, x, z) && !crowded(state, who, x, z)) return [x, z];
  for (let r = 1; r < 24; r++) for (const [dx, dz] of [[0.4, 0], [-0.4, 0], [0, 0.3], [0, -0.3], [0.4, 0.3], [-0.4, 0.3], [0.4, -0.3], [-0.4, -0.3]]) { const nx = x + dx * r, nz = z + dz * r; if (!blockedAt(set, nx, nz) && !crowded(state, who, nx, nz)) return [nx, nz]; }
  return [x, z];
}
function segFree(obs, a, b) { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.12); for (let i = 1; i < n; i++) { const x = lerp(a[0], b[0], i / n), z = lerp(a[1], b[1], i / n); if (x < BOUNDS.x0 - 3 || x > BOUNDS.x1 + 3) continue; if (obs.some(o => inBox(x, z, o, 0.45, 0.18))) return false; } return true; }
function route(set, state, who, a, b) {
  const obs = [...set.obstacles, ...Object.entries(state).filter(([w, s]) => w !== who && s.visible).map(([, s]) => s.posture !== 'lie' ? { x0: s.x - 0.55, x1: s.x + 0.55, z0: s.z - 0.3, z1: s.z + 0.3 } : null).filter(Boolean)];
  if (segFree(obs, a, b)) return [a, b];
  const corners = obs.flatMap(o => [[o.x0 - 0.75, o.z0 - 0.35], [o.x1 + 0.75, o.z0 - 0.35], [o.x0 - 0.75, o.z1 + 0.4], [o.x1 + 0.75, o.z1 + 0.4]]).filter(c => !blockedAt(set, c[0], c[1]));
  const len = p => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
  let best = null; for (const c of corners) if (segFree(obs, a, c) && segFree(obs, c, b)) { const p = [a, c, b]; if (!best || len(p) < len(best)) best = p; }
  if (best) return best;
  for (const c of corners) for (const d of corners) if (c !== d && segFree(obs, a, c) && segFree(obs, c, d) && segFree(obs, d, b)) { const p = [a, c, d, b]; if (!best || len(p) < len(best)) best = p; }
  return best || [a, [a[0], Math.max(a[1], b[1], 3.6)], [b[0], Math.max(a[1], b[1], 3.6)], b];
}
function key(a, t, si, s) { a.keys.push({ t, si, ...s, seat: s.seat }); }

/* ================= actions -> timeline ================= */
function act(A, t, state, sc, film, lastBeat) {
  const a = film.actors[A.who], s = state[A.who], set = sc.set, si = sc.i;
  const standUp = tt => { if (s.posture === 'stand') return tt; const ap = approach(set, state, A.who, s.seat); a.post.push({ t: tt, posture: 'stand' }); a.moves.push({ t0: tt + 0.35, t1: tt + 0.75, pts: [[s.x, s.z], ap], style: 'walk', si, seatMove: true }); s.x = ap[0]; s.z = ap[1]; s.posture = 'stand'; s.seat = null; return tt + 0.75; };
  const walkTo = (tt, x, z, style = 'walk', exact = false) => { tt = standUp(tt); const [tx, tz] = exact ? [x, z] : clearSpot(set, state, A.who, x, z); const pts = route(set, state, A.who, [s.x, s.z], [tx, tz]);
    const d = pts.slice(1).reduce((q, p, i) => q + Math.hypot(p[0] - pts[i][0], (p[1] - pts[i][1]) * 1.6), 0); if (d < 0.08) return tt; const dur = Math.max(0.5, d / (SPEED[style] || 2.4) + 0.25);
    a.moves.push({ t0: tt, t1: tt + dur, pts, style, si, len: d }); s.x = tx; s.z = tz; return tt + dur; };
  const target = v => { if (typeof v === 'string' && set.spots[v]) return set.spots[v]; if (v && v.near && state[v.near]) { const o = state[v.near]; const side = s.x <= o.x ? -1 : 1; return { x: o.x + side * (v.dist || 1.9), z: o.z, type: 'stand' }; } return null; };
  switch (A.action) {
    case 'enter': { const d = set.door || { x: -9, z: 2 }; s.x = d.x; s.z = d.z; s.visible = true; a.vis.push({ t, v: true }); if (!d.edge) sc.doorTrack.door.push({ t0: t - 0.15, t1: t + 1.1 }); const p = target(A.to) || set.spots.center; if (p.type === 'sit') { const e = walkTo(t + 0.1, ...approach(set, state, A.who, p), A.style || 'walk'); return sitDown(a, s, p, e); } return walkTo(t + 0.1, p.x, p.z, A.style || 'walk'); }
    case 'exit': { const d = set.door || { x: -9, z: 2 }; const ex = A.via === 'left' ? -10 : A.via === 'right' ? 10 : d.x; const tt = walkTo(t, ex, d.z, 'walk', true); if (!d.edge && A.via === 'door') sc.doorTrack.door.push({ t0: tt - 0.4, t1: tt + 0.6 }); a.vis.push({ t: tt, v: false }); s.visible = false; return lastBeat ? Math.min(tt, t + 2.6) : tt; }
    case 'walk': case 'run': case 'tiptoe': case 'sneak': { const p = target(A.to); if (!p) return t; if (p.type === 'sit') { const e = walkTo(t, ...approach(set, state, A.who, p), A.action); return sitDown(a, s, p, e); } return walkTo(t, p.x, p.z, A.action); }
    case 'sit': { const p = set.spots[A.at]; if (!p) return t; if (s.posture === 'sit' && s.seat === p) return t; const e = walkTo(t, ...approach(set, state, A.who, p)); return sitDown(a, s, p, e); }
    case 'lie': { const p = set.spots[A.at] || Object.values(set.spots).find(q => q.type === 'lie'); if (!p) return t; const e = walkTo(t, ...approach(set, state, A.who, p)); a.post.push({ t: e, posture: 'lie', seat: p }); a.moves.push({ t0: e, t1: e + 0.01, pts: [[s.x, s.z], [p.x, p.z]], style: 'snap', si }); s.x = p.x; s.z = p.z; s.posture = 'lie'; s.seat = p; return e + 0.8; }
    case 'stand': return standUp(t);
    case 'face': a.face.push({ t, target: A.target }); return t + 0.3;
    case 'emote': s.emotion = A.emotion; a.emo.push({ t, e: A.emotion }); return t + 0.4;
    case 'gesture': a.gest.push({ t0: t, t1: t + (A.dur || 2), name: A.name, target: A.target }); if (A.target) a.face.push({ t, target: A.target, until: t + (A.dur || 2) }); return t + (A.dur || 2);
    case 'pick_up': { const p = film.props[A.prop]; if (!p) return t; const last = p.track.at(-1); let tt = t;
      if (last?.surface) { const sf = set.surfaces[last.surface]; if (sf && Math.hypot(sf.x - s.x, sf.z - s.z) > 1.6) tt = walkTo(t, ...approachSurface(set, state, A.who, sf)); }
      else if (last?.holder && last.holder !== A.who && state[last.holder]) { const o = state[last.holder]; if (Math.abs(o.x - s.x) > 2.4) tt = walkTo(t, o.x + (s.x < o.x ? -1.9 : 1.9), o.z); }
      a.gest.push({ t0: tt, t1: tt + 0.7, name: 'reach' }); a.hold.push({ t: tt + 0.4, prop: A.prop }); if (last?.holder && film.actors[last.holder]) { film.actors[last.holder].hold.push({ t: tt + 0.4, prop: null }); if (state[last.holder]) state[last.holder].holding = null; }
      p.track.push({ t: tt + 0.4, scene: si, holder: A.who }); s.holding = A.prop; return tt + 0.8; }
    case 'put_down': { const p = film.props[A.prop]; const sf = set.surfaces[A.at]; if (!p || !sf) return t; let tt = t; if (Math.hypot(sf.x - s.x, sf.z - s.z) > 1.6) tt = walkTo(t, ...approachSurface(set, state, A.who, sf));
      a.gest.push({ t0: tt, t1: tt + 0.7, name: 'reach' }); a.hold.push({ t: tt + 0.4, prop: null }); p.track.push({ t: tt + 0.4, scene: si, surface: A.at }); s.holding = null; return tt + 0.8; }
    case 'give': { const p = film.props[A.prop]; const o = state[A.to]; if (!p || !o) return t; let tt = t; if (Math.abs(o.x - s.x) > 2.3 || Math.abs(o.z - s.z) > 0.8) tt = walkTo(t, o.x + (s.x < o.x ? -1.85 : 1.85), o.z);
      a.face.push({ t: tt, target: A.to, until: tt + 1.2 }); film.actors[A.to].face.push({ t: tt, target: A.who, until: tt + 1.2 });
      a.gest.push({ t0: tt, t1: tt + 1.0, name: 'reach' }); film.actors[A.to].gest.push({ t0: tt + 0.25, t1: tt + 1.1, name: 'reach' });
      a.hold.push({ t: tt + 0.65, prop: null }); film.actors[A.to].hold.push({ t: tt + 0.65, prop: A.prop }); p.track.push({ t: tt + 0.65, scene: si, holder: A.to }); s.holding = null; o.holding = A.prop; return tt + 1.1; }
    case 'eat': a.gest.push({ t0: t, t1: t + (A.dur || 2), name: 'eat' }); return t + (A.dur || 2);
    case 'jump': a.jumps.push({ t0: t, t1: t + 0.8 }); return t + 0.8;
    case 'fall': { const d = A.dur || 2; a.falls.push({ t0: t, t1: t + d + 0.6 }); a.emo.push({ t: t + 0.3, e: 'dizzy' }); a.emo.push({ t: t + d + 0.6, e: s.emotion }); return t + d + 0.6; }
    case 'open': case 'close': { const w = A.what === 'fridge' ? 'fridge' : 'door'; let tt = t; const sp2 = set.spots[w]; if (w === 'fridge' && sp2 && Math.abs(sp2.x - s.x) > 1.5) tt = walkTo(t, sp2.x, sp2.z);
      a.gest.push({ t0: tt, t1: tt + 0.7, name: 'reach' }); const tr = sc.doorTrack[w]; if (A.action === 'open') tr.push({ t0: tt + 0.2, t1: 1e9 }); else { const o = tr.filter(x => x.t1 === 1e9).at(-1); if (o) o.t1 = tt + 0.2; } return tt + 0.8; }
    case 'effect': sc.effects.push({ t, name: A.name, text: A.text }); if (A.name === 'lights_off' || A.name === 'lights_on') sc.lightsTrack.push({ t, on: A.name === 'lights_on' }); return t + (A.name === 'big_text' ? 1.6 : 0.4);
  }
  return t;
}
function sitDown(a, s, p, e) { a.post.push({ t: e, posture: 'sit', seat: p }); a.moves.push({ t0: e, t1: e + 0.35, pts: [[s.x, s.z], [p.x, p.z]], style: 'walk', si: null, seatMove: true }); s.x = p.x; s.z = p.z; s.posture = 'sit'; s.seat = p; return e + 0.6; }
function approach(set, state, who, p) { for (const [dx, dz] of [[0, 0.6], [-1.3, 0], [1.3, 0], [0, -0.55], [-1.3, 0.6], [1.3, 0.6]]) { const x = p.x + dx, z = p.z + dz; if (!blockedAt(set, x, z) && !crowded(state, who, x, z)) return [x, z]; } return clearSpot(set, state, who, p.x, p.z + 0.6); }
function approachSurface(set, state, who, sf) { for (const [dx, dz] of [[0, 0.65], [-1.5, 0.2], [1.5, 0.2], [0, -0.6]]) { const x = sf.x + dx, z = sf.z + dz; if (!blockedAt(set, x, z) && !crowded(state, who, x, z)) return [x, z]; } return clearSpot(set, state, who, sf.x, sf.z + 0.7); }

/* ================= evaluating an actor at time t ================= */
const last = (arr, t, f = e => e.t) => { let r = null; for (const e of arr) if (f(e) <= t) r = e; return r; };
function sceneAt(film, t) { return film.scenes.find(s => t >= s.start && t < s.end) || film.scenes.at(-1); }
function beatAt(film, t) { return film.beats.find(b => t >= b.start && t < b.end) || null; }
function posAt(a, t, si) {
  const k = last(a.keys.filter(k => k.si === si), t) || a.keys.find(k => k.si === si); if (!k) return null;
  let x = k.x, z = k.z, moving = null;
  for (const m of a.moves) { if (m.t0 < k.t - 1e-6 || m.t0 > t) continue; if (m.si !== null && m.si !== si) continue;
    if (t >= m.t1) { [x, z] = m.pts.at(-1); continue; }
    const u = (t - m.t0) / (m.t1 - m.t0); const ease = m.style === 'snap' ? 1 : trapezoid(u, Math.min(0.25, 0.35 / (m.t1 - m.t0)));
    const p = alongPath(m.pts, ease); x = p[0]; z = p[1]; moving = { m, u, dir: p[2], dist: ease * (m.len || 1) }; }
  return { x, z, moving };
}
function trapezoid(u, r) { r = cl(r, 0.01, 0.49); const v = 1 / (1 - r); if (u < r) return v * u * u / (2 * r); if (u > 1 - r) return 1 - v * (1 - u) * (1 - u) / (2 * r); return v * (u - r / 2); }
function alongPath(pts, u) { const L = []; let tot = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); L.push(d); tot += d; }
  let d = u * tot; for (let i = 0; i < L.length; i++) { if (d <= L[i] || i === L.length - 1) { const f = L[i] ? cl(d / L[i]) : 1; const a = pts[i], b = pts[i + 1]; return [lerp(a[0], b[0], f), lerp(a[1], b[1], f), [b[0] - a[0], b[1] - a[1]]]; } d -= L[i]; } return [...pts.at(-1), [1, 0]]; }

function actorState(film, a, t, si) {
  const p = posAt(a, t, si); if (!p) return null;
  const k0 = last(a.keys.filter(k => k.si === si), t) || a.keys.find(k => k.si === si);
  const sc = film.scenes[si];
  let visible = k0.visible; for (const v of a.vis) if (v.t <= t && v.t >= sc.start) visible = v.v;
  let posture = k0.posture, seat = k0.seat, since = -9; for (const q of a.post) if (q.t <= t && q.t >= sc.start) { posture = q.posture; seat = q.seat || null; since = q.t; }
  let emotion = 'neutral'; for (const e of a.emo) if (e.t <= t) emotion = e.e;
  let holding = null; for (const h of a.hold) if (h.t <= t) holding = h.prop;
  return { ...p, visible, posture, seat, since, emotion, holding };
}

function facingAt(film, a, t, si, S, beat) {
  if (S.moving && S.moving.dir) { const [dx, dz] = S.moving.dir; if (Math.abs(dx) > Math.abs(dz) * 0.6) return Math.sign(dx); return dz > 0 ? 0 : (S.x < 0 ? 0.5 : -0.5); }
  const toward = id => { const o = film.actors[id]; const os = o && actorState(film, o, t, si); if (!os || !os.visible) return null; const dx = os.x - S.x; return Math.abs(dx) < 0.3 ? 0 : Math.sign(dx) * (Math.abs(dx) > 5 ? 0.75 : 0.5); };
  const f = last(a.face.filter(e => !beat || e.t >= beat.start - 0.01 || (e.until && e.until > t)), t); if (f && (!f.until || t < f.until)) { if (f.target === 'camera') return 0; const v = toward(f.target); if (v !== null) return v; if (film.scenes[si].set.spots[f.target]) return Math.sign(film.scenes[si].set.spots[f.target].x - S.x) * 0.75; }
  const ln = beat?.line; const others = [...film.scenes[si].cast].filter(w => w !== a.id);
  if (ln && ln.who !== a.id) { const v = toward(ln.who); if (v !== null) return v; }
  if (ln && ln.who === a.id) { let best = null, bd = 1e9; for (const w of others) { const os = actorState(film, film.actors[w], t, si); if (os?.visible) { const d = Math.abs(os.x - S.x); if (d < bd) { bd = d; best = w; } } }
    const v = best ? toward(best) : null; if (v !== null && !(film.sp.type === 'informative' && /teacher|imam/.test(film.actors[a.id].ch.preset))) return v * 0.85; return S.x > 2 ? -0.25 : S.x < -2 ? 0.25 : 0; }
  // nobody talking on screen: people turn toward whoever is nearest, like they are together in the story
  if (!S.seat) { let best = null, bd = 4.5; for (const w of others) { const os = actorState(film, film.actors[w], t, si); if (os?.visible) { const d = Math.abs(os.x - S.x); if (d < bd && d > 0.3) { bd = d; best = w; } } } if (best) { const v = toward(best); if (v !== null) return v; } }
  const k = last(a.keys.filter(k => k.si === si), t); if (k?.spotFacing !== undefined) return k.spotFacing;
  return S.seat ? S.seat.facing : 0;
}

/* ================= poses ================= */
const G = { // [upper, fore] for R (near) and L (far) arms; extra: headTilt, bob, lookY
  reach: { R: [1.15, 1.35] }, point: { R: [1.45, 1.5] }, point_up: { R: [2.6, 3.0] }, wave: { R: t => [2.3, 2.85 + Math.sin(t * 12) * 0.35] },
  arms_up: { R: [2.6, 2.95], L: [2.6, 2.95] }, shrug: { R: [0.6, 2.0], L: [0.6, 2.0], headTilt: 0.12 }, hands_hips: { R: [0.8, -0.7], L: [0.8, -0.7] },
  cross_arms: { R: [0.35, -1.35], L: [0.32, -1.45] }, think: { R: [-1.6, -2.9], lookY: -0.8 }, facepalm: { R: [-2.0, -3.0], headTilt: 0.15 },
  hold_up: { R: [2.2, 2.8] }, hold_both: { R: [0.6, 1.5], L: [0.6, 1.5] }, fist_bump: { R: [1.35, 1.45] }, clap: { R: t => [0.65, -0.9 + Math.sin(t * 16) * 0.35], L: t => [0.65, -0.9 + Math.sin(t * 16) * 0.35] },
  celebrate: { R: t => [2.5, 2.9 + Math.sin(t * 10) * 0.3], L: t => [2.5, 2.9 - Math.sin(t * 10) * 0.3], bounce: 1 }, scared: { R: [0.8, 2.3], L: [0.8, 2.3], shake: 1 },
  explain: { R: t => [0.7, 1.6 + Math.sin(t * 5) * 0.25], L: [0.3, 0.8] }, present: { R: [1.2, 1.4], L: [0.15, 0.1] },
  nod: { nod: 1 }, shake_head: { shakeHead: 1 }, look_down: { headTilt: 0.16, lookY: 1 }, look_up: { headTilt: -0.12, lookY: -1 },
  eat: { R: t => [-1.7, -2.85 + Math.sin(t * 8) * 0.25], chew: 1 }, work: { R: t => [0.9, 1.9 + Math.sin(t * 10) * 0.45], L: t => [0.8, 1.7 + Math.cos(t * 10) * 0.35], lookY: 0.8 }, sneeze: { R: [-1.7, -2.9], headTilt: 0.18, shake: 1 }, phone: { R: [2.75, -2.0] }, stretch: { R: [2.9, 3.1], L: [2.9, 3.1] },
};
const val = (v, t) => (typeof v === 'function' ? v(t) : v);
const mixA = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];

function poseAt(film, a, t, si, beat) {
  const S = actorState(film, a, t, si); if (!S || !S.visible) return null;
  const ch = a.ch; const P = { emotion: S.emotion, boil: Math.round(t * 24) };
  P.f = facingAt(film, a, t, si, S, beat);
  // smooth turns over ~0.25 s (sampled, so it still steps on twos)
  const f1 = facingAt(film, a, t - 0.12, si, actorState(film, a, t - 0.12, si) || S, beatAt(film, t - 0.12) || beat), f2 = facingAt(film, a, t - 0.24, si, actorState(film, a, t - 0.24, si) || S, beatAt(film, t - 0.24) || beat);
  if (!S.moving) P.f = (P.f * 2 + f1 + f2) / 4;
  P.armR = [0.14, 0.06]; P.armL = [0.12, 0.05]; P.legL = [0, 0]; P.legR = [0, 0]; P.bob = Math.sin(t * 2.1 + a.blinkSeed) * 1.5; P.lean = 0;
  // posture
  let sitK = 0; if (S.posture === 'sit') sitK = eio(seg(t, S.since, S.since + 0.4)); else if (S.since > 0 && t - S.since < 0.4 && S.posture === 'stand') { const prev = last(a.post.filter(q => q.t < S.since), S.since - 1e-3); if (prev?.posture === 'sit') sitK = 1 - eio(seg(t, S.since, S.since + 0.4)); }
  if (sitK > 0) { const seat = S.seat || last(a.post.filter(q => q.seat), t)?.seat; P.sit = sitK; P.seatH = seat?.seatH ?? 95; P.floorSit = !!seat?.floorSit && sitK > 0.6; P.legL = [1.42 * sitK, 1.42 * sitK]; P.legR = [1.5 * sitK, 1.5 * sitK]; if (Math.abs(P.f) < 0.3 && !P.floorSit) P.f = (P.f >= 0 ? 1 : -1) * 0.3; P.armR = mixA(P.armR, [0.35, 0.95], sitK); P.armL = mixA(P.armL, [0.35, 0.95], sitK); if (Math.abs(P.f) > 0.5) P.f = Math.sign(P.f) * 0.5; }
  if (S.posture === 'lie') { P.lie = eio(seg(t, S.since, S.since + 0.7)); P.emotion = S.emotion === 'neutral' ? 'sleepy' : S.emotion; P.f = 0; }
  // walking / running cycles (stride by distance, so feet don't slide)
  if (S.moving && S.moving.m.style !== 'snap') { const st = S.moving.m.style; const run = st === 'run'; const sneak = st === 'tiptoe' || st === 'sneak';
    const ph = S.moving.dist / (run ? 1.35 : sneak ? 0.55 : 0.85) * Math.PI; const amp = run ? 0.85 : sneak ? 0.35 : 0.5; const sw = Math.sin(ph);
    const fade = Math.min(1, S.moving.u * 6, (1 - S.moving.u) * 6);
    P.legR = [sw * amp * fade, Math.max(0, -Math.cos(ph)) * (run ? 1.3 : 0.6) * fade]; P.legL = [-sw * amp * fade, Math.max(0, Math.cos(ph)) * (run ? 1.3 : 0.6) * fade];
    P.bob = -Math.abs(Math.cos(ph)) * (run ? 12 : 5) * fade;
    if (run) { P.armR = [0.9 - sw * 0.9, 1.9]; P.armL = [0.9 + sw * 0.9, 1.9]; P.lean = 0.2; }
    else if (sneak) { P.armR = [1.1, 2.5]; P.armL = [1.0, 2.4]; P.lean = 0.12; }
    else { P.armR = [-sw * 0.45 + 0.1, 0.25]; P.armL = [sw * 0.45 + 0.1, 0.25]; P.lean = 0.04; }
    if (Math.abs(P.f) < 0.5 && Math.abs(P.f) > 0) P.f = Math.sign(P.f); }
  // holding a prop
  if (S.holding && !S.moving) P.armR = [0.55, 1.55]; else if (S.holding) P.armR = [0.6, 1.6];
  if (S.holding) P.prop = getProp(S.holding);
  // talking: lip sync + a little arm motion
  const ln = beat?.line; if (ln && ln.who === a.id && t >= ln.start && t < ln.start + ln.dur) { const i = (t - ln.start) * 30; const e = ln.env[Math.floor(i)] ?? 0, e2 = ln.env[Math.floor(i) + 1] ?? e; P.mouth = lerp(e, e2, i % 1) * 1.15; P.talking = true;
    if (!S.moving && !S.holding && !P.sit && !P.lie) P.armR = [0.45 + Math.sin(t * 3.3) * 0.12, 1.1 + P.mouth * 0.4]; P.headDy = -P.mouth * 3; }
  // gestures blend in and out
  for (const g of a.gest) { if (t < g.t0 || t > g.t1) continue; const def = G[g.name]; if (!def) continue; const k = Math.min(eio(seg(t, g.t0, g.t0 + 0.25)), 1 - eio(seg(t, g.t1 - 0.25, g.t1)));
    if (def.R && !(S.holding && g.name !== 'reach' && g.name !== 'hold_up' && g.name !== 'eat' && !def.L)) P.armR = mixA(P.armR, val(def.R, t), k); else if (def.R && S.holding) P.armL = mixA(P.armL, val(def.R, t), k);
    if (def.L) P.armL = mixA(P.armL, val(def.L, t), k);
    if (def.headTilt) P.headTilt = (P.headTilt || 0) + def.headTilt * k; if (def.lookY) P.lookY = def.lookY * k;
    if (def.bounce) P.bob += -Math.abs(Math.sin(t * 9)) * 16 * k; if (def.shake) P.shakeX = Math.sin(t * 40) * 3 * k;
    if (def.nod) P.headDy = (P.headDy || 0) + Math.sin(t * 9) * 6 * k; if (def.shakeHead) P.f += Math.sin(t * 11) * 0.3 * k;
    if (def.chew && !P.talking) { P.mouth = (Math.sin(t * 14) * 0.5 + 0.5) * 0.4 * k; P.talking = true; }
    if (g.target && (g.name === 'point' || g.name === 'fist_bump' || g.name === 'present')) { const o = film.actors[g.target]; const os = o && actorState(film, o, t, si); if (os && Math.abs(P.f) < 0.3) P.f = Math.sign(os.x - S.x) * 0.5; } }
  // eyes follow the facing; blinks every few seconds (2 drawings long)
  P.lookX = P.lookX ?? cl(P.f * 1.3, -1, 1); const bt = (t + a.blinkSeed % 7) % (3.1 + (a.blinkSeed % 5) * 0.4); P.blink = bt < 0.17;
  // jumps and falls
  let rot = 0, lift = 0; for (const j of a.jumps) { if (t < j.t0 || t > j.t1) continue; const u = (t - j.t0) / (j.t1 - j.t0); if (u < 0.18) P.squash = 0.12 * Math.sin(u / 0.18 * Math.PI); else if (u < 0.82) { const v = (u - 0.18) / 0.64; lift = 4 * v * (1 - v) * 130; P.armR = [2.6, 2.9]; P.armL = [2.6, 2.9]; P.legR = [0.4, 0.9]; P.legL = [-0.2, 0.6]; P.squash = -0.08; } else P.squash = 0.12 * Math.sin((u - 0.82) / 0.18 * Math.PI); }
  for (const fl of a.falls) { if (t < fl.t0 || t > fl.t1) continue; const down = eout(seg(t, fl.t0, fl.t0 + 0.35)), up = eio(seg(t, fl.t1 - 0.5, fl.t1)); rot = -(Math.PI / 2) * down * (1 - up); P.armR = [2.2, 2.6]; P.armL = [2.0, 2.4]; P.legR = [0.6 * (1 - up), 0]; }
  P.air = lift ? lift : 0;
  return { S, P, rot, lift };
}

/* ================= camera ================= */
function planShot(film, b) {
  const shot = b.shot || b.def.shot || 'auto'; if (shot !== 'auto') return shot;
  const moves = (b.def.do || []).some(A => ['walk', 'run', 'enter', 'exit', 'tiptoe', 'sneak', 'give'].includes(A.action));
  const sc = film.scenes[b.scene]; const cast = [...sc.cast];
  // who is this beat about? a character who speaks, else the first one acting, else one the narration names, else take turns
  let who = b.line && b.line.who !== 'narrator' ? b.line.who : null;
  if (!who) who = (b.def.do || []).map(A => A.who).find(w => cast.includes(w)) || null;
  if (!who && b.line) { const txt = b.line.text.toLowerCase(); who = cast.find(w => new RegExp(`\\b${w}\\b`).test(txt)) || null; }
  if (!who) who = cast[b.idx % Math.max(1, cast.length)];
  const movers = (b.def.do || []).filter(A => ['walk', 'run', 'enter', 'exit', 'tiptoe', 'sneak'].includes(A.action));
  if (b.first) return 'wide'; if (movers.length === 1 && b.end - b.start > 2.5) return `follow:${movers[0].who}`; if (moves || !who) return 'wide';
  const other = cast.find(w => w !== who);
  const k = b.idx % 5; return k === 0 ? `medium:${who}` : k === 1 && other ? `two:${who}:${other}` : k === 2 ? `close:${who}` : k === 3 ? 'wide' : `medium:${who}`;
}
function actorBox(film, id, t, si) { const a = film.actors[id]; const S = actorState(film, a, t, si); if (!S || !S.visible) return null; const k = K(S.z); const X = sx(S.x), Y = sy(S.z);
  if (S.posture === 'lie') { const lieY = Y - (S.seat?.seatH ?? 130) * k; const r = a.ch.headR * k; const hx = X - 160 * k; return { X: hx + 40 * k, hx, Y: lieY + 30 * k, top: lieY - 2.6 * r, head: lieY - r, k, h: 2.6 * r + 30 * k, hr: r, S }; }
  const hipUp = S.posture === 'sit' ? a.ch.height - a.ch.B.leg + (S.seat?.seatH ?? 95) : a.ch.height; const top = Y - hipUp * k; return { X, hx: X, Y, top, head: top + a.ch.headR * k, k, h: hipUp * k, hr: a.ch.headR * k, S }; }
function frameFor(film, shot, t, si, b) {
  const [kind, p1, p2] = String(shot).split(':'); const cast = [...film.scenes[si].cast];
  // fit people in frame: feet near the bottom (captions sit over the legs), heads well clear of the top
  const fit = (ids, margin, zmin, zmax, feetAt = 0.8) => { const bs = ids.map(id => actorBox(film, id, t, si)).filter(Boolean); if (!bs.length) return { cx: 0, cy: -150, zoom: 0.8 };
    const x0 = Math.min(...bs.map(q => q.X)) - margin, x1 = Math.max(...bs.map(q => q.X)) + margin; const top = Math.min(...bs.map(q => q.top)), bot = Math.max(...bs.map(q => q.Y));
    const zoom = cl(Math.min(W / (x1 - x0), (H * (feetAt - 0.14)) / Math.max(1, bot - top)), zmin, zmax);
    return { cx: (x0 + x1) / 2, cy: bot - (feetAt - 0.5) * H / zoom, zoom }; };
  const one = (id, mode) => { const q = actorBox(film, id, t, si); if (!q) return fit(cast, 170, 0.62, 1.2);
    const lead = Math.sign(facingAt(film, film.actors[id], t, si, q.S, b) || 0) * 30;
    const FWd = Math.min(W, H * 0.75); // close-ups are sized for the narrower side (landscape frames are only 720 high)
    if (mode === 'close') { const zoom = cl(FWd / (q.hr * 2 * 2.6), 1.4, 3.2); return { cx: q.hx + lead, cy: q.head + (H / 2 - H * 0.4) / zoom, zoom }; }
    if (mode === 'meme') { const zoom = cl(FWd / (q.hr * 2 * 2.0), 1.8, 4.0); return { cx: q.hx, cy: q.head + (H / 2 - H * 0.42) / zoom, zoom }; }
    if (mode === 'low') { const zoom = cl(H / (q.h * 1.75), 0.8, 2.0); return { cx: q.X + lead, cy: q.head + (H / 2 - H * 0.3) / zoom, zoom, rot: -0.06 }; }
    if (mode === 'follow') { const zoom = cl(H / (q.h * 2.3), 0.7, 1.6); return { cx: q.X + lead * 2, cy: q.head + (H / 2 - H * 0.36) / zoom, zoom }; }
    const zoom = cl(H / (q.h * 1.55), 0.9, 2.3); return { cx: q.X + lead, cy: q.head + (H / 2 - H * 0.36) / zoom, zoom }; };
  if (kind === 'wide' || kind === 'top') { const f = fit(cast.filter(id => actorBox(film, id, t, si)), 170, 0.62, 1.2, 0.8); if (kind === 'top') f.zoom *= 0.88; return f; }
  if (kind === 'two' || kind === 'ots') { const f = fit([p1, p2], 190, 0.72, 1.8, 0.86); if (kind === 'ots') { const q = actorBox(film, p2, t, si); if (q) { f.cx = lerp(f.cx, q.X, 0.25); f.zoom *= 1.12; } } return f; }
  if (kind === 'insert') { const pr = film.props[p1]; const pos = pr && propPos(film, pr, t, si); if (pos) return { cx: pos[0], cy: pos[1] + 40, zoom: 2.6 }; return fit(cast, 170, 0.62, 1.2); }
  if (['close', 'medium', 'low', 'meme', 'follow'].includes(kind)) return one(p1, kind);
  return fit(cast, 170, 0.62, 1.2);
}
function cameraAt(film, t) {
  const b = beatAt(film, t) || film.beats.at(-1); const si = b.scene; const shot = b.shot;
  const [kind] = shot.split(':'); const still = kind === 'wide' || kind === 'two' || kind === 'top' || kind === 'ots';
  // wide/two shots hold still for the whole beat (framed on where everyone is during it); single shots track gently
  let f; if (still) { const samples = [0, 0.33, 0.66, 1].map(u => frameFor(film, shot, lerp(b.start, b.end - 0.01, u), si, b)); f = { cx: samples.reduce((s, q) => s + q.cx, 0) / 4, cy: samples.reduce((s, q) => s + q.cy, 0) / 4, zoom: Math.min(...samples.map(q => q.zoom)), rot: 0 }; }
  else { const s3 = [-0.35, 0, 0.35].map(d => frameFor(film, shot, cl(t + d, b.start, b.end - 0.01), si, b)); f = { cx: s3.reduce((s, q) => s + q.cx, 0) / 3, cy: s3.reduce((s, q) => s + q.cy, 0) / 3, zoom: s3[1].zoom, rot: s3[1].rot || 0 }; }
  const u = (t - b.start) / Math.max(0.1, b.end - b.start); f.zoom *= 1 + 0.035 * u; // slow push-in
  if (kind === 'meme') { const p = seg(t, b.start, b.start + 0.18); f.zoom *= lerp(0.62, 1, eback(p)); f.rot = 0.045 * Math.sin(b.idx); f.shake = 9 * (1 - seg(t, b.start, b.start + 0.6)); }
  const sc = film.scenes[si]; for (const e of sc.effects) if (e.name === 'shake' && t >= e.t && t < e.t + 0.8) f.shake = Math.max(f.shake || 0, 14 * (1 - (t - e.t) / 0.8));
  for (const a of Object.values(film.actors)) for (const fl of a.falls) if (t >= fl.t0 + 0.3 && t < fl.t0 + 0.7 && sc.cast.has(a.id)) f.shake = Math.max(f.shake || 0, 10);
  const hw = W / 2 / f.zoom, hh = H / 2 / f.zoom; f.cx = cl(f.cx, VIEW.x0 + hw, VIEW.x1 - hw); f.cy = cl(f.cy, VIEW.y0 + hh, VIEW.y1 - hh);
  return f;
}
function propPos(film, pr, t, si) { const tr = last(pr.track.filter(q => q.scene === si), t); if (!tr) return null; const sc = film.scenes[si];
  if (tr.surface) { const sf = sc.set.surfaces[tr.surface]; if (!sf) return null; const k = K(sf.z); return [sx(sf.x), sy(sf.z) - (sf.h + (pr.def.rest || 10)) * k, sf.z, k]; }
  if (tr.holder) { const q = actorBox(film, tr.holder, t, si); if (!q) return null; return [q.X + 40 * q.k, q.Y - q.h * 0.55, q.S.z, q.k]; } return null; }

/* ================= drawing a frame ================= */
function fast(film, t, b) { if (b && String(b.shot).startsWith('meme') && t - b.start < 0.7) return true;
  for (const a of Object.values(film.actors)) { for (const m of a.moves) if ((m.style === 'run') && t >= m.t0 && t <= m.t1) return true; for (const j of [...a.jumps, ...a.falls]) if (t >= j.t0 && t <= j.t0 + 0.9) return true; }
  return (b?.def.sfx || []).some(x => IMPACT[typeof x === 'string' ? x : x.name] && t - b.start < 0.45); }

function renderAt(film, ctx, t, ui) {
  const b = beatAt(film, t) || film.beats.at(-1); const tA = fast(film, t, b) ? onOnes(t) : onTwos(t); // the hand-drawn clock
  const sc = sceneAt(film, t); const si = sc.i; const bA = beatAt(film, tA) || b; const set = sc.set; const st = sc.st;
  st.t = tA; st.lights = (last(sc.lightsTrack, tA)?.on === false) ? 'off' : 'on';
  for (const w of ['door', 'fridge']) { let v = 0; for (const o of sc.doorTrack[w]) { if (tA < o.t0) continue; const open = eout(seg(tA, o.t0, o.t0 + 0.3)), close = o.t1 < 1e8 ? eio(seg(tA, o.t1, o.t1 + 0.35)) : 0; v = Math.max(v, open * (1 - close)); } st.doors[w] = v; }
  if (sc.drawn) { ctx.setTransform(1, 0, 0, 1, 0, 0); drawScene(ctx, sc.drawn, t - sc.start, tA - sc.start, sc.bt || (sc.bt = film.beats.filter(q => q.scene === si).map(q => q.start - sc.start)), sc.end - sc.start, sticker); } else {
  const cam = cameraAt(film, t);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.save(); const shx = cam.shake ? (hash(tA * 91) - 0.5) * cam.shake * 2 : 0, shy = cam.shake ? (hash(tA * 57) - 0.5) * cam.shake * 2 : 0;
  ctx.translate(W / 2 + shx, H / 2 + shy); ctx.rotate(cam.rot || 0); ctx.scale(cam.zoom, cam.zoom); ctx.translate(-cam.cx, -cam.cy);
  set.back(ctx);
  // depth-sorted drawables
  const list = set.items.map(it => ({ z: it.z, draw: it.draw }));
  for (const id of sc.cast) { const a = film.actors[id]; const r = poseAt(film, a, tA, si, bA); if (!r) continue; const { S, P, rot } = r;
    const z = S.posture === 'sit' ? S.z + 0.06 : S.posture === 'lie' ? S.z + 0.04 : S.z; const k = K(S.z);
    list.push({ z, draw: c => { c.save(); let X = sx(S.x), Y = sy(S.z);
      if (S.posture === 'lie' && P.lie) { const seat = S.seat; const lieY = Y - (seat?.seatH ?? 130) * k; const hx = X - 160 * k + (a.ch.height - a.ch.headR) * k; const kx = lerp(X, hx, P.lie), ky = lerp(Y, lieY, P.lie);
        c.translate(kx, ky); c.scale(k, k); c.rotate(-Math.PI / 2 * P.lie); }
      else { c.translate(X + (P.shakeX || 0) * k, Y - (P.air || 0) * k); c.scale(k, k); if (rot) { c.translate(0, -20); c.rotate(rot * (P.f >= 0 ? 1 : -1)); c.translate(0, 20); } }
      if (S.moving && S.moving.m.style === 'run') speedLines(c, P.f >= 0 ? 1 : -1, a.ch.height, tA);
      sticker(c, a, g => a.ch.draw(g, P)); c.restore(); } }); }
  for (const pr of Object.values(film.props)) { const tr = last(pr.track.filter(q => q.scene === si), tA); if (!tr || !tr.surface) continue; const pos = propPos(film, pr, tA, si); if (!pos) continue;
    list.push({ z: pos[2] + 0.02, draw: c => { c.save(); c.translate(pos[0], pos[1]); c.scale(pos[3], pos[3]); pr.def.draw(c); c.restore(); } }); }
  list.sort((p, q) => p.z - q.z); for (const d of list) d.draw(ctx);
  ctx.restore();
  // light: night / sunset / lights off (multiply tint)
  const tint = st.lights === 'off' ? 'rgb(70,70,140)' : st.time === 'night' ? (set.indoor ? 'rgb(190,190,235)' : 'rgb(120,130,210)') : st.time === 'sunset' ? 'rgb(255,222,196)' : null;
  if (tint) { ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = tint; ctx.fillRect(0, 0, W, H); ctx.restore(); } }
  // comic effects in screen space
  if (String(b.shot).startsWith('meme')) focusLines(ctx, tA, b.idx);
  for (const x of b.def.sfx || []) { const name = typeof x === 'string' ? x : x.name; const at = b.start + (typeof x === 'object' && x.at || 0); if (IMPACT[name] && tA >= at && tA < at + 0.9) impactWord(ctx, IMPACT[name], tA - at, b.idx * 7 + hs(name)); }
  for (const e of sc.effects) { if (e.name === 'flash' && t >= e.t && t < e.t + 0.4) ui.flash = Math.max(ui.flash, 0.85 * (1 - (t - e.t) / 0.4)); if (e.name === 'big_text' && t >= e.t && t < e.t + 1.6) { ui.big = e.text || 'WHAT?!'; ui.bigOp = Math.min(1, (t - e.t) * 6, (e.t + 1.6 - t) * 4); ui.bigY = 470; } }
  // informative cutaway panel
  if (b.def.visual && t >= b.start + 0.15) { const sp = b.line && film.actors[b.line.who]; drawVisual(ctx, b.def.visual, tA - b.start, b.end - b.start, sp ? (c2, s2) => { const r = poseAt(film, sp, tA, si, bA); if (r) { const P = { ...r.P, f: 0.35, sit: 0, lie: 0, prop: null }; c2.save(); c2.scale(s2, s2); c2.translate(0, -sp.ch.headAt(P)[1] + 20); sp.ch.draw(c2, P); c2.restore(); } } : null); }
  // scene title card + transition wipe
  if (sc.def.title_card && t - sc.start < 2.2) titleBox(ctx, sc.def.title_card, t - sc.start);
  if (si > 0 && t - sc.start < 0.3) wipe(ctx, (onOnes(t) - sc.start) / 0.3);
  // paper grain + line "boil" texture, shifting every drawing
  ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.09; const pt = ctx.createPattern(paperTex(), 'repeat'); const off = Math.round(tA * 24) % 5; ctx.translate(off * 37, off * 23); ctx.fillStyle = pt; ctx.fillRect(-256, -256, W + 512, H + 512); ctx.restore();
  // on-screen text (title, captions, end card)
  if (t < 3.2) { ui.title = film.sp.title; ui.titleOp = Math.min(1, t * 4, (3.2 - t) * 3); }
  if (b.line && t >= b.line.start && !(film.sp.end_card && t > film.total - 1.4)) drawWords(ctx, b.line, t - b.line.start, b.line.who !== 'narrator');
  if (film.sp.end_card && t > film.total - 1.4) { const ec = film.sp.end_card, old = !ec.a || /^follow/i.test(ec.a); ui.endA = old ? 'The end' : ec.a; ui.endB = old ? 'TopMark Studios' : (ec.b || 'TopMark Studios'); /* older scripts still say FOLLOW */ ui.endOp = seg(t, film.total - 1.4, film.total - 1.0); ui.sub = null; }
}

/* ================= for the clipping check ================= */
function sampleAll(film, t) {
  const sc = sceneAt(film, t); const si = sc.i; const b = beatAt(film, t) || film.beats.at(-1); const out = { scene: si, set: sc.set, actors: [], cam: cameraAt(film, t), beat: b, props: [] };
  for (const id of sc.cast) { const r = poseAt(film, film.actors[id], t, si, b); if (!r) continue; out.actors.push({ id, x: r.S.x, z: r.S.z, posture: r.S.posture, moving: !!r.S.moving, seatMove: !!r.S.moving?.m.seatMove || (r.S.posture === 'stand' && t - r.S.since < 0.8), box: actorBox(film, id, t, si), falling: !!r.rot }); }
  for (const pr of Object.values(film.props)) { const tr = last(pr.track.filter(q => q.scene === si), t); if (tr?.holder) out.props.push({ name: pr.name, holder: tr.holder }); }
  return out;
}

/* ================= sticker edge + word timing ================= */
// The character is drawn on its own canvas at screen resolution; its silhouette, filled white and drawn in a ring,
// becomes the paper-cutout edge, with a soft shadow under it and a faint paper grain on top.
const stick = { a: null, b: null };
function sticker(ctx, a, draw) {
  const m = ctx.getTransform(); const ch = a.ch; const s = Math.hypot(m.a, m.b);
  const pts = [[-ch.height * 0.75, -ch.height - 140], [ch.height * 0.75, -ch.height - 140], [-ch.height * 0.75, 60], [ch.height * 0.75, 60]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
  const edge = Math.max(3, Math.min(16, 7 * s));
  const x0 = Math.floor(Math.max(-40, Math.min(...pts.map(p => p[0])) - edge * 2)), y0 = Math.floor(Math.max(-40, Math.min(...pts.map(p => p[1])) - edge * 2));
  const x1 = Math.ceil(Math.min(W + 40, Math.max(...pts.map(p => p[0])) + edge * 2)), y1 = Math.ceil(Math.min(H + 40, Math.max(...pts.map(p => p[1])) + edge * 2));
  if (x1 <= x0 || y1 <= y0) return;
  const cw = x1 - x0, chh = y1 - y0;
  if (!stick.a) { stick.a = document.createElement('canvas'); stick.b = document.createElement('canvas'); }
  const A = stick.a, B2 = stick.b; A.width = cw; A.height = chh; B2.width = cw; B2.height = chh;
  const g = A.getContext('2d'); g.setTransform(m.a, m.b, m.c, m.d, m.e - x0, m.f - y0); draw(g);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.07; g.fillStyle = g.createPattern(paperTex(), 'repeat'); g.fillRect(0, 0, cw, chh); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  const g2 = B2.getContext('2d'); g2.drawImage(A, 0, 0); g2.globalCompositeOperation = 'source-in'; g2.fillStyle = '#fffdf6'; g2.fillRect(0, 0, cw, chh);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 0.28; ctx.filter = 'brightness(0)'; ctx.drawImage(B2, x0 + edge * 0.5, y0 + edge * 0.9); ctx.filter = 'none'; ctx.globalAlpha = 1;
  for (let i = 0; i < 12; i++) { const an = i / 12 * Math.PI * 2; ctx.drawImage(B2, x0 + Math.cos(an) * edge, y0 + Math.sin(an) * edge); }
  ctx.drawImage(A, x0, y0); ctx.restore();
}
// When is each word said? Spread the words over the voiced parts of the line (from its loudness envelope),
// in proportion to their length, so captions pop on in step with the voice.
function wordTimes(caption, env, dur) {
  const words = []; let y = false; for (const part of String(caption).split(/(<\/?y>)/)) { if (part === '<y>') { y = true; continue; } if (part === '</y>') { y = false; continue; } for (const w of part.split(/\s+/)) { if (!w) continue; if (/^[^\w]+$/.test(w) && words.length) words.at(-1).w += w; else words.push({ w, y }); } } // lone punctuation sticks to the word before it
  if (!words.length) return [];
  const fps = 30; const on = env.map(e => e > 0.1); const spans = []; let st = -1;
  for (let i = 0; i <= on.length; i++) { if (on[i] && st < 0) st = i; if (!on[i] && st >= 0) { spans.push([st / fps, i / fps]); st = -1; } }
  const merged = []; for (const sp of spans) { if (merged.length && sp[0] - merged.at(-1)[1] < 0.14) merged.at(-1)[1] = sp[1]; else merged.push([...sp]); }
  if (!merged.length) merged.push([0, dur]);
  const voiced = merged.reduce((q, s2) => q + s2[1] - s2[0], 0); const wt = words.map(o => o.w.replace(/[^\w']/g, '').length + 2); const tot = wt.reduce((q, v) => q + v, 0);
  const at = u => { let left = u * voiced; for (const s2 of merged) { const d = s2[1] - s2[0]; if (left <= d) return s2[0] + left; left -= d; } return merged.at(-1)[1]; };
  let acc = 0; return words.map((o, i) => { const t0 = at(acc / tot); acc += wt[i]; return { ...o, t0, t1: at(acc / tot) }; });
}
