// Director: screenplay JSON -> deterministic animation. Handles blocking (pathfinding around furniture and people),
// postures (stand/sit/lie), gestures, props in hands, look-at, lip-sync, and collision-aware cameras.
// Usage: const film = await compile(screenplay, {lines:[{dur, env}]} ); film.renderAt(t)
import { THREE, D, V, cl, seg, lerp, eio, eout, eback, angDiff, lerpAng, hash, box, mat, sphere, cyl, textTex } from './core.js';
import { SETS } from './sets.js';
import { makeActor, POSES, GESTURES, REST, walkPose, applyPose, mixPose, overlay, clonePose, attachToHand, headPos, handPos, setFace, ACTORS } from './actors.js';
import { PROPS } from './props.js';
import { buildVisual } from './explainer.js';
import { handoffs } from './check.js';
import { spawnExtras, keepOut, updateExtras } from './npcs.js';

const CELL = 0.5, BODY_R = 1.35;           // nav grid cell size; body radius used to inflate obstacles
const SPACE = 4.0, PASS = 3.8;                         // minimum distance between two standing characters (arms never overlap)
const SPEED = { walk: 3.4, run: 7.5, tiptoe: 2.3, sneak: 2.6 };
const GAP_OFFSET = 320;                    // scenes are built far apart along x

export async function compile(sp, voice, scene, cam, ui) {
  const film = { scenes: [], beats: [], actors: {}, props: {}, total: 0, sp, problems: [] };
  // ---- cast
  for (const [name, c] of Object.entries(sp.cast || {})) { const a = makeActor(scene, name, c.preset || 'kid', c.outfit || {}); a.g.visible = false; film.actors[name] = a; }
  // ---- lighting rig (shared)
  const L = film.lights = { hemi: new THREE.HemisphereLight('#ffffff', '#8d7a66', 1.1), key: new THREE.DirectionalLight('#fff1dc', 2.2), fill: new THREE.DirectionalLight('#c8d8ff', 0.6), rim: new THREE.DirectionalLight('#ffffff', 0.9), lamp: new THREE.PointLight('#ffd9a0', 0, 30, 1.6) };
  L.key.castShadow = true; L.key.shadow.mapSize.set(2048, 2048); L.key.shadow.bias = -0.0004; L.key.shadow.radius = 4; L.key.shadow.normalBias = 0.02; Object.assign(L.key.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, far: 80 });
  Object.values(L).forEach(l => scene.add(l)); scene.add(L.key.target); scene.add(L.fill.target); scene.add(L.rim.target);
  // ---- scenes
  let lineIdx = 0, t = 0;
  for (let si = 0; si < sp.scenes.length; si++) {
    const S = sp.scenes[si]; const off = si * GAP_OFFSET;
    let set; if (S.set === 'stage' || S.set === 'space') { set = { group: new THREE.Group(), spots: {}, doors: {}, bounds: { x0: -14, x1: 14, z0: -9, z1: 14 }, stage: true }; scene.add(set.group); }
    else set = (SETS[S.set] || SETS.livingRoom)(scene, S.setOptions || {});
    set.group.position.x = off; set.group.visible = false; set.group.updateMatrixWorld(true);
    const sc = { i: si, def: S, set, off, start: t, time: S.time || 'day', actors: new Set(), visuals: [] };
    if (S.extras !== false) { set.keepOut = keepOut(set); sc.extras = spawnExtras(scene, set, off, si, { modest: S.set === 'mosque' || S.set === 'courtyard' }); } else sc.extras = [];
    sc.nav = buildNav(set, off);
    film.scenes.push(sc);
    // initial placement
    const state = {}; // per-actor sim state for this scene
    for (const [who, where] of Object.entries(S.start || {})) {
      const a = film.actors[who]; if (!a) continue; sc.actors.add(who);
      const st = { pos: null, facing: 0, posture: 'stand', seat: null, holding: film.actorHolding?.[who] || null, emotion: 'neutral', visible: where !== 'offstage' };
      placeAt(st, where, sc, state, film); state[who] = st;
    }
    // props in this scene
    for (const [pname, where] of Object.entries(S.props || {})) { const p = film.props[pname] || (film.props[pname] = { name: pname, obj: PROPS.make(scene, pname), track: [] }); p.track.push({ t, scene: si, where: resolvePropPlace(where, sc, state) }); }
    // keep standing characters apart (more room if someone is holding a prop, so it can't swing into a neighbour)
    for (const [pname, where] of Object.entries(S.props || {})) if (where && where.holder && state[where.holder]) state[where.holder].holding = pname;
    { const ws = Object.keys(state).filter(w => state[w].visible && state[w].pos && state[w].posture === 'stand');
      for (let it = 0; it < 6; it++) for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) {
        const A1 = state[ws[i]], B1 = state[ws[j]]; const need = SPACE + 0.4 + ((A1.holding || B1.holding) ? 1.0 : 0); const dv = B1.pos.clone().sub(A1.pos); dv.y = 0; const dd = dv.length();
        if (dd >= need) continue; if (dd < 1e-3) dv.set(1, 0, 0); else dv.multiplyScalar(1 / dd);
        const mover = B1.seat ? A1 : B1, anchor = mover === B1 ? A1 : B1, dir = mover === B1 ? dv : dv.clone().negate();
        let np = nearestFree(sc.nav, anchor.pos.clone().addScaledVector(dir, need));
        if (np.distanceTo(anchor.pos) < need - 0.3) for (let k = 1; k < 24; k++) { const ang = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 15 * D; const d2 = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ang); const c = nearestFree(sc.nav, anchor.pos.clone().addScaledVector(d2, need)); if (c.distanceTo(anchor.pos) >= need - 0.3) { np = c; break; } }
        mover.pos.copy(np); } }
    // keyframe tracks
    for (const who of Object.keys(state)) pushKey(film, who, t, { ...state[who], scene: si });
    // ---- beats
    for (let bi = 0; bi < (S.beats || []).length; bi++) {
      const B = S.beats[bi]; const beat = { scene: si, def: B, start: t };
      let lineDur = 0;
      if (B.line) { const v = voice.lines[lineIdx] || { dur: 1.5, env: [] }; beat.line = { ...B.line, idx: lineIdx, start: t + (B.line.delay || 0), dur: v.dur, env: v.env }; lineIdx++; lineDur = (B.line.delay || 0) + v.dur + (B.gap ?? 0.62);
        if (B.line.who && state[B.line.who] && B.line.emotion) state[B.line.who].emotion = B.line.emotion; }
      // actions
      let actEnd = t;
      const lastBeat = bi === S.beats.length - 1;
      for (const A of (B.do || [])) { let end = simulateAction(A, t + (A.delay || 0), state, sc, film); if (A.action === 'exit' && lastBeat) end = Math.min(end, t + (A.delay || 0) + 2.6); /* cut away while they leave */ actEnd = Math.max(actEnd, end); }
      const dur = Math.max(lineDur, actEnd - t + 0.25, B.dur || 0, 0.6);
      beat.end = t + dur; beat.shot = B.shot || 'auto';
      if (B.visual) { beat.visual = buildVisual(scene, B.visual, null); beat.visual.group.position.set(off + 160, 0, 0); sc.visuals.push(beat.visual); }
      film.beats.push(beat);
      // emotions for listeners revert subtly
      for (const who of Object.keys(state)) pushKey(film, who, beat.end, { ...state[who], scene: si });
      t = beat.end;
    }
    sc.end = t;
    film.actorHolding = Object.fromEntries(Object.entries(state).map(([k, v]) => [k, v.holding]));
  }
  film.total = t + (sp.tail ?? 1.6);
  film.scenes[film.scenes.length - 1].end = film.total;
  film.renderAt = (time) => renderAt(film, time, scene, cam, ui);
  return film;
}

