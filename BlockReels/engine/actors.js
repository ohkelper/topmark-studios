// Characters: rounded blocky bodies with knees/elbows, outfits, hair styles, faces with lip-sync/blink/eye-look.
// Poses are plain objects (all angles in degrees, positive = natural direction for BOTH sides):
//   { aL:{fwd,out,elb}, aR:{...}, lL:{fwd,knee}, lR:{...}, head:{yaw,pitch,roll}, lean, bob, twist }
//   arm fwd: + raises arm forward/up · out: + away from body · elb: + bends forearm forward/up
//   leg fwd: + swings thigh forward · knee: + bends shin back
import { THREE, D, V, box, mat, lerp, canvasTex } from './core.js';
import { faceTex } from './faces.js';

// Soft "toy" look: big rounded heads, chunky rounded limbs, glossy plastic, simple ink faces.
// hair: messy short slick bun long pigtails bald none · hat: kufi cap none · hijab: colour · sleeves: false = bare arms
export const PRESETS = {
  kid:     { skin: '#f6d23a', shirt: '#2fa66d', pants: '#3e4a63', hair: '#3b2a1e', hairStyle: 'none', sleeves: false, height: 0.92 },
  student: { skin: '#e9b98a', shirt: '#4a90e2', pants: '#3e4a63', hair: '#2b1d12', hairStyle: 'short', sleeves: false, height: 0.92 },
  sister:  { skin: '#f6d23a', shirt: '#ff8fc0', pants: '#ffe066', skirt: '#ffe066', hair: '#3b2a1e', hairStyle: 'pigtails', sleeves: false, height: 0.86 },
  girl:    { skin: '#d9a06b', shirt: '#f48fb1', pants: '#5c4b8a', skirt: '#5c4b8a', hair: '#2b1d12', hairStyle: 'long', height: 0.86 },
  friend:  { skin: '#8d5a33', shirt: '#ff9f1a', pants: '#2e3442', hairStyle: 'none', hat: 'cap', cap: '#2f7de1', sleeves: false, height: 0.94 },
  mom:     { skin: '#e3ac72', shirt: '#9b59b6', pants: '#5b3a84', skirt: '#5b3a84', hair: '#3b2414', hairStyle: 'bun', height: 1.0 },
  dad:     { skin: '#e8b47e', shirt: '#3d7fd1', pants: '#3a3f4b', hair: '#2b1d12', hairStyle: 'short', beard: '#2b1d12', belly: true, height: 1.04 },
  imam:    { skin: '#d9a06b', shirt: '#f4f1ea', pants: '#f4f1ea', robe: true, hat: 'kufi', beard: '#3a2a20', glasses: false, height: 1.02 },
  teacher: { skin: '#c68a52', shirt: '#2e8b6a', pants: '#2f3e5c', skirt: '#2f3e5c', hair: '#2b1d12', hairStyle: 'bun', glasses: true, height: 1.0 },
  grandpa: { skin: '#e0ac69', shirt: '#8a7a64', pants: '#4a4036', hair: '#e6e6e6', hairStyle: 'bald', beard: '#e6e6e6', glasses: true, height: 0.98 },
  grandma: { skin: '#f0c49a', shirt: '#9fa8da', pants: '#5c6bc0', skirt: '#5c6bc0', hair: '#e8e8e8', hairStyle: 'bun', glasses: true, height: 0.95 },
  boss:    { skin: '#d9a066', shirt: '#2c3a44', collar: '#ffffff', tie: '#d64541', pants: '#2c3a44', hair: '#1b1b1b', hairStyle: 'slick', height: 1.04 },
};
for (const k of ['sister', 'girl', 'mom', 'teacher', 'grandma']) PRESETS[k].lashes = true;
const IRIS = ['#5a3a22', '#3b6ea5', '#4f7d3a', '#7a5230', '#2f2f3a'];
const faceOpts = (o, extra = {}) => ({ glasses: o.glasses, iris: o.iris, lashes: !!o.lashes, ...extra });
export const ACTORS = [];
const plastic = new Map(); let toyEnv = null;
export function setToyEnv(tex) { toyEnv = tex; for (const m of plastic.values()) { m.envMap = tex; m.needsUpdate = true; } }
// glossy toy plastic (cached per colour)
export function toy(color, gloss = 0.35) { const k = color + gloss; if (!plastic.has(k)) plastic.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.0, envMap: toyEnv, envMapIntensity: 0.45 })); return plastic.get(k); }
const shade = (hex, f) => { const c = new THREE.Color(hex); c.multiplyScalar(f); return '#' + c.getHexString(); };

