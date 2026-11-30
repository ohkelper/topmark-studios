// Original paper-cutout cartoon characters: tall egg-shaped heads, sleepy heavy-lidded eyes, thick brows, big blush,
// tiny bodies with noodle arms and legs, brown ink lines. (The white sticker edge is added by the director.)
// draw(ctx, P) draws one character with its feet at (0,0). P = pose + face for this drawing:
//   { f facing -1..1, lean, bob, sit 0..1, seatH, floorSit, lie 0..1, squash, armL:[upper, fore], armR:[upper, fore], legL:[hip, knee], legR,
//     headTilt, headDy, lookX, lookY, mouth 0..1 (lip sync), talking, emotion, blink, boil (drawing number), prop {name, draw} }
// Arm angles: 0 = hanging down, PI/2 = straight out (forward when side-on), PI = up, negative = across the body.
import { inked, inkLine, rr, ell, poly, shade, mix, dots, INK, hash, cl, lerp } from './core.js';

const PRESETS = {
  man:      { h: 'adultM', skin: '#f6c9a6', hair: 'side', hairC: '#4a2a17', shirt: '#4f7fd6', pants: '#3b3f5c', shoes: '#3a2416', longSleeve: true },
  woman:    { h: 'adultF', skin: '#f3c3a0', hair: 'bob', hairC: '#6b3a1f', shirt: '#e0607e', pants: '#43355e', shoes: '#5a2d3a', female: true, longSleeve: true },
  boy:      { h: 'kid', skin: '#f6c9a6', hair: 'tuft', hairC: '#5a3219', shirt: '#f2a541', pants: '#3c5a8a', shoes: '#c0392b' },
  girl:     { h: 'kid', skin: '#f3c3a0', hair: 'ponytail', hairC: '#7a3e1d', shirt: '#9b6bd6', pants: '#3c5a8a', shoes: '#ffffff', female: true, skirt: true },
  oldman:   { h: 'elder', skin: '#f1c19c', hair: 'bald', hairC: '#e6e2dc', shirt: '#8aa16a', pants: '#5c4636', shoes: '#3a2416', glasses: true, mustache: true, longSleeve: true },
  oldwoman: { h: 'elderF', skin: '#f1c19c', hair: 'bun', hairC: '#dcd8d2', shirt: '#4e8f7a', pants: '#6d4c7d', shoes: '#4a2a3a', female: true, glasses: true, longSleeve: true, skirt: true, shawl: '#e8d5a8' },
  kid:      { h: 'kid', skin: '#f6c9a6', hair: 'tuft', hairC: '#4a2a17', shirt: '#4dabf7', pants: '#2b3a67', shoes: '#e8553f' },
  student:  { h: 'teen', skin: '#d9a07a', hair: 'curly', hairC: '#2a1a10', shirt: '#5fbf6a', pants: '#364fc7', shoes: '#f8f9fa' },
  sister:   { h: 'kid', skin: '#f3c3a0', hair: 'ponytail', hairC: '#6b3a1f', shirt: '#f06595', pants: '#7048e8', shoes: '#ffffff', female: true, skirt: true },
  friend:   { h: 'kid', skin: '#e3ad84', hair: 'tuft', hairC: '#7a4a1e', shirt: '#ffd43b', pants: '#495057', shoes: '#339af0', hat: 'cap', capC: '#e03131' },
  mom:      { h: 'adultF', skin: '#e9b58f', hair: 'bob', hairC: '#4a2a12', shirt: '#e64980', pants: '#343a40', shoes: '#862e9c', female: true, longSleeve: true },
  dad:      { h: 'adultM', skin: '#f6c9a6', hair: 'side', hairC: '#3a2210', shirt: '#339af0', pants: '#5c4033', shoes: '#2a1a10', stubble: true, longSleeve: true },
  teacher:  { h: 'adultF', skin: '#d9a07a', hair: 'bun', hairC: '#2b1a0e', shirt: '#7950f2', pants: '#495057', shoes: '#2a1a10', female: true, glasses: true, longSleeve: true },
  grandpa:  { h: 'elder', skin: '#f1c19c', hair: 'bald', hairC: '#e9ecef', shirt: '#94d82d', pants: '#5c4033', shoes: '#5c4033', glasses: true, mustache: true, longSleeve: true },
  grandma:  { h: 'elderF', skin: '#e9b58f', hair: 'bun', hairC: '#dee2e6', shirt: '#da77f2', pants: '#5f3dc4', shoes: '#862e9c', female: true, glasses: true, longSleeve: true, shawl: '#fff3bf', skirt: true },
  boss:     { h: 'adultM', skin: '#d9a07a', hair: 'side', hairC: '#1a110b', shirt: '#ffffff', pants: '#343a40', shoes: '#111', coat: '#343a40', tie: '#e03131', longSleeve: true },
  imam:     { h: 'adultM', skin: '#d9a07a', hair: 'buzz', hairC: '#1d120c', shirt: '#f8f9fa', pants: '#f8f9fa', shoes: '#5c4033', beard: true, robe: true, hat: 'kufi', longSleeve: true },
};
// costumes for story roles: they override the preset, the screenplay's own outfit colours override the costume
const ROLES = {
  chef:      { hat: 'chef', shirt: '#f8f9fa', apron: '#ffffff', neck: '#e8553f', pants: '#3b3f5c', longSleeve: true },
  baker:     { hat: 'chef', shirt: '#f4ead7', apron: '#7a4b2a', neck: '#e8553f', longSleeve: true },
  prisoner:  { hat: 'beanieStripe', shirt: '#f4f1ea', stripes: '#2b2b2b', pants: '#f4f1ea', pantStripes: true, longSleeve: true },
  soldier:   { hat: 'army', shirt: '#6b7d45', pants: '#56663a', belt: '#4a3a22', shoes: '#2a1a10', longSleeve: true },
  king:      { hat: 'crown', shirt: '#c0392b', robe: true, fur: '#f8f4ea', pants: '#c0392b', shoes: '#4a2a17', longSleeve: true },
  queen:     { hat: 'crown', shirt: '#7b3fb5', robe: true, fur: '#f8f4ea', pants: '#7b3fb5', female: true, longSleeve: true },
  knight:    { hat: 'knight', shirt: '#b8c0c8', armor: true, pants: '#8d969e', shoes: '#6b737a', longSleeve: true },
  scientist: { hat: 'goggles', coat: '#f8f9fa', coatOpen: true, shirt: '#74c0fc', longSleeve: true },
  doctor:    { coat: '#f8f9fa', coatOpen: true, shirt: '#8ce0c0', stethoscope: true, longSleeve: true },
  pirate:    { hat: 'tricorne', shirt: '#f4f1ea', stripes: '#c0392b', patch: true, pants: '#2b3a67', belt: '#3a2416', longSleeve: true },
  farmer:    { hat: 'straw', shirt: '#e8553f', overalls: '#3d6fb6', longSleeve: false },
  painter:   { hat: 'beret', shirt: '#f4ead7', apron: '#5c7cfa', paint: true, longSleeve: true },
  worker:    { hat: 'hardhat', shirt: '#4f7fd6', vest: '#ff8c1a', pants: '#3b3f5c', longSleeve: true },
  police:    { hat: 'police', shirt: '#2b4c8c', pants: '#1f2f55', badge: true, longSleeve: true },
  explorer:  { hat: 'pith', shirt: '#c9b27c', pants: '#8a7550', belt: '#5c4033', longSleeve: false },
  sailor:    { hat: 'sailor', shirt: '#f8f9fa', stripes: '#2b4c8c', pants: '#2b4c8c', neck: '#2b4c8c' },
  judge:     { hat: 'wig', shirt: '#1f1f24', robe: true, pants: '#1f1f24', longSleeve: true },
  merchant:  { hat: 'flatcap', shirt: '#e9d8b4', vest: '#7a4b2a', apron: '#e0c9a0', longSleeve: true },
  jester:    { hat: 'jester', shirt: '#c0392b', half: '#f2c94c', pants: '#2f9e44', longSleeve: true },
  student:   { shirt: '#ffffff', tie: '#2b4c8c', vest: '#2b4c8c', pants: '#3b3f5c', longSleeve: true },
  // Norse people: a round iron helmet (no horns: real Viking helmets never had them), tunic, fur vest, belt
  viking:     { hat: 'viking', beard: true, glasses: false, mustache: false, hair: 'long', shirt: '#8c4a32', vest: '#a38866', belt: '#3a2416', pants: '#6b5a45', shoes: '#3a2416', longSleeve: true },
  norsewoman: { hair: 'ponytail', glasses: false, shirt: '#e9dcc0', apron: '#3d6355', belt: '#7a4b2a', pants: '#3d6355', shoes: '#5c4033', skirt: true, longSleeve: true },
  norsekid:   { glasses: false, shirt: '#8a9a5b', belt: '#5c4033', pants: '#6b5a45', shoes: '#4a3a22', longSleeve: true },
};
const BODY = { // head width/height (egg), torso height/width, legs, arm, limb width
  kid:    { hw: 118, hh: 152, torso: 66, tw: 64, leg: 66, arm: 66, lw: 10 },
  teen:   { hw: 122, hh: 160, torso: 80, tw: 70, leg: 84, arm: 78, lw: 10 },
  adultF: { hw: 124, hh: 168, torso: 98, tw: 80, leg: 104, arm: 92, lw: 11 },
  adultM: { hw: 132, hh: 174, torso: 106, tw: 92, leg: 110, arm: 98, lw: 12 },
  elder:  { hw: 130, hh: 168, torso: 98, tw: 92, leg: 92, arm: 90, lw: 12 },
  elderF: { hw: 126, hh: 164, torso: 94, tw: 88, leg: 88, arm: 86, lw: 11 },
};
export const PRESET_NAMES = Object.keys(PRESETS);
export const ROLE_NAMES = Object.keys(ROLES);
let LIGHT = 1;

