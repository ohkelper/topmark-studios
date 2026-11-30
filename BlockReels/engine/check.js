// Clipping checker: oriented boxes of every visible body part / prop vs furniture, walls, other characters,
// the character's own body (arms vs torso/head), and the camera position. Used by tests and the export preflight.
import { THREE } from './core.js';
import { OBB } from 'three/addons/math/OBB.js';
export const clipOptions = { margin: 0.06, ignore: [] };
function shown(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
function obb(m, s) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); const o = new OBB().fromBox3(m.geometry.boundingBox); m.updateMatrixWorld(true); o.applyMatrix4(m.matrixWorld);
  if (s) o.halfSize.set(Math.max(0.01, o.halfSize.x - s), Math.max(0.01, o.halfSize.y - s), Math.max(0.01, o.halfSize.z - s)); return o; }
function name(m) { let q = m, lb = null; while (q && !lb) { lb = q.userData.label; q = q.parent; } const p = m.getWorldPosition(new THREE.Vector3()); return `${lb || 'object'}@(${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)})`; }
export const handoffs = { list: [] }; // [[giver, receiver]] active this frame (hands may touch during a hand-off)
function handoffPair(_, a, b) { const h = /^(fore|hand)/; return h.test(a.part) && h.test(b.part) && handoffs.list.some(([x, y]) => (x === a.owner && y === b.owner) || (x === b.owner && y === a.owner)); }
export function checkClipping(scene, cam) {
  scene.updateMatrixWorld(true); const parts = [], solids = [], props = [];
  scene.traverse(o => { if (!o.isMesh || !shown(o)) return; if (o.userData.part) { parts.push(o); return; } if (o.userData.deco) return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const sc = o.getWorldScale(new THREE.Vector3()); if (o.geometry.boundingSphere.radius * Math.max(sc.x, sc.y, sc.z) > 30) return;
    let p = o.parent, isProp = false; while (p) { if (p.userData.isProp) { isProp = true; break; } p = p.parent; } (isProp ? props : solids).push(o); });
  const M = clipOptions.margin, out = new Set(); const P = parts.map(m => obb(m, M)), S = solids.map(m => obb(m, M)), R = props.map(m => obb(m, 0.02));
  const armPart = n => /^(upper|fore|hand)/.test(n), bodyPart = n => /^(torso|head|hair|skirt)$/.test(n);
  for (let i = 0; i < parts.length; i++) { const a = parts[i], au = a.userData;
    for (let j = 0; j < solids.length; j++) if (P[i].intersectsOBB(S[j])) out.add(`${au.owner}.${au.part} INSIDE ${name(solids[j])}`);
    for (let j = 0; j < props.length; j++) { if ((props[j].userData.heldBy === au.owner || props[j].userData.handoffBy === au.owner) && /^(hand|fore)/.test(au.part)) continue; if (P[i].intersectsOBB(R[j])) out.add(`${au.owner}.${au.part} INSIDE prop ${name(props[j])}`); }
    for (let j = i + 1; j < parts.length; j++) { const b = parts[j], bu = b.userData; if (au.owner !== bu.owner && handoffPair(parts, au, bu)) continue; if (au.owner === bu.owner) { if (!((armPart(au.part) && bodyPart(bu.part)) || (armPart(bu.part) && bodyPart(au.part)))) continue; if (/^upper/.test(au.part) || /^upper/.test(bu.part)) continue; }
      if (P[i].intersectsOBB(P[j])) out.add(`${au.owner}.${au.part} INSIDE ${bu.owner}.${bu.part}`); } }
  for (let j = 0; j < props.length; j++) for (let k = 0; k < solids.length; k++) if (R[j].intersectsOBB(S[k])) out.add(`prop ${name(props[j])} INSIDE ${name(solids[k])}`);
  if (cam) { const cp = cam.position; [...solids, ...parts].forEach(m => { if (obb(m, -0.15).containsPoint(cp)) out.add(`CAMERA INSIDE/TOUCHING ${m.userData.part ? m.userData.owner + '.' + m.userData.part : name(m)}`); }); }
  return [...out].filter(x => !clipOptions.ignore.some(s => x.includes(s)));
}
