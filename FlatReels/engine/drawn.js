// DRAWN SCENES: when a script asks for something the sets can't show (a flat map, mountains with tents, a desert,
// a diagram), the AI describes the picture as a list of parts and this painter draws them in the paper-cutout style.
// scene.draw = { sky, view: [{beat, x, y, zoom}], items: [{kind, ...}] }. Positions are fractions of the frame
// (x 0..1 left to right, y 0..1 top to bottom), or real places when a map is in the picture (at:[lon,lat], place, lonlat).
// Every item may have: show (beat it appears on), hide (beat it goes on), anim (pop|fade|grow|draw|slide), s (size), color, id.
import { W, H, INK, inked, inkLine, ell, rr, poly, shade, cl, lerp, eio, eout, eback, hash, hs } from './core.js';
import { makeCharacter } from './characters.js';

const FONT = 'Montserrat, "Arial Black", Arial, sans-serif';
const U = () => Math.min(W, H);
let WORLDMAP = null, RIVERS = null; // country outlines and river courses, loaded once by the player before compiling
export async function preloadDraw(sp) {
  if (WORLDMAP || !sp.scenes.some(s => s.draw && s.draw.items.some(i => i.kind === 'map'))) return;
  RIVERS = await (await fetch('/engine/data/rivers.json')).json();
  try { PLACE_N = Object.fromEntries(Object.entries((await import('../shared/places.js')).PLACES).map(([k, v]) => [norm(k), v])); } catch { /* the place list is private: not in the public download */ }
  const raw = await (await fetch('/engine/data/countries.json')).json(); WORLDMAP = {};
  for (const [n, rings] of Object.entries(raw)) { const all = rings.flat(); WORLDMAP[n] = { rings, box: [Math.min(...all.map(p => p[0])), Math.min(...all.map(p => p[1])), Math.max(...all.map(p => p[0])), Math.max(...all.map(p => p[1]))] }; }
}
const norm = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
const ALIAS = { usa: 'United States of America', us: 'United States of America', unitedstates: 'United States of America', uk: 'United Kingdom', britain: 'United Kingdom', uae: 'United Arab Emirates', drc: 'Dem. Rep. Congo', southkorea: 'South Korea', northkorea: 'North Korea' };
function country(name) { if (!WORLDMAP) return null; const k = norm(name); const a = ALIAS[k]; if (a) return WORLDMAP[a] ? a : null; return Object.keys(WORLDMAP).find(n => norm(n) === k) || null; }
// a named river (Natural Earth) as one line: pieces are joined end to start, and the longest chain wins
const riverCache = {};
function riverLL(name) { if (!RIVERS) return null; const k = norm(name).replace(/river$/, ''); if (riverCache[k] !== undefined) return riverCache[k];
  const key = Object.keys(RIVERS).find(n => norm(n) === k) || Object.keys(RIVERS).find(n => norm(n) === k + 'as'); if (!key) return (riverCache[k] = null);
  const parts = RIVERS[key], near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.12; let best = [];
  for (const first of parts) { if (parts.some(q => q !== first && near(q.at(-1), first[0]))) continue; let line = first.slice(), used = new Set([first]);
    for (;;) { const nx = parts.find(q => !used.has(q) && near(line.at(-1), q[0])); if (!nx) break; used.add(nx); line = line.concat(nx.slice(1)); }
    if (line.length > best.length) best = line; }
  return (riverCache[k] = best.length > 1 ? best : parts.reduce((a, q) => q.length > a.length ? q : a, [])); }
let PLACE_N = {};
function placeLL(name) { const k = norm(name); if (PLACE_N[k]) return PLACE_N[k]; const c = country(name); if (c) { const b = WORLDMAP[c].box; return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }
  const k2 = k.replace(/(river|city|town|valley|lake|pass|mountains?|range|desert|plateau)$/, ''); return PLACE_N[k2] || null; }

// the map's projection (equirectangular, squeezed by cos(latitude)), fitted around the focus countries
function projection(d) {
  if (!WORLDMAP) return null; let m = d.items.find(i => i.kind === 'map');
  const geo = d.items.filter(i => i.lonlat || i.place || Array.isArray(i.at) || (i.kind === 'river' && i.name) || [].concat(i.move || []).some(v => v.lonlat || v.along));
  if (!m) { if (!geo.length) return null; m = d._autoMap = { kind: 'map' }; } /* a river or pin with no map: bring the map in */
  const want = [...(m.focus || []), ...(m.countries || []), ...Object.keys(m.colors || {})]; const names = want.map(country).filter(Boolean); let box = m.box;
  /* focus may also name cities or places: frame them with some room around */
  const spots = want.filter(n => !country(n)).map(placeLL).filter(Boolean).map(([x, y]) => [x - 3.5, y - 3.5, x + 3.5, y + 3.5]);
  if (!box) { const bs = [...names.map(n => WORLDMAP[n].box), ...spots]; if (!bs.length) { /* nothing nameable to centre on: frame this scene's own places and rivers */
      const ll = geo.flatMap(i => [...(i.lonlat || []), ...(i.place ? [placeLL(i.place)] : []), ...(Array.isArray(i.at) ? [i.at] : []), ...(i.kind === 'river' && i.name ? riverLL(i.name) || [] : [])]).filter(Boolean);
      if (!ll.length) return null; bs.push([Math.min(...ll.map(p => p[0])) - 1, Math.min(...ll.map(p => p[1])) - 1, Math.max(...ll.map(p => p[0])) + 1, Math.max(...ll.map(p => p[1])) + 1]); } box = [Math.min(...bs.map(b => b[0])), Math.min(...bs.map(b => b[1])), Math.max(...bs.map(b => b[2])), Math.max(...bs.map(b => b[3]))]; }
  const kx = Math.cos((box[1] + box[3]) / 2 * Math.PI / 180), cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
  const s = Math.min(W * (m.fit || 0.86) / Math.max(0.5, (box[2] - box[0]) * kx), H * (m.fit || 0.86) * 0.8 / Math.max(0.5, box[3] - box[1]));
  return ([lon, lat]) => [W / 2 + (lon - cx) * kx * s, H * (m.y ?? 0.5) - (lat - cy) * s];
}
// where an item is, in frame pixels
function at(it, P) { if (P && Array.isArray(it.at)) return P(it.at); if (P && it.place) { const ll = placeLL(it.place); if (ll) return P(ll); if (it.x == null) return null; /* unknown place: leave it out, never guess */ } return [(it.x ?? 0.5) * W, (it.y ?? 0.5) * H]; }
function pts(it, P) { if (P && it.name && it.kind === 'river') { const r = riverLL(it.name); if (r && r.length > 1) return r.map(P); } if (P && Array.isArray(it.lonlat)) return it.lonlat.map(P); if (P && Array.isArray(it.places)) return it.places.map(placeLL).filter(Boolean).map(P); return (it.points || []).map(([x, y]) => [x * W, y * H]); }
// part of a polyline (0..1 of its length) and a point along it
function along(p, u) { if (p.length < 2) return p.slice(); const L = []; let tot = 0; for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); L.push(l); tot += l; }
  let left = cl(u) * tot; const out = [p[0]]; for (let i = 1; i < p.length; i++) { if (left >= L[i - 1]) { out.push(p[i]); left -= L[i - 1]; } else { const k = L[i - 1] ? left / L[i - 1] : 0; out.push([lerp(p[i - 1][0], p[i][0], k), lerp(p[i - 1][1], p[i][1], k)]); break; } } return out; }