export function makeCharacter(id, preset, outfit = {}, role = null) {
  const base = PRESETS[preset] || PRESETS.man; const o = { ...base, ...(ROLES[role] || {}) };
  if (ROLES[role]?.hat) o.hat = ROLES[role].hat;
  if (outfit.skin) o.skin = outfit.skin; if (outfit.shirt) o.shirt = outfit.shirt; if (outfit.pants) o.pants = outfit.pants; if (outfit.hair) o.hairC = outfit.hair;
  if (outfit.hat === 'kufi') o.hat = 'kufi'; else if (outfit.hat === 'cap') { o.hat = 'cap'; o.capC = outfit.cap || o.capC || '#2f7de1'; } else if (outfit.hat === null && !role) o.hat = null;
  if (outfit.hijab) o.hijab = outfit.hijab; else if (outfit.hijab === null) o.hijab = null;
  const B = { ...BODY[o.h] }; B.hr = B.hh / 2; // half the head height: used for framing
  const height = B.leg + B.torso + B.hh * 0.92;
  const ch = { id, preset, role, o, B, height, headR: B.hr, seed: hash(id.length * 7.3 + id.charCodeAt(0)) };
  ch.draw = (ctx, P) => drawCharacter(ctx, ch, P);
  ch.headAt = P => headCenter(ch, P);
  return ch;
}

function hipHeight(ch, P) { const { B } = ch; const stand = -B.leg + (P.bob || 0); if (!P.sit) return stand; const seat = -(P.seatH ?? B.leg); return lerp(stand, seat, P.sit); }
function headCenter(ch, P) { const { B } = ch; const sh = hipHeight(ch, P) - B.torso; return [0, sh - B.hh * 0.42 + (P.headDy || 0)]; }