/* ================= navigation ================= */
function buildNav(set, off) {
  const b = set.bounds, nx = Math.ceil((b.x1 - b.x0) / CELL), nz = Math.ceil((b.z1 - b.z0) / CELL);
  const blocked = new Uint8Array(nx * nz); const boxes = [];
  set.group.updateMatrixWorld(true);
  set.group.traverse(m => { if (!m.isMesh || m.userData.deco) return; const bb = new THREE.Box3().setFromObject(m); if (bb.min.y > 3.2 || bb.max.y < 0.15) return; boxes.push(bb); });
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const x = off + b.x0 + (i + 0.5) * CELL, z = b.z0 + (k + 0.5) * CELL;
    if (x - off < b.x0 + BODY_R || x - off > b.x1 - BODY_R || z < b.z0 + BODY_R || z > b.z1 - BODY_R) { blocked[i * nz + k] = 1; continue; }
    for (const bb of boxes) if (x > bb.min.x - BODY_R && x < bb.max.x + BODY_R && z > bb.min.z - BODY_R && z < bb.max.z + BODY_R) { blocked[i * nz + k] = 1; break; }
    for (const ko of (set.keepOut || [])) if (x - off > ko.x0 - BODY_R && x - off < ko.x1 + BODY_R && z > ko.z0 - BODY_R && z < ko.z1 + BODY_R) { blocked[i * nz + k] = 1; break; }
  }
  return { b, nx, nz, blocked, off, boxes,
    cellOf(p) { return [Math.floor((p.x - off - b.x0) / CELL), Math.floor((p.z - b.z0) / CELL)]; },
    center(i, k) { return V(off + b.x0 + (i + 0.5) * CELL, 0, b.z0 + (k + 0.5) * CELL); },
    free(i, k, extra) { if (i < 0 || k < 0 || i >= nx || k >= nz) return false; if (blocked[i * nz + k]) return false; if (extra && extra(i, k)) return false; return true; } };
}
function nearestFree(nav, p, extra) { const [ci, ck] = nav.cellOf(p); if (nav.free(ci, ck, extra)) return nav.center(ci, ck).setY(0);
  for (let r = 1; r < 40; r++) { let best = null, bd = 1e9; for (let i = ci - r; i <= ci + r; i++) for (let k = ck - r; k <= ck + r; k++) { if (Math.max(Math.abs(i - ci), Math.abs(k - ck)) !== r) continue; if (nav.free(i, k, extra)) { const c = nav.center(i, k); const d = c.distanceTo(p); if (d < bd) { bd = d; best = c; } } } if (best) return best; } return p.clone(); }
function astar(nav, from, to, extra) {
  const [si, sk] = nav.cellOf(from), [ti, tk] = nav.cellOf(to); const N = nav.nx * nav.nz; const g = new Float32Array(N).fill(1e9), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const idx = (i, k) => i * nav.nz + k; const open = [[0, si, sk]]; g[idx(si, sk)] = 0; const h = (i, k) => Math.hypot(i - ti, k - tk);
  const ok = (i, k) => (i === si && k === sk) || (i === ti && k === tk) || nav.free(i, k, extra);
  while (open.length) { open.sort((a, b) => a[0] - b[0]); const [, i, k] = open.shift(); const id = idx(i, k); if (closed[id]) continue; closed[id] = 1; if (i === ti && k === tk) break;
    for (let di = -1; di <= 1; di++) for (let dk = -1; dk <= 1; dk++) { if (!di && !dk) continue; const ni = i + di, nk = k + dk; if (ni < 0 || nk < 0 || ni >= nav.nx || nk >= nav.nz || !ok(ni, nk)) continue;
      if (di && dk && (!ok(i + di, k) || !ok(i, k + dk))) continue; const ng = g[id] + (di && dk ? 1.414 : 1); const nid = idx(ni, nk); if (ng < g[nid]) { g[nid] = ng; came[nid] = id; open.push([ng + h(ni, nk), ni, nk]); } } }
  if (came[idx(ti, tk)] < 0 && !(si === ti && sk === tk)) return null; // no path
  const cells = []; let c = idx(ti, tk); while (c >= 0) { cells.push(c); if (c === idx(si, sk)) break; c = came[c]; } cells.reverse();
  const pts = cells.map(id => nav.center(Math.floor(id / nav.nz), id % nav.nz)); if (pts.length < 2) return [from.clone(), to.clone()]; pts[0] = from.clone(); pts[pts.length - 1] = to.clone();
  // string-pull: drop points while the straight segment stays on free cells
  const out = [pts[0]]; let a = 0; while (a < pts.length - 1) { let b = pts.length - 1; while (b > a + 1 && !lineFree(nav, pts[a], pts[b], extra)) b--; out.push(pts[b]); a = b; }
  return out;
}
function lineFree(nav, a, b, extra) { const n = Math.ceil(a.distanceTo(b) / (CELL * 0.5)); for (let s = 1; s < n; s++) { const p = a.clone().lerp(b, s / n); const [i, k] = nav.cellOf(p); if (!nav.free(i, k, extra)) return false; } return true; }

/* ================= simulation ================= */
function pushKey(film, who, t, st) { const ks = (film.actors[who].keys ||= []); const k = { t, ...JSON.parse(JSON.stringify({ ...st, pos: st.pos ? [st.pos.x, st.pos.y, st.pos.z] : null })) }; let i = ks.length; while (i > 0 && ks[i - 1].t > t) i--; ks.splice(i, 0, k); }
function spotOf(sc, name) { return sc.set.spots[name]; }
function placeAt(st, where, sc, state, film) {
  const nav = sc.nav; const occ = occupiedBy(state, null, SPACE);
  if (where === 'offstage') { st.visible = false; st.pos = nearestFree(nav, V(sc.off, 0, 10)); return; }
  const sp = typeof where === 'string' ? spotOf(sc, where) : null;
  if (sp && (sp.type === 'sit' || sp.type === 'lie')) { st.pos = V(sp.pos.x + sc.off, sp.type === 'lie' ? sp.pos.y : 0, sp.pos.z); st.facing = sp.facing; st.posture = sp.type; st.seat = sp; return; }
  const target = sp ? V(sp.pos.x + sc.off, 0, sp.pos.z) : (where && where.x !== undefined ? V(where.x + sc.off, 0, where.z) : V(sc.off, 0, 2));
  st.pos = nearestFree(nav, target, occ); st.facing = sp ? sp.facing : 0; st.posture = 'stand';
}
// cells too close to other (non-moving) actors
function occupiedBy(state, except, dist) { return null; }
// nudge a standing target so it keeps SPACE (+1 if someone involved holds a prop) from every other visible character
function clearOfOthers(nav, state, who, pos, holding) {
  const others = Object.entries(state).filter(([w, s]) => w !== who && s.visible && s.pos);
  const ok = p => others.every(([, s]) => p.distanceTo(s.pos) >= SPACE + 0.4 + ((holding || s.holding) ? 1.0 : 0) - 1e-3);
  if (ok(pos)) return pos;
  let best = null, bd = 1e9;
  for (let r = 0.5; r <= 8; r += 0.5) { for (let k = 0; k < 24; k++) { const a = k * 15 * D; const c = nearestFree(nav, V(pos.x + Math.sin(a) * r, 0, pos.z + Math.cos(a) * r)); if (ok(c)) { const d = c.distanceTo(pos); if (d < bd) { bd = d; best = c; } } } if (best) return best; }
  return pos; }
function makeExtra(nav, state, except, dist = SPACE) { const others = Object.entries(state).filter(([w, s]) => w !== except && s.visible && s.pos).map(([, s]) => s.pos);
  const dd = dist + CELL * 0.6; return (i, k) => { const c = nav.center(i, k); return others.some(p => Math.hypot(c.x - p.x, c.z - p.z) < dd); }; }
function resolveTarget(A, sc, state, who) {
  const nav = sc.nav, extra = makeExtra(nav, state, who);
  const to = A.to;
  if (typeof to === 'string' && spotOf(sc, to)) { const sp = spotOf(sc, to); const p = V(sp.pos.x + sc.off, 0, sp.pos.z); return { pos: nearestFree(nav, p, extra), facing: sp.facing, spot: sp }; }
  if (to && (to.near || (typeof to === 'string' && state[to]))) { // stand facing another actor at a safe talking distance, preferring the camera side
    const other = state[to.near || to]; const me = state[who].pos; const d = Math.max(SPACE + 0.2, to.dist || 0); let best = null, bs = 1e9;
    for (let ang = 0; ang < 360; ang += 15) { const c = other.pos.clone().add(V(Math.sin(ang * D) * d, 0, Math.cos(ang * D) * d)); const [i, k] = nav.cellOf(c); if (!nav.free(i, k, extra)) continue;
      const pth = astar(nav, me, c, makeExtra(nav, state, who, PASS)); if (!pth) continue; let pl = 0; for (let q = 1; q < pth.length; q++) pl += pth[q].distanceTo(pth[q - 1]); const score = pl * 0.6 + Math.max(0, other.pos.z - c.z + 0.5) * 3 + Math.abs(ang > 180 ? 360 - ang : ang) * 0.01; if (score < bs) { bs = score; best = c; } }
    const p = best || nearestFree(nav, other.pos.clone().add(V(0, 0, d)), extra); return { pos: p, facing: Math.atan2(other.pos.x - p.x, other.pos.z - p.z) };
  }
  if (to && to.x !== undefined) { const p = nearestFree(nav, V(to.x + sc.off, 0, to.z), to.exact ? null : extra); return { pos: p, facing: to.facing !== undefined ? to.facing * D : 0, exact: !!to.exact }; }
  if (to === 'offstage_left') return { pos: V(sc.off - 22, 0, 6), facing: -90 * D, off: true }; if (to === 'offstage_right') return { pos: V(sc.off + 26, 0, 6), facing: 90 * D, off: true };
  return { pos: state[who].pos.clone(), facing: state[who].facing };
}
function resolvePropPlace(where, sc, state) { if (typeof where === 'string' && state[where]) return { holder: where }; const sp = typeof where === 'string' ? spotOf(sc, where) : null;
  if (sp && sp.type === 'surface') return { pos: [sp.pos.x + sc.off, sp.pos.y, sp.pos.z] }; if (where && where.x !== undefined) return { pos: [where.x + sc.off, where.y || 0, where.z] }; return { hidden: true }; }