function txt(ctx, s, x, y, size, color = '#fff', align = 'center', maxW = W * 0.9) {
  ctx.font = `900 ${size}px ${FONT}`; const w = ctx.measureText(s).width; if (w > maxW) { size = Math.floor(size * maxW / w); ctx.font = `900 ${size}px ${FONT}`; }
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(4, size * 0.22); ctx.strokeStyle = INK; ctx.strokeText(s, x, y); ctx.fillStyle = color; ctx.fillText(s, x, y);
}
const SKY = { day: ['#8fd3ff', '#e3f6ff'], dusk: ['#ff8a5c', '#ffd59e'], dawn: ['#ffb7c5', '#d6ecff'], night: ['#121839', '#34408a'], black: ['#0b0b10', '#16161f'], paper: ['#f4ead6', '#fbf5e8'], space: ['#05061a', '#151a45'] };
const DEF = { ground: '#7cc66b', sea: '#3ba3ea', mountains: '#8e9aa8', hills: '#6fbf5e', dunes: '#f2c66d', field: '#9ccc65', city: '#9aa7c7', river: '#3ba3ea', road: '#c8a271', tent: '#e8743b', house: '#f4d6a0', hut: '#c9925a', tower: '#d9cbb0',
  rock: '#9e9e9e', bush: '#4caf50', drop: '#4dabf7', pin: '#ff5a2e', flag: '#2e7d32', boat: '#8d5a3b', camel: '#d4a056', sheep: '#f5f1e6', fish: '#ff922b', zone: '#ffd43b', circle: '#ffd43b', rect: '#ffffff', shape: '#ffd43b', arrow: '#ff5a2e', line: INK, building: '#d7ccc8' };
const col = (it, k) => it.color || DEF[k] || '#ffd43b';