const hashStr = t => { let h = 7; for (const ch of String(t)) h = (h * 31 + ch.charCodeAt(0)) | 0; return h; };
// round toy head: a cylinder with deeply rounded top and bottom edges (HC = edge radius)
const HR = 0.72, HH = 1.3, HC = 0.4; let _headGeo = null;
// outline of the head (r, y) offset outward by `off`, clipped to y0..y1 (bottom to top). y0 < 0 = hair hanging straight
// down past the jaw; y1 >= HH closes over the crown. Used for the head itself and for hair, hats and beards.
function headProfile(y0 = -9, y1 = 9, off = 0) { const pts = [], R = HC + off, push = (r, y) => { if (y >= y0 - 1e-6 && y <= y1 + 1e-6) pts.push(new THREE.Vector2(Math.max(0, r), y)); };
  if (y0 < -0.3 && y0 > -9) { for (let i = 0; i <= 6; i++) push(HR + off, y0 + (HH - HC - y0) * i / 6); }
  else { push(0, -off); for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + i / 12 * Math.PI / 2; push(HR - HC + Math.cos(a) * R, HC + Math.sin(a) * R); } push(HR + off, (HC + HH - HC) / 2); }
  for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2; push(HR - HC + Math.cos(a) * R, HH - HC + Math.sin(a) * R); } push(0, HH + off);
  if (pts.length && pts[0].y > y0 + 1e-3 && y0 > -off) pts.unshift(new THREE.Vector2(rAt(y0, off), y0)); // start exactly at the cut line
  return pts; }
function rAt(y, off) { const R = HC + off; if (y > HH - HC) return HR - HC + Math.sqrt(Math.max(0, R * R - (y - (HH - HC)) ** 2)); if (y < HC) return HR - HC + Math.sqrt(Math.max(0, R * R - (HC - y) ** 2)); return HR + off; }
function headGeo() { if (_headGeo) return _headGeo; _headGeo = new THREE.LatheGeometry(headProfile(), 64); _headGeo.computeVertexNormals(); return _headGeo; }
const DESIGNS = ['plain', 'star', 'pocket', 'plain', 'number', 'heart', 'bolt', 'star']; // no stripes: on the blocky body they read as joints/seams
const decalCache = new Map();
// shirt front: collar, seams, hem and a small original graphic (no brands)
function shirtDecal(color, design, seed) { const k = color + design + seed; if (decalCache.has(k)) return decalCache.get(k);
  const t = canvasTex(256, 256, c => { c.clearRect(0, 0, 256, 256); const dk = shadeC(color, -38), lt = shadeC(color, 40);
    // the decal only covers the flat front of the rounded torso; collar and hem are real 3D pieces now
    c.translate(128, 128); c.scale(1.35, 1.35); c.translate(-128, -128);
    const accent = ['#ffffff', '#ffd23f', '#ff6b6b', '#4dabf7', '#69db7c'][seed % 5] === color ? '#222' : ['#ffffff', '#ffd23f', '#ff6b6b', '#4dabf7', '#69db7c'][seed % 5];
    c.fillStyle = accent; c.strokeStyle = accent;
    if (design === 'stripe') { c.fillRect(0, 110, 256, 22); c.fillStyle = dk; c.fillRect(0, 140, 256, 8); }
    if (design === 'star') { c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 18 : 42, a = -Math.PI / 2 + i * Math.PI / 5; c.lineTo(128 + Math.cos(a) * r, 120 + Math.sin(a) * r); } c.fill(); }
    if (design === 'pocket') { c.fillStyle = dk; c.fillRect(160, 70, 52, 56); c.fillStyle = lt; c.fillRect(160, 70, 52, 8); }
    if (design === 'raglan') { c.fillStyle = dk; c.fillRect(40, 96, 176, 14); c.fillStyle = accent; c.fillRect(40, 116, 176, 8); }
    if (design === 'number') { c.font = '900 110px Arial'; c.textAlign = 'center'; c.fillText(String((seed * 7) % 99 + 1), 128, 170); }
    if (design === 'heart') { c.beginPath(); c.moveTo(128, 160); c.bezierCurveTo(60, 110, 90, 60, 128, 95); c.bezierCurveTo(166, 60, 196, 110, 128, 160); c.fill(); }
    if (design === 'bolt') { c.beginPath(); [[140, 50], [96, 128], [126, 128], [110, 200], [166, 110], [134, 110], [150, 50]].forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.fill(); }
  }); decalCache.set(k, t); return t; }