function drawCharacter(ctx, ch, P) {
  const { o, B } = ch; const f = P.f || 0; ctx.save();
  LIGHT = f < 0 ? -1 : 1; if (f < 0) ctx.scale(-1, 1); const af = Math.abs(f); const side = af >= 0.75;
  if (P.squash) ctx.scale(1 + P.squash * 0.5, 1 - P.squash);
  if (!P.lie && !P.air) { ctx.fillStyle = 'rgba(40,20,10,0.22)'; ctx.beginPath(); ctx.ellipse(0, 2, B.tw * 0.75, 11, 0, 0, 7); ctx.fill(); }
  if (P.air) { ctx.fillStyle = 'rgba(40,20,10,0.15)'; ctx.beginPath(); ctx.ellipse(0, P.air, B.tw * 0.55, 9, 0, 0, 7); ctx.fill(); }
  const hipY = hipHeight(ch, P); const lean = P.lean || 0;
  const tw = B.tw * (side ? 0.78 : 1 - 0.18 * af); const shY = hipY - B.torso;
  const upper = fn => { ctx.save(); ctx.translate(0, hipY); ctx.rotate(lean); ctx.translate(0, -hipY); fn(); ctx.restore(); };
  const shoulders = side ? [[-4, shY + 12], [4, shY + 12]] : [[-(tw / 2 - 5) + f * 5, shY + 12], [(tw / 2 - 5) + f * 3, shY + 12]];
  const hips = side ? [[-3, hipY], [3, hipY]] : [[-tw * 0.2 + f * 3, hipY], [tw * 0.2 + f * 3, hipY]];
  const sleeve = o.coat || (o.robe ? o.shirt : o.shirt);
  const lw = 3.6; // ink width
  const arm = (k, A, far) => { const [sx0, sy0] = shoulders[k]; const out = side ? 1 : (k ? 1 : -1); const up = B.arm * 0.5, lo = B.arm * 0.5;
    const ex = sx0 + Math.sin(A[0]) * up * out, ey = sy0 + Math.cos(A[0]) * up; const hx = ex + Math.sin(A[1]) * lo * out, hy = ey + Math.cos(A[1]) * lo;
    const tint = c => far ? shade(c, -0.15) : c; const sc = o.half && k === 0 ? o.half : sleeve;
    inkLine(ctx, [[sx0, sy0], [ex, ey]], B.lw + 2, tint(sc), lw);
    inkLine(ctx, [[ex, ey], [hx, hy]], B.lw, tint(o.longSleeve ? sc : o.skin), lw);
    return [hx, hy]; };
  const hand = (hx, hy, far) => inked(ctx, ell(hx, hy, B.lw * 0.95, B.lw * 0.95), far ? shade(o.skin, -0.12) : o.skin, { shadow: false, lw });
  const sit34 = P.sit > 0.5 && !side && af >= 0.25;
  const leg = (k, L, far) => { const [hx0, hy0] = hips[k]; const out = side || sit34 ? 1 : (k ? 1 : -1); const th = B.leg * 0.5, shn = B.leg * 0.5 - 6;
    const pc = far ? shade(o.pants, -0.15) : (o.half && k === 1 ? o.half : o.pants); let kx, ky, fx, fy;
    if (P.floorSit) { kx = hx0 + th * 0.95; ky = hy0 + 4; fx = hx0 + th * 0.25; fy = hy0 + 10; inkLine(ctx, [[hx0, hy0], [kx, ky], [fx, fy]], B.lw + 2, pc, lw); inked(ctx, ell(fx, fy + 2, 14, 8), o.shoes, { shadow: false, lw }); return; }
    if (P.sit > 0.5 && !side && !sit34) { kx = hx0 + out * 5; ky = hy0 + 10; fx = kx; fy = Math.min(0, ky + B.leg * 0.6); inked(ctx, ell(hx0 + out * 3, hy0 + 5, B.lw, 12), pc, { shadow: false, lw }); inkLine(ctx, [[kx, ky], [fx, fy - 6]], B.lw + 1, pc, lw); }
    else { const a1 = (L[0] || 0), a2 = a1 - (L[1] || 0); kx = hx0 + Math.sin(a1) * th * out; ky = hy0 + Math.cos(a1) * th; fx = kx + Math.sin(a2) * shn * out; fy = ky + Math.cos(a2) * shn;
      if (P.sit > 0.5) fy = B.leg < 80 ? Math.min(0, fy) : 0;
      inkLine(ctx, [[hx0, hy0], [kx, ky], [fx, fy - 5]], B.lw + 2, pc, lw);
      if (o.pantStripes) { ctx.save(); ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = 2.5; for (let q = 0.2; q < 1; q += 0.25) { const x = lerp(hx0, fx, q), y = lerp(hy0, fy, q); ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y); ctx.stroke(); } ctx.restore(); } }
    const toe = side ? 1 : out * 0.3; inked(ctx, c => c.ellipse(fx + toe * 8, fy - 4, side ? 17 : 13, 8.5, 0, 0, 7), far ? shade(o.shoes, -0.2) : o.shoes, { shadow: false, lw }); };
  const torso = () => {
    const top = shY, bot = hipY + 8, bw = tw * (o.female ? 0.95 : 0.98);
    if (o.robe) { inked(ctx, poly([[-tw / 2 + 2, top + 6], [tw / 2 - 2, top + 6], [tw / 2 + 12, -10], [-tw / 2 - 12, -10]]), o.shirt, { w: tw, h: -top, sdx: -0.18 * LIGHT, sdy: 0, tone: false, lw });
      if (o.fur) { inked(ctx, rr(-tw / 2 - 4, top - 2, tw + 8, 22, 10), o.fur, { shadow: false, lw }); inkLine(ctx, [[-tw / 2 + 4, -12], [tw / 2 - 4, -12]], 7, o.fur, lw); } return; }
    if (o.skirt) inked(ctx, poly([[-bw / 2, hipY - 18], [bw / 2, hipY - 18], [bw / 2 + 14, hipY + 24], [-bw / 2 - 14, hipY + 24]]), o.pants, { shadow: false, lw });
    else inked(ctx, rr(-bw / 2, hipY - 22, bw, 32, 8), o.pants, { shadow: false, lw });
    const body = c => { c.moveTo(-tw / 2 + 10, top); c.quadraticCurveTo(-tw / 2, top + 2, -tw / 2, top + 18); c.lineTo(-bw / 2, bot - 10); c.quadraticCurveTo(-bw / 2, bot, -bw / 2 + 10, bot); c.lineTo(bw / 2 - 10, bot); c.quadraticCurveTo(bw / 2, bot, bw / 2, bot - 10); c.lineTo(tw / 2, top + 18); c.quadraticCurveTo(tw / 2, top + 2, tw / 2 - 10, top); c.closePath(); };
    inked(ctx, body, o.shirt, { w: tw, h: bot - top, sdx: -0.16 * LIGHT, sdy: -0.06, tone: false, lw, shadowColor: shade(o.shirt, -0.1) });
    ctx.save(); ctx.beginPath(); body(ctx); ctx.clip(); const cx = f * tw * 0.1;
    if (o.stripes) { ctx.fillStyle = o.stripes; for (let y = top + 10; y < bot; y += 18) ctx.fillRect(-tw, y, tw * 2, 8); }
    if (o.half) { ctx.fillStyle = o.half; ctx.fillRect(cx, top, tw, bot - top); }
    if (o.overalls) { ctx.fillStyle = o.overalls; ctx.fillRect(-bw / 2, top + (bot - top) * 0.4, bw, bot); ctx.fillRect(cx - tw * 0.28, top + 4, tw * 0.56, bot); }
    if (o.armor) { ctx.strokeStyle = shade(o.shirt, -0.3); ctx.lineWidth = 3; for (let y = top + 22; y < bot; y += 20) { ctx.beginPath(); ctx.moveTo(-tw, y); ctx.quadraticCurveTo(cx, y + 8, tw, y); ctx.stroke(); } }
    ctx.restore();
    if (o.overalls) for (const s of [-1, 1]) inkLine(ctx, [[cx + s * tw * 0.24, top + 6], [cx + s * tw * 0.3, top - 1]], 5, o.overalls, 2.5);
    if (o.vest) for (const s of [-1, 1]) inked(ctx, poly([[s * (tw / 2), top + 10], [cx + s * 6, top + 4], [cx + s * 10, bot - 2], [s * bw / 2, bot - 2]]), o.vest, { shadow: false, lw });
    if (o.coat) for (const s of [-1, 1]) inked(ctx, poly([[s * (tw / 2 + 3), top + 6], [cx + s * (o.coatOpen ? 12 : 2), top + 2], [cx + s * (o.coatOpen ? 16 : 2), bot + 14], [s * (bw / 2 + 6), bot + 14]]), o.coat, { shadow: false, lw });
    if (o.apron) inked(ctx, c => { c.moveTo(cx - tw * 0.3, top + 16); c.lineTo(cx + tw * 0.3, top + 16); c.lineTo(cx + tw * 0.42, bot + 26); c.quadraticCurveTo(cx, bot + 32, cx - tw * 0.42, bot + 26); c.closePath(); }, o.apron, { shadow: false, lw });
    if (o.apron && o.paint) for (let q = 0; q < 4; q++) inked(ctx, ell(cx - 10 + q * 7, top + 40 + (q % 2) * 14, 4, 4), ['#e03131', '#ffd43b', '#2f9e44', '#1971c2'][q], { shadow: false, lw: 0 });
    if (o.belt) inked(ctx, rr(-bw / 2 - 1, bot - 16, bw + 2, 9, 2), o.belt, { shadow: false, lw: 2.5 });
    if (o.tie) inked(ctx, poly([[cx - 5, top + 3], [cx + 5, top + 3], [cx + 7, top + 40], [cx, top + 50], [cx - 7, top + 40]]), o.tie, { shadow: false, lw: 2.5 });
    if (o.neck) inked(ctx, poly([[cx - 16, top - 2], [cx + 16, top - 2], [cx, top + 18]]), o.neck, { shadow: false, lw: 3 });
    if (o.shawl) inked(ctx, c => { c.moveTo(-tw / 2 - 5, top + 22); c.quadraticCurveTo(cx, top + 48, tw / 2 + 5, top + 22); c.lineTo(tw / 2 - 4, top); c.lineTo(-tw / 2 + 4, top); c.closePath(); }, o.shawl, { shadow: false, lw });
    if (o.badge) inked(ctx, c => { for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 4 : 9; c.lineTo(cx + tw * 0.22 + Math.cos(a) * r, top + 22 + Math.sin(a) * r); } c.closePath(); }, '#f2c94c', { shadow: false, lw: 2 });
    if (o.stethoscope) { ctx.strokeStyle = '#495057'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(cx - 14, top + 2); ctx.quadraticCurveTo(cx - 16, top + 36, cx, top + 40); ctx.quadraticCurveTo(cx + 16, top + 36, cx + 14, top + 2); ctx.stroke(); inked(ctx, ell(cx, top + 44, 6, 6), '#adb5bd', { shadow: false, lw: 2.5 }); }
  };
  const head = () => { const [hx, hy] = headCenter(ch, P); ctx.save(); ctx.translate(hx, hy); ctx.rotate(P.headTilt || 0); drawHead(ctx, ch, P, f, af, lw); ctx.restore(); };
  const hR = P.armR || [0.1, 0.1], hL = P.armL || [0.1, 0.1];
  const overHead = A => A[1] < -1.9 || A[0] < -1.2;
  if (side) {
    upper(() => { const [hx, hy] = arm(0, hL, true); hand(hx, hy, true); });
    leg(0, P.legL || [0, 0], true); leg(1, P.legR || [0, 0], false);
    upper(() => { torso(); if (!overHead(hR)) { head(); const [hx, hy] = arm(1, hR, false); propAt(ctx, P, hx, hy); hand(hx, hy); } else { head(); const [hx, hy] = arm(1, hR, false); propAt(ctx, P, hx, hy); hand(hx, hy); } });
  } else {
    leg(0, P.legL || [0, 0], false); leg(1, P.legR || [0, 0], false);
    upper(() => { torso(); const pend = [];
      for (const [k, A] of [[0, hL], [1, hR]]) { if (overHead(A)) { pend.push([k, A]); continue; } const [hx, hy] = arm(k, A, false); if (k === 1) propAt(ctx, P, hx, hy); hand(hx, hy); }
      head(); for (const [k, A] of pend) { const [hx, hy] = arm(k, A, false); if (k === 1) propAt(ctx, P, hx, hy); hand(hx, hy); } });
  }
  ctx.restore();
}
function propAt(ctx, P, hx, hy) { if (!P.prop) return; ctx.save(); ctx.translate(hx, hy - 3); ctx.scale(0.78, 0.78); P.prop.draw(ctx); ctx.restore(); }