/* ---------------- the parts ---------------- */
const BANDS = new Set(['ground', 'sea', 'mountains', 'hills', 'dunes', 'field', 'city', 'forest']);
function band(ctx, it, t) {
  const y = (it.y ?? 0.7) * H, h = (it.h ?? 0.25) * H, c = col(it, it.kind), x0 = -W, x1 = 2 * W, bottom = 3 * H, seed = hs(it.id || it.kind) + (it.seed || 0);
  if (it.kind === 'ground' || it.kind === 'field') { inked(ctx, c2 => c2.rect(x0, y, x1 - x0, bottom), c, { shadow: false, lw: 5 });
    if (it.kind === 'field') { ctx.strokeStyle = shade(c, -0.25); ctx.lineWidth = 4; for (let i = 0; i < 9; i++) { const yy = y + (i + 0.5) * (H - y) / 9; ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x1, yy); ctx.stroke(); } } return; }
  if (it.kind === 'sea') { inked(ctx, c2 => c2.rect(x0, y, x1 - x0, bottom), c, { shadow: false, lw: 5 }); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (let r = 0; r < 6; r++) for (let i = 0; i < 8; i++) { const wx = x0 + W * 0.1 + i * W * 0.38 + r * 47 + Math.sin(t * 1.3 + r + i) * 14, wy = y + 30 + r * (H - y) / 6; ctx.beginPath(); ctx.arc(wx, wy, 18, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); } return; }
  if (it.kind === 'mountains') { const n = it.n || 5; for (let i = 0; i < n + 3; i++) { const cx = -0.15 * W + (i - 1) * W * 1.3 / n + (hash(seed + i) - 0.5) * W * 0.12, pk = h * (0.6 + 0.4 * hash(seed + i * 3.1)), bw = W * 1.3 / n * 1.25;
      const c1 = i % 2 ? c : shade(c, -0.08); const tri = [[cx - bw, y + 4], [cx - bw * 0.12, y - pk], [cx + bw * 0.1, y - pk * 0.94], [cx + bw, y + 4]]; inked(ctx, poly(tri), c1, { w: bw * 2, h: pk, sdx: 0.18, sdy: 0 });
      if (it.snow !== false) { const k = 0.3; inked(ctx, poly([[cx - bw * 0.12 - bw * k, y - pk * (1 - k)], [cx - bw * 0.12, y - pk], [cx + bw * 0.1, y - pk * 0.94], [cx + bw * 0.1 + bw * k, y - pk * (1 - k)], [cx + bw * 0.05, y - pk * (1 - k * 0.7)], [cx - bw * 0.1, y - pk * (1 - k * 1.1)], [cx - bw * 0.25, y - pk * (1 - k * 0.75)]]), '#ffffff', { shadow: false, lw: 4 }); } }
    inked(ctx, c2 => c2.rect(x0, y, x1 - x0, bottom), shade(c, -0.15), { shadow: false, lw: 0 }); return; }
  if (it.kind === 'hills' || it.kind === 'dunes') { const n = it.n || 4; for (let i = 0; i < n + 2; i++) { const cx = -0.1 * W + i * W * 1.2 / n + (hash(seed + i) - 0.5) * W * 0.1, rw = W * 1.2 / n * 0.9, rh = h * (0.55 + 0.45 * hash(seed + i * 7));
      inked(ctx, ell(cx, y, rw, rh), i % 2 ? c : shade(c, 0.08), { w: rw * 2, h: rh * 2, sdx: 0.2, sdy: 0 }); if (it.kind === 'dunes') { ctx.strokeStyle = shade(c, -0.2); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, y + rh * 0.3, rw * 0.6, Math.PI * 1.2, Math.PI * 1.6); ctx.stroke(); } }
    inked(ctx, c2 => c2.rect(x0, y, x1 - x0, bottom), c, { shadow: false, lw: 0 }); return; }
  if (it.kind === 'city') { for (let i = 0; i < 16; i++) { const bx = -0.2 * W + i * W * 0.1, bh = h * (0.4 + 0.6 * hash(seed + i)), bw = W * 0.09; inked(ctx, rr(bx, y - bh, bw, bh + 8, 3), shade(c, (hash(seed + i * 5) - 0.5) * 0.3), { w: bw, h: bh, shadow: false, lw: 4 });
      ctx.fillStyle = '#fff3bf'; for (let r = 0; r < bh / 34 - 1; r++) for (let q = 0; q < 2; q++) if (hash(seed + i * 13 + r * 3 + q) > 0.35) ctx.fillRect(bx + 12 + q * bw * 0.45, y - bh + 16 + r * 34, bw * 0.2, 14); } return; }
  if (it.kind === 'forest') { const n = it.n || 9; for (let i = 0; i < n; i++) tree(ctx, -0.05 * W + i * W * 1.1 / (n - 1) + (hash(seed + i) - 0.5) * 40, y, (it.s || 1) * (0.7 + 0.4 * hash(seed + i * 2)), { kind: it.tree || 'pine', color: it.color }); }
}
function tree(ctx, x, y, k, it) { const u = U() * 0.1 * k, c = it.color || '#43a047';
  if (it.kind === 'palm') { inkLine(ctx, [[x, y], [x + u * 0.3, y - u * 1.6], [x + u * 0.5, y - u * 3]], u * 0.22, '#a1704a'); for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i - 2.5) * 0.55; inked(ctx, ell(x + u * 0.5 + Math.cos(a) * u * 0.8, y - u * 3 + Math.sin(a) * u * 0.5 + u * 0.3, u * 0.9, u * 0.22, a), c, { shadow: false, lw: 4 }); } return; }
  if (it.kind === 'bare') { inkLine(ctx, [[x, y], [x, y - u * 2.4]], u * 0.25, '#8d6e63'); for (const s of [-1, 1]) inkLine(ctx, [[x, y - u * 1.4], [x + s * u * 0.8, y - u * 2.4]], u * 0.12, '#8d6e63'); return; }
  inkLine(ctx, [[x, y], [x, y - u * 1.2]], u * 0.3, '#8d5a3b');
  if (it.kind === 'pine') { for (let i = 0; i < 3; i++) { const ty = y - u * (0.9 + i * 0.75), w = u * (1.1 - i * 0.25); inked(ctx, poly([[x - w, ty], [x, ty - u * 1.2], [x + w, ty]]), i % 2 ? c : shade(c, -0.08), { w: 2 * w, h: u }); } if (it.snow) inked(ctx, poly([[x - u * 0.3, y - u * 2.8], [x, y - u * 3.25], [x + u * 0.3, y - u * 2.8]]), '#fff', { shadow: false }); return; }
  inked(ctx, ell(x, y - u * 2, u * 1.05, u * 1.1), c, { w: 2 * u, h: 2 * u }); }
function person(ctx, x, y, k, it, t, sticker) {
  const ch = it._ch || (it._ch = makeCharacter(it.id || 'p' + hs(JSON.stringify(it)), it.preset || 'man', it.outfit || {}, it.role || null));
  const P = { f: it.face === 'left' ? -0.6 : it.face === 'right' ? 0.6 : 0, emotion: it.emotion || 'happy', armR: [0.14, 0.06], armL: [0.12, 0.05], legL: [0, 0], legR: [0, 0], bob: Math.sin(t * 2.1 + x) * 1.5, lean: 0, boil: Math.round(t * 24) };
  if (it.pose === 'wave') P.armR = [2.6, 2.9 + Math.sin(t * 8) * 0.3]; else if (it.pose === 'point') P.armR = [1.5, 1.6]; else if (it.pose === 'cheer') { P.armR = [2.8, 3.0]; P.armL = [2.8, 3.0]; } else if (it.pose === 'sit') { P.sit = 1; P.floorSit = true; P.seatH = 0; }
  ctx.save(); ctx.translate(x, y); const s = k * U() / 720 * 0.5; ctx.scale(s, s); /* about as tall as a tent */ sticker(ctx, { ch }, g => ch.draw(g, P)); ctx.restore(); }