const shadeC = (hex, amt) => { const c = new THREE.Color(hex); const f = 1 + amt / 100; c.r = Math.min(1, c.r * f); c.g = Math.min(1, c.g * f); c.b = Math.min(1, c.b * f); return '#' + c.getHexString(); };

export function makeActor(scene, name, preset = 'kid', overrides = {}) {
  const o = { ...(PRESETS[preset] || PRESETS.kid), ...overrides };
  if (o.skirt && overrides.pants && !overrides.skirt) o.skirt = overrides.pants; // a recoloured outfit keeps skirt and legs matching
  const seed = Math.abs(hashStr(name));
  if (!o.iris) o.iris = IRIS[seed % IRIS.length];
  const g = new THREE.Group(); scene.add(g); g.scale.setScalar(o.height || 1);
  const P = (m, n) => { m.userData.part = n; m.userData.owner = name; return m; };
  const T = c => toy(c);
  const deco = { solid: false, shadow: false };
  const hip = new THREE.Group(); hip.position.y = 2; g.add(hip);
  // Six-part blocky body: head, torso, two straight arms, two straight legs (no elbows or knees).
  // legs: one solid block each, pants on top and a shoe-coloured foot section at the bottom
  const legM = T(o.pants);
  const shoeC = o.shoes || ['#2b2b33', '#f4f4f4', '#8a5a32', '#c0392b', '#2f7de1'][seed % 5];
  const leg = (x, s) => { const L = new THREE.Group(); L.position.set(x, 0, 0); hip.add(L); P(box(0.98, 1.62, 1.0, legM, 0, -0.81, 0, L, { r: 0.1 }), 'thigh' + s);
    P(box(0.98, 0.38, 1.0, T(shoeC), 0, -1.81, 0, L, { r: 0.1 }), 'shoe' + s);
    const K = new THREE.Group(); K.position.set(0, -1.0, 0); L.add(K); return [L, K]; };   // K: kept for the pose API, never bends
  const [legL, kneeL] = leg(-0.5, 'L'), [legR, kneeR] = leg(0.5, 'R');
  const shirtM = T(o.shirt);
  const torso = P(box(1.98, 2.0, 1.0, shirtM, 0, 1, 0, hip, { r: 0.12 }), 'torso');
  if (!o.robe) { const design = o.design || DESIGNS[seed % DESIGNS.length];
    const dec = new THREE.Mesh(new THREE.PlaneGeometry(1.74, 1.74), new THREE.MeshStandardMaterial({ map: shirtDecal(o.shirt, design, seed), transparent: true, alphaTest: 0.05, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
    dec.position.set(0, 1.0, 0.503); dec.userData.deco = true; hip.add(dec);
    if (!o.skirt) box(2.0, 0.14, 1.02, shadeC(o.pants, -35), 0, 0.05, 0, hip, { r: 0.05, ...deco }); } // waistband
  // skirt / robe: a clean straight block just wider than the hips (no puffy rounded shape)
  let skirt = null; if (o.skirt) skirt = P(box(2.06, 1.0, 1.08, T(o.skirt), 0, -0.4, 0, hip, { r: 0.08 }), 'skirt');
  if (o.robe) skirt = P(box(2.06, 1.6, 1.08, T(o.shirt), 0, -0.7, 0, hip, { r: 0.08 }), 'skirt');
  if (o.collar) { box(0.36, 0.3, 0.08, o.collar, -0.2, 1.84, 0.5, hip, { r: 0.04, ...deco }).rotation.z = 0.5; box(0.36, 0.3, 0.08, o.collar, 0.2, 1.84, 0.5, hip, { r: 0.04, ...deco }).rotation.z = -0.5; }
  if (o.tie) { box(0.26, 1.1, 0.06, o.tie, 0, 1.16, 0.54, hip, { r: 0.03, ...deco }); box(0.3, 0.22, 0.08, shadeC(o.tie, -20), 0, 1.74, 0.54, hip, { r: 0.05, ...deco }); }
  if (o.belly) P(box(1.6, 1.2, 0.34, shirtM, 0, 0.8, 0.58, hip, { r: 0.17 }), 'torso');
  const skinM = T(o.skin); const sleeveM = o.sleeves === false ? skinM : shirtM;
  // arms: one straight block each, shoulder to hand (sleeve colour on top, skin below when the shirt has sleeves).
  // E sits where the hand is: props are held there; it never bends.
  const arm = (x, s) => { const A = new THREE.Group(); A.position.set(x, 1.86, 0); hip.add(A);
    if (sleeveM === skinM || o.robe) P(box(0.98, 2.0, 1.0, o.robe ? shirtM : skinM, 0, -0.86, 0, A, { r: 0.1 }), 'fore' + s);
    else { P(box(0.98, 1.0, 1.0, sleeveM, 0, -0.36, 0, A, { r: 0.1 }), 'upper' + s); P(box(0.98, 1.0, 1.0, skinM, 0, -1.36, 0, A, { r: 0.1 }), 'hand' + s); }
    const E = new THREE.Group(); E.position.set(0, -0.64, 0); A.add(E); return [A, E]; };   // grip point ends up ~0.25 above the arm's end
  const [armL, elbowL] = arm(-1.49, 'L'), [armR, elbowR] = arm(1.49, 'R');
  const neck = new THREE.Group(); neck.position.set(0, 2.02, 0); hip.add(neck);
  const head = new THREE.Group(); neck.add(head);
  // head: a smooth round toy head (no ears, no nose); the face decal wraps around its front
  const headM = new THREE.Mesh(headGeo(), skinM); headM.castShadow = headM.receiveShadow = true; P(headM, 'head'); head.add(headM);
  const faceM = new THREE.MeshBasicMaterial({ map: faceTex('neutral', 0, o.skin, faceOpts(o)), transparent: true, alphaTest: 0.08, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const face = new THREE.Mesh(new THREE.CylinderGeometry(HR + 0.012, HR + 0.012, 1.16, 48, 1, true, -1.05, 2.1), faceM); face.position.set(0, 0.62, 0); face.userData.deco = true; face.renderOrder = 2; head.add(face);
  const H = (w, h, d, c, x, y, z, r = 0.2) => P(box(w, h, d, T(c), x, y, z, head, { r }), 'hair');
  // hair (and hats/beards) are shells that hug the round head: no balls or domes sitting on top
  const hairM = T(o.hair || '#2b1d12');
  const hug = (m, y0, y1, off = 0.07, phiStart = 0, phiLen = Math.PI * 2, label = 'hair') => { const g2 = new THREE.LatheGeometry(headProfile(y0, y1, off), 48, phiStart, phiLen); g2.computeVertexNormals();
    const mesh = new THREE.Mesh(g2, m); mesh.castShadow = true; P(mesh, label); head.add(mesh); return mesh; };
  const cap = (y0 = 1.0) => hug(hairM, y0, 9, 0.07);                                                      // covers the top of the head down to the hairline
  const back = (y0, span = 1.0) => { const th = Math.PI * 0.95 * span; hug(hairM, y0, 9, 0.055, Math.PI - th / 2, th); };   // the back of the head, down to y0
  const fringe = (y0, span, shift = 0) => hug(hairM, y0, 1.12, 0.085, -span / 2 + shift, span);        // bangs over the forehead
  if (o.hijab) { // wrap around the head, open at the face, draping onto the shoulders
    H(1.66, 0.34, 1.5, o.hijab, 0, 1.36, -0.02, 0.16); H(1.66, 1.72, 0.36, o.hijab, 0, 0.6, -0.6, 0.16); H(0.2, 1.5, 1.44, o.hijab, -0.8, 0.62, -0.02, 0.09); H(0.2, 1.5, 1.44, o.hijab, 0.8, 0.62, -0.02, 0.09);
    H(1.66, 0.3, 1.44, o.hijab, 0, -0.04, -0.02, 0.14); P(box(2.06, 0.46, 1.12, T(o.hijab), 0, 1.86, 0, hip, { r: 0.2 }), 'torso');
  } else switch (o.hairStyle) {
    case 'messy': cap(0.98); back(0.5); fringe(0.94, 1.5, 0.2); fringe(0.9, 0.5, -0.45); break;
    case 'short': cap(1.0); back(0.55); break;
    case 'slick': cap(1.02); back(0.6); fringe(0.98, 1.0, 0.45); break;
    case 'bun': cap(1.0); back(0.35); { const b = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 16), hairM); b.scale.set(1, 0.9, 0.8); b.position.set(0, 0.95, -0.92); b.castShadow = true; P(b, 'hair'); head.add(b); } break; // bun at the back, not on top
    case 'long': cap(1.0); back(-0.6, 1.3); fringe(0.92, 1.4, -0.25); break;
    case 'pigtails': cap(1.0); back(0.5); fringe(0.92, 1.5); H(0.5, 0.9, 0.5, o.hair, -0.92, 0.62, -0.2, 0.24); H(0.5, 0.9, 0.5, o.hair, 0.92, 0.62, -0.2, 0.24); for (const sx of [-1, 1]) box(0.34, 0.16, 0.34, '#ff5a8a', sx * 0.92, 1.08, -0.2, head, { r: 0.07, solid: false }); break;
    case 'bald': hug(hairM, 0.5, 0.86, 0.05, Math.PI * 0.45, Math.PI * 1.1); break;                       // a fringe of hair around the back
  }
  if (o.hat === 'kufi') hug(T('#fbfbf7'), 1.02, 9, 0.11);                                                   // a snug round cap
  if (o.hat === 'cap') { hug(T(o.cap), 1.0, 9, 0.11); H(1.2, 0.1, 0.72, o.cap, 0, 1.06, 0.98, 0.05); }
  if (o.beard) { // a rounded beard that hugs the jaw (wraps the lower front of the head)
    hug(T(o.beard), -0.06, 0.46, 0.06, -1.35, 2.7); }
  if (o.mustache) box(0.6, 0.12, 0.08, o.mustache, 0, 0.4, 0.7, head, { r: 0.03, solid: false });
  const bandage = new THREE.Group(); head.add(bandage); box(1.5, 0.26, 1.4, '#ffffff', 0, 1.05, 0, bandage, { r: 0.08, solid: false }); bandage.visible = false;
  const a = { name, preset, o, g, hip, torso, skirt, legL, legR, kneeL, kneeR, armL, armR, elbowL, elbowR, neck, head, face, faceM, bandage,
    seed: ACTORS.length * 1.73 + 0.37, scale: o.height || 1 };
  ACTORS.push(a); return a;
}

/* ---------- poses ---------- */
const Z = () => ({ aL: { fwd: 0, out: 6, elb: 8 }, aR: { fwd: 0, out: 6, elb: 8 }, lL: { fwd: 0, knee: 0 }, lR: { fwd: 0, knee: 0 }, head: { yaw: 0, pitch: 0, roll: 0 }, lean: 0, bob: 0, twist: 0 });
export const REST = Z();
export function clonePose(p) { return JSON.parse(JSON.stringify(p)); }
export function mixPose(a, b, x) { // lerp every number
  const out = clonePose(a); const walk = (o, A, B) => { for (const k in B) { if (typeof B[k] === 'object') { o[k] = o[k] || {}; walk(o[k], A[k] || {}, B[k]); } else o[k] = lerp(A[k] ?? 0, B[k], x); } };
  walk(out, a, b); return out; }
// partial pose: only the listed parts (others untouched) — used for gesture overlays
export function overlay(base, part, x) { if (!part || x <= 0) return base; const o = clonePose(base); const walk = (O, P) => { for (const k in P) { if (typeof P[k] === 'object') { O[k] = O[k] || {}; walk(O[k], P[k]); } else O[k] = lerp(O[k] ?? 0, P[k], x); } }; walk(o, part); return o; }

export const POSES = {
  stand: Z(),
  sit: { ...Z(), lL: { fwd: 90, knee: 90 }, lR: { fwd: 90, knee: 90 }, aL: { fwd: 24, out: 10, elb: 36 }, aR: { fwd: 24, out: 10, elb: 36 } },
  lie: { ...Z(), aL: { fwd: 0, out: 8, elb: 0 }, aR: { fwd: 0, out: 8, elb: 0 } },
};
// Gesture overlays (arms/head only unless noted). Designed to stay outside the body (verified by the clip scan).
export const GESTURES = {
  point:      { aR: { fwd: 85, out: 4, elb: 0 } },
  point_up:   { aR: { fwd: 165, out: 10, elb: 0 } },
  wave:       { aR: { fwd: 150, out: 35, elb: 25 } },            // + waggle in animate
  arms_up:    { aL: { fwd: 165, out: 20, elb: 15 }, aR: { fwd: 165, out: 20, elb: 15 } },
  shrug:      { aL: { fwd: 25, out: 40, elb: 70 }, aR: { fwd: 25, out: 40, elb: 70 }, head: { roll: 8 } },
  hands_hips: { aL: { fwd: -12, out: 34, elb: 38 }, aR: { fwd: -12, out: 34, elb: 38 } },
  cross_arms: { aL: { fwd: 62, out: 12, elb: 95 }, aR: { fwd: 52, out: 12, elb: 105 } },
  think:      { aR: { fwd: 70, out: 18, elb: 115 }, head: { pitch: -8, roll: 6 } },
  facepalm:   { aR: { fwd: 95, out: 12, elb: 120 }, head: { pitch: 18 } },
  hold:       { aR: { fwd: 38, out: 8, elb: 62 } },
  hold_up:    { aR: { fwd: 120, out: 10, elb: 20 } },
  hold_both:  { aL: { fwd: 45, out: 6, elb: 55 }, aR: { fwd: 45, out: 6, elb: 55 } },
  fist_bump:  { aR: { fwd: 85, out: 0, elb: 10 } },
  clap:       { aL: { fwd: 70, out: 0, elb: 40 }, aR: { fwd: 70, out: 0, elb: 40 } },
  celebrate:  { aL: { fwd: 160, out: 30, elb: 30 }, aR: { fwd: 160, out: 30, elb: 30 } },
  scared:     { aL: { fwd: 90, out: 20, elb: 90 }, aR: { fwd: 90, out: 20, elb: 90 }, lean: -8 },
  explain:    { aR: { fwd: 45, out: 22, elb: 65 }, aL: { fwd: 20, out: 12, elb: 30 } },
  present:    { aL: { fwd: 70, out: 45, elb: 15 }, aR: { fwd: 70, out: 45, elb: 15 } },
  nod: { head: { pitch: 12 } }, shake_head: { head: { yaw: 0 } }, look_down: { head: { pitch: 22 } }, look_up: { head: { pitch: -25 } },
  eat:        { aR: { fwd: 70, out: 10, elb: 110 } },
  phone:      { aR: { fwd: 55, out: 6, elb: 95 }, head: { pitch: 15 } },
  stretch:    { aL: { fwd: 175, out: 15, elb: 0 }, aR: { fwd: 175, out: 15, elb: 0 }, lean: -6 },
};

export function applyPose(a, p) {
  // six-part body: limbs are rigid, so an elbow bend in a pose lifts the whole arm a bit further instead; knees stay straight
  const arm = (A, E, s, sign) => { A.rotation.set(-Math.min(175, s.fwd + Math.max(0, s.elb || 0) * 0.45) * D, 0, sign * -(s.out) * D); E.rotation.set(0, 0, 0); };
  arm(a.armL, a.elbowL, p.aL, 1); arm(a.armR, a.elbowR, p.aR, -1);
  a.legL.rotation.set(-p.lL.fwd * D, 0, 0); a.kneeL.rotation.set(0, 0, 0); a.legR.rotation.set(-p.lR.fwd * D, 0, 0); a.kneeR.rotation.set(0, 0, 0);
  a.head.rotation.set(p.head.pitch * D, p.head.yaw * D, p.head.roll * D); a.hip.rotation.set(p.lean * D, (p.twist || 0) * D, 0); a.hip.position.y = 2 + (p.bob || 0);
}
// locomotion cycles (phase in radians); return full poses
export function walkPose(ph, style = 'walk') {
  const s = Math.sin(ph), c = Math.cos(ph); const p = Z();
  if (style === 'run') { p.aL = { fwd: -s * 55, out: 8, elb: 85 }; p.aR = { fwd: s * 55, out: 8, elb: 85 }; p.lL = { fwd: s * 50, knee: Math.max(0, -Math.sin(ph - 0.9)) * 100 }; p.lR = { fwd: -s * 50, knee: Math.max(0, Math.sin(ph - 0.9)) * 100 }; p.lean = 14; p.bob = Math.abs(c) * 0.28; p.twist = s * 6; }
  else if (style === 'tiptoe') { p.aL = { fwd: 40, out: 20, elb: 75 }; p.aR = { fwd: 40, out: 20, elb: 75 }; p.lL = { fwd: Math.max(0, s) * 55, knee: Math.max(0, s) * 80 }; p.lR = { fwd: Math.max(0, -s) * 55, knee: Math.max(0, -s) * 80 }; p.bob = Math.abs(s) * 0.2; p.lean = 10; p.head = { yaw: Math.sin(ph * 0.5) * 25, pitch: 0, roll: 0 }; }
  else if (style === 'sneak') { p.aL = { fwd: 75, out: 10, elb: 60 }; p.aR = { fwd: 20, out: 10, elb: 50 }; p.lL = { fwd: s * 28 + 18, knee: 40 + Math.max(0, -s) * 30 }; p.lR = { fwd: -s * 28 + 18, knee: 40 + Math.max(0, s) * 30 }; p.lean = 24; p.bob = -0.28 + Math.abs(c) * 0.06; }
  else { p.aL = { fwd: -s * 30, out: 7, elb: 18 }; p.aR = { fwd: s * 30, out: 7, elb: 18 }; p.lL = { fwd: s * 30, knee: Math.max(0, -Math.sin(ph - 0.6)) * 45 }; p.lR = { fwd: -s * 30, knee: Math.max(0, Math.sin(ph - 0.6)) * 45 }; p.bob = Math.abs(c) * 0.12; p.twist = s * 4; }
  return p;
}
export function handPos(a, side = 'R') { const E = side === 'L' ? a.elbowL : a.elbowR; E.updateMatrixWorld(true); return E.localToWorld(V(0, -0.98, 0.5)); }
export function headPos(a) { a.head.updateMatrixWorld(true); return a.head.localToWorld(V(0, 0.65, 0)); }
export function attachToHand(prop, a, side = 'R', offset = V(0, 0, 0.1), rot = [0, 0, 0]) {
  const E = side === 'L' ? a.elbowL : a.elbowR; E.updateMatrixWorld(true);
  // grip: the prop's near face sinks a little into the fist, centred on the fist (no floating, no hovering gap)
  const key = rot.join(','); if (!prop.userData._grip || prop.userData._grip.key !== key) {
    const p0 = prop.position.clone(), q0 = prop.quaternion.clone(), par = prop.parent; prop.position.set(0, 0, 0); prop.quaternion.setFromEuler(new THREE.Euler(...rot)); prop.updateMatrixWorld(true);
    const bb = new THREE.Box3(); prop.traverse(m => { if (m.isMesh) { m.geometry.computeBoundingBox(); bb.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)); } });
    if (par) { prop.position.copy(p0); prop.quaternion.copy(q0); }
    const c = bb.getCenter(V()), sz = bb.getSize(V()); prop.userData._grip = { key, local: V(-c.x, -1.0 - c.y, 0.46 + sz.z / 2 - 0.2 - c.z), sz, c }; }
  if (prop.userData.upright) { // books, cups, phones stay level: only the body's heading turns them, the fist just carries them
    const hand = E.localToWorld(V(0, -0.95, 0)); const yaw = a.g.rotation.y; const fwd = V(Math.sin(yaw), 0, Math.cos(yaw)); const g2 = prop.userData._grip;
    const hipY = a.hip.getWorldPosition(V()).y - a.g.position.y; if (a.posture === 'sit' || hipY < 1.8 * a.scale) { // seated (or getting up): the object rests flat on the lap, under the hand
      prop.quaternion.setFromEuler(new THREE.Euler(0, yaw, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...(prop.userData.lapRot || [-Math.PI / 2, 0, 0]))));
      prop.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(prop); const hgt = bb.max.y - bb.min.y;
      prop.position.copy(hand).addScaledVector(fwd, 0.15).add(V(0, -0.3 - hgt / 2 + 0.16, 0)); prop.position.y = Math.max(prop.position.y, a.hip.getWorldPosition(V()).y + 0.52 * a.scale + hgt / 2 + 0.03); }
    else { prop.position.copy(hand).addScaledVector(fwd, 0.22).add(V(0, g2.sz.y / 2 - 0.3 - g2.c.y, 0)); // gripped by its lower edge, right in the fist
      prop.quaternion.setFromEuler(new THREE.Euler(0, Math.atan2(fwd.x, fwd.z), 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot))); }
    prop.traverse(m => { if (m.isMesh) m.userData.heldBy = a.name; }); return; }
  prop.position.copy(E.localToWorld(prop.userData._grip.local.clone().add(offset).sub(V(0, 0, 0.1)))); const q = new THREE.Quaternion(); E.getWorldQuaternion(q);
  prop.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot))); prop.traverse(m => { if (m.isMesh) m.userData.heldBy = a.name; });
}
export function setFace(a, kind, mouth, blink, look = [0, 0]) { const t = faceTex(kind, mouth, a.o.skin, faceOpts(a.o, { blink, lookX: look[0], lookY: look[1] })); if (a.faceM.map !== t) { a.faceM.map = t; a.faceM.needsUpdate = true; } }