/* ---------------- head: egg shape, hair, hats, face ---------------- */
function egg(w, h) { return c => { c.moveTo(0, -h / 2); c.bezierCurveTo(w * 0.4, -h / 2, w / 2, -h * 0.16, w / 2, h * 0.1); c.bezierCurveTo(w / 2, h * 0.38, w * 0.3, h / 2, 0, h / 2); c.bezierCurveTo(-w * 0.3, h / 2, -w / 2, h * 0.38, -w / 2, h * 0.1); c.bezierCurveTo(-w / 2, -h * 0.16, -w * 0.4, -h / 2, 0, -h / 2); c.closePath(); }; }
// x of the egg's edge at height y (for hair that hugs the head)
function eggX(w, h, y) { const u = cl((y + h / 2) / h); const prof = u < 0.6 ? Math.sin(u / 0.6 * Math.PI / 2) : Math.cos((u - 0.6) / 0.4 * Math.PI / 2 * 0.92); return (w / 2) * Math.max(0.12, prof); }

function drawHead(ctx, ch, P, f, af, lw) {
  const { o, B } = ch; const w = B.hw, h = B.hh; const fx = Math.min(af, 0.75) * w * 0.2;
  const headPath = egg(w, h);
  // behind the head
  if (o.hijab) inked(ctx, c => { c.moveTo(0, -h * 0.6); c.bezierCurveTo(w * 0.7, -h * 0.6, w * 0.68, h * 0.1, w * 0.7, h * 0.55); c.lineTo(-w * 0.7, h * 0.55); c.bezierCurveTo(-w * 0.68, h * 0.1, -w * 0.7, -h * 0.6, 0, -h * 0.6); c.closePath(); }, o.hijab, { shadow: false, lw });
  else if (o.hair === 'long') inked(ctx, rr(-w * 0.56, -h * 0.4, w * 1.12, h * 0.95, w * 0.3), o.hairC, { shadow: false, lw });
  else if (o.hair === 'bob') inked(ctx, rr(-w * 0.58, -h * 0.46, w * 1.16, h * 0.78, w * 0.32), o.hairC, { shadow: false, lw });
  else if (o.hair === 'ponytail') { ctx.save(); ctx.rotate(-0.18 + Math.sin((P.boil || 0) * 0.8) * 0.04); inked(ctx, c => { c.moveTo(-w * 0.35, -h * 0.36); c.quadraticCurveTo(-w * 1.05, -h * 0.3, -w * 0.78, h * 0.3); c.quadraticCurveTo(-w * 0.62, -h * 0.05, -w * 0.3, -h * 0.12); c.closePath(); }, o.hairC, { shadow: false, lw }); ctx.restore(); }
  else if (o.hair === 'bun' && !o.hat) inked(ctx, ell(-w * 0.44, -h * 0.34, w * 0.2, w * 0.2), o.hairC, { shadow: false, lw });
  if (o.hat === 'jester') for (const s of [-1, 1]) { inked(ctx, c => { c.moveTo(s * w * 0.1, -h * 0.42); c.quadraticCurveTo(s * w * 0.7, -h * 0.75, s * w * 0.72, -h * 0.25); c.lineTo(s * w * 0.4, -h * 0.3); c.closePath(); }, s < 0 ? '#c0392b' : '#f2c94c', { shadow: false, lw }); inked(ctx, ell(s * w * 0.72, -h * 0.22, 8, 8), '#f2c94c', { shadow: false, lw: 2.5 }); }
  // the face
  inked(ctx, headPath, o.skin, { w, h, sdx: -0.1 * LIGHT, sdy: -0.05, lw: lw + 0.6, tone: false, shadowColor: mix(shade(o.skin, -0.08), '#e07a7a', 0.15) });
  if (o.beard) inked(ctx, c => { c.moveTo(-w * 0.48, h * 0.08); c.bezierCurveTo(-w * 0.45, h * 0.6, w * 0.45, h * 0.6, w * 0.48, h * 0.08); c.bezierCurveTo(w * 0.25, h * 0.3, -w * 0.25, h * 0.3, -w * 0.48, h * 0.08); c.closePath(); }, o.hairC, { shadow: false, lw });
  if (o.stubble) { ctx.save(); ctx.beginPath(); headPath(ctx); ctx.clip(); ctx.fillStyle = 'rgba(90,50,30,0.16)'; ctx.beginPath(); ctx.ellipse(fx, h * 0.36, w * 0.4, h * 0.17, 0, 0, 7); ctx.fill(); ctx.restore(); }
  // hair on top: hugs the egg
  const cap = (yb, c) => { c.moveTo(-eggX(w, h, yb) - 2, yb); c.bezierCurveTo(-w * 0.5, -h * 0.2, -w * 0.42, -h * 0.54, 0, -h * 0.54); c.bezierCurveTo(w * 0.42, -h * 0.54, w * 0.5, -h * 0.2, eggX(w, h, yb) + 2, yb); };
  if (o.hijab) inked(ctx, c => { c.moveTo(-w * 0.52, h * 0.2); c.bezierCurveTo(-w * 0.62, -h * 0.62, w * 0.62, -h * 0.62, w * 0.52, h * 0.2); c.quadraticCurveTo(w * 0.42, -h * 0.28, fx, -h * 0.3); c.quadraticCurveTo(-w * 0.42, -h * 0.28, -w * 0.52, h * 0.2); c.closePath(); }, o.hijab, { shadow: false, lw });
  else if (o.hair === 'tuft') { inked(ctx, c => { cap(-h * 0.06, c); c.quadraticCurveTo(w * 0.3, -h * 0.3, w * 0.05 + fx * 0.3, -h * 0.26); c.quadraticCurveTo(-w * 0.25, -h * 0.34, -eggX(w, h, -h * 0.06) - 2, -h * 0.06); c.closePath(); }, o.hairC, { shadow: false, lw });
    if (!o.hat) inked(ctx, c => { c.moveTo(-w * 0.16, -h * 0.5); c.lineTo(-w * 0.2, -h * 0.66); c.lineTo(-w * 0.04, -h * 0.56); c.lineTo(w * 0.02, -h * 0.72); c.lineTo(w * 0.1, -h * 0.55); c.lineTo(w * 0.26, -h * 0.64); c.lineTo(w * 0.18, -h * 0.48); c.closePath(); }, o.hairC, { shadow: false, lw }); }
  else if (o.hair === 'side') inked(ctx, c => { cap(-h * 0.12, c); c.quadraticCurveTo(w * 0.2, -h * 0.36, -w * 0.08 + fx * 0.3, -h * 0.33); c.quadraticCurveTo(-w * 0.34, -h * 0.3, -eggX(w, h, -h * 0.12) - 2, -h * 0.12); c.closePath(); }, o.hairC, { shadow: false, lw });
  else if (o.hair === 'curly') inked(ctx, c => { for (let i = 0; i < 9; i++) { const a = Math.PI + 0.15 + i * (Math.PI - 0.3) / 8, x = Math.cos(a) * w * 0.47, y = Math.sin(a) * h * 0.48 - h * 0.04; c.moveTo(x + w * 0.15, y); c.arc(x, y, w * 0.15, 0, 7); } }, o.hairC, { shadow: false, lw });
  else if (o.hair === 'buzz') inked(ctx, c => { cap(-h * 0.2, c); c.quadraticCurveTo(0, -h * 0.4, -eggX(w, h, -h * 0.2) - 2, -h * 0.2); c.closePath(); }, o.hairC, { shadow: false, lw: lw - 1 });
  else if (o.hair === 'bald') for (const s of [-1, 1]) inked(ctx, ell(s * w * 0.46, -h * 0.02, w * 0.08, h * 0.12, s * 0.2), o.hairC, { shadow: false, lw: lw - 1 });
  else if (['bob', 'long', 'ponytail', 'bun'].includes(o.hair)) inked(ctx, c => { cap(-h * 0.04, c); c.quadraticCurveTo(w * 0.36, -h * 0.36, fx * 0.4 + w * 0.06, -h * 0.3); c.quadraticCurveTo(-w * 0.3, -h * 0.4, -eggX(w, h, -h * 0.04) - 2, -h * 0.04); c.closePath(); }, o.hairC, { shadow: false, lw });
  if (!o.hijab) drawHat(ctx, o, w, h, fx, lw);
  drawFace(ctx, ch, P, fx, af, w, h);
}