function thing(ctx, it, x, y, k, t, zoom, sticker) {
  const u = U() * 0.1 * k, c = col(it, it.kind);
  switch (it.kind) {
    case 'tree': return tree(ctx, x, y, k, { kind: it.type, color: it.color, snow: it.snow });
    case 'person': return person(ctx, x, y, k, it, t, sticker);
    case 'tent': inked(ctx, poly([[x - u * 1.3, y], [x, y - u * 1.7], [x + u * 1.3, y]]), c, { w: 2.6 * u, h: 1.7 * u }); inked(ctx, poly([[x - u * 0.35, y], [x, y - u * 1.1], [x + u * 0.35, y]]), shade(c, -0.45), { shadow: false, lw: 4 }); inkLine(ctx, [[x, y - u * 1.7], [x, y - u * 2]], 5, '#8d5a3b'); return;
    case 'house': case 'hut': case 'tower': case 'building': { const w = u * (it.kind === 'tower' ? 0.9 : it.kind === 'building' ? 1.6 : 1.3), h = u * (it.kind === 'tower' ? 3.2 : it.kind === 'building' ? 2.6 : 1.3);
      inked(ctx, rr(x - w, y - h, 2 * w, h, 4), c, { w: 2 * w, h });
      if (it.kind === 'hut') inked(ctx, poly([[x - w * 1.25, y - h], [x, y - h - u * 1.3], [x + w * 1.25, y - h]]), '#e0b65a', { w: 2.5 * w, h: u * 1.3 });
      else if (it.kind === 'house') inked(ctx, poly([[x - w * 1.2, y - h], [x, y - h - u * 1.1], [x + w * 1.2, y - h]]), it.roof || '#c0392b', { w: 2.4 * w, h: u * 1.1 });
      else inked(ctx, rr(x - w * 1.1, y - h - u * 0.25, 2.2 * w, u * 0.3, 3), shade(c, -0.2), { shadow: false });
      inked(ctx, rr(x - u * 0.25, y - u * 0.75, u * 0.5, u * 0.75, 3), '#6d4c41', { shadow: false, lw: 3.5 }); if (it.kind !== 'hut') for (const s of [-1, 1]) inked(ctx, rr(x + s * w * 0.55 - u * 0.2, y - h * 0.75, u * 0.4, u * 0.35, 3), '#bde0fe', { shadow: false, lw: 3.5 }); return; }
    case 'rock': inked(ctx, poly([[x - u, y], [x - u * 0.8, y - u * 0.6], [x - u * 0.1, y - u * 0.9], [x + u * 0.7, y - u * 0.55], [x + u, y]]), c, { w: 2 * u, h: u }); return;
    case 'bush': for (const [dx, r] of [[-0.6, 0.5], [0, 0.65], [0.6, 0.5]]) inked(ctx, ell(x + dx * u, y - r * u * 0.8, r * u, r * u * 0.8), c, { w: 2 * u, h: u }); return;
    case 'cloud': { const dx = (t * 12 * (it.speed ?? 1)) % (W * 0.4); for (const [ox, oy, r] of [[-0.8, 0, 0.6], [0, -0.3, 0.8], [0.8, 0, 0.6]]) inked(ctx, ell(x + dx + ox * u, y + oy * u, r * u * 1.2, r * u), '#ffffff', { shadow: false, lw: 4 }); return; }
    case 'sun': ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.3); for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); inked(ctx, poly([[-u * 0.12, -u * 1.05], [0, -u * 1.45], [u * 0.12, -u * 1.05]]), '#ffb703', { shadow: false, lw: 3 }); } ctx.restore(); inked(ctx, ell(x, y, u * 0.9, u * 0.9), it.color || '#ffd43b', { w: 1.8 * u, h: 1.8 * u }); return;
    case 'moon': inked(ctx, c2 => { c2.arc(x, y, u * 0.8, Math.PI * 0.35, Math.PI * 1.65); c2.arc(x + u * 0.35, y - u * 0.1, u * 0.62, Math.PI * 1.5, Math.PI * 0.5, true); c2.closePath(); }, '#fff3bf', { shadow: false }); return;
    case 'campfire': for (const s of [-1, 1]) inkLine(ctx, [[x - s * u * 0.6, y], [x + s * u * 0.6, y - u * 0.25]], u * 0.18, '#8d5a3b'); for (let i = 0; i < 3; i++) { const fl = 1 + Math.sin(t * 14 + i * 2) * 0.15, fx = x + (i - 1) * u * 0.25;
      inked(ctx, poly([[fx - u * 0.25, y - u * 0.1], [fx + Math.sin(t * 9 + i) * u * 0.1, y - u * (0.9 + i % 2 * 0.3) * fl], [fx + u * 0.25, y - u * 0.1]]), i === 1 ? '#ffd43b' : '#ff7b29', { shadow: false, lw: 3.5 }); } return;
    case 'boat': { const by = y + Math.sin(t * 2) * u * 0.08; inked(ctx, poly([[x - u * 1.2, by - u * 0.4], [x + u * 1.2, by - u * 0.4], [x + u * 0.8, by], [x - u * 0.8, by]]), c, { w: 2.4 * u, h: 0.4 * u }); inkLine(ctx, [[x, by - u * 0.4], [x, by - u * 2]], 5, '#6d4c41'); inked(ctx, poly([[x + 4, by - u * 1.9], [x + u * 0.9, by - u * 0.6], [x + 4, by - u * 0.6]]), '#ffffff', { shadow: false }); return; }
    case 'camel': case 'sheep': case 'goat': { const f = it.face === 'left' ? -1 : 1; const camel = it.kind === 'camel', bw = camel ? 0.9 : 0.6, legH = camel ? 0.9 : 0.4, step = Math.sin(t * 4 + x) * 0.08 * (it.walk ? 1 : 0);
      ctx.save(); ctx.translate(x, y); ctx.scale(f, 1); for (const lx of [-0.55, -0.3, 0.3, 0.55]) inkLine(ctx, [[lx * bw * u, -legH * u], [lx * bw * u + step * u * Math.sign(lx), 0]], u * 0.1, shade(c, -0.15));
      inked(ctx, ell(0, -(legH + 0.25) * u, bw * u, (camel ? 0.4 : 0.35) * u), c, { w: 2 * bw * u, h: 0.8 * u }); if (camel) inked(ctx, ell(-0.1 * u, -(legH + 0.6) * u, 0.4 * u, 0.35 * u), c, { shadow: false });
      inkLine(ctx, [[bw * 0.8 * u, -(legH + 0.3) * u], [bw * 1.1 * u, -(legH + (camel ? 1.0 : 0.55)) * u]], u * (camel ? 0.17 : 0.15), c); inked(ctx, ell(bw * 1.25 * u, -(legH + (camel ? 1.05 : 0.6)) * u, u * 0.25, u * 0.17), it.kind === 'sheep' ? '#3e2723' : c, { shadow: false, lw: 3.5 }); ctx.restore(); return; }
    case 'bird': case 'birds': { const n = it.kind === 'birds' ? (it.n || 4) : 1; ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineCap = 'round'; for (let i = 0; i < n; i++) { const bx = x + i * u * 0.9 + t * u * 0.6 * (it.speed ?? 1), byy = y + (hash(i + 3) - 0.5) * u * 1.2, fl = Math.sin(t * 10 + i) * u * 0.18;
      ctx.beginPath(); ctx.moveTo(bx - u * 0.35, byy - fl); ctx.quadraticCurveTo(bx - u * 0.15, byy - u * 0.15, bx, byy); ctx.quadraticCurveTo(bx + u * 0.15, byy - u * 0.15, bx + u * 0.35, byy - fl); ctx.stroke(); } return; }
    case 'fish': { const sw = Math.sin(t * 6) * 0.2; inked(ctx, poly([[x - u * 0.5, y], [x - u * 0.9, y - u * 0.3 + sw * u * 0.3], [x - u * 0.9, y + u * 0.3 + sw * u * 0.3]]), c, { shadow: false }); inked(ctx, ell(x, y, u * 0.6, u * 0.32), c, { w: 1.2 * u, h: 0.6 * u }); return; }
    case 'flag': { inkLine(ctx, [[x, y], [x, y - u * 2.2]], 6, '#795548'); const fw = u * 1.1; inked(ctx, c2 => { c2.moveTo(x, y - u * 2.2); for (let i = 0; i <= 8; i++) c2.lineTo(x + fw * i / 8, y - u * 2.2 + Math.sin(t * 6 - i * 0.7) * u * 0.08); for (let i = 8; i >= 0; i--) c2.lineTo(x + fw * i / 8, y - u * 1.5 + Math.sin(t * 6 - i * 0.7) * u * 0.08); c2.closePath(); }, c, { shadow: false }); return; }
    case 'drop': { const r = u * 0.45; inked(ctx, c2 => { c2.moveTo(x, y - r * 1.9); c2.quadraticCurveTo(x + r * 1.1, y - r * 0.6, x + r, y); c2.arc(x, y, r, 0, Math.PI); c2.quadraticCurveTo(x - r * 1.1, y - r * 0.6, x, y - r * 1.9); c2.closePath(); }, c, { w: 2 * r, h: 3 * r }); inked(ctx, ell(x - r * 0.35, y - r * 0.2, r * 0.18, r * 0.3, -0.4), '#ffffff', { shadow: false, lw: 0 }); return; }
    case 'pin': { const r = u * 0.32 / Math.max(1, zoom * 0.7); inked(ctx, c2 => { c2.moveTo(x, y); c2.lineTo(x - r * 0.8, y - r * 1.4); c2.arc(x, y - r * 1.9, r, Math.PI * 0.8, Math.PI * 2.2); c2.closePath(); }, c, { shadow: false, lw: 4 / zoom }); inked(ctx, ell(x, y - r * 1.9, r * 0.38, r * 0.38), '#ffffff', { shadow: false, lw: 0 });
      if (it.label) txt(ctx, String(it.label), x, y - r * 3.6, U() * 0.045 * (it.size || 1) / zoom, '#ffffff'); return; }
    case 'waterfall': { const w = u * 0.9, h = u * (it.h ? it.h * 10 : 3); inked(ctx, rr(x - w / 2, y - h, w, h, 6), '#74c0fc', { shadow: false, lw: 4 }); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5; for (let i = 0; i < 5; i++) { const lx = x - w / 2 + (i + 0.5) * w / 5, off = (t * 160 + i * 37) % (h * 0.5); ctx.beginPath(); ctx.moveTo(lx, y - h + off); ctx.lineTo(lx, y - h + off + h * 0.25); ctx.stroke(); }
      for (let i = 0; i < 5; i++) inked(ctx, ell(x + (i - 2) * w * 0.3, y, w * 0.3, u * 0.22), '#ffffff', { shadow: false, lw: 3 }); return; }
    case 'circle': { const r = (it.r ?? 0.05) * U() * (it.s || 1); inked(ctx, ell(x, y, r, r), c, { w: 2 * r, h: 2 * r }); if (it.label) txt(ctx, String(it.label), x, y, Math.min(r * 0.6, U() * 0.06), '#ffffff', 'center', 2 * r); return; }
    case 'rect': { const w = (it.w ?? 0.3) * W, h = (it.h ?? 0.1) * H; inked(ctx, rr(x - w / 2, y - h / 2, w, h, 12), c, { w, h, tone: false }); if (it.label) txt(ctx, String(it.label), x, y, Math.min(h * 0.45, U() * 0.06), it.textColor || '#ffffff', 'center', w * 0.9); return; }
    case 'label': txt(ctx, String(it.text || ''), x, y, U() * 0.055 * (it.size || 1) / zoom, it.color || '#ffffff', 'center', W * 0.9 / zoom); return;
  }
}

