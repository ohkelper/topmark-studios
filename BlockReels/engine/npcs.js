// Background extras: people who live in the world without touching the story.
// Each set lists where extras may be (always away from the cast's walking area); the director keeps the cast out of
// their keep-out zones, so nobody bumps into them. Kinds: idle, talk (pairs chat), walk/jog (ping-pong along a lane), sit.
import { THREE, V, D, hash } from './core.js';
import { makeActor, applyPose, walkPose, POSES, overlay, GESTURES, clonePose, setFace, mixPose } from './actors.js';

const SHIRTS = ['#e74c3c', '#3d7fd1', '#2fa66d', '#f39c12', '#9b59b6', '#16a085', '#e67e22', '#34495e', '#ff8fc0', '#7f8c8d', '#c0392b', '#f1c40f'];
const PANTS = ['#2e3442', '#3e4a63', '#4a4036', '#2c3a44', '#5b3a84', '#1f5f8b'];
const SKINS = ['#f6d23a', '#e9b98a', '#d9a06b', '#8d5a33', '#f0c49a', '#c68a52', '#e3ac72'];
const HAIR = ['short', 'messy', 'slick', 'bald', 'none', 'bun', 'long'];

export function spawnExtras(scene, set, off, sceneIdx, opts = {}) {
  const out = [];
  (set.extras || []).forEach((e, i) => {
    const r = k => hash(sceneIdx * 31 + i * 7 + k);
    const hairStyle = e.hair || HAIR[Math.floor(r(1) * HAIR.length)];
    const o = { skin: SKINS[Math.floor(r(2) * SKINS.length)], shirt: SHIRTS[Math.floor(r(3) * SHIRTS.length)], pants: PANTS[Math.floor(r(4) * PANTS.length)], hair: r(5) > 0.5 ? '#2b1d12' : '#3b2a1e', hairStyle, sleeves: r(6) > 0.5, height: e.height || 0.92 + r(7) * 0.14, ...(e.outfit || {}) };
    if (['bun', 'long'].includes(hairStyle)) o.skirt = o.pants;
    if (opts.modest && e.modest !== false) { if (o.skirt) o.hijab = ['#ffffff', '#f3d1e6', '#d6e4f5'][i % 3]; else if (r(8) > 0.4) o.hat = 'kufi'; }
    const a = makeActor(scene, `extra${sceneIdx}_${i}`, 'kid', o); a.extra = true;
    out.push({ a, e, off, phase: r(9) * 10 });
  });
  return out;
}

// keep-out rectangles (set-local coordinates) for the navigation grid
export function keepOut(set) {
  return (set.extras || []).map(e => { const p = e.pos, q = e.to || e.pos, m = 2.7;
    return { x0: Math.min(p.x, q.x) - m, x1: Math.max(p.x, q.x) + m, z0: Math.min(p.z, q.z) - m, z1: Math.max(p.z, q.z) + m }; });
}

export function updateExtras(list, t, visible) {
  for (const n of list) {
    const { a, e, off } = n; a.g.visible = visible; if (!visible) continue;
    let pose = clonePose(POSES.stand), x = e.pos.x, z = e.pos.z, face = e.facing || 0, mouth = 0, emo = e.emotion || 'neutral';
    const tt = t + n.phase;
    if (e.kind === 'walk' || e.kind === 'jog') {
      const speed = e.kind === 'jog' ? 6.5 : 3.2; const L = Math.hypot(e.to.x - e.pos.x, e.to.z - e.pos.z); const leg = L / speed, pause = 1.2, cyc = 2 * (leg + pause);
      const u = ((tt % cyc) + cyc) % cyc; let f, moving = true, dir = 1;
      // eased start/stop at each end of the lane: distance follows a smoothstep-ish ramp and the stride blends in/out
      const r = Math.min(0.3, leg * 0.3), ease = s => { const v = 1 / (1 - r / leg); const q = s / leg, rr = r / leg; return q < rr ? v * q * q / (2 * rr) : q > 1 - rr ? 1 - v * (1 - q) * (1 - q) / (2 * rr) : v * (q - rr / 2); };
      const ampOf = s => Math.min(1, s / r, (leg - s) / r);
      let s = 0; if (u < leg) { s = u; f = ease(s); } else if (u < leg + pause) { f = 1; moving = false; } else if (u < 2 * leg + pause) { s = u - leg - pause; f = 1 - ease(s); dir = -1; } else { f = 0; moving = false; dir = -1; }
      x = e.pos.x + (e.to.x - e.pos.x) * f; z = e.pos.z + (e.to.z - e.pos.z) * f;
      const hd = Math.atan2(e.to.x - e.pos.x, e.to.z - e.pos.z); face = dir > 0 ? hd : hd + Math.PI;
      if (!moving) { const w = (u < leg + pause ? u - leg : u - 2 * leg - pause) / pause; const k = Math.min(1, Math.max(0, (w - 0.3) / 0.5)); face = (dir > 0 ? hd : hd + Math.PI) + Math.PI * (k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2); }
      if (moving) { const dist = f * L * (dir > 0 ? 1 : -1) + (dir > 0 ? 0 : 2 * L); pose = mixPose(POSES.stand, walkPose(dist / (e.kind === 'jog' ? 0.95 : 0.7), e.kind === 'jog' ? 'run' : 'walk'), ampOf(s)); }
    } else if (e.kind === 'talk') {
      const sv = Math.sin(tt * 0.9), talking = sv > 0; mouth = talking ? [0, 1, 2, 3, 1, 2][Math.floor(tt * 9) % 6] : 0; emo = talking ? 'happy' : 'neutral';
      const tw = Math.min(1, Math.max(0, (sv + 0.15) / 0.4)); if (tw > 0) pose = overlay(pose, GESTURES.explain, (0.6 + 0.3 * Math.sin(tt * 2)) * tw * tw * (3 - 2 * tw));
      pose.head = { yaw: 6 * Math.sin(tt * 0.7), pitch: 0, roll: 0 };
    } else if (e.kind === 'sit') {
      pose = clonePose(POSES.sit); pose.head = { yaw: 10 * Math.sin(tt * 0.4), pitch: 4, roll: 0 };
    } else { // idle: breathing, slow look-around
      pose.head = { yaw: 18 * Math.sin(tt * 0.35), pitch: 3 * Math.sin(tt * 0.5), roll: 0 }; pose.bob = 0.03 * Math.sin(tt * 1.7);
      if (e.gesture) pose = overlay(pose, GESTURES[e.gesture], 1);
    }
    applyPose(a, pose);
    const y = e.kind === 'sit' ? (e.seatTop ?? 1.5) + 0.5 * a.scale - 2 * a.scale : 0;
    a.g.position.set(x + off, y, z); a.g.rotation.set(0, face, 0);
    const blink = (tt % 3.7) < 0.12; setFace(a, emo, mouth, blink, [0, 0]);
  }
}