function drawHat(ctx, o, w, h, fx, lw) {
  const top = -h / 2;
  switch (o.hat) {
    case 'kufi': inked(ctx, c => { c.moveTo(-w * 0.42, top + h * 0.16); c.bezierCurveTo(-w * 0.4, top - h * 0.06, w * 0.4, top - h * 0.06, w * 0.42, top + h * 0.16); c.quadraticCurveTo(0, top + h * 0.1, -w * 0.42, top + h * 0.16); c.closePath(); }, '#ffffff', { shadow: false, lw }); break;
    case 'cap': inked(ctx, c => { c.moveTo(-w * 0.46, top + h * 0.2); c.bezierCurveTo(-w * 0.46, top - h * 0.05, w * 0.46, top - h * 0.05, w * 0.46, top + h * 0.2); c.closePath(); }, o.capC, { shadow: false, lw }); inked(ctx, c => c.ellipse(w * 0.3 + fx, top + h * 0.2, w * 0.36, h * 0.05, 0, 0, 7), shade(o.capC, -0.15), { shadow: false, lw }); break;
    case 'chef': inked(ctx, c => { c.moveTo(-w * 0.34, top + h * 0.12); c.lineTo(-w * 0.36, top - h * 0.14); c.arc(-w * 0.2, top - h * 0.24, w * 0.2, Math.PI * 0.85, Math.PI * 1.75); c.arc(w * 0.02, top - h * 0.32, w * 0.22, Math.PI * 1.1, Math.PI * 1.9); c.arc(w * 0.22, top - h * 0.22, w * 0.2, Math.PI * 1.3, Math.PI * 0.2); c.lineTo(w * 0.34, top + h * 0.12); c.closePath(); }, '#ffffff', { w, h, sdx: -0.12, sdy: 0, tone: false, lw });
      inked(ctx, rr(-w * 0.37, top + h * 0.02, w * 0.74, h * 0.13, 6), '#f1f3f5', { shadow: false, lw }); break;
    case 'crown': inked(ctx, poly([[-w * 0.32, top + h * 0.1], [-w * 0.36, top - h * 0.16], [-w * 0.18, top - h * 0.02], [0, top - h * 0.22], [w * 0.18, top - h * 0.02], [w * 0.36, top - h * 0.16], [w * 0.32, top + h * 0.1]]), '#f2c94c', { shadow: false, lw });
      for (const [x, c2] of [[-w * 0.18, '#e03131'], [0, '#1971c2'], [w * 0.18, '#2f9e44']]) inked(ctx, ell(x, top + h * 0.04, 5, 5), c2, { shadow: false, lw: 2 }); break;
    case 'army': inked(ctx, c => { c.moveTo(-w * 0.52, top + h * 0.2); c.bezierCurveTo(-w * 0.5, top - h * 0.1, w * 0.5, top - h * 0.1, w * 0.52, top + h * 0.2); c.closePath(); }, '#56663a', { shadow: false, lw }); break;
    case 'knight': inked(ctx, c => { c.moveTo(-w * 0.55, top + h * 0.5); c.lineTo(-w * 0.55, top + h * 0.1); c.bezierCurveTo(-w * 0.5, top - h * 0.12, w * 0.5, top - h * 0.12, w * 0.55, top + h * 0.1); c.lineTo(w * 0.55, top + h * 0.5); c.lineTo(w * 0.4, top + h * 0.5); c.lineTo(w * 0.4, top + h * 0.22); c.lineTo(-w * 0.4, top + h * 0.22); c.lineTo(-w * 0.4, top + h * 0.5); c.closePath(); }, '#b8c0c8', { shadow: false, lw });
      inked(ctx, c => { c.moveTo(0, top - h * 0.05); c.quadraticCurveTo(w * 0.1, top - h * 0.3, -w * 0.2, top - h * 0.32); c.quadraticCurveTo(-w * 0.02, top - h * 0.18, 0, top - h * 0.05); }, '#e03131', { shadow: false, lw }); break;
    case 'goggles': inkLine(ctx, [[-w * 0.47, top + h * 0.2], [w * 0.47, top + h * 0.2]], 6, '#495057', 2.5); for (const s of [-1, 1]) inked(ctx, ell(s * w * 0.17 + fx * 0.5, top + h * 0.2, w * 0.13, h * 0.06), '#a5d8ff', { shadow: false, lw }); break;
    case 'tricorne': inked(ctx, c => { c.moveTo(-w * 0.62, top + h * 0.14); c.quadraticCurveTo(-w * 0.3, top - h * 0.2, 0, top - h * 0.12); c.quadraticCurveTo(w * 0.3, top - h * 0.2, w * 0.62, top + h * 0.14); c.quadraticCurveTo(0, top + h * 0.02, -w * 0.62, top + h * 0.14); c.closePath(); }, '#2b2b2b', { shadow: false, lw });
      inked(ctx, ell(0, top + h * 0.0, 9, 7), '#f8f9fa', { shadow: false, lw: 2 }); break;
    case 'straw': inked(ctx, c => c.ellipse(0, top + h * 0.14, w * 0.75, h * 0.07, 0, 0, 7), '#e9c46a', { shadow: false, lw }); inked(ctx, c => { c.moveTo(-w * 0.36, top + h * 0.12); c.bezierCurveTo(-w * 0.34, top - h * 0.16, w * 0.34, top - h * 0.16, w * 0.36, top + h * 0.12); c.closePath(); }, '#e9c46a', { shadow: false, lw }); inkLine(ctx, [[-w * 0.36, top + h * 0.08], [w * 0.36, top + h * 0.08]], 5, '#c0392b', 2); break;
    case 'beret': inked(ctx, c => { c.ellipse(-w * 0.08, top + h * 0.04, w * 0.5, h * 0.12, -0.15, 0, 7); }, '#c0392b', { shadow: false, lw }); inkLine(ctx, [[-w * 0.08, top - h * 0.08], [-w * 0.04, top - h * 0.14]], 3, INK, 1); break;
    case 'hardhat': inked(ctx, c => { c.moveTo(-w * 0.5, top + h * 0.2); c.bezierCurveTo(-w * 0.48, top - h * 0.12, w * 0.48, top - h * 0.12, w * 0.5, top + h * 0.2); c.closePath(); }, '#ffd43b', { shadow: false, lw }); inked(ctx, c => c.ellipse(0, top + h * 0.2, w * 0.6, h * 0.04, 0, 0, 7), '#fab005', { shadow: false, lw }); break;
    case 'police': inked(ctx, c => { c.moveTo(-w * 0.46, top + h * 0.18); c.lineTo(-w * 0.52, top - h * 0.02); c.quadraticCurveTo(0, top - h * 0.14, w * 0.52, top - h * 0.02); c.lineTo(w * 0.46, top + h * 0.18); c.closePath(); }, '#1f2f55', { shadow: false, lw }); inked(ctx, c => c.ellipse(w * 0.15 + fx, top + h * 0.19, w * 0.36, h * 0.04, 0, 0, 7), '#111', { shadow: false, lw: 2.5 }); inked(ctx, ell(0, top + h * 0.06, 7, 7), '#f2c94c', { shadow: false, lw: 2 }); break;
    case 'pith': inked(ctx, c => c.ellipse(0, top + h * 0.16, w * 0.66, h * 0.06, 0, 0, 7), '#d8c48f', { shadow: false, lw }); inked(ctx, c => { c.moveTo(-w * 0.42, top + h * 0.15); c.bezierCurveTo(-w * 0.4, top - h * 0.18, w * 0.4, top - h * 0.18, w * 0.42, top + h * 0.15); c.closePath(); }, '#d8c48f', { shadow: false, lw }); break;
    case 'sailor': inked(ctx, c => { c.moveTo(-w * 0.4, top + h * 0.14); c.lineTo(-w * 0.44, top - h * 0.04); c.lineTo(w * 0.44, top - h * 0.04); c.lineTo(w * 0.4, top + h * 0.14); c.closePath(); }, '#ffffff', { shadow: false, lw }); inkLine(ctx, [[-w * 0.4, top + h * 0.1], [w * 0.4, top + h * 0.1]], 4, '#2b4c8c', 1.5); break;
    case 'wig': for (const s of [-1, 1]) for (let k = 0; k < 3; k++) inked(ctx, ell(s * w * 0.5, top + h * (0.2 + k * 0.14), w * 0.12, h * 0.07), '#f1f3f5', { shadow: false, lw: 3 }); inked(ctx, c => { c.moveTo(-w * 0.46, top + h * 0.2); c.bezierCurveTo(-w * 0.44, top - h * 0.1, w * 0.44, top - h * 0.1, w * 0.46, top + h * 0.2); c.closePath(); }, '#f1f3f5', { shadow: false, lw }); break;
    case 'flatcap': inked(ctx, c => { c.moveTo(-w * 0.46, top + h * 0.18); c.bezierCurveTo(-w * 0.44, top - h * 0.02, w * 0.4, top - h * 0.06, w * 0.56, top + h * 0.16); c.closePath(); }, '#6d5843', { shadow: false, lw }); break;
    case 'beanieStripe': inked(ctx, c => { c.moveTo(-w * 0.44, top + h * 0.18); c.bezierCurveTo(-w * 0.42, top - h * 0.08, w * 0.42, top - h * 0.08, w * 0.44, top + h * 0.18); c.closePath(); }, '#f4f1ea', { shadow: false, lw });
      ctx.save(); ctx.beginPath(); ctx.moveTo(-w * 0.44, top + h * 0.18); ctx.bezierCurveTo(-w * 0.42, top - h * 0.08, w * 0.42, top - h * 0.08, w * 0.44, top + h * 0.18); ctx.closePath(); ctx.clip(); ctx.fillStyle = '#2b2b2b'; for (let y = top - h * 0.1; y < top + h * 0.2; y += 14) ctx.fillRect(-w, y, w * 2, 6); ctx.restore(); break;
    case 'viking': inked(ctx, c => { c.moveTo(-w * 0.5, top + h * 0.24); c.bezierCurveTo(-w * 0.48, top - h * 0.12, w * 0.48, top - h * 0.12, w * 0.5, top + h * 0.24); c.closePath(); }, '#8a939b', { shadow: false, lw });
      inkLine(ctx, [[fx * 0.3, top - h * 0.03], [fx * 0.5, top + h * 0.19]], 5, '#6c757d', 1.5);
      inked(ctx, rr(-w * 0.52, top + h * 0.17, w * 1.04, h * 0.08, 5), '#6c757d', { shadow: false, lw }); inked(ctx, rr(fx - 5, top + h * 0.22, 10, h * 0.2, 4), '#6c757d', { shadow: false, lw: lw - 1 }); break;
    case 'jester': break; // drawn behind the head
  }
}