// returns end time of the action
function simulateAction(A, t, state, sc, film) {
  const who = A.who; const st = state[who]; const a = film.actors[who];
  const key = (tt, extra = {}) => pushKey(film, who, tt, { ...st, ...extra, scene: sc.i });
  const act = A.action;
  if (!st && act !== 'effect' && act !== 'open' && act !== 'close') return t;
  const ensureStanding = (tt) => { if (st.posture === 'stand') return tt; key(tt); const seat = st.seat; const front = seat ? V(seat.pos.x + sc.off + Math.sin(seat.facing) * 1.6, 0, seat.pos.z + Math.cos(seat.facing) * 1.6) : st.pos.clone();
    st.posture = 'stand'; st.pos = nearestFree(sc.nav, front, makeExtra(sc.nav, state, who)); st.seat = null; key(tt + 0.6, { transition: 'standup' }); return tt + 0.6; };
  // a standing bystander blocks the only way through: they take a step aside first, then we pass
  const yieldWay = (tt, target) => {
    for (const [ow, os] of Object.entries(state)) { if (ow === who || !os.visible || !os.pos || os.posture !== 'stand' || os.yielding) continue;
      const orig = os.pos.clone();
      for (const r of [2, 3, 4, 5, 6]) for (let k = 0; k < 16; k++) { const ang = k * 22.5 * D; const c = nearestFree(sc.nav, V(orig.x + Math.sin(ang) * r, 0, orig.z + Math.cos(ang) * r));
        if (c.distanceTo(target.pos) < SPACE || c.distanceTo(st.pos) < SPACE) continue;
        if (Object.entries(state).some(([w2, s2]) => w2 !== ow && w2 !== who && s2.visible && s2.pos && c.distanceTo(s2.pos) < SPACE)) continue;
        os.pos.copy(c); const pth = astar(sc.nav, st.pos, target.pos, makeExtra(sc.nav, state, who, PASS)); os.pos.copy(orig);
        if (pth) { os.yielding = true; const face = os.facing; simulateAction({ who: ow, action: 'walk', to: { x: c.x - sc.off, z: c.z, exact: true, facing: face / D } }, tt, state, sc, film); os.yielding = false; pushKey(film, ow, tt + 0.01 + c.distanceTo(orig) / SPEED.walk + 0.3, { ...os, scene: sc.i });
          return astar(sc.nav, st.pos, target.pos, makeExtra(sc.nav, state, who, PASS)); } } }
    return null; };
  const moveTo = (tt, target, style) => { if (!target.seat && !target.exact && target.type !== 'sit') target = { ...target, pos: clearOfOthers(sc.nav, state, who, target.pos, st.holding) }; let path = null; for (const dd of [SPACE + (st.holding ? 0.6 : 0), SPACE, PASS]) { path = astar(sc.nav, st.pos, target.pos, makeExtra(sc.nav, state, who, dd)); if (path) break; }
    if (!path) path = yieldWay(tt, target);
    if (!path) for (const dd of [3.2, 2.6]) { path = astar(sc.nav, st.pos, target.pos, makeExtra(sc.nav, state, who, dd)); if (path) break; }
    if (!path) path = astar(sc.nav, st.pos, target.pos, null) || [st.pos.clone(), target.pos.clone()]; let len = 0; for (let i = 1; i < path.length; i++) len += path[i].distanceTo(path[i - 1]);
    const dur = Math.max(0.3, len / SPEED[style]); (a.moves ||= []).push({ scene: sc.i, t0: tt, t1: tt + dur, path: path.map(p => [p.x, p.z]), style, endFacing: target.facing }); st.pos = target.pos.clone(); st.facing = target.facing; key(tt + dur); return tt + dur; };
  switch (act) {
    case 'walk': case 'run': case 'tiptoe': case 'sneak': { let tt = ensureStanding(t); const tg = resolveTarget(A, sc, state, who); return moveTo(tt, tg, act); }
    case 'enter': { const sp = spotOf(sc, A.from || 'door'); st.pos = sp ? nearestFree(sc.nav, V(sp.pos.x + sc.off, 0, sp.pos.z)) : V(sc.off + 18, 0, 6); st.visible = false; key(t - 0.02); st.visible = true; key(t); if (sc.set.doors.door && (A.from || 'door') === 'door') (sc.doorAnims ||= []).push({ door: 'door', t0: t - 0.5, t1: t + 1.4 });
      const tg = resolveTarget({ to: A.to || 'center' }, sc, state, who); return moveTo(t, tg, A.style || 'walk'); }
    case 'exit': { let tt = ensureStanding(t); const viaDoor = (A.via || 'door') === 'door' && spotOf(sc, 'door'); const tg = viaDoor ? { pos: V(spotOf(sc, 'door').pos.x + sc.off, 0, spotOf(sc, 'door').pos.z + 0.5), facing: Math.PI, exact: true } : resolveTarget({ to: A.via === 'left' ? 'offstage_left' : 'offstage_right' }, sc, state, who);
      const end = moveTo(tt, tg, A.style || 'walk'); if (viaDoor && sc.set.doors.door) (sc.doorAnims ||= []).push({ door: 'door', t0: end - 1.2, t1: end + 0.8 }); st.visible = false; key(end + 0.01); return end; }
    case 'sit': case 'lie': { const sp = spotOf(sc, A.at); if (!sp) return t; let tt = ensureStanding(t);
      const front = V(sp.pos.x + sc.off + Math.sin(sp.facing) * 1.6, 0, sp.pos.z + Math.cos(sp.facing) * 1.6); if (act === 'lie') front.set(sp.pos.x + sc.off - 3.2, 0, sp.pos.z - 1);
      tt = moveTo(tt, { pos: nearestFree(sc.nav, front, makeExtra(sc.nav, state, who)), facing: sp.facing + (act === 'lie' ? 0 : Math.PI) }, 'walk');
      st.posture = act; st.seat = sp; st.pos = V(sp.pos.x + sc.off, act === 'lie' ? sp.pos.y : 0, sp.pos.z); st.facing = sp.facing; key(tt + 0.7, { transition: act }); return tt + 0.7; }
    case 'stand': return ensureStanding(t);
    case 'face': { const tg = A.target === 'camera' ? null : (state[A.target]?.pos || (spotOf(sc, A.target) && V(spotOf(sc, A.target).pos.x + sc.off, 0, spotOf(sc, A.target).pos.z)));
      key(t); st.facing = tg ? Math.atan2(tg.x - st.pos.x, tg.z - st.pos.z) : 0; key(t + 0.45); return t + 0.45; }
    case 'gesture': { const dur = A.dur || 1.6; (a.gestures ||= []).push({ t0: t, t1: t + dur, name: A.name, target: A.target }); if (A.target && state[A.target] && st.posture === 'stand') { key(t); st.facing = Math.atan2(state[A.target].pos.x - st.pos.x, state[A.target].pos.z - st.pos.z); key(t + 0.35); } return t + dur; }
    case 'emote': st.emotion = A.emotion || 'neutral'; key(t); return t;
    case 'pick_up': case 'take': { const p = film.props[A.prop]; if (!p) return t; (a.gestures ||= []).push({ t0: t, t1: t + 0.7, name: 'reach' }); st.holding = A.prop; p.track.push({ t: t + 0.4, scene: sc.i, where: { holder: who } }); key(t + 0.4); return t + 0.8; }
    case 'put_down': { const p = film.props[A.prop]; if (!p) return t; (a.gestures ||= []).push({ t0: t, t1: t + 0.7, name: 'reach' }); st.holding = null; p.track.push({ t: t + 0.4, scene: sc.i, where: resolvePropPlace(A.at, sc, state) }); key(t + 0.4); return t + 0.8; }
    case 'give': { const p = film.props[A.prop], to = state[A.to]; if (!p || !to) return t; let tt = t; const d = st.pos.distanceTo(to.pos); if (d > 5.2 || d < 4.4) tt = moveTo(t, resolveTarget({ to: { near: A.to, dist: 4.8 } }, sc, state, who), 'walk');
      key(tt); st.facing = Math.atan2(to.pos.x - st.pos.x, to.pos.z - st.pos.z); (a.gestures ||= []).push({ t0: tt, t1: tt + 1.0, name: 'give' }); (film.actors[A.to].gestures ||= []).push({ t0: tt + 0.3, t1: tt + 1.0, name: 'take' });
      st.holding = null; to.holding = A.prop; p.track.push({ t: tt + 0.65, scene: sc.i, where: { holder: A.to }, handoff: who, handoffUntil: tt + 1.1 }); key(tt + 0.65); pushKey(film, A.to, tt + 0.65, { ...to, scene: sc.i }); return tt + 1.1; }
    case 'eat': { (a.gestures ||= []).push({ t0: t, t1: t + (A.dur || 1.8), name: 'eat' }); return t + (A.dur || 1.8); }
    case 'jump': { (a.gestures ||= []).push({ t0: t, t1: t + 0.7, name: 'jump' }); return t + 0.7; }
    case 'fall': { (a.gestures ||= []).push({ t0: t, t1: t + (A.dur || 2.0), name: 'fall' }); return t + (A.dur || 2.0); }
    case 'open': case 'close': { (sc.doorAnims ||= []).push({ door: A.what || 'door', t0: t, t1: t + 0.45, open: act === 'open' }); return t + 0.45; }
    case 'effect': { (sc.effects ||= []).push({ t, name: A.name, dur: A.dur || 0.5, text: A.text }); return t + (A.dur || 0); }
  }
  return t;
}