// no camera moves from the AI: zoom in on each thing as the narration brings it in, then pull back out at the end
function autoView(d, P, nBeats, end) {
  const isMap = !!(P && (d._autoMap || d.items.some(i => i.kind === 'map'))), out = [{ beat: 0, zoom: 1, x: 0.5, y: 0.5 }]; let last = 0;
  for (let b = 1; b < nBeats; b++) { const it = d.items.find(i => i.show === b && !['banner', 'snow', 'rain', 'map', 'sun', 'moon', 'cloud', 'bird', 'birds'].includes(i.kind) && !BANDS.has(i.kind)); if (!it) continue;
    let x, y; if (it.kind === 'zone' || it.kind === 'river' || it.kind === 'line' || it.kind === 'arrow' || it.kind === 'road') { const p = pts(it, P); if (!p.length) continue; x = p.reduce((a, q) => a + q[0], 0) / p.length; y = p.reduce((a, q) => a + q[1], 0) / p.length; } else { const pos = at(it, P); if (!pos) continue; [x, y] = pos; }
    if (!isMap) y -= H * 0.08; /* things stand on the ground: aim a little above their feet */ out.push({ beat: b, zoom: isMap ? 1.8 : 1.45, x: cl(x / W, 0.3, 0.7), y: cl(y / H, 0.3, 0.7), dur: 1.4 }); last = b; }
  if (out.length > 1) { if (last < nBeats - 1) out.push({ beat: nBeats - 1, zoom: 1, x: 0.5, y: 0.5, dur: 1.6 }); return out; }
  return [{ beat: 0, zoom: 1, x: 0.5, y: 0.5 }, { beat: 0, zoom: 1.14, x: 0.5, y: 0.52, dur: Math.max(2, end) }]; // nothing to point at: a slow push in
}
/* ---------------- one frame of a drawn scene ---------------- */
// time: seconds since the scene began (smooth, for the camera); ta: the same on twos (for the drawings);
// beatT: start time of each beat in this scene. Returns nothing; draws in screen space.
export function drawScene(ctx, d, time, ta, beatT, end, sticker) {
  const T = b => b == null ? 0 : b >= beatT.length ? end : beatT[Math.max(0, b | 0)];
  const P = d._proj !== undefined ? d._proj : (d._proj = projection(d));
  // camera: ease from one view to the next, each starting on its beat
  const view = d.view && d.view.length > 1 ? d.view : (d._autoView || (d._autoView = autoView(d, P, beatT.length, end)));
  let cam = { x: 0.5, y: 0.5, zoom: 1 }; for (const v of view) { const u = eio(cl((time - T(v.beat)) / (v.dur || 1.6))); if (u <= 0) break; const ll = v.place && P ? placeLL(v.place) : null, tgt = ll ? (() => { const p = P(ll); return { x: p[0] / W, y: p[1] / H, zoom: v.zoom }; })() : v; /* an unknown place keeps the camera where it is */ cam = { x: lerp(cam.x, tgt.x ?? cam.x, u), y: lerp(cam.y, tgt.y ?? cam.y, u), zoom: lerp(cam.zoom, v.zoom ?? cam.zoom, u) }; }
  const sky = SKY[d.sky] || (d.sky && /^#/.test(d.sky) ? [d.sky, shade(d.sky, 0.25)] : SKY.day);
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (d.sky === 'night' || d.sky === 'space') { for (let i = 0; i < 70; i++) { ctx.globalAlpha = 0.5 + 0.5 * Math.sin(ta * 3 + i); ctx.fillStyle = '#fff'; ctx.fillRect(hash(i) * W, hash(i + 99) * H * 0.7, 3, 3); } ctx.globalAlpha = 1; }
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(cam.zoom, cam.zoom); ctx.translate(-cam.x * W, -cam.y * H);
  const paths = {}; for (const it of d.items) if ((it.id || it.name) && (it.points || it.lonlat || it.places || it.name)) { const p = pts(it, P); if (it.id) paths[it.id] = p; if (it.name) paths[norm(it.name)] = p; }
  const banners = [];
  if (d._autoMap && P) drawMap(ctx, d._autoMap, P, cam.zoom);
  for (const it of d.items) {
    const t0 = T(it.show), dt = ta - t0; if (dt < 0) continue; if (it.hide != null && ta >= T(it.hide) + 0.4) continue;
    if (it.kind === 'banner') { banners.push([it, dt]); continue; }
    try { /* an odd item from the AI is skipped, never the whole frame */
    const out = it.hide != null ? 1 - cl((ta - T(it.hide)) / 0.4) : 1, u = cl(dt / (it.dur || (it.anim === 'draw' ? 1.6 : 0.5))), anim = it.anim || (it.show ? 'pop' : 'none');
    ctx.save(); ctx.globalAlpha = out * (anim === 'fade' ? eout(u) : 1) * (it.opacity ?? 1);
    const pos = at(it, P); if (!pos) { ctx.restore(); continue; } let [x, y] = pos;
    for (const [mi, m] of [].concat(it.move || []).entries()) { if (ta < T(m.from) && mi) break; /* before the first move: wait at its starting point */ const path = m.along ? paths[m.along] || paths[norm(m.along)] || (P ? (riverLL(m.along) || []).map(P) : []) : m.lonlat && P ? m.lonlat.map(P) : (m.points || []).map(([a, b]) => [a * W, b * H]); if (!path || path.length < 2) continue;
      const k = eio(cl((ta - T(m.from)) / Math.max(0.3, T(m.to ?? (m.from ?? 0) + 1) - T(m.from)))); const q = along(path, lerp(m.start ?? 0, m.end ?? 1, k)); [x, y] = q.at(-1); }
    if (anim === 'pop' || anim === 'grow' || anim === 'slide') { const k = anim === 'pop' ? eback(u) : eout(u); ctx.translate(x, y); if (anim === 'pop') ctx.scale(Math.max(0.01, k), Math.max(0.01, k)); ctx.translate(-x, -y); if (anim === 'grow') ctx.translate(0, (1 - k) * H * 0.4); if (anim === 'slide') ctx.translate((1 - k) * -W, 0); }
    const k = it.s || 1;
    if (it.kind === 'map') drawMap(ctx, it, P, cam.zoom);
    else if (BANDS.has(it.kind)) band(ctx, it, ta);
    else if (it.kind === 'zone') { const mm = d._autoMap || d.items.find(i => i.kind === 'map'), on = P && mm ? [...highlighted(mm)] : []; const rects = areaRects(it, on);
      const p = rects ? rects.flatMap((r, i) => wavyRect(r, hs(it.label || '') + i)).map(P) : smooth(pts(it, P)); if (p.length > 2) {
      if (on.length) { ctx.save(); ctx.beginPath(); for (const n of on) for (const r of WORLDMAP[n].rings) r.forEach((q, i) => { const [a, b] = P(q); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); }); ctx.clip(); } /* zones stay inside the country */
      const shapes = rects ? rects.map((r, i) => wavyRect(r, hs(it.label || '') + i).map(P)) : [p]; for (const sp of shapes) inked(ctx, poly(sp), col(it, 'zone'), { shadow: false, lw: 4 / cam.zoom, alpha: it.opacity ?? 0.9 }); if (on.length) ctx.restore(); if (it.label) { let cx = p.reduce((a, q) => a + q[0], 0) / p.length, cy = p.reduce((a, q) => a + q[1], 0) / p.length;
        if (rects) { const r = rects[0], inside = on.flatMap(n => WORLDMAP[n].rings.flat()).filter(([lo, la]) => lo >= r[0] && lo <= r[2] && la >= r[1] && la <= r[3]); if (inside.length) { const lo = inside.reduce((a, q) => a + q[0], 0) / inside.length, la = inside.reduce((a, q) => a + q[1], 0) / inside.length; [cx, cy] = P([(lo + (r[0] + r[2]) / 2) / 2, (la + (r[1] + r[3]) / 2) / 2]); } } txt(ctx, String(it.label), cx, cy, U() * 0.042 * (it.size || 1) / cam.zoom, '#ffffff'); } } }
    else if (['river', 'road', 'line', 'arrow', 'shape'].includes(it.kind)) { let p = pts(it, P); if (anim === 'draw') p = along(p, u); if (p.length < 2) { ctx.restore(); continue; }
      const w = Math.min(it.kind === 'river' ? 1.8 : 6, it.w || 1) * U() * (it.kind === 'river' ? 0.016 : it.kind === 'road' ? 0.03 : 0.012) / (P ? Math.max(1, cam.zoom * 0.6) : 1), c = col(it, it.kind);
      if (it.kind === 'shape') inked(ctx, poly(p), c, { w: 200, h: 200 });
      else { if (it.dashed) { ctx.save(); ctx.setLineDash([w * 2, w * 1.6]); ctx.lineCap = 'round'; ctx.lineWidth = w; ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(...p[0]); for (const q of p.slice(1)) ctx.lineTo(...q); ctx.stroke(); ctx.restore(); } else inkLine(ctx, p, w, c, Math.max(2, w * 0.25));
        if (it.kind === 'road') { ctx.save(); ctx.setLineDash([w * 0.6, w * 0.6]); ctx.lineWidth = w * 0.12; ctx.strokeStyle = '#fff8e1'; ctx.beginPath(); ctx.moveTo(...p[0]); for (const q of p.slice(1)) ctx.lineTo(...q); ctx.stroke(); ctx.restore(); }
        if (it.kind === 'arrow') { const [a, b] = p.slice(-2), an = Math.atan2(b[1] - a[1], b[0] - a[0]), hl = w * 3; inked(ctx, poly([[b[0] + Math.cos(an) * hl * 0.6, b[1] + Math.sin(an) * hl * 0.6], [b[0] + Math.cos(an + 2.4) * hl, b[1] + Math.sin(an + 2.4) * hl], [b[0] + Math.cos(an - 2.4) * hl, b[1] + Math.sin(an - 2.4) * hl]]), c, { shadow: false, lw: 3 }); }
        if (it.label) { const m = p[Math.floor(p.length / 2)]; txt(ctx, String(it.label), m[0], m[1] - w * 2, U() * 0.04 * (it.size || 1) / cam.zoom, '#ffffff'); } } }
    else if (it.kind === 'snow' || it.kind === 'rain') { const snow = it.kind === 'snow'; ctx.fillStyle = snow ? '#ffffff' : 'rgba(170,210,255,0.8)'; for (let i = 0; i < 90; i++) { const px = (hash(i) * W * 1.4 + Math.sin(ta + i) * (snow ? 20 : 0)) - W * 0.2 + cam.x * W - W / 2, py = ((hash(i + 7) * H + ta * (snow ? 70 : 900)) % (H * 1.2)) - H * 0.1 + cam.y * H - H / 2; if (snow) { ctx.beginPath(); ctx.arc(px, py, 4, 0, 7); ctx.fill(); } else ctx.fillRect(px, py, 3, 26); } }
    else thing(ctx, it, x, y, k, ta, cam.zoom, sticker);
    ctx.restore(); } catch (e) { ctx.restore(); if (!it._warned) { it._warned = true; console.error('drawn item skipped: ' + it.kind + ' (' + e.message + ')'); } }
  }
  ctx.restore();
  // big on-screen text cards, outside the camera so they stay put
  for (const [it, dt] of banners) { const k = eback(cl(dt / 0.45)), out = it.hide != null ? 1 - cl((ta - T(it.hide)) / 0.4) : 1; const y = (it.y ?? 0.13) * H, s = String(it.text || '');
    ctx.save(); ctx.globalAlpha = out; ctx.translate(W / 2, y); ctx.scale(Math.max(0.01, k), Math.max(0.01, k)); ctx.rotate(-0.02);
    const fs = U() * (s.length > 60 ? 0.05 : 0.065), maxW = W * 0.82; ctx.font = `900 ${fs}px ${FONT}`; const rows = [''];
    for (const w of s.split(' ')) { const t2 = rows.at(-1) ? rows.at(-1) + ' ' + w : w; if (ctx.measureText(t2).width > maxW && rows.at(-1)) rows.push(w); else rows[rows.length - 1] = t2; }
    const lines = rows.slice(0, 3), tw = Math.min(W * 0.9, Math.max(...lines.map(l => ctx.measureText(l).width)) + U() * 0.08), bh = fs * 1.3 * lines.length + fs * 0.7;
    inked(ctx, rr(-tw / 2, -bh / 2, tw, bh, 16), it.color || '#ffd43b', { w: tw, h: bh, tone: false, lw: 6 });
    lines.forEach((l, i) => txt(ctx, l, 0, 2 + (i - (lines.length - 1) / 2) * fs * 1.3, fs, '#ffffff', 'center', tw - U() * 0.05)); ctx.restore(); }
}
const highlighted = m => new Set([...(m.countries || []), ...(m.focus || []), ...Object.keys(m.colors || {})].map(country).filter(Boolean));
// rounded corners for zones the AI drew as a few straight points
function smooth(p) { for (let n = 0; n < 3 && p.length < 200; n++) p = p.flatMap((a, i) => { const b = p[(i + 1) % p.length]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; }); return p; }
// zone "area": a part of the highlighted country (north, southwest, ...), with wavy inner edges, cut to its border
const AREAS = { all: [0, 0, 1, 1], north: [0, 0, 1, 0.38], south: [0, 0.62, 1, 1], west: [0, 0, 0.42, 1], east: [0.58, 0, 1, 1], center: [0.25, 0.28, 0.75, 0.72],
  northwest: [0, 0, 0.52, 0.48], northeast: [0.48, 0, 1, 0.48], southwest: [0, 0.52, 0.52, 1], southeast: [0.48, 0.52, 1, 1] };