const EMO = {
  neutral: { eyes: 'normal', lid: 0.38, brow: [0, 0], mouth: 'smirk', k: 0.3 }, happy: { eyes: 'normal', lid: 0.25, brow: [0.2, 0.2], mouth: 'smile', k: 0.7 },
  laugh: { eyes: 'happy', brow: [0.3, 0.3], mouth: 'grin', k: 1 }, smug: { eyes: 'normal', lid: 0.55, brow: [-0.2, 0.4], mouth: 'smirk', k: 0.6 },
  curious: { eyes: 'normal', lid: 0.15, brow: [0.45, -0.1], mouth: 'o', k: 0.3, lookY: -0.3 }, think: { eyes: 'normal', lid: 0.35, brow: [-0.2, 0.3], mouth: 'flat', k: 0.3, lookY: -0.7, lookX: 0.6 },
  shock: { eyes: 'wide', brow: [0.7, 0.7], mouth: 'O', k: 1 }, scared: { eyes: 'wide', brow: [0.5, 0.5], worried: 1, mouth: 'wavy', k: 0.8, sweat: 1 },
  nervous: { eyes: 'normal', lid: 0.2, brow: [0.35, 0.35], worried: 1, mouth: 'wavy', k: 0.4, sweat: 1 }, stare: { eyes: 'normal', lid: 0.6, brow: [0, 0], mouth: 'flat', k: 0.2 },
  angry: { eyes: 'angry', brow: [-0.6, -0.6], mouth: 'frown', k: 0.8, teeth: 1, vein: 1 }, sad: { eyes: 'normal', lid: 0.4, brow: [0.35, 0.35], worried: 1, mouth: 'frown', k: 0.5, tear: 1 },
  cry: { eyes: 'happy', flip: 1, brow: [0.4, 0.4], worried: 1, mouth: 'wail', k: 1, tears: 1 }, dizzy: { eyes: 'spiral', brow: [0.2, -0.2], mouth: 'wavy', k: 0.5, stars: 1 },
  wink: { eyes: 'wink', lid: 0.3, brow: [0.2, 0.1], mouth: 'grin', k: 0.7, sparkle: 1 }, cool: { eyes: 'shades', brow: [0, 0], mouth: 'smirk', k: 0.6, sparkle: 1 },
  love: { eyes: 'heart', brow: [0.3, 0.3], mouth: 'smile', k: 0.8, hearts: 1 }, sleepy: { eyes: 'closed', brow: [0, 0], mouth: 'o', k: 0.2, zzz: 1 },
  determined: { eyes: 'angry', brow: [-0.45, -0.45], mouth: 'grin', k: 0.7, teeth: 1, sparkle: 1 }, disgust: { eyes: 'normal', lid: 0.55, brow: [-0.4, 0.2], mouth: 'wavy', k: 0.6, green: 1, tongue: 1 },
};
export const EMOTIONS = Object.keys(EMO);