/* ================= evaluation ================= */
function stateAt(a, t) { const ks = a.keys || []; let k = ks[0]; for (const x of ks) { if (x.t <= t + 1e-6) k = x; else break; } return k; }
function prevKey(a, k) { const ks = a.keys; const i = ks.indexOf(k); return i > 0 ? ks[i - 1] : k; }
function posAt2(o, t, sc) { const m = moveAt(o, t); if (m && m.scene === sc.i) { const p = pathPoint(m, t); return [p.x, p.z]; } const k = stateAt(o, t); return k && k.pos ? [k.pos[0] ?? k.pos.x, k.pos[2] ?? k.pos.z] : null; }
function moveAt(a, t) { for (const m of (a.moves || [])) if (t >= m.t0 && t < m.t1) return m; return null; }
// Walking: a trapezoid speed profile (ease up to speed, cruise, ease to a stop), heading taken from a short
// look-ahead along the path so bodies turn smoothly through corners, and `amp` (0..1 = share of full speed)
// so the legs blend in and out of the stride instead of popping.
function pathLen(m) { if (m._L) return m._L; const pts = m.path; const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return (m._L = L); }
function ptAt(m, d) { const pts = m.path, L = pathLen(m); d = Math.max(0, Math.min(L[L.length - 1], d)); let i = 1; while (i < L.length - 1 && L[i] < d) i++;
  const u = L[i] - L[i - 1] > 1e-6 ? (d - L[i - 1]) / (L[i] - L[i - 1]) : 1; return [lerp(pts[i - 1][0], pts[i][0], u), lerp(pts[i - 1][1], pts[i][1], u), i]; }