function areaRects(it, on) { if (!it.area || !on.length) return null; const bs = on.map(n => WORLDMAP[n].box); const B = [Math.min(...bs.map(b => b[0])), Math.min(...bs.map(b => b[1])), Math.max(...bs.map(b => b[2])), Math.max(...bs.map(b => b[3]))];
  const list = Array.isArray(it.area) && typeof it.area[0] === 'number' ? [it.area] : [].concat(it.area).map(a => AREAS[norm(a)]).filter(Boolean); const w = B[2] - B[0], h = B[3] - B[1];
  return list.map(([x0, y0, x1, y1]) => [B[0] + x0 * w, B[3] - y1 * h, B[0] + x1 * w, B[3] - y0 * h]); } // [lon0, lat0, lon1, lat1]
function wavyRect([a, b, c, d2], seed) { const out = [], amp = Math.min(c - a, d2 - b) * 0.05, edge = (p, q) => { for (let i = 0; i < 16; i++) { const k = i / 16, x = lerp(p[0], q[0], k), y = lerp(p[1], q[1], k), wob = Math.sin(k * Math.PI * 3 + seed) * amp * Math.sin(k * Math.PI);
    out.push([x + (q[1] - p[1] ? wob : 0), y + (q[0] - p[0] ? wob : 0)]); } }; edge([a, d2], [c, d2]); edge([c, d2], [c, b]); edge([c, b], [a, b]); edge([a, b], [a, d2]); return out; }