function drawFace(ctx, ch, P, fx, af, w, h) {
  const { o } = ch; const E = EMO[P.emotion] || EMO.neutral; const t = P.boil || 0;
  const sep = w * 0.2 * (1 - 0.3 * Math.min(af, 0.75)); const ey = h * 0.02; const er = w * 0.085;
  const lx = cl((P.lookX ?? 0) + (E.lookX || 0), -1, 1) * er * 0.35, ly = cl((P.lookY ?? 0) + (E.lookY || 0), -1, 1) * er * 0.3;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (E.green) { ctx.save(); ctx.globalAlpha = 0.22; ctx.fillStyle = '#69db7c'; ctx.beginPath(); ctx.ellipse(fx, h * 0.25, w * 0.42, h * 0.2, 0, 0, 7); ctx.fill(); ctx.restore(); }
  // big rosy cheeks + freckles (part of the look)
  ctx.fillStyle = 'rgba(240,110,110,0.42)'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(fx + s * w * 0.27, h * 0.2, w * 0.12, w * 0.1, 0, 0, 7); ctx.fill(); }
  ctx.fillStyle = 'rgba(150,80,50,0.55)'; for (let k = 0; k < 6; k++) { const s = k < 3 ? -1 : 1; ctx.beginPath(); ctx.arc(fx + s * w * (0.2 + (k % 3) * 0.05), h * (0.14 + (k % 2) * 0.04), 1.6, 0, 7); ctx.fill(); }
  // eyes
  for (let i = 0; i < 2; i++) { const s = i ? 1 : -1; const x = fx + s * sep, y = ey; const R = er * (i === 0 ? 1 - 0.15 * Math.min(af, 0.75) : 1);
    let kind = E.eyes; if (P.blink && ['normal', 'wide', 'angry'].includes(kind)) kind = 'closed'; if (kind === 'wink') kind = i ? 'happy' : 'normal';
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    if (kind === 'closed') { ctx.beginPath(); ctx.moveTo(x - R * 1.1, y + 1); ctx.quadraticCurveTo(x, y + R * 0.7, x + R * 1.1, y + 1); ctx.stroke(); }
    else if (kind === 'happy') { ctx.beginPath(); if (E.flip) { ctx.moveTo(x - R, y); ctx.quadraticCurveTo(x, y + R, x + R, y); } else { ctx.moveTo(x - R * 1.1, y + R * 0.4); ctx.quadraticCurveTo(x, y - R * 1.0, x + R * 1.1, y + R * 0.4); } ctx.stroke(); }
    else if (kind === 'spiral') { ctx.beginPath(); for (let a = 0; a < 12; a += 0.3) ctx.lineTo(x + Math.cos(a + t) * a * R / 12, y + Math.sin(a + t) * a * R / 12); ctx.stroke(); }
    else if (kind === 'heart') inked(ctx, c => { c.moveTo(x, y + R); c.bezierCurveTo(x - R * 1.6, y - R * 0.1, x - R * 0.6, y - R * 1.4, x, y - R * 0.4); c.bezierCurveTo(x + R * 0.6, y - R * 1.4, x + R * 1.6, y - R * 0.1, x, y + R); }, '#ff2d55', { shadow: false, lw: 3 });
    else if (kind !== 'shades') {
      const big = kind === 'wide' ? 1.3 : 1; const rx = R * big, ry = R * 0.95 * big;
      inked(ctx, ell(x, y, rx, ry), '#ffffff', { shadow: false, lw: 3 });
      const pr = kind === 'wide' ? R * 0.42 : R * 0.68; ctx.save(); ctx.beginPath(); ell(x, y, rx, ry)(ctx); ctx.clip();
      ctx.fillStyle = '#2a1810'; ctx.beginPath(); ctx.arc(x + lx, y + ly + R * 0.12, pr, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + lx - pr * 0.35, y + ly - pr * 0.2, pr * 0.3, 0, 7); ctx.fill();
      // heavy upper lid (the sleepy, smug look); angry lids slant toward the nose
      const lid = kind === 'wide' ? 0 : kind === 'angry' ? 0.45 : (E.lid ?? 0.38);
      if (lid > 0) { ctx.fillStyle = o.skin; ctx.beginPath(); if (kind === 'angry') { ctx.moveTo(x - rx * 1.3, y - ry * 1.2); ctx.lineTo(x + rx * 1.3, y - ry * 1.2); ctx.lineTo(x + rx * 1.3, y - ry + ry * 2 * lid * (s < 0 ? 0.4 : 1.4)); ctx.lineTo(x - rx * 1.3, y - ry + ry * 2 * lid * (s < 0 ? 1.4 : 0.4)); } else ctx.rect(x - rx * 1.4, y - ry * 1.3, rx * 2.8, ry * 0.3 + ry * 2 * lid); ctx.fill(); }
      ctx.restore();
      ctx.lineWidth = 4.5; ctx.beginPath(); if (kind === 'angry') { ctx.moveTo(x - rx * 1.1, y - ry + ry * 2 * lid * (s < 0 ? 1.4 : 0.4)); ctx.lineTo(x + rx * 1.1, y - ry + ry * 2 * lid * (s < 0 ? 0.4 : 1.4)); }
      else { const ly2 = y - ry + ry * 2 * lid; ctx.moveTo(x - rx * 1.12, ly2 + (lid ? 0 : ry * 0.5)); ctx.quadraticCurveTo(x, ly2 - (lid ? 2 : ry * 0.55), x + rx * 1.12, ly2 + (lid ? 0 : ry * 0.5)); } ctx.stroke();
      ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, rx, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      if (o.female) { ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(x + s * rx * 0.95, y - ry * 0.5 + ry * 2 * lid * 0.5); ctx.lineTo(x + s * rx * 1.45, y - ry * 0.9 + ry * 2 * lid * 0.5); ctx.stroke(); }
    }
  }
  if (E.eyes === 'shades') { inked(ctx, c => { c.moveTo(fx - sep * 2.0, ey - er); c.lineTo(fx + sep * 2.0, ey - er); c.lineTo(fx + sep * 1.8, ey + er * 0.8); c.quadraticCurveTo(fx + sep, ey + er * 1.5, fx + sep * 0.2, ey + er * 0.4); c.lineTo(fx - sep * 0.2, ey + er * 0.4); c.quadraticCurveTo(fx - sep, ey + er * 1.5, fx - sep * 1.8, ey + er * 0.8); c.closePath(); }, '#1b1310', { shadow: false, lw: 3 }); }
  if (o.patch && E.eyes !== 'shades') { inked(ctx, ell(fx - sep, ey, er * 1.25, er * 1.15), '#1b1310', { shadow: false, lw: 3 }); ctx.strokeStyle = '#1b1310'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(fx - sep - er, ey - er * 0.6); ctx.lineTo(-w * 0.5, -h * 0.12); ctx.moveTo(fx - sep + er, ey - er * 0.6); ctx.lineTo(w * 0.45, -h * 0.2); ctx.stroke(); }
  if (o.glasses && E.eyes !== 'shades') { ctx.strokeStyle = INK; ctx.lineWidth = 3; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(fx + s * sep, ey, er * 1.55, 0, 7); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(fx - sep + er * 1.55, ey); ctx.lineTo(fx + sep - er * 1.55, ey); ctx.stroke(); }
  // thick dark brows
  if (E.eyes !== 'shades') { ctx.strokeStyle = o.hair === 'bald' ? '#8d8178' : '#2a1810'; ctx.lineWidth = 7.5; ctx.lineCap = 'round';
    for (const [s, b] of [[-1, E.brow[0]], [1, E.brow[1]]]) { const x = fx + s * sep, y = ey - er * 1.9 - b * h * 0.05; const inner = (E.worried ? -1 : 1) * (b < -0.2 ? 0.55 : 0.18) * er;
      ctx.beginPath(); ctx.moveTo(x - s * er * 1.1, y + inner); ctx.quadraticCurveTo(x, y - er * 0.35, x + s * er * 1.05, y - inner * 0.3); ctx.stroke(); } }
  // little nose
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(fx + w * 0.02, h * 0.1); ctx.quadraticCurveTo(fx + w * 0.07 + Math.min(af, 0.75) * w * 0.06, h * 0.16, fx - w * 0.01, h * 0.18); ctx.stroke();
  if (o.mustache) inked(ctx, c => { const y = h * 0.24; c.moveTo(fx, y); c.quadraticCurveTo(fx - w * 0.2, y - 6, fx - w * 0.24, y + 10); c.quadraticCurveTo(fx - w * 0.1, y + 6, fx, y + 6); c.quadraticCurveTo(fx + w * 0.1, y + 6, fx + w * 0.24, y + 10); c.quadraticCurveTo(fx + w * 0.2, y - 6, fx, y); }, o.hairC, { shadow: false, lw: 3 });
  drawMouth(ctx, w, h, fx, P, E);
  if (E.sweat) inked(ctx, c => { const x = fx + w * 0.46, y = -h * 0.18 + (t % 6) * 3; c.moveTo(x, y - 14); c.quadraticCurveTo(x + 11, y + 3, x, y + 7); c.quadraticCurveTo(x - 11, y + 3, x, y - 14); }, '#74c0fc', { shadow: false, lw: 2.5 });
  if (E.vein) { ctx.strokeStyle = '#e03131'; ctx.lineWidth = 4; const x = fx + w * 0.3, y = -h * 0.3; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5); ctx.quadraticCurveTo(x + Math.cos(a + 0.5) * 13, y + Math.sin(a + 0.5) * 13, x + Math.cos(a) * 15, y + Math.sin(a) * 15); ctx.stroke(); } }
  if (E.tear) inked(ctx, ell(fx + sep * 1.1, ey + er * 1.8 + (t % 4) * 3, 5, 7), '#74c0fc', { shadow: false, lw: 2 });
  if (E.tears) for (const s of [-1, 1]) { ctx.fillStyle = '#74c0fc'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(fx + s * sep - 6, ey + 3); ctx.quadraticCurveTo(fx + s * (sep + 9), ey + h * 0.25, fx + s * sep + s * 4, h * 0.42 + (t % 3) * 3); ctx.lineTo(fx + s * sep + 6, ey + 3); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  if (E.stars) for (let k = 0; k < 3; k++) { const a = t * 0.8 + k * 2.1; star(ctx, Math.cos(a) * w * 0.55, -h * 0.58 + Math.sin(a) * h * 0.08, 11, '#ffd43b'); }
  if (E.sparkle) star(ctx, fx + w * 0.48, -h * 0.34, 10 + (t % 2) * 3, '#ffffff');
  if (E.hearts) for (let k = 0; k < 2; k++) { const y = -h * 0.6 - ((t * 6 + k * 30) % 60); inked(ctx, c => { const x = (k ? 1 : -1) * w * 0.4, R = 9; c.moveTo(x, y + R); c.bezierCurveTo(x - R * 1.6, y - R * 0.1, x - R * 0.6, y - R * 1.4, x, y - R * 0.4); c.bezierCurveTo(x + R * 0.6, y - R * 1.4, x + R * 1.6, y - R * 0.1, x, y + R); }, '#ff2d55', { shadow: false, lw: 2.5 }); }
  if (E.zzz) { ctx.save(); const up = (t % 8) * 3; if (P.lie) { ctx.translate(-w * 0.1, -h * 0.55); ctx.rotate(Math.PI / 2 * P.lie); ctx.translate(0, -up); } else ctx.translate(w * 0.45, -h * 0.55 - up);
    ctx.font = '900 28px Montserrat, Arial'; ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.fillStyle = '#fff'; ctx.strokeText('Z', 0, 0); ctx.fillText('Z', 0, 0); ctx.font = '900 20px Montserrat, Arial'; ctx.strokeText('z', 22, -24); ctx.fillText('z', 22, -24); ctx.restore(); }
}
function star(ctx, x, y, R, color) { inked(ctx, c => { for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r2 = k % 2 ? R * 0.35 : R; c.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2); } c.closePath(); }, color, { shadow: false, lw: 2.5 }); }