function pathPoint(m, t) { const L = pathLen(m), len = L[L.length - 1], dur = Math.max(1e-3, m.t1 - m.t0);
  const u = Math.max(0, Math.min(1, (t - m.t0) / dur)), r = Math.min(0.32, 0.35 / dur), v = 1 / (1 - r);
  const f = u < r ? v * u * u / (2 * r) : u > 1 - r ? 1 - v * (1 - u) * (1 - u) / (2 * r) : v * (u - r / 2);
  const amp = u < r ? u / r : u > 1 - r ? (1 - u) / r : 1;
  const d = f * len; const [x, z, i] = ptAt(m, d); const pts = m.path;
  const look = Math.min(1.1, len * 0.5); const [ax, az] = ptAt(m, d - look * 0.5), [bx, bz] = ptAt(m, d + look);
  const dir = Math.hypot(bx - ax, bz - az) > 1e-3 ? Math.atan2(bx - ax, bz - az) : Math.atan2(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return { x, z, dir, dist: d, amp }; }
// a line the actor speaks that is starting/ongoing/just ended at t: weight 0..1 for talking body language
function talkWeight(film, a, t) { let w = 0; for (const b of film.beats) { const l = b.line; if (!l || l.who !== a.name || t < l.start || t > l.start + l.dur + 0.45) continue;
  w = Math.max(w, eio(seg(t, l.start, l.start + 0.3)) * (1 - eio(seg(t, l.start + l.dur, l.start + l.dur + 0.45)))); } return w; }
function lastLineAt(film, t) { let L = null; for (const b of film.beats) if (b.line && b.line.start <= t) L = b.line; return L; }
function lineAt(film, t) { for (const b of film.beats) if (b.line && t >= b.line.start && t < b.line.start + b.line.dur) return b.line; return null; }
// mouth envelope: interpolated between the 30 fps samples and lightly smoothed (1-2-1) so the lips don't flicker
function ampAt(line, t) { if (!line) return 0; const e = line.env, n = e.length; if (!n) return 0;
  const at = x => { const i = Math.floor(x), f = x - i, g = k => e[Math.max(0, Math.min(n - 1, k))] || 0; return g(i) * (1 - f) + g(i + 1) * f; };
  const x = (t - line.start) * 30; return (at(x - 1) + 2 * at(x) + at(x + 1)) / 4; }
function beatAt(film, t) { let b = film.beats[0]; for (const x of film.beats) if (t >= x.start) b = x; return b; }
function sceneAt(film, t) { let s = film.scenes[0]; for (const x of film.scenes) if (t >= x.start) s = x; return s; }

// gestures ease in and out (up to 0.3 s each way) instead of a linear ramp
const GEST_ENV = (t, g) => { const r = Math.min(0.3, (g.t1 - g.t0) * 0.3); return eio(seg(t, g.t0, g.t0 + r)) * (1 - eio(seg(t, g.t1 - r, g.t1))); };

function poseActor(film, a, t, sc) {
  const k = stateAt(a, t); if (!k || k.scene !== sc.i) { a.g.visible = false; return; }
  const kp = prevKey(a, k); let mv = moveAt(a, t); if (mv && mv.scene !== sc.i) mv = null;
  a.g.visible = !!(k.visible || mv || (kp && kp.scene === sc.i && kp.visible && t - k.t < 0.01));
  if (!a.g.visible) return;
  let pose = clonePose(POSES.stand), pos = V(...k.pos), facing = k.facing;
  // posture transitions (sit/lie/standup) blend over 0.6s before the key time
  const nextK = (a.keys || []).find(x => x.t > t);
  let walkAmp = 0;
  if (mv) { const p = pathPoint(mv, t); pos.set(p.x, 0, p.z); const turnIn = eio(seg(t, mv.t0, mv.t0 + 0.32)); const prevFacing = kp && kp.scene === k.scene ? kp.facing : facing; facing = lerpAng(prevFacing, p.dir, turnIn);
    // arriving: turn toward the final facing while slowing down (only if the turn is not a full about-face mid-stride)
    const endTurn = eio(seg(t, mv.t1 - 0.4, mv.t1)); if (mv.endFacing != null) facing = lerpAng(facing, mv.endFacing, endTurn);
    walkAmp = eio(Math.max(0, Math.min(1, p.amp)));
    pose = mixPose(POSES.stand, walkPose(p.dist / (mv.style === 'run' ? 0.95 : mv.style === 'tiptoe' ? 0.55 : 0.7) * 1.0, mv.style), walkAmp); }
  else {
    if (k.posture === 'sit') pose = clonePose(POSES.sit); if (k.posture === 'lie') pose = clonePose(POSES.lie);
    // smooth turn from previous facing (a walk that just ended already turned the body during its last steps)
    const justWalked = (a.moves || []).some(m => m.scene === sc.i && Math.abs(m.t1 - k.t) < 0.05);
    if (kp && kp.scene === k.scene && kp.posture === k.posture && !justWalked) facing = lerpAng(kp.facing, k.facing, eio(seg(t, k.t - 0.0, k.t + 0.35)));
    if (k.transition && t < k.t + 0.01 && nextK) {}
    // blend into sit / out of sit
    const nk = nextK; if (nk && nk.scene === k.scene && nk.transition && (nk.transition === 'sit' || nk.transition === 'lie' || nk.transition === 'standup') && t > nk.t - 0.7) {
      const x = eio(seg(t, nk.t - 0.7, nk.t)); const from = POSES[k.posture === 'stand' ? 'stand' : k.posture], to = POSES[nk.posture === 'stand' ? 'stand' : nk.posture];
      pose = mixPose(from, to, x); pos = V(...k.pos).lerp(V(...nk.pos), x); facing = lerpAng(k.facing, nk.facing, x); }
  }
  // idle life: breathing plus a slow weight shift (fades out while walking)
  const still = 1 - walkAmp;
  const br = Math.sin(t * 2.1 + a.seed); pose.aL.out += br * 1.5; pose.aR.out += br * 1.5; pose.head.pitch += br * 1.2;
  if (k.posture === 'stand') { pose.twist = (pose.twist || 0) + Math.sin(t * 0.55 + a.seed) * 2.2 * still; pose.lean += Math.sin(t * 0.43 + a.seed * 1.7) * 1.0 * still; pose.head.roll += Math.sin(t * 0.37 + a.seed) * 1.6 * still; }
  // speaking: gesture + head motion (the talking arms ease in when the line starts and settle after it ends)
  const line = lineAt(film, t); const speaking = line && line.who === a.name; const amp = speaking ? ampAt(line, t) : 0;
  const talkW = k.posture === 'lie' ? 0 : talkWeight(film, a, t) * still;
  if (talkW > 0) { const g1 = Math.sin(t * 3.1 + a.seed), g2 = Math.sin(t * 1.9 + a.seed * 2); pose = overlay(pose, { aR: { fwd: 30 + g1 * 12, out: 14, elb: 55 + g2 * 18 }, aL: { fwd: 12 - g1 * 5, out: 10, elb: 25 } }, 0.85 * talkW); }
  if (speaking && k.posture !== 'lie') { pose.head.pitch += Math.sin(t * 8.5 + a.seed) * 4 * amp; pose.head.roll += Math.sin(t * 4.7) * 3 * amp; }
  // look at speaker / listener: keeps looking at the last person who spoke, and eases over (0.4 s) when someone new talks
  const others = Object.values(film.actors).filter(o => o !== a && o.g.visible && stateAt(o, t)?.scene === sc.i);
  const targetFor = L => { if (!L) return null; if (L.who !== a.name) { const o = film.actors[L.who]; return others.includes(o) ? o : null; }
    if (L.to && others.includes(film.actors[L.to])) return film.actors[L.to]; return others.slice().sort((p, q) => p.g.position.distanceTo(a.g.position) - q.g.position.distanceTo(a.g.position))[0] || null; };
  const L1 = lastLineAt(film, t), L0 = L1 ? lastLineAt(film, L1.start - 1e-3) : null; const tCur = targetFor(L1), tPrev = targetFor(L0); const wLook = L1 ? eio(seg(t, L1.start, L1.start + 0.4)) : 1;
  const angTo = o => (o ? angDiff(facing, Math.atan2(o.g.position.x - pos.x, o.g.position.z - pos.z)) : 0);
  const lookAng = lerp(angTo(tPrev), angTo(tCur), wLook); const lookTarget = tCur || tPrev;
  if (k.posture !== 'lie') pose.head.yaw += cl(lookAng / D, -55, 55) * lerp(0.85, 0.4, walkAmp);
  // holding: the holding arm stays up (gestures below blend on top of it, so pick-ups and hand-offs flow)
  if (k.holding) pose = overlay(pose, GESTURES.hold, 1);
  // gestures
  for (const g of (a.gestures || [])) { if (t < g.t0 || t > g.t1) continue; const e = GEST_ENV(t, g);
    if (g.name === 'reach') pose = overlay(pose, { aR: { fwd: 70, out: 6, elb: 15 } }, e);
    else if (g.name === 'give') pose = overlay(pose, { aR: { fwd: 80, out: 0, elb: 10 } }, e);
    else if (g.name === 'take') pose = overlay(pose, { aR: { fwd: 55, out: 4, elb: 30 } }, e);
    else if (g.name === 'eat') { const b = Math.max(0, Math.sin((t - g.t0) * 4)); pose = overlay(pose, { aR: { fwd: lerp(40, 75, b), out: 10, elb: lerp(60, 115, b) } }, e); }
    else if (g.name === 'jump') { const x = (t - g.t0) / (g.t1 - g.t0); pose.bob += Math.sin(x * Math.PI) * 1.4; pose = overlay(pose, GESTURES.celebrate, e); }
    else if (g.name === 'fall') { pose = overlay(pose, { lean: -70, aL: { fwd: 150, out: 40, elb: 0 }, aR: { fwd: 150, out: 40, elb: 0 } }, eout(seg(t, g.t0, g.t0 + 0.4)) * (1 - seg(t, g.t1 - 0.4, g.t1))); }
    else if (g.name === 'wave') { pose = overlay(pose, GESTURES.wave, e); pose.aR.out += Math.sin(t * 12) * 14; }
    else if (g.name === 'shake_head') { pose.head.yaw += Math.sin((t - g.t0) * 14) * 18 * e; }
    else if (g.name === 'nod') { pose.head.pitch += Math.max(0, Math.sin((t - g.t0) * 10)) * 14 * e; }
    else if (g.name === 'clap') { pose = overlay(pose, GESTURES.clap, e); const c = Math.sin((t - g.t0) * 18); pose.aL.out = 8 + c * 8; pose.aR.out = 8 + c * 8; }
    else if (g.name === 'laugh') { pose.head.pitch -= 10 * e; pose.lean -= 4 * e; pose.bob += Math.abs(Math.sin(t * 14)) * 0.06 * e; }
    else if (GESTURES[g.name]) { let G2 = GESTURES[g.name]; if (k.holding && G2.aR && !G2.aL) { G2 = { ...G2, aL: G2.aR }; delete G2.aR; } pose = overlay(pose, G2, e); } }
  // lying: rotate whole body onto the bed (head toward -z); lying down / getting up rolls the body over 0.7 s
  a.g.rotation.set(0, facing, 0);
  const lieY = kk => kk.pos[1] + 0.5 * a.scale;
  if (!mv && nextK && nextK.scene === k.scene && nextK.transition === 'lie' && t > nextK.t - 0.7) { const x = seg(t, nextK.t - 0.7, nextK.t);
    a.g.rotation.set(-90 * D * eio(x), facing, 0, 'YXZ'); pos.y = lerp(0, lieY(nextK), eout(x)) + Math.sin(Math.PI * x) * 0.6; }
  else if (k.posture === 'lie' && !mv && nextK && nextK.transition === 'standup' && t > nextK.t - 0.7) { const x = seg(t, nextK.t - 0.7, nextK.t);
    a.g.rotation.set(-90 * D * (1 - eio(x)), facing, 0, 'YXZ'); pos.y = lerp(lieY(k), 0, eio(x)) + Math.sin(Math.PI * x) * 0.6; }
  else if (k.posture === 'lie' && !mv) { a.g.rotation.set(-90 * D, facing, 0, 'YXZ'); pos.y = lieY(k); }
  else if (k.posture === 'sit' || (nextK && nextK.transition === 'sit' && t > nextK.t - 0.7)) { const seatTop = (k.seat || nextK?.seat)?.seatTop ?? 1.5; const sitY = seatTop + 0.5 * a.scale - 2 * a.scale; const x = k.posture === 'sit' ? 1 : eio(seg(t, nextK.t - 0.7, nextK.t)); pos.y = lerp(0, sitY, x); }
  else if (k.transition === 'standup' && t < k.t) {}
  // tuck arms in when someone is close (people passing each other in tight rooms)
  if (k.posture === 'stand' || mv) { let near = 1e9; for (const o of others) { const op = posAt2(o, t, sc); if (op) near = Math.min(near, Math.hypot(op[0] - pos.x, op[1] - pos.z)); }
    const f = cl((4.5 - near) / 0.9, 0, 1); if (f > 0) { pose = clonePose(pose); for (const s of ['aL', 'aR']) if (pose[s]) { pose[s].out = lerp(pose[s].out || 0, 2, f); pose[s].fwd = lerp(pose[s].fwd || 0, Math.min(pose[s].fwd || 0, 12), f); pose[s].elb = lerp(pose[s].elb || 0, Math.max(pose[s].elb || 0, 25), f); } } }
  a.g.position.copy(pos); if (a.skirt) a.skirt.visible = !(k.posture === 'sit' || k.posture === 'lie' || (nextK && (nextK.transition === 'sit' || nextK.transition === 'lie') && t > nextK.t - 0.7));
  a.posture = mv ? 'stand' : k.posture;
  // seated people keep their hands low (desks/tables are usually right in front of them)
  if (k.posture === 'sit' && !mv) { pose = clonePose(pose); for (const sd of ['aL', 'aR']) if (pose[sd]) { pose[sd].fwd = Math.min(pose[sd].fwd || 0, 30); pose[sd].elb = Math.min(pose[sd].elb || 0, 70); } }
  applyPose(a, pose);
  // face: expression + lip shapes + blink + eye look
  const emo = speaking ? (line.emotion || k.emotion || 'neutral') : (k.emotion || 'neutral');
  const mouth = speaking ? (amp > 0.7 ? 3 : amp > 0.45 ? 2 : amp > 0.18 ? 1 : 0) : 0;
  const blink = ((t + a.seed * 2.3) % 3.6) < 0.12;
  let look = [Math.sin(t * 0.7 + a.seed) * 0.3, 0]; if (lookTarget) look[0] = cl(lookAng / (40 * D), -1, 1) * -1;
  setFace(a, emo, mouth, blink, look);
}

function placeProps(film, t, sc) {
  handoffs.list = [];
  for (const p of Object.values(film.props)) { let tr = null; for (const x of p.track) if (x.t <= t + 1e-6) tr = x; if (!tr || tr.scene !== sc.i || tr.where.hidden) { p.obj.visible = false; continue; }
    p.obj.visible = true; if (tr.where.holder) { const h = film.actors[tr.where.holder]; if (!h.g.visible) { p.obj.visible = false; continue; } attachToHand(p.obj, h, 'R', V(0, 0, 0.1), p.obj.userData.holdRot || [0, 0, 0]); const ho = tr.handoff && t < tr.handoffUntil ? tr.handoff : null; if (ho) handoffs.list.push([ho, tr.where.holder]); p.obj.traverse(m => { if (m.isMesh) m.userData.handoffBy = ho; }); }
    else { p.obj.position.set(...tr.where.pos); p.obj.rotation.set(0, 0, 0); p.obj.traverse(m => { if (m.isMesh) m.userData.heldBy = null; }); if (tr.where.pos[1] > 0.01) { p.obj.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(p.obj); p.obj.position.y += tr.where.pos[1] + 0.03 - bb.min.y; } } }
}

/* ================= cameras ================= */
const ray = new THREE.Raycaster();
function solidsOf(sc, film, exclude = []) { const arr = []; sc.set.group.traverse(m => { if (m.isMesh && !m.userData.deco) arr.push(m); }); for (const a of [...Object.values(film.actors), ...(sc.extras || []).map(n => n.a)]) if (a.g.visible && !exclude.includes(a)) a.g.traverse(m => { if (m.isMesh && m.userData.part) arr.push(m); }); return arr; }
// the lens never sits in anyone's hands/head: back the camera off along the view line until every body part is clear
const _sph = new THREE.Sphere(), _bb = new THREE.Box3();
function personalSpace(pos, look, film) {
  const parts = []; for (const a of [...Object.values(film.actors), ...film.scenes.flatMap(s => (s.extras || []).map(n => n.a))]) if (a.g.visible) a.g.traverse(m => { if (m.isMesh && m.userData.part) { _bb.setFromObject(m); _bb.getBoundingSphere(_sph); parts.push(_sph.clone()); } });
  const dir = pos.clone().sub(look).normalize();
  for (let i = 0; i < 10; i++) { if (parts.every(sp => pos.distanceTo(sp.center) > sp.radius + 0.7)) break; pos.addScaledVector(dir, 0.5); }
  return pos; }
function safeCamera(pos, look, sc, film, subjects, { noSwing = false } = {}) {
  const b = sc.set.bounds, off = sc.off; const cb = sc.set.cameraBox; if (cb) { pos.x = cl(pos.x, off + cb.x0, off + cb.x1); pos.z = cl(pos.z, cb.z0, cb.z1); pos.y = cl(pos.y, cb.y0, cb.y1); } else { pos.x = cl(pos.x, off + b.x0 + 0.6, off + b.x1 + 16); pos.z = cl(pos.z, b.z0 + 0.6, b.z1 + 34); pos.y = cl(pos.y, 0.8, 24); }
  const solids = solidsOf(sc, film, subjects); const base = pos.clone().sub(look); const dist = base.length();
  const blockedAt = (dir) => { ray.set(look, dir); ray.far = dist; const h = ray.intersectObjects(solids, false).filter(x => x.distance > 0.3); return h.length ? h[0].distance : null; };
  // nothing big may sit between the camera and the subject near the frame edges either (foreground clutter)
  const edgesClear = (p2) => { const fw = p2.clone().sub(look).setY(0).normalize(); const sd = V(fw.z, 0, -fw.x); for (const o of [sd.clone().multiplyScalar(1.6), sd.clone().multiplyScalar(-1.6), V(0, 1.6, 0)]) { const end = p2.clone().add(o); const dv = end.clone().sub(look); const L = dv.length(); ray.set(look, dv.normalize()); ray.far = L; if (ray.intersectObjects(solids, false).some(x => x.distance > 0.3 && x.distance > L * 0.45)) return false; } return true; };
  // try the requested angle, then swing around the subject (±20..±80 deg) before pulling the camera in
  let chosen = noSwing ? pos.clone() : null; if (!noSwing) for (const sw of [0, 20, -20, 40, -40, 60, -60, 80, -80]) { const dir = base.clone().applyAxisAngle(V(0, 1, 0), sw * D).normalize(); const p2 = look.clone().add(dir.clone().multiplyScalar(dist));
    if (p2.z < b.z0 + 0.6 || p2.x < off + b.x0 + 0.6) continue; if (blockedAt(dir) === null && edgesClear(p2)) { chosen = p2; break; } }
  if (chosen) pos.copy(chosen); else { const dir = base.clone().normalize(); const h = blockedAt(dir); if (h) pos.copy(look.clone().add(dir.multiplyScalar(Math.max(2.5, h - 0.5)))); }
  // never inside an object
  for (const m of solids) { const bb = new THREE.Box3().setFromObject(m).expandByScalar(0.25); if (bb.containsPoint(pos)) { pos.y = Math.max(pos.y, bb.max.y + 0.3); } }
  return pos;
}
function frameActors(list, sc, scale = 1) { const box3 = new THREE.Box3(); list.forEach(a => box3.expandByObject(a.g)); const c = box3.getCenter(V()); const s = box3.getSize(V());
  const halfH = Math.max(s.y * 0.62, s.x * 0.95 / 0.5625 * 0.5, 3.2) * scale; const dist = halfH / Math.tan(25 * D) + s.z * 0.5; return { center: c, dist }; }
// Frame a group of people in the tall 9:16 picture. Tries several viewing angles and keeps the one that needs the
// shortest camera distance while the camera stays inside the room: people spread out in depth fit easily, people
// side by side need width (a sideways shot of two people far apart used to leave both of them off-screen).
const TAN_V = Math.tan(25 * D), TAN_H = TAN_V * 9 / 16, _tc = new THREE.PerspectiveCamera(50, 9 / 16, 0.1, 800);
// pts: every floor position to keep in frame; people: one [x,z] per person (they must not hide behind each other)
function fitView(pts, sc, { margin = 1.8, minDist = 9, people = null, solids = null } = {}) {
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cz = pts.reduce((s, p) => s + p[1], 0) / pts.length, cb = sc.set.cameraBox, off = sc.off; let best = null;
  for (const deg of [0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75, 90, -90]) { const th = deg * D, dx = Math.sin(th), dz = Math.cos(th), ux = Math.cos(th), uz = -Math.sin(th);
    let l0 = 1e9, l1 = -1e9, d1 = -1e9; for (const [x, z] of pts) { const l = (x - cx) * ux + (z - cz) * uz, d = (x - cx) * dx + (z - cz) * dz; l0 = Math.min(l0, l); l1 = Math.max(l1, l); d1 = Math.max(d1, d); }
    const lc = (l0 + l1) / 2, mx = cx + ux * lc, mz = cz + uz * lc;
    const dist = Math.max(minDist, Math.max(0, d1) + Math.max(((l1 - l0) / 2 + margin) / TAN_H, 3.6 / TAN_V));
    const pos = V(mx + dx * dist, 3.4 + dist * 0.16, mz + dz * dist), look = V(mx, 2.7, mz);
    if (cb) { pos.x = cl(pos.x, off + cb.x0, off + cb.x1); pos.z = cl(pos.z, cb.z0, cb.z1); pos.y = cl(pos.y, cb.y0 + 1.5, cb.y1); } else pos.y = Math.min(24, pos.y);
    // check the real view: everyone's feet and head on screen, people not stacked behind each other
    _tc.position.copy(pos); _tc.lookAt(look); _tc.updateMatrixWorld(); let outside = 0;
    for (const [x, z] of pts) for (const y of [0.3, 4.6]) { const v = V(x, y, z).project(_tc); outside += Math.max(0, Math.abs(v.x) - 0.88) + Math.max(0, Math.abs(v.y) - 0.9) + (v.z > 1 ? 3 : 0); }
    let stacked = 0; if (people && people.length > 1) { const xs = people.map(([x, z]) => V(x, 3.6, z).project(_tc).x).sort((p, q) => p - q); for (let i = 1; i < xs.length; i++) stacked += Math.max(0, 0.32 - (xs[i] - xs[i - 1])); }
    // furniture between the lens and someone's face hides them: count those
    let blocked = 0; if (solids && people) for (const [x, z] of people) { const tgt = V(x, 3.8, z), dv = tgt.clone().sub(pos), L = dv.length(); ray.set(pos, dv.normalize()); ray.far = L - 1.2; if (ray.intersectObjects(solids, false).length) blocked++; }
    const score = outside * 40 + stacked * 30 + blocked * 25 + pos.distanceTo(look) * 0.08 + Math.abs(deg) * 0.012; if (!best || score < best.score) best = { score, pos, look }; }
  return best; }
// one stable wide framing per beat that contains everyone who is on screen at any moment of the beat
function wideFor(film, beat, sc) { const pts = [], people = [];
  for (const a of Object.values(film.actors)) { let mid = null; for (let s = 0; s <= 8; s++) { const tt = beat.start + (beat.end - beat.start) * s / 8; const k = stateAt(a, tt); if (!k || k.scene !== sc.i) continue; const m = moveAt(a, tt);
    if (!(k.visible || (m && m.scene === sc.i))) continue; const p = posAt2(a, tt, sc); if (p) { pts.push(p); if (!mid || s === 4) mid = p; } } if (mid) people.push(mid); }
  if (!pts.length) return { sc: sc.i, pos: V(sc.off + 1, 6, 15), look: V(sc.off, 3, -3) };
  const f = fitView(pts, sc, { margin: 1.8, minDist: 10, people, solids: solidsOf(sc, film, Object.values(film.actors)) }); return { sc: sc.i, pos: f.pos, look: f.look, fitted: true }; }
function shotFor(film, beat, t, sc) {
  const visible = Object.values(film.actors).filter(a => a.g.visible);
  let spec = beat.shot || 'auto'; const line = beat.line;
  if (spec === 'auto') { const bi = film.beats.indexOf(beat); const firstInScene = !film.beats[bi - 1] || film.beats[bi - 1].scene !== beat.scene;
    const moving = visible.some(a => moveAt(a, t)); spec = firstInScene ? 'establish' : moving || !line ? 'wide' : (bi % 3 === 0 ? 'medium:' + line.who : 'close:' + line.who); }
  { const bi = film.beats.indexOf(beat); if (bi >= 0 && spec === 'wide' && (!film.beats[bi - 1] || film.beats[bi - 1].scene !== beat.scene)) spec = 'establish'; }
  const [kind, A, B] = spec.split(':'); const actor = n => film.actors[n] && film.actors[n].g.visible ? film.actors[n] : null;
  let pos, look, fov = 50, subjects = visible, handheld = 0.035, fitted = false;
  const front = (a, dist, h = 0.2, side = 0) => { const hp = headPos(a); const f = a.g.rotation.y; let dir = V(Math.sin(f), 0, Math.cos(f)); { a.head.updateWorldMatrix(true, false); const hd = V(0, 0, 1).applyQuaternion(a.head.getWorldQuaternion(new THREE.Quaternion())); hd.y = 0; if (hd.lengthSq() > 0.2) dir = dir.multiplyScalar(0.35).add(hd.normalize().multiplyScalar(0.65)).normalize(); }
    // never put the lens behind someone else's head: pick the facing that keeps the line of sight clear of other people
    const clear = d => visible.every(o => { if (o === a) return true; const op = headPos(o); const v = op.clone().sub(hp); const along = v.dot(d); if (along < 0 || along > dist + 1) return true; return v.clone().sub(d.clone().multiplyScalar(along)).length() > 2.2; });
    if (!clear(dir)) { const cands = [0, 30, -30, 55, -55, 80, -80].map(k => V(Math.sin(f + k * D), 0, Math.cos(f + k * D))); dir = cands.find(clear) || dir; } const sd = V(dir.z, 0, -dir.x);
    return { pos: hp.clone().add(dir.multiplyScalar(dist)).add(sd.multiplyScalar(side)).add(V(0, h, 0)), look: hp.clone().add(V(0, -0.35, 0)) }; };
  if ((kind === 'close' || kind === 'medium' || kind === 'meme' || kind === 'low') && actor(A)) { const a = actor(A); subjects = [a];
    const d = kind === 'close' ? 8.4 : kind === 'medium' ? 11.5 : 7.0; const r = front(a, d, kind === 'low' ? -2.0 : 0.5, kind === 'close' ? 1.1 : 1.6); pos = r.pos; look = r.look; if (kind === 'close') look.y -= 0.55; if (kind === 'medium') look.y -= 1.2;
    if (kind === 'meme') { const hits = [beat.start, beat.start + 0.35, beat.start + 0.7].filter(x => t >= x).length; const dd = [7.6, 6.2, 5.0][Math.max(0, hits - 1)]; const rr = front(a, dd, 0.2, 0); pos = rr.pos; look = rr.look; fov = 50; handheld = 0.12 * (1 - seg(t, beat.start + 0.7, beat.start + 1.2)); } }
  else if ((kind === 'two' || kind === 'ots') && actor(A) && actor(B)) { const a = actor(A), b = actor(B); subjects = [a, b];
    if (kind === 'ots') { const ha = headPos(a), hb = headPos(b); const dir = ha.clone().sub(hb).setY(0).normalize(); const sd = V(dir.z, 0, -dir.x); pos = ha.clone().add(dir.multiplyScalar(3.8)).add(sd.multiplyScalar(2.3)).add(V(0, 0.9, 0)); look = hb.clone().add(V(0, -0.4, 0)); subjects = [b]; }
    else { const two = [a, b].map(x => [x.g.position.x, x.g.position.z]); const f = fitView(two, sc, { margin: 1.6, minDist: 8, people: two, solids: solidsOf(sc, film, [a, b]) }); pos = f.pos; look = f.look; fitted = true; } }
  else if (kind === 'follow' && actor(A)) { const a = actor(A); subjects = [a]; const p = a.g.position; pos = V(p.x - 1.5, 4.2, p.z + 11); look = V(p.x + 0.8, 3.2, p.z); }
  else if (kind === 'insert') { const p = film.props[A]; const sp = sc.set.spots[A]; const c = p && p.obj.visible ? p.obj.getWorldPosition(V()) : sp ? V(sp.pos.x + sc.off, sp.pos.y || 3, sp.pos.z) : V(sc.off, 3, 0); pos = c.clone().add(V(0.6, 1.2, 4.2)); look = c.clone(); subjects = []; }
  else if (kind === 'top') { const f = frameActors(visible.length ? visible : [], sc); pos = f.center.clone().add(V(0, f.dist * 1.1, f.dist * 0.45)); look = f.center.clone(); }
  if (!pos) { // wide
    if (!visible.length) { pos = V(sc.off + 1, 6, 15); look = V(sc.off, 3, -3); } else if (kind === 'establish' && !sc.set.indoor) { const b = sc.set.bounds; const c = V(sc.off + (b.x0 + b.x1) / 2, 2.2, (b.z0 + b.z1) / 2 - 1); pos = c.clone().add(V(5, 22, 60)); look = c; fov = 46; subjects = []; } else { if (!beat._wide || beat._wide.sc !== sc.i) beat._wide = wideFor(film, beat, sc); pos = beat._wide.pos.clone(); look = beat._wide.look.clone(); fitted = !!beat._wide.fitted; } }
  // smooth drift inside a shot
  const u = seg(t, beat.start, beat.end); pos.add(V(Math.sin(u * 2) * 0.25, 0, -u * 0.6));
  if (sc.set.stage) return { pos, look, fov, handheld: 0.02 };
  // framed shots (wide / two-shot) already picked an angle that keeps everyone visible: don't swing the camera away from it
  return { pos: safeCamera(personalSpace(pos, look, film), look, sc, film, subjects, { noSwing: fitted }), look, fov, handheld };
}

/* ================= frame ================= */
/* Smooth, steady camera: each beat's shot is planned once from poses sampled across the beat.
   If the subject stays put the camera is locked off (with a slow push-in); if they move it glides on a smoothed path. */
function beatCamera(film, beat, t, sc) {
  // indoor scenes open on the building's exterior, then cut inside
  if (sc.set.indoor && sc.set.exterior && beat === film.beats.find(x => x.scene === beat.scene)) {
    const ext = Math.min(2.6, beat.end - beat.start);
    if (t < beat.start + ext) { const e = sc.set.exterior, u = eio(seg(t, beat.start, beat.start + ext)); const look = e.look.clone().add(V(sc.off, 0, 0)); const pos = e.pos.clone().add(V(sc.off, 0, 0)); return { pos: look.clone().add(pos.sub(look).multiplyScalar(1 - 0.14 * u)), look, fov: 46, handheld: 0 }; }
    if (!beat._inside) beat._inside = { start: beat.start + ext, end: beat.end, def: { ...beat.def, shot: 'wide' }, shot: 'wide', line: beat.line, scene: beat.scene, visual: null };
    return beatCamera(film, beat._inside, t, sc); }
  if (!beat._cam) {
    const dur = Math.max(0.1, beat.end - beat.start), n = Math.max(3, Math.ceil(dur / 0.33) + 1), S = [];
    for (let i = 0; i < n; i++) { const ts = beat.start + 0.02 + (dur - 0.04) * i / (n - 1); for (const a of Object.values(film.actors)) poseActor(film, a, ts, sc); updateExtras(sc.extras || [], ts, true); placeProps(film, ts, sc);
      const s = shotFor(film, beat, ts, sc); S.push({ t: ts, pos: s.pos.clone(), look: s.look.clone(), fov: s.fov }); }
    const mean = k => S.reduce((m, s) => m.add(s[k]), V(0, 0, 0)).multiplyScalar(1 / S.length);
    const ml = mean('look'), spread = Math.max(...S.map(s => s.look.distanceTo(ml)));
    const kind = String(beat.def.shot || 'auto').split(':')[0];
    if (spread < 1.4 || ['wide', 'top', 'establish'].includes(kind) || beat === film.beats.find(x => x.scene === beat.scene)) { // locked-off shot: the sample nearest the average framing
      const mp = mean('pos'); const best = S.reduce((b, s) => (s.pos.distanceTo(mp) + s.look.distanceTo(ml) < b.pos.distanceTo(mp) + b.look.distanceTo(ml) ? s : b), S[0]);
      beat._cam = { still: true, pos: best.pos, look: best.look.clone().lerp(ml, 0.5), fov: best.fov, push: beat === film.beats.find(x => x.scene === beat.scene) ? 0.22 : kind === 'wide' ? 0.04 : 0.06 };
    } else { // moving subject: smooth the sampled path (3 passes of a 5-tap average) and glide along it
      for (let pass = 0; pass < 3; pass++) for (const k of ['pos', 'look']) { const src = S.map(s => s[k].clone()); for (let i = 0; i < S.length; i++) { const acc = V(0, 0, 0); let w = 0; for (let j = -2; j <= 2; j++) { const q = src[Math.min(S.length - 1, Math.max(0, i + j))]; const ww = 3 - Math.abs(j); acc.addScaledVector(q, ww); w += ww; } S[i][k] = acc.multiplyScalar(1 / w); } }
      beat._cam = { still: false, S };
    }
    for (const a of Object.values(film.actors)) poseActor(film, a, t, sc); updateExtras(sc.extras || [], t, true); placeProps(film, t, sc);
  }
  const c = beat._cam, u = eio(seg(t, beat.start, beat.end));
  if (c.still) { const pos = c.look.clone().add(c.pos.clone().sub(c.look).multiplyScalar(1 - c.push * u)); return { pos, look: c.look.clone(), fov: c.fov, handheld: 0.012 }; }
  const S = c.S; let i = 0; while (i < S.length - 2 && S[i + 1].t < t) i++; const f = eio(Math.min(1, Math.max(0, (t - S[i].t) / (S[i + 1].t - S[i].t))));
  return { pos: S[i].pos.clone().lerp(S[i + 1].pos, f), look: S[i].look.clone().lerp(S[i + 1].look, f), fov: S[i].fov, handheld: 0.01 };
}
function renderAt(film, t, scene, cam, ui) {
  const sc = sceneAt(film, t); const beat = beatAt(film, t);
  film.scenes.forEach(s => { s.set.group.visible = s === sc; s.visuals.forEach(v => v.group.visible = false); });
  // lighting by time of day
  const L = film.lights, time = sc.time, off = sc.off; const night = time === 'night', sunset = time === 'sunset';
  L.hemi.intensity = night ? 0.7 : 0.9; L.hemi.color.set(night ? '#a8b4ff' : sunset ? '#ffd8b0' : '#e4eeff'); L.hemi.groundColor.set(night ? '#3a3a5a' : '#a88664');
  L.key.intensity = night ? 1.1 : sunset ? 2.2 : 2.9; L.key.color.set(night ? '#9fb0ff' : sunset ? '#ffb070' : '#ffe9cc'); L.key.position.set(off + 10, 18, 14); L.key.target.position.set(off, 0, -1);
  L.fill.position.set(off - 12, 8, 10); L.fill.target.position.set(off, 3, 0); L.fill.intensity = night ? 0.5 : 0.6; L.rim.position.set(off + 4, 10, -14); L.rim.target.position.set(off, 3, 0); L.rim.intensity = night ? 0.7 : 0.8;
  L.lamp.intensity = night ? 14 : 0; L.lamp.position.set(off + 2, 9, 2);
  scene.background = new THREE.Color(sc.set.stage ? '#0b1030' : sc.set.outdoor ? (sunset ? '#ff9a5a' : night ? '#141a44' : '#7cc6fb') : night ? '#141a44' : '#d8f0ff');
  if (sc.set.sky) sc.set.sky.material.color.set(night ? '#2a3570' : sunset ? '#ffb27a' : '#d8f0ff');
  // effects (lights on/off)
  for (const e of (sc.effects || [])) { if (t < e.t) continue; if (e.name === 'lights_on') { L.hemi.intensity = 1.05; L.key.intensity = 2.2; L.hemi.color.set('#ffffff'); L.key.color.set('#fff1dc'); L.lamp.intensity = 0; scene.background = new THREE.Color('#cfe8f5'); } if (e.name === 'lights_off') { L.hemi.intensity = 0.45; L.key.intensity = 0.9; } }
  // doors
  for (const [name, obj] of Object.entries(sc.set.doors || {})) { let open = 0; for (const d of (sc.doorAnims || []).filter(x => x.door === name)) { if (t < d.t0) continue; if (d.open === undefined) open = Math.max(open, Math.min(eio(seg(t, d.t0 - 0.15, d.t0 + 0.55)), 1 - eio(seg(t, d.t1 - 0.6, d.t1)))); else open = d.open ? eout(seg(t, d.t0, d.t1)) : 1 - eio(seg(t, d.t0, d.t1)); }
    obj.rotation.y = open * 100 * D; /* room doors swing outward, behind the wall */ if (name === 'fridge') { sc.set.fridgeInside.visible = open > 0.03; sc.set.fridgeLight.intensity = open * 14; } }
  for (const a of Object.values(film.actors)) poseActor(film, a, t, sc);
  for (const s of film.scenes) updateExtras(s.extras || [], t, s === sc && !beat.visual);
  placeProps(film, t, sc);
  if (beat.visual) { beat.visual.group.visible = true; beat.visual.update(t - beat.start, beat.end - beat.start, ui); }
  let shot;
  if (beat.visual) { // cutaway: only the visual is on screen
    sc.set.group.visible = false; for (const a of Object.values(film.actors)) a.g.visible = false; Object.values(film.props).forEach(p => p.obj.visible = false);
    scene.background = new THREE.Color('#05060f'); const o = beat.visual.group.position; const c = beat.visual.camera || { pos: V(0, 0, 30), look: V(0, 0, 0) };
    const u = seg(t, beat.start, beat.end); shot = { pos: c.pos.clone().add(o).add(V(0, 0, -u * 2.5)), look: c.look.clone().add(o), fov: 50, handheld: 0.02 };
  } else shot = beatCamera(film, beat, t, sc);
  const hp = shot.handheld || 0; const p = shot.pos.clone().add(V(Math.sin(t * 0.35) * hp, Math.sin(t * 0.5 + 1) * hp * 0.6, 0));
  cam.position.copy(p); cam.fov = shot.fov; cam.updateProjectionMatrix(); cam.lookAt(shot.look);
  // effects overlays
  ui.flash = 0; for (const e of (sc.effects || [])) { if (e.name === 'flash' || e.name === 'lights_on') { const x = seg(t, e.t, e.t + 0.3); if (x > 0 && x < 1) ui.flash = Math.max(ui.flash, 0.75 * (1 - x)); } if (e.name === 'shake') { const x = seg(t, e.t, e.t + e.dur); if (x > 0 && x < 1) cam.position.add(V(Math.sin(t * 90) * 0.3 * (1 - x), Math.cos(t * 70) * 0.3 * (1 - x), 0)); } if (e.name === 'big_text' && t >= e.t && t < e.t + e.dur) { ui.big = e.text; ui.bigOp = Math.min(1, (t - e.t) * 6); } }
  // scene transitions: quick fade
  const sStart = sc.start; if (sc.i > 0) { const x = seg(t, sStart, sStart + 0.35); ui.black = Math.max(ui.black || 0, 1 - x); }
  if (film.sp.scenes[sc.i].title_card && t < sc.start + 1.6) { ui.big = film.sp.scenes[sc.i].title_card; ui.bigOp = Math.min(1, (t - sc.start) * 4) * (1 - seg(t, sc.start + 1.3, sc.start + 1.6)); ui.bigY = 260; }
  // captions
  const line = lineAt(film, t) || (beat.line && t < beat.line.start + beat.line.dur + 0.3 ? beat.line : null); ui.sub = line ? (line.caption || line.text) : null;
  if (beat.def.text) { ui.big = beat.def.text; ui.bigOp = Math.min(1, (t - beat.start) * 5); }
  if (t < 2.6 && film.sp.title) { ui.title = film.sp.title; ui.titleOp = Math.min(1, t * 4) * (1 - seg(t, 2.3, 2.6)); }
  if (film.sp.end_card && t > film.total - 1.4) { const ec = film.sp.end_card, old = !ec.a || /^follow/i.test(ec.a); ui.endA = old ? 'The end' : ec.a; ui.endB = old ? 'TopMark Studios' : (ec.b || 'TopMark Studios'); /* older scripts still say FOLLOW */ ui.endOp = seg(t, film.total - 1.4, film.total - 1.0); ui.sub = null; }
}
export { ACTORS };