function drawMap(ctx, m, P, zoom) {
  if (!P) return; const on = highlighted(m); const fill = m.colors || {};
  ctx.fillStyle = m.sea || '#9fd3f0'; ctx.fillRect(-W, -H, W * 3, H * 3);
  const ring = r => c2 => { r.forEach((q, i) => { const [x, y] = P(q); i ? c2.lineTo(x, y) : c2.moveTo(x, y); }); c2.closePath(); };
  const seen = c => { const [a, b] = [P([c.box[0], c.box[3]]), P([c.box[2], c.box[1]])]; return b[0] > -W && a[0] < 2 * W && b[1] > -H && a[1] < 2 * H; }; /* skip countries far off screen */
  for (const [n, c] of Object.entries(WORLDMAP)) { if (on.has(n) || m.neighbours === false || !seen(c)) continue; for (const r of c.rings) inked(ctx, ring(r), m.land || '#e9e1cf', { shadow: false, lw: 2.5 / zoom, stroke: '#b9ad94' }); }
  for (const n of on) { const key = Object.keys(fill).find(k => country(k) === n); for (const r of WORLDMAP[n].rings) inked(ctx, ring(r), key ? fill[key] : m.color || '#f7e7b4', { shadow: false, lw: 5 / zoom }); }
  if (m.labels) for (const n of on) { const b = WORLDMAP[n].box; const [x, y] = P([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]); txt(ctx, n, x, y, U() * 0.045 / zoom, '#ffffff'); }
}
// a scene that says base: "previous" starts from the picture of the scene before (already on screen, no animation)
export function inherit(d, prev) { if (!prev || d.base !== 'previous') return d; const keep = prev.items.filter(i => i.kind !== 'banner' && i.hide == null && !i.move) /* moving things (the guide) are placed again by the new scene */.map(i => { const c = { ...i }; delete c.show; delete c.anim; delete c.move; delete c._ch; return c; });
  return { ...d, sky: d.sky || prev.sky, items: [...keep, ...d.items] }; }