function drawMouth(ctx, w, h, fx, P, E) {
  const x = fx * 1.05, y = h * 0.3; const mw = w * 0.13; ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineCap = 'round';
  const talk = P.talking ? cl(P.mouth || 0) : 0; const kind = E.mouth; const k = E.k;
  const open = (ww, hh, smile = 0, teeth = false, tongue = true) => { const path = c => { c.moveTo(x - ww, y - smile * hh * 0.3); c.quadraticCurveTo(x, y - hh * 0.2 - smile * hh * 0.45, x + ww, y - smile * hh * 0.3); c.quadraticCurveTo(x + ww * 0.8, y + hh, x, y + hh); c.quadraticCurveTo(x - ww * 0.8, y + hh, x - ww, y - smile * hh * 0.3); c.closePath(); };
    inked(ctx, path, '#6e2a22', { shadow: false, lw: 3.5 }); ctx.save(); ctx.beginPath(); path(ctx); ctx.clip();
    if (tongue) { ctx.fillStyle = '#e8737a'; ctx.beginPath(); ctx.ellipse(x, y + hh * 0.95, ww * 0.55, hh * 0.45, 0, 0, 7); ctx.fill(); }
    if (teeth) { ctx.fillStyle = '#fff'; ctx.fillRect(x - ww, y - hh, ww * 2, hh * 0.8 - smile * hh * 0.2); } ctx.restore(); };
  if (talk > 0.12) { const hh = h * (0.03 + 0.1 * talk); const smile = ['smile', 'grin', 'smirk'].includes(kind) ? 0.7 : kind === 'frown' ? -0.4 : 0.15; open(mw * (0.7 + 0.35 * talk), hh, smile, talk > 0.55, true); return; }
  ctx.beginPath();
  if (kind === 'smile') { ctx.moveTo(x - mw * (0.7 + k * 0.4), y - k * 4); ctx.quadraticCurveTo(x, y + h * 0.04 + k * h * 0.05, x + mw * (0.7 + k * 0.4), y - k * 4); ctx.stroke(); }
  else if (kind === 'grin') open(mw * 1.2, h * 0.08, 1, true, true);
  else if (kind === 'smirk') { ctx.moveTo(x - mw * 0.7, y + 2); ctx.quadraticCurveTo(x + mw * 0.1, y + h * 0.03 + k * 4, x + mw * 0.85, y - h * 0.02 - k * 4); ctx.stroke(); }
  else if (kind === 'frown') { if (E.teeth) open(mw, h * 0.05, -0.5, true, false); else { ctx.moveTo(x - mw * 0.7, y + h * 0.03); ctx.quadraticCurveTo(x, y - h * 0.025, x + mw * 0.7, y + h * 0.03); ctx.stroke(); } }
  else if (kind === 'flat') { ctx.moveTo(x - mw * 0.55, y + 1); ctx.lineTo(x + mw * 0.55, y + 1); ctx.stroke(); }
  else if (kind === 'o') inked(ctx, ell(x, y + 3, mw * 0.3, h * 0.028), '#6e2a22', { shadow: false, lw: 3.5 });
  else if (kind === 'O') open(mw * 0.6, h * 0.12, 0, false, true);
  else if (kind === 'wail') open(mw * 1.0, h * 0.11, -0.5, false, true);
  else if (kind === 'wavy') { ctx.moveTo(x - mw * 0.8, y + 3); for (let i = 1; i <= 6; i++) ctx.lineTo(x - mw * 0.8 + i * mw * 1.6 / 6, y + 3 + (i % 2 ? -5 : 5)); ctx.stroke(); if (E.tongue) inked(ctx, ell(x + mw * 0.3, y + 11, 8, 10), '#e8737a', { shadow: false, lw: 2.5 }); }
}
