// 2D comic sets. Each room is a flat "dollhouse": back wall, ceiling band, side walls in perspective and a floor
// that recedes to the wall. Furniture is a list of items with a depth (z) so it sorts with the characters.
// Spots, seats, surfaces and obstacles use world units (x -8..8, z 0..4.4). Outdoor sets have sky instead of a ceiling.
import { sx, sy, depthScale as K, inked, inkLine, rr, ell, poly, box, dots, lines, shade, cel, INK, hash } from './core.js';

const WALL_TOP = -950, BACK = 900, SIDE = 1500;
const SKY = { day: ['#7cc8ff', '#c9ecff'], sunset: ['#ff7a59', '#ffd27a'], night: ['#121543', '#2b2f7a'] };

/* ---------- shared painters ---------- */
function room(ctx, st, { wall, wall2, floor, floor2, ceil, trim = '#ffffff', floorStyle = 'planks' }) {
  // ceiling
  inked(ctx, poly([[-BACK, WALL_TOP], [BACK, WALL_TOP], [SIDE + 600, -1900], [-SIDE - 600, -1900]]), ceil, { shadow: false, lw: 5 });
  ctx.fillStyle = dots(ctx, 'rgba(40,20,60,0.16)', 10, 2.6); ctx.fill();
  // side walls
  for (const s of [-1, 1]) { inked(ctx, poly([[s * BACK, WALL_TOP], [s * BACK, 0], [s * (SIDE + 600), 1500], [s * (SIDE + 600), -1900]]), shade(wall, -0.12), { shadow: false, lw: 5 });
    ctx.save(); ctx.beginPath(); poly([[s * BACK, WALL_TOP], [s * BACK, 0], [s * (SIDE + 600), 1500], [s * (SIDE + 600), -1900]])(ctx); ctx.fillStyle = lines(ctx, 'rgba(40,20,60,0.12)', 9, 2); ctx.fill(); ctx.restore(); }
  // back wall + halftone fade toward the ceiling
  inked(ctx, rr(-BACK, WALL_TOP, BACK * 2, -WALL_TOP, 0), wall, { shadow: false, lw: 5 });
  ctx.save(); ctx.beginPath(); ctx.rect(-BACK, WALL_TOP, BACK * 2, 330); ctx.fillStyle = dots(ctx, 'rgba(60,20,80,0.16)', 11, 3); ctx.fill(); ctx.restore();
  if (wall2) { inked(ctx, rr(-BACK, -230, BACK * 2, 230, 0), wall2, { shadow: false, lw: 4 }); inked(ctx, rr(-BACK, -244, BACK * 2, 16, 0), trim, { shadow: false, lw: 3.5 }); }
  inked(ctx, rr(-BACK, -26, BACK * 2, 26, 0), trim, { shadow: false, lw: 3.5 });
  // floor
  inked(ctx, poly([[-BACK, 0], [BACK, 0], [SIDE + 600, 1500], [SIDE + 600, 2200], [-SIDE - 600, 2200], [-SIDE - 600, 1500]]), floor, { shadow: false, lw: 5 });
  ctx.save(); ctx.beginPath(); poly([[-BACK, 0], [BACK, 0], [SIDE + 600, 1500], [SIDE + 600, 2200], [-SIDE - 600, 2200], [-SIDE - 600, 1500]])(ctx); ctx.clip();
  ctx.strokeStyle = shade(floor, -0.25); ctx.lineWidth = 3;
  if (floorStyle === 'planks') { for (let i = -14; i <= 14; i++) { ctx.beginPath(); ctx.moveTo(i * 64, 0); ctx.lineTo(i * 64 * 2.6, 2200); ctx.stroke(); }
    for (let r = 1; r < 14; r++) { const y = r * r * 13; for (let i = -14; i <= 14; i++) if ((i + r) % 3 === 0) { const x = i * 64 * (1 + y / 1370); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 50 * (1 + y / 1370), y); ctx.stroke(); } } }
  else if (floorStyle === 'checker') { const rows = [0, 60, 135, 230, 350, 500, 690, 930, 1240, 1640, 2200];
    for (let r = 0; r < rows.length - 1; r++) for (let i = -16; i < 16; i++) if ((i + r) % 2 === 0) { const a = rows[r], b = rows[r + 1], f = y => 1 + y / 1370; ctx.beginPath(); poly([[i * 110 * f(a), a], [(i + 1) * 110 * f(a), a], [(i + 1) * 110 * f(b), b], [i * 110 * f(b), b]])(ctx); ctx.fillStyle = floor2; ctx.fill(); } }
  else if (floorStyle === 'carpet') { ctx.fillStyle = dots(ctx, 'rgba(255,255,255,0.10)', 12, 2.4); ctx.fillRect(-3000, 0, 6000, 2400); }
  else if (floorStyle === 'prayer') { const rows = [0, 110, 250, 430, 660, 950, 1320, 1800, 2400]; for (let r = 0; r < rows.length - 1; r++) { const a = rows[r], b = rows[r + 1], f = y => 1 + y / 1370;
      for (let i = -12; i < 12; i++) { ctx.beginPath(); poly([[i * 150 * f(a) + 8, a + 6], [(i + 1) * 150 * f(a) - 8, a + 6], [(i + 1) * 150 * f(b) - 8, b - 6], [i * 150 * f(b) + 8, b - 6]])(ctx); ctx.fillStyle = (i + r) % 2 ? floor2 : shade(floor2, 0.12); ctx.fill(); ctx.stroke(); } } }
  ctx.fillStyle = 'rgba(0,0,0,0.10)'; ctx.fillRect(-3000, 0, 6000, 60); // contact shadow under the wall
  ctx.restore();
}
function outdoor(ctx, st, { ground, ground2, far = 'trees' }) {
  const [a, b] = SKY[st.time] || SKY.day; const g = ctx.createLinearGradient(0, -1900, 0, 0); g.addColorStop(0, a); g.addColorStop(1, b); ctx.fillStyle = g; ctx.fillRect(-3200, -2000, 6400, 2100);
  ctx.fillStyle = dots(ctx, 'rgba(255,255,255,0.18)', 12, 3); ctx.fillRect(-3200, -2000, 6400, 900);
  if (st.time === 'night') { for (let i = 0; i < 70; i++) { ctx.fillStyle = '#fff8c8'; ctx.beginPath(); ctx.arc((hash(i) - 0.5) * 4000, -1900 + hash(i + 9) * 1300, 2 + hash(i + 3) * 3, 0, 7); ctx.fill(); }
    inked(ctx, ell(520, -1250, 70, 70), '#fff3b0', { w: 140, h: 140, sdx: 0.3, sdy: 0.1 }); }
  else inked(ctx, ell(st.time === 'sunset' ? -420 : 520, st.time === 'sunset' ? -480 : -1280, 95, 95), st.time === 'sunset' ? '#ffcf4d' : '#fff27a', { shadow: false, lw: 5 });
  // clouds
  for (let i = 0; i < 6; i++) { const x = (hash(i * 7) - 0.5) * 3400 + (st.t || 0) * 6, y = -1700 + hash(i * 5) * 700; ctx.save(); ctx.translate(x, y);
    inked(ctx, c => { c.ellipse(0, 0, 120, 46, 0, 0, 7); c.moveTo(150, 0); c.ellipse(60, -30, 80, 50, 0, 0, 7); c.moveTo(80, 10); c.ellipse(-60, -20, 70, 44, 0, 0, 7); }, st.time === 'night' ? '#3c4290' : '#ffffff', { w: 240, h: 90, sdx: 0, sdy: 0.25, tone: false, lw: 4 }); ctx.restore(); }
  // distant hills / buildings
  inked(ctx, c => { c.moveTo(-3200, -40); for (let x = -3200; x <= 3200; x += 200) c.lineTo(x, -170 - Math.sin(x * 0.004) * 90 - hash(x) * 50); c.lineTo(3200, -40); c.closePath(); }, st.time === 'night' ? '#26306a' : '#7fbf6a', { shadow: false, lw: 4 });
  if (far === 'trees') for (let i = 0; i < 16; i++) { const x = -2600 + i * 340 + hash(i) * 80; tree(ctx, x, -40, 0.55 + hash(i + 2) * 0.2, st, true); }
  // ground
  inked(ctx, rr(-3200, -60, 6400, 2400, 0), ground, { shadow: false, lw: 5 });
  ctx.fillStyle = dots(ctx, 'rgba(0,40,0,0.14)', 12, 2.6); ctx.fillRect(-3200, -60, 6400, 2400);
  if (ground2) { inked(ctx, poly([[-130, -60], [130, -60], [700, 2200], [-700, 2200]]), ground2, { shadow: false, lw: 4 }); }
}
function tree(ctx, x, y, s, st, far) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  inked(ctx, rr(-22, -220, 44, 230, 10), '#8a5a35', { w: 44, h: 230 });
  inked(ctx, c => { c.ellipse(0, -330, 150, 130, 0, 0, 7); c.moveTo(220, -260); c.ellipse(90, -260, 110, 90, 0, 0, 7); c.moveTo(-10, -250); c.ellipse(-90, -260, 110, 90, 0, 0, 7); }, far ? (st.time === 'night' ? '#1f4a4a' : '#4c9e4f') : (st.time === 'night' ? '#245c4c' : '#5bb85a'), { w: 300, h: 260, sdx: -0.15, sdy: -0.15, lw: far ? 4 : 5 });
  ctx.restore();
}
function windowPane(ctx, x, y, w, h, st, { curtain = '#ef5350', arch = false } = {}) {
  const [a, b] = SKY[st.time] || SKY.day;
  const shape = arch ? c => { c.moveTo(x, y + h); c.lineTo(x, y + w / 2); c.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); c.lineTo(x + w, y + h); c.closePath(); } : rr(x, y, w, h, 6);
  inked(ctx, c => { c.rect(x - 18, y - 18, w + 36, h + 36); }, '#ffffff', { shadow: false, lw: 4.5 });
  ctx.save(); ctx.beginPath(); shape(ctx); ctx.clip(); const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, a); g.addColorStop(1, b); ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  if (st.time === 'night') { ctx.fillStyle = '#fff8c8'; for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(x + hash(i + x) * w, y + hash(i + y) * h * 0.7, 2.5, 0, 7); ctx.fill(); } }
  else { ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.moveTo(x + w * 0.15, y + h); ctx.lineTo(x + w * 0.45, y); ctx.lineTo(x + w * 0.6, y); ctx.lineTo(x + w * 0.3, y + h); ctx.fill();
    inked(ctx, c => c.ellipse(x + w * 0.5, y + h + 10, w * 0.7, h * 0.28, 0, 0, 7), st.time === 'sunset' ? '#7a5a8a' : '#77c76a', { shadow: false, lw: 3 }); }
  ctx.restore(); ctx.beginPath(); shape(ctx); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
  inkLine(ctx, [[x + w / 2, y + (arch ? w / 2 - 20 : 0)], [x + w / 2, y + h]], 8, '#ffffff', 3.5); inkLine(ctx, [[x, y + h * 0.55], [x + w, y + h * 0.55]], 8, '#ffffff', 3.5);
  if (curtain) for (const s of [0, 1]) { const cx = s ? x + w + 6 : x - 70; inked(ctx, c => { c.moveTo(cx, y - 30); c.lineTo(cx + 64, y - 30); c.quadraticCurveTo(cx + (s ? 10 : 54), y + h * 0.5, cx + 64 - (s ? 0 : 0), y + h + 30); c.lineTo(cx, y + h + 30); c.closePath(); }, curtain, { w: 64, h, sdx: s ? 0.35 : -0.35, sdy: 0 }); }
}
function picture(ctx, x, y, w, h, frame, art, seed = 1) {
  inked(ctx, rr(x, y, w, h, 4), frame, { w, h });
  inked(ctx, rr(x + 12, y + 12, w - 24, h - 24, 2), '#fff6df', { shadow: false, lw: 3 });
  ctx.save(); ctx.beginPath(); ctx.rect(x + 12, y + 12, w - 24, h - 24); ctx.clip();
  if (art === 'mountains') { inked(ctx, poly([[x + 6, y + h - 12], [x + w * 0.35, y + h * 0.35], [x + w * 0.6, y + h - 12]]), '#5c7cfa', { shadow: false, lw: 3 }); inked(ctx, poly([[x + w * 0.4, y + h - 12], [x + w * 0.7, y + h * 0.45], [x + w, y + h - 12]]), '#7048e8', { shadow: false, lw: 3 }); inked(ctx, ell(x + w * 0.75, y + h * 0.3, 14, 14), '#ffd43b', { shadow: false, lw: 3 }); }
  else if (art === 'abstract') { for (let i = 0; i < 4; i++) inked(ctx, ell(x + w * hash(seed + i), y + h * hash(seed + i + 4), 18 + 20 * hash(i + seed), 18 + 20 * hash(i + seed)), ['#ff6b6b', '#4dabf7', '#ffd43b', '#51cf66'][i], { shadow: false, lw: 3 }); }
  else if (art === 'calligraphy') { ctx.strokeStyle = '#2b7a4b'; ctx.lineWidth = 5; ctx.beginPath(); for (let i = 0; i < 5; i++) { ctx.moveTo(x + 24 + i * (w - 48) / 5, y + h * 0.6); ctx.quadraticCurveTo(x + 40 + i * (w - 48) / 5, y + h * 0.25, x + 30 + (i + 0.8) * (w - 48) / 5, y + h * 0.55); } ctx.stroke(); }
  ctx.restore();
}
function clock(ctx, x, y, r, t) { inked(ctx, ell(x, y, r, r), '#ffffff', { w: 2 * r, h: 2 * r }); ctx.lineWidth = 4; ctx.strokeStyle = INK; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78); ctx.lineTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9); ctx.stroke(); }
  const m = (t || 0) / 60 * Math.PI * 2; inkLine(ctx, [[x, y], [x + Math.sin(m * 8) * r * 0.7, y - Math.cos(m * 8) * r * 0.7]], 3, INK, 0); inkLine(ctx, [[x, y], [x + Math.sin(1.2) * r * 0.45, y - Math.cos(1.2) * r * 0.45]], 5, INK, 0); }
function wallDoor(ctx, x, st, color = '#8d5a3b') {
  const w = 190, h = 420, y = -h; const open = st.doors?.door || 0;
  inked(ctx, rr(x - w / 2 - 16, y - 16, w + 32, h + 16, 4), '#ffffff', { shadow: false, lw: 4.5 });
  inked(ctx, rr(x - w / 2, y, w, h, 2), '#2a1d3a', { shadow: false, lw: 4 });
  ctx.fillStyle = dots(ctx, 'rgba(255,255,255,0.07)', 8, 2); ctx.fillRect(x - w / 2, y, w, h);
  const dw = w * (1 - open * 0.82); // the door swings in: it narrows toward the hinge
  inked(ctx, rr(x - w / 2, y, dw, h, 2), color, { w: dw, h, sdx: 0.2, sdy: 0 });
  if (dw > 60) { inked(ctx, rr(x - w / 2 + dw * 0.15, y + 40, dw * 0.7, 140, 4), shade(color, 0.12), { shadow: false, lw: 3 }); inked(ctx, rr(x - w / 2 + dw * 0.15, y + 220, dw * 0.7, 150, 4), shade(color, 0.12), { shadow: false, lw: 3 }); inked(ctx, ell(x - w / 2 + dw * 0.86, y + h * 0.52, 9, 9), '#ffd43b', { shadow: false, lw: 3 }); }
}
function ceilingLamp(ctx, x, st, color = '#ffd8a8') {
  inkLine(ctx, [[x, WALL_TOP - 200], [x, WALL_TOP + 70]], 4, INK, 0);
  inked(ctx, c => { c.moveTo(x - 80, WALL_TOP + 150); c.lineTo(x - 40, WALL_TOP + 70); c.lineTo(x + 40, WALL_TOP + 70); c.lineTo(x + 80, WALL_TOP + 150); c.closePath(); }, color, { w: 160, h: 80 });
  if (st.lights !== 'off') { ctx.save(); ctx.globalCompositeOperation = 'screen'; const g = ctx.createRadialGradient(x, WALL_TOP + 160, 10, x, WALL_TOP + 160, 420); g.addColorStop(0, 'rgba(255,230,160,0.35)'); g.addColorStop(1, 'rgba(255,230,160,0)'); ctx.fillStyle = g; ctx.fillRect(x - 420, WALL_TOP, 840, 600); ctx.restore(); }
}
function plant(ctx, x, z, s = 1) { const y = sy(z), k = K(z) * s; ctx.save(); ctx.translate(sx(x), y); ctx.scale(k, k);
  for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.33; ctx.save(); ctx.rotate(a + Math.PI / 2); inked(ctx, ell(0, -150, 26, 90), i % 2 ? '#3fa34d' : '#2f8f43', { w: 52, h: 180, sdx: 0.3, sdy: 0 }); ctx.restore(); }
  inked(ctx, poly([[-55, -95], [55, -95], [40, 0], [-40, 0]]), '#e8590c', { w: 110, h: 95 }); ctx.restore(); }
const scaled = (x, z, fn) => ctx => { ctx.save(); ctx.translate(sx(x), sy(z)); const k = K(z); ctx.scale(k, k); fn(ctx); ctx.restore(); };
const shadowBlob = (ctx, w) => { ctx.fillStyle = 'rgba(30,10,50,0.22)'; ctx.beginPath(); ctx.ellipse(0, 0, w / 2, 16, 0, 0, 7); ctx.fill(); };

/* ---------- furniture (drawn at their own depth; origin = floor point under the front centre) ---------- */
const F = {
  couch: (color) => ctx => { shadowBlob(ctx, 440);
    inked(ctx, rr(-210, -205, 420, 120, 34), color, { w: 420, h: 120 });                  // backrest
    inked(ctx, rr(-200, -110, 400, 60, 16), shade(color, 0.12), { w: 400, h: 60 });      // seat cushions
    inkLine(ctx, [[0, -108], [0, -54]], 0.1, INK, 2.2);
    inked(ctx, rr(-205, -60, 410, 50, 10), shade(color, -0.1), { w: 410, h: 50 });
    for (const s of [-1, 1]) inked(ctx, rr(s * 215 - 32, -150, 64, 140, 26), color, { w: 64, h: 140 });
    for (const s of [-1, 1]) inked(ctx, rr(s * 180 - 10, -12, 20, 14, 3), '#5a3d2b', { shadow: false, lw: 3 }); },
  coffeeTable: () => ctx => { shadowBlob(ctx, 260); inked(ctx, rr(-130, -78, 260, 24, 8), '#c8865a', { w: 260, h: 24 }); for (const s of [-1, 1]) inked(ctx, rr(s * 105 - 9, -56, 18, 56, 4), '#9a5f3a', { w: 18, h: 56 }); },
  tv: () => ctx => { shadowBlob(ctx, 300); inked(ctx, rr(-150, -110, 300, 110, 8), '#6d4c41', { w: 300, h: 110 }); inked(ctx, rr(-120, -88, 110, 66, 4), '#5d4037', { shadow: false, lw: 3 }); inked(ctx, rr(10, -88, 110, 66, 4), '#5d4037', { shadow: false, lw: 3 });
    inked(ctx, rr(-170, -330, 340, 200, 10), '#222', { w: 340, h: 200, tone: false }); ctx.fillStyle = '#3d5afe'; ctx.fillRect(-155, -317, 310, 174); ctx.fillStyle = dots(ctx, 'rgba(255,255,255,0.2)', 7, 1.8); ctx.fillRect(-155, -317, 310, 174);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.moveTo(-120, -317); ctx.lineTo(-40, -317); ctx.lineTo(-110, -143); ctx.lineTo(-155, -143); ctx.fill(); inked(ctx, rr(-30, -132, 60, 22, 3), '#333', { shadow: false, lw: 3 }); },
  lampStand: () => ctx => { shadowBlob(ctx, 90); inked(ctx, rr(-40, -16, 80, 16, 5), '#444', { w: 80, h: 16 }); inkLine(ctx, [[0, -14], [0, -330]], 8, '#666', 3.5); inked(ctx, poly([[-70, -320], [70, -320], [45, -420], [-45, -420]]), '#ffe08a', { w: 140, h: 100 }); },
  fridge: (st) => ctx => { const o = st.doors?.fridge || 0; shadowBlob(ctx, 240);
    inked(ctx, rr(-115, -470, 230, 470, 16), '#eef3f7', { w: 230, h: 470 });
    if (o > 0.02) { inked(ctx, rr(-100, -455, 200, 300, 8), '#fff9db', { shadow: false, lw: 3.5 }); ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = `rgba(255,240,170,${0.5 * o})`; ctx.fillRect(-100, -455, 200, 300); ctx.restore();
      for (const yy of [-360, -260]) inkLine(ctx, [[-96, yy], [96, yy]], 3, '#cfd8dc', 2.5); inked(ctx, ell(-40, -380, 26, 18), '#ff922b', { shadow: false, lw: 3 }); inked(ctx, rr(20, -410, 40, 52, 6), '#74c0fc', { shadow: false, lw: 3 }); inked(ctx, rr(-60, -296, 90, 36, 8), '#ffe066', { shadow: false, lw: 3 }); }
    const dw = 230 * (1 - o * 0.85); inked(ctx, rr(-115 - (230 - dw) * 0 - (o > 0.02 ? 230 * o * 0.6 : 0), -470, Math.max(dw, 30), 310, 14), '#e3ebf0', { w: dw, h: 310, sdx: 0.2, sdy: 0 });
    inked(ctx, rr(-115, -150, 230, 150, 14), '#e3ebf0', { w: 230, h: 150 }); inkLine(ctx, [[85, -135], [85, -60]], 6, '#9aa5ad', 3); if (o < 0.5) inkLine(ctx, [[85, -430], [85, -330]], 6, '#9aa5ad', 3);
    inked(ctx, rr(-70, -400, 34, 34, 4), '#ff6b6b', { shadow: false, lw: 3 }); inked(ctx, rr(-30, -380, 40, 28, 4), '#ffd43b', { shadow: false, lw: 3 }); },
  counter: (w, color = '#f08c5a') => ctx => { shadowBlob(ctx, w); inked(ctx, rr(-w / 2, -170, w, 170, 6), color, { w, h: 170 }); inked(ctx, rr(-w / 2 - 12, -186, w + 24, 24, 6), '#f8f9fa', { w: w + 24, h: 24 });
    for (let i = 0; i < Math.floor(w / 130); i++) { const x = -w / 2 + 20 + i * 130; inked(ctx, rr(x, -150, 110, 130, 6), shade(color, 0.1), { shadow: false, lw: 3 }); inked(ctx, rr(x + 45, -100, 20, 8, 3), '#ffffff', { shadow: false, lw: 2.5 }); } },
  sink: () => ctx => { inked(ctx, rr(-60, -196, 120, 14, 5), '#adb5bd', { shadow: false, lw: 3.5 }); inkLine(ctx, [[0, -196], [0, -250], [30, -250]], 8, '#ced4da', 3); },
  stove: (st) => ctx => { for (const s of [-1, 1]) { inked(ctx, ell(s * 40, -192, 32, 8), '#495057', { shadow: false, lw: 3 }); } inked(ctx, rr(-80, -150, 160, 110, 8), '#343a40', { w: 160, h: 110 }); ctx.fillStyle = '#ff922b'; ctx.fillRect(-60, -130, 120, 60);
    inked(ctx, rr(-60, -560, 120, 120, 10), '#ced4da', { w: 120, h: 120 }); inked(ctx, poly([[-110, -440], [110, -440], [70, -480], [-70, -480]]), '#adb5bd', { w: 220, h: 40 }); },
  table: (w = 300, color = '#d9a066') => ctx => { shadowBlob(ctx, w); inked(ctx, rr(-w / 2, -150, w, 26, 8), color, { w, h: 26 }); inked(ctx, rr(-w / 2 + 6, -126, w - 12, 20, 4), '#ffffff', { shadow: false, lw: 3 }); for (const s of [-1, 1]) inked(ctx, rr(s * (w / 2 - 30) - 10, -124, 20, 124, 5), shade(color, -0.15), { w: 20, h: 124 }); },
  chair: (facing, color = '#e8590c') => Object.assign(ctx => { shadowBlob(ctx, 110); const s = facing > 0 ? -1 : 1; inked(ctx, rr(s * 45 - 10, -250, 20, 250, 6), color, { w: 20, h: 250 }); inked(ctx, rr(-55, -100, 110, 20, 6), shade(color, 0.15), { w: 110, h: 20 }); for (const q of [-1, 1]) inked(ctx, rr(q * 42 - 7, -82, 14, 82, 4), shade(color, -0.15), { w: 14, h: 82 }); }, { chair: true }),
  bed: (st, color = '#5c7cfa') => ctx => { shadowBlob(ctx, 520);
    inked(ctx, rr(-280, -330, 46, 330, 12), '#a0673f', { w: 46, h: 330 }); inked(ctx, rr(236, -200, 40, 200, 10), '#a0673f', { w: 40, h: 200 });
    inked(ctx, rr(-240, -130, 480, 70, 14), '#ffffff', { w: 480, h: 70 }); inked(ctx, rr(-240, -70, 480, 60, 10), '#a0673f', { w: 480, h: 60 });
    inked(ctx, rr(-225, -175, 130, 50, 22), '#fff3bf', { w: 130, h: 50 }); },
  blanket: (color = '#5c7cfa') => ctx => { inked(ctx, c => { c.moveTo(-90, -132); c.quadraticCurveTo(80, -150, 245, -128); c.lineTo(250, -40); c.lineTo(-90, -40); c.closePath(); }, color, { w: 340, h: 100, sdx: 0, sdy: -0.3 }); ctx.fillStyle = dots(ctx, 'rgba(255,255,255,0.2)', 10, 2.4); ctx.fill(); },
  desk: () => ctx => { shadowBlob(ctx, 300); inked(ctx, rr(-150, -160, 300, 24, 6), '#b07d52', { w: 300, h: 24 }); inked(ctx, rr(40, -136, 100, 136, 6), '#9a6a43', { w: 100, h: 136 }); inked(ctx, rr(-140, -136, 18, 136, 4), '#9a6a43', { w: 18, h: 136 });
    inked(ctx, rr(-100, -260, 120, 90, 6), '#343a40', { w: 120, h: 90, tone: false }); ctx.fillStyle = '#69db7c'; ctx.fillRect(-90, -250, 100, 66); inkLine(ctx, [[-40, -170], [-40, -162]], 10, '#495057', 3); },
  board: () => ctx => { inked(ctx, rr(-300, -690, 600, 330, 8), '#8d6e63', { w: 600, h: 330 }); inked(ctx, rr(-282, -672, 564, 294, 4), '#2f5d50', { shadow: false, lw: 3 }); ctx.fillStyle = dots(ctx, 'rgba(255,255,255,0.05)', 7, 2); ctx.fillRect(-282, -672, 564, 294);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-240, -600); ctx.lineTo(-120, -600); ctx.moveTo(-240, -540); ctx.lineTo(-60, -540); ctx.moveTo(-240, -480); ctx.lineTo(-150, -480); ctx.stroke();
    ctx.beginPath(); ctx.arc(140, -540, 60, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(80, -540); ctx.lineTo(200, -540); ctx.stroke(); inked(ctx, rr(-290, -384, 580, 18, 4), '#a1887f', { shadow: false, lw: 3 }); },
  teacherDesk: () => ctx => { shadowBlob(ctx, 280); inked(ctx, rr(-140, -170, 280, 170, 8), '#a1887f', { w: 280, h: 170 }); inked(ctx, rr(-150, -186, 300, 22, 6), '#bcaaa4', { w: 300, h: 22 }); inked(ctx, ell(80, -205, 24, 22), '#ff6b6b', { w: 48, h: 44 }); inkLine(ctx, [[82, -226], [90, -240]], 3, '#5d4037', 2); inked(ctx, rr(-90, -210, 90, 24, 3), '#4dabf7', { shadow: false, lw: 3 }); },
  studentDesk: () => ctx => { shadowBlob(ctx, 220); inked(ctx, rr(-110, -125, 220, 20, 6), '#ffd8a8', { w: 220, h: 20 }); for (const s of [-1, 1]) inkLine(ctx, [[s * 90, -105], [s * 90, 0]], 8, '#868e96', 3); inked(ctx, rr(-60, -138, 70, 16, 3), '#ffffff', { shadow: false, lw: 2.5 }); },
  bench: () => ctx => { shadowBlob(ctx, 380); inked(ctx, rr(-190, -200, 380, 26, 8), '#b5651d', { w: 380, h: 26 }); inked(ctx, rr(-190, -165, 380, 24, 8), '#b5651d', { w: 380, h: 24 }); inked(ctx, rr(-200, -100, 400, 26, 8), '#c97a2b', { w: 400, h: 26 });
    for (const s of [-1, 1]) { inkLine(ctx, [[s * 160, -74], [s * 160, 0]], 10, '#343a40', 3); inkLine(ctx, [[s * 175, -100], [s * 175, -210]], 9, '#343a40', 3); } },
  cart: () => ctx => { shadowBlob(ctx, 300); inked(ctx, rr(-140, -230, 280, 170, 12), '#ffffff', { w: 280, h: 170 }); ctx.fillStyle = '#ff8fab'; ctx.fillRect(-138, -150, 276, 30);
    for (const s of [-1, 1]) inked(ctx, ell(s * 90, -40, 40, 40), '#495057', { w: 80, h: 80 }); inkLine(ctx, [[0, -230], [0, -430]], 7, '#868e96', 3);
    inked(ctx, c => { c.moveTo(-170, -420); c.quadraticCurveTo(0, -540, 170, -420); c.closePath(); }, '#ff6b6b', { w: 340, h: 120, sdx: 0, sdy: -0.3 }); for (let i = -2; i <= 2; i++) inked(ctx, ell(i * 40, -258, 16, 16), ['#ffd8a8', '#ff8fab', '#b2f2bb', '#ffec99', '#a5d8ff'][i + 2], { shadow: false, lw: 3 }); },
  lampPost: (st) => ctx => { inkLine(ctx, [[0, 0], [0, -620]], 14, '#343a40', 4); inked(ctx, rr(-40, -690, 80, 80, 14), st.time === 'night' ? '#fff3bf' : '#f1f3f5', { w: 80, h: 80 }); },
  rehal: () => ctx => { shadowBlob(ctx, 120); inked(ctx, poly([[-60, 0], [0, -70], [60, 0], [48, 0], [0, -56], [-48, 0]]), '#8d5a3b', { w: 120, h: 70 }); inked(ctx, poly([[-62, -64], [0, -96], [62, -64], [0, -40]]), '#2b7a4b', { w: 124, h: 56 }); },
  cushion: (color = '#2b7a4b') => ctx => { shadowBlob(ctx, 150); inked(ctx, rr(-75, -26, 150, 26, 12), color, { w: 150, h: 26 }); },
  fountain: () => ctx => { shadowBlob(ctx, 420); inked(ctx, rr(-210, -110, 420, 110, 20), '#e9ecef', { w: 420, h: 110 }); inked(ctx, rr(-190, -100, 380, 24, 8), '#4dabf7', { shadow: false, lw: 3 }); inked(ctx, rr(-30, -240, 60, 140, 10), '#dee2e6', { w: 60, h: 140 }); inked(ctx, ell(0, -250, 90, 22), '#e9ecef', { w: 180, h: 44 });
    ctx.strokeStyle = '#a5d8ff'; ctx.lineWidth = 6; ctx.lineCap = 'round'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, -270); ctx.quadraticCurveTo(s * 90, -350, s * 150, -110); ctx.stroke(); } },
};

/* ---------- set definitions ---------- */
const spot = (x, z, type = 'stand', facing = 0, extra = {}) => ({ x, z, type, facing, ...extra });
const STD = { center: spot(0, 2.9), front_left: spot(-3.6, 3.6, 'stand', 0.5), front_right: spot(3.6, 3.6, 'stand', -0.5) };
const item = (x, z, draw, o = {}) => ({ x, z, draw: scaled(x, z, draw), chair: !!draw.chair, ...o });

/* ---------- places of work: restaurant, restaurant kitchen, shop, office, hospital, farm, city street ---------- */
const steel = '#cfd6db', steelD = '#9aa5ad';
function wallShelves(ctx, x0, x1, top, rows = 3, gap = 150) {
  const cols = ['#ff8787', '#74c0fc', '#ffd43b', '#69db7c', '#b197fc', '#ffa94d', '#f783ac', '#63e6be'];
  inked(ctx, rr(x0, top, x1 - x0, rows * gap + 20, 4), '#a0673f', { shadow: false, lw: 4.5 });
  inked(ctx, rr(x0 + 12, top + 12, x1 - x0 - 24, rows * gap - 4, 2), '#f3e4c8', { shadow: false, lw: 3 });
  for (let r = 0; r < rows; r++) { const y = top + 12 + (r + 1) * gap - 14; inked(ctx, rr(x0 + 8, y, x1 - x0 - 16, 14, 2), '#c8865a', { shadow: false, lw: 3 });
    for (let x = x0 + 24, i = 0; ; i++) { const w = 34 + Math.floor(hash(i * 3 + r * 17) * 28), h = 56 + Math.floor(hash(i * 5 + r * 3) * 56); if (x + w > x1 - 24) break; const jar = (i + r) % 3 === 2, hh = jar ? h * 0.75 : h;
      inked(ctx, rr(x, y - hh, w, hh, jar ? 9 : 3), cols[(i * 3 + r * 2) % cols.length], { shadow: false, lw: 3 }); ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fillRect(x + 6, y - hh * 0.62, w - 12, 9); x += w + 10; } }
}
const G = {
  barCounter: (w) => ctx => { F.counter(w, '#9c3d2e')(ctx); // plates and a bell waiting on the pass
    for (let i = 0; i < 2; i++) { inked(ctx, ell(-w / 2 + 70 + i * 92, -192, 36, 8), '#ffffff', { shadow: false, lw: 3 }); inked(ctx, ell(-w / 2 + 64 + i * 92, -198, 16, 7), ['#ff922b', '#69db7c'][i], { shadow: false, lw: 2.5 }); }
    inked(ctx, c => { c.arc(w / 2 - 60, -188, 18, Math.PI, 0); c.closePath(); }, '#ffd43b', { shadow: false, lw: 3 }); inked(ctx, ell(w / 2 - 60, -210, 5, 5), '#ffd43b', { shadow: false, lw: 2.5 }); },
  dinerTable: (w = 300, cloth = '#e03131') => ctx => { shadowBlob(ctx, w); for (const s of [-1, 1]) inked(ctx, rr(s * (w / 2 - 40) - 10, -124, 20, 124, 5), '#6d4c41', { w: 20, h: 124 });
    const top = c => { c.moveTo(-w / 2 - 6, -150); c.lineTo(w / 2 + 6, -150); c.lineTo(w / 2 + 18, -84); c.lineTo(-w / 2 - 18, -84); c.closePath(); };
    inked(ctx, top, '#ffffff', { w: w + 36, h: 66, sdx: 0, sdy: -0.25 }); ctx.save(); ctx.beginPath(); top(ctx); ctx.clip(); ctx.fillStyle = cloth; for (let i = -9; i < 9; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) ctx.fillRect(i * 22, -150 + j * 22, 22, 22); ctx.restore();
    ctx.beginPath(); top(ctx); ctx.lineWidth = 4.5; ctx.strokeStyle = INK; ctx.stroke();
    inked(ctx, rr(w / 2 - 52, -186, 18, 36, 4), '#ffffff', { shadow: false, lw: 3 }); inked(ctx, ell(w / 2 - 43, -196, 6, 10), '#ffd43b', { shadow: false, lw: 2.5 }); },
  podium: () => ctx => { shadowBlob(ctx, 120); inked(ctx, poly([[-50, 0], [50, 0], [40, -190], [-40, -190]]), '#6d4c41', { w: 100, h: 190 }); inked(ctx, poly([[-62, -190], [62, -190], [52, -228], [-52, -228]]), '#8d6e63', { w: 124, h: 38 }); inked(ctx, rr(-26, -150, 52, 70, 4), '#ffd43b', { shadow: false, lw: 3 }); },
  steelCounter: (w, top = 'board') => ctx => { shadowBlob(ctx, w); inked(ctx, rr(-w / 2, -170, w, 170, 4), steel, { w, h: 170 }); inked(ctx, rr(-w / 2 - 10, -186, w + 20, 22, 4), '#eef2f4', { w: w + 20, h: 22 });
    for (let i = 0; i < Math.floor(w / 120); i++) { const x = -w / 2 + 16 + i * 120; inked(ctx, rr(x, -150, 104, 126, 4), shade(steel, 0.08), { shadow: false, lw: 3 }); inkLine(ctx, [[x + 30, -136], [x + 74, -136]], 5, steelD, 2); }
    if (top === 'board') { inked(ctx, rr(-w / 2 + 20, -200, 150, 16, 4), '#d9a066', { shadow: false, lw: 3 }); inked(ctx, ell(-w / 2 + 60, -210, 16, 12), '#e03131', { shadow: false, lw: 3 }); inked(ctx, ell(-w / 2 + 100, -208, 14, 10), '#51cf66', { shadow: false, lw: 3 }); inkLine(ctx, [[-w / 2 + 128, -206], [-w / 2 + 176, -214]], 6, '#adb5bd', 2.5); }
    else { for (let i = 0; i < 2; i++) { inked(ctx, ell(-w / 2 + 60 + i * 86, -192, 36, 8), '#ffffff', { shadow: false, lw: 3 }); inked(ctx, ell(-w / 2 + 56 + i * 86, -198, 16, 7), ['#ffa94d', '#e03131'][i], { shadow: false, lw: 2.5 }); }
      for (const x of [-w / 4, w / 4]) { inkLine(ctx, [[x, -470], [x, -330]], 4, INK, 0); inked(ctx, poly([[x - 40, -300], [x + 40, -300], [x + 22, -336], [x - 22, -336]]), '#495057', { w: 80, h: 36 });
        ctx.save(); ctx.globalCompositeOperation = 'screen'; const g = ctx.createLinearGradient(0, -300, 0, -190); g.addColorStop(0, 'rgba(255,140,60,0.45)'); g.addColorStop(1, 'rgba(255,140,60,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 36, -300); ctx.lineTo(x + 36, -300); ctx.lineTo(x + 70, -190); ctx.lineTo(x - 70, -190); ctx.fill(); ctx.restore(); } } },
  range: (st) => ctx => { const t = st.t || 0, fl = Math.sin(t * 14) * 4; shadowBlob(ctx, 440);
    inked(ctx, rr(-220, -170, 440, 170, 6), '#3d4247', { w: 440, h: 170 });
    for (const s of [-1, 1]) { inked(ctx, rr(s * 105 - 90, -140, 180, 116, 6), '#2b2f33', { shadow: false, lw: 3 }); inked(ctx, rr(s * 105 - 60, -112, 120, 56, 6), '#5c4033', { shadow: false, lw: 3 }); inkLine(ctx, [[s * 105 - 60, -128], [s * 105 + 60, -128]], 6, '#adb5bd', 2.5); }
    inked(ctx, rr(-230, -190, 460, 22, 4), '#55595e', { w: 460, h: 22 }); for (let i = 0; i < 6; i++) inked(ctx, ell(-150 + i * 60, -158, 8, 8), '#adb5bd', { shadow: false, lw: 2.5 });
    for (const x of [-110, 110]) for (const k of [-22, 0, 22]) inked(ctx, poly([[x + k - 8, -190], [x + k, -206 - (k ? fl : -fl)], [x + k + 8, -190]]), '#4dabf7', { shadow: false, lw: 2 });
    inked(ctx, rr(-170, -300, 120, 104, 10), '#adb5bd', { w: 120, h: 104 }); inked(ctx, ell(-110, -302, 64, 10), '#ced4da', { w: 128, h: 20 }); inked(ctx, ell(-110, -314, 10, 7), '#495057', { shadow: false, lw: 2.5 }); for (const s of [-1, 1]) inked(ctx, rr(-110 + s * 66 - 8, -280, 16, 12, 4), '#868e96', { shadow: false, lw: 2.5 });
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 7; ctx.lineCap = 'round'; for (let i = 0; i < 3; i++) { const ph = (t * 0.5 + i / 3) % 1; ctx.globalAlpha = 1 - ph; ctx.beginPath(); const x = -130 + i * 20, y = -330 - ph * 140; ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 24, y - 30, x, y - 60); ctx.stroke(); } ctx.restore();
    inkLine(ctx, [[160, -200], [236, -214]], 10, '#343a40', 3); inked(ctx, ell(110, -200, 60, 13), '#343a40', { w: 120, h: 26 }); inked(ctx, ell(104, -206, 24, 7), '#ffffff', { shadow: false, lw: 2.5 }); inked(ctx, ell(106, -208, 8, 5), '#ffd43b', { shadow: false, lw: 2 }); },
  island: (w = 380) => ctx => { shadowBlob(ctx, w); for (const s of [-1, 1]) inked(ctx, rr(s * (w / 2 - 22) - 8, -140, 16, 140, 3), steelD, { w: 16, h: 140 });
    inked(ctx, rr(-w / 2 + 14, -52, w - 28, 14, 3), steel, { w: w - 28, h: 14 }); for (let i = 0; i < 3; i++) inked(ctx, rr(-w / 2 + 44 + i * 76, -88, 54, 36, 6), ['#ffd43b', '#ff8787', '#74c0fc'][i], { shadow: false, lw: 3 });
    inked(ctx, rr(-w / 2, -150, w, 22, 4), '#eef2f4', { w, h: 22 });
    inked(ctx, c => { c.moveTo(-w / 2 + 20, -166); c.quadraticCurveTo(-w / 2 + 64, -128, -w / 2 + 108, -166); c.closePath(); }, '#ffffff', { shadow: false, lw: 3 }); inked(ctx, ell(-w / 2 + 64, -166, 44, 8), '#ffe066', { shadow: false, lw: 2.5 });
    inked(ctx, rr(w / 2 - 140, -160, 120, 12, 3), '#d9a066', { shadow: false, lw: 3 }); inked(ctx, ell(w / 2 - 100, -170, 12, 10), '#e03131', { shadow: false, lw: 2.5 }); inked(ctx, ell(w / 2 - 60, -168, 12, 8), '#69db7c', { shadow: false, lw: 2.5 }); },
  stool: (color = '#adb5bd') => ctx => { shadowBlob(ctx, 90); for (const s of [-1, 1]) inkLine(ctx, [[s * 32, 0], [s * 22, -80]], 8, steelD, 3); inked(ctx, rr(-44, -96, 88, 18, 8), color, { w: 88, h: 18 }); },
  cashCounter: (w = 360) => ctx => { F.counter(w, '#4c6ef5')(ctx);
    inked(ctx, poly([[50, -186], [150, -186], [140, -240], [60, -240]]), '#495057', { w: 100, h: 54 }); inked(ctx, rr(70, -296, 70, 50, 6), '#343a40', { w: 70, h: 50 }); ctx.fillStyle = '#69db7c'; ctx.fillRect(78, -288, 54, 24);
    inked(ctx, rr(-w / 2 + 20, -228, 110, 42, 6), '#f2c94c', { w: 110, h: 42 }); inked(ctx, ell(-w / 2 + 50, -234, 14, 12), '#e03131', { shadow: false, lw: 2.5 }); inked(ctx, ell(-w / 2 + 84, -236, 14, 12), '#ff922b', { shadow: false, lw: 2.5 }); },
  crates: () => ctx => { shadowBlob(ctx, 260); const box2 = (x, y, fruit) => { inked(ctx, rr(x - 60, y - 70, 120, 70, 4), '#c8865a', { w: 120, h: 70 }); inkLine(ctx, [[x - 56, y - 35], [x + 56, y - 35]], 3, '#8d5a3b', 0);
      for (let i = 0; i < 4; i++) inked(ctx, ell(x - 42 + i * 28, y - 76, 15, 13), fruit, { shadow: false, lw: 3 }); };
    box2(-64, 0, '#e03131'); box2(64, 0, '#ff922b'); box2(0, -84, '#51cf66'); },
  officeDesk: () => ctx => { F.desk()(ctx); inked(ctx, rr(30, -172, 100, 12, 3), '#dee2e6', { shadow: false, lw: 2.5 }); for (let i = 0; i < 3; i++) inked(ctx, rr(-140 + i * 4, -170 - i * 6, 46, 8, 2), '#ffffff', { shadow: false, lw: 2 }); },
  cooler: () => ctx => { shadowBlob(ctx, 100); inked(ctx, rr(-40, -230, 80, 230, 8), '#e9ecef', { w: 80, h: 230 }); inked(ctx, rr(-34, -360, 68, 130, 26), '#a5d8ff', { w: 68, h: 130 }); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(-20, -340, 10, 90); inked(ctx, rr(-16, -190, 32, 16, 3), '#4dabf7', { shadow: false, lw: 2.5 }); },
  hbed: () => ctx => { shadowBlob(ctx, 520); for (const x of [-240, 240]) { inked(ctx, rr(x - 8, -76, 16, 66, 3), steelD, { w: 16, h: 66 }); inked(ctx, ell(x, -10, 12, 12), '#495057', { shadow: false, lw: 3 }); }
    inked(ctx, rr(-280, -310, 32, 236, 10), '#e9ecef', { w: 32, h: 236 }); inked(ctx, rr(248, -200, 28, 126, 10), '#e9ecef', { w: 28, h: 126 });
    inked(ctx, rr(-250, -96, 500, 26, 6), steel, { w: 500, h: 26 }); inked(ctx, rr(-240, -132, 480, 40, 12), '#ffffff', { w: 480, h: 40 }); inked(ctx, rr(-225, -176, 130, 48, 22), '#ffffff', { w: 130, h: 48 }); },
  monitor: (st) => ctx => { shadowBlob(ctx, 110); inked(ctx, ell(0, -6, 48, 10), '#495057', { w: 96, h: 20 }); inkLine(ctx, [[0, -6], [0, -350]], 8, steelD, 3);
    inked(ctx, rr(-70, -470, 140, 110, 10), '#495057', { w: 140, h: 110 }); inked(ctx, rr(-58, -458, 116, 86, 4), '#0b2b26', { shadow: false, lw: 3 });
    const t = st.t || 0; ctx.strokeStyle = '#69db7c'; ctx.lineWidth = 4; ctx.beginPath(); for (let x = -54; x <= 54; x += 3) { const u = ((x + 54) / 108 - t * 0.8 % 1 + 1) % 1; ctx.lineTo(x, u > 0.45 && u < 0.5 ? -450 : u >= 0.5 && u < 0.55 ? -385 : -415); } ctx.stroke();
    inkLine(ctx, [[0, -470], [0, -570]], 6, steelD, 2.5); inkLine(ctx, [[0, -570], [56, -570]], 5, steelD, 2.5); inked(ctx, rr(36, -560, 40, 62, 12), '#d0ebff', { shadow: false, lw: 3 }); },
  hay: () => ctx => { shadowBlob(ctx, 230); inked(ctx, rr(-110, -100, 220, 100, 16), '#e8c35a', { w: 220, h: 100 }); ctx.strokeStyle = 'rgba(150,100,20,0.45)'; ctx.lineWidth = 3; for (let i = 0; i < 14; i++) { const x = -96 + i * 14; ctx.beginPath(); ctx.moveTo(x, -90); ctx.lineTo(x + 6, -12); ctx.stroke(); }
    for (const x of [-60, 60]) inkLine(ctx, [[x, -100], [x, 0]], 5, '#a0673f', 2); },
  trough: () => ctx => { shadowBlob(ctx, 260); inked(ctx, poly([[-130, -90], [130, -90], [110, 0], [-110, 0]]), '#8d5a3b', { w: 260, h: 90 }); inked(ctx, ell(0, -90, 124, 12), '#4dabf7', { shadow: false, lw: 3 }); },
  shelter: () => ctx => { shadowBlob(ctx, 300); ctx.fillStyle = 'rgba(180,220,255,0.35)'; ctx.fillRect(-140, -380, 280, 290); ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.strokeRect(-140, -380, 280, 290);
    for (const s of [-1, 1]) inkLine(ctx, [[s * 140, 0], [s * 140, -400]], 10, '#495057', 3); inked(ctx, rr(-172, -424, 344, 30, 6), '#2f9e44', { w: 344, h: 30 });
    inked(ctx, rr(-120, -104, 240, 18, 6), '#868e96', { w: 240, h: 18 }); for (const s of [-1, 1]) inkLine(ctx, [[s * 100, -86], [s * 100, 0]], 7, '#495057', 2.5); },
  hydrant: () => ctx => { shadowBlob(ctx, 70); inked(ctx, rr(-24, -90, 48, 90, 8), '#e03131', { w: 48, h: 90 }); inked(ctx, c => { c.arc(0, -88, 24, Math.PI, 0); c.closePath(); }, '#e03131', { w: 48, h: 24 }); for (const s of [-1, 1]) inked(ctx, rr(s * 30 - 8, -66, 16, 18, 3), '#c92a2a', { shadow: false, lw: 2.5 }); },
  trafficLight: (st) => ctx => { inkLine(ctx, [[0, 0], [0, -560]], 12, '#343a40', 4); inked(ctx, rr(-34, -730, 68, 172, 10), '#212529', { w: 68, h: 172, tone: false }); const ph = Math.floor((st.t || 0) / 4) % 3;
    ['#e03131', '#fab005', '#2f9e44'].forEach((c, i) => inked(ctx, ell(0, -700 + i * 54, 18, 18), ph === i ? c : shade(c, -0.55), { shadow: false, lw: 3 })); },
};

export const SETS = {
  livingRoom: st => ({ indoor: true, walls: '#ffd166',
    back(ctx) { room(ctx, st, { wall: '#ffcf70', wall2: '#f08c5a', floor: '#b8723f', ceil: '#fff3d6' }); windowPane(ctx, 260, -720, 300, 330, st); picture(ctx, -560, -720, 180, 140, '#8d5a3b', 'mountains'); picture(ctx, -330, -690, 110, 140, '#343a40', 'abstract', 3); clock(ctx, -80, -760, 48, st.t); wallDoor(ctx, sx(-7.1), st); ceilingLamp(ctx, 0, st);
      inked(ctx, ell(0, sy(2.5), 520, 120), '#e85d75', { shadow: false, lw: 4 }); ctx.fillStyle = dots(ctx, 'rgba(255,255,255,0.18)', 12, 3); ctx.beginPath(); ell(0, sy(2.5), 520, 120)(ctx); ctx.fill(); },
    items: [item(-4.3, 0.3, F.tv()), item(0, 1.05, F.couch('#4c6ef5')), item(0, 2.3, F.coffeeTable()), item(6.4, 0.5, F.lampStand()), item(-6.6, 3.9, ctx => plant(ctx, 0, 0, 1.0))],
    obstacles: [{ x0: -6, x1: -2.6, z0: 0, z1: 0.75, label: 'tv stand' }, { x0: -2.7, x1: 2.7, z0: 0.4, z1: 1.35, label: 'couch' }, { x0: -1.6, x1: 1.6, z0: 2.0, z1: 2.6, label: 'coffee table' }, { x0: 5.8, x1: 7, z0: 0.2, z1: 0.8, label: 'lamp' }],
    spots: { couch_left: spot(-1.15, 1.1, 'sit', 0.35, { seatH: 100 }), couch_right: spot(1.15, 1.1, 'sit', -0.35, { seatH: 100 }), door: spot(-7.1, 0.4, 'stand', 0.5), tv: spot(-4.3, 1.3, 'stand', 0.5), window: spot(4.6, 1.0, 'stand', -0.5), ...STD, center: spot(0, 3.3) },
    surfaces: { coffee_table: { x: 0, z: 2.3, h: 78 } }, door: { x: -7.1, z: 0.4 } }),

  kitchen: st => ({ indoor: true,
    back(ctx) { room(ctx, st, { wall: '#9ee0d4', wall2: null, floor: '#f4efe4', floor2: '#cfc6b4', ceil: '#f1fffb', floorStyle: 'checker' });
      ctx.save(); ctx.beginPath(); ctx.rect(-BACK, -520, BACK * 2, 330); ctx.clip(); ctx.strokeStyle = 'rgba(30,90,80,0.25)'; ctx.lineWidth = 3; for (let x = -BACK; x < BACK; x += 60) { ctx.beginPath(); ctx.moveTo(x, -520); ctx.lineTo(x, -190); ctx.stroke(); } for (let y = -520; y < -190; y += 60) { ctx.beginPath(); ctx.moveTo(-BACK, y); ctx.lineTo(BACK, y); ctx.stroke(); } ctx.restore();
      windowPane(ctx, -340, -760, 240, 220, st, { curtain: '#ffd43b' }); clock(ctx, 420, -760, 44, st.t); wallDoor(ctx, sx(6.6), st, '#6c8a3b'); ceilingLamp(ctx, 120, st, '#ffe066');
      inked(ctx, rr(120, -720, 240, 26, 4), '#a0673f', { shadow: false, lw: 3.5 }); for (let i = 0; i < 4; i++) inked(ctx, rr(140 + i * 55, -790, 36, 70, 6), ['#ff8787', '#74c0fc', '#ffd43b', '#b197fc'][i], { w: 36, h: 70 }); },
    items: [item(-6.1, 0.25, F.fridge(st)), item(-1.3, 0.3, F.counter(560)), item(-2.2, 0.31, F.sink()), item(1.6, 0.3, F.counter(220, '#e8590c')), item(1.6, 0.31, F.stove(st)), item(2.0, 2.4, F.table(320)), item(-0.3, 2.35, F.chair(1)), item(4.3, 2.35, F.chair(-1))],
    obstacles: [{ x0: -7.5, x1: -4.8, z0: 0, z1: 0.65, label: 'fridge' }, { x0: -4.6, x1: 2.9, z0: 0, z1: 0.6, label: 'counter' }, { x0: 0.35, x1: 3.65, z0: 2.05, z1: 2.75, label: 'table' }],
    spots: { table_back: spot(-0.3, 2.4, 'sit', 0.6, { seatH: 96 }), table_front: spot(4.3, 2.4, 'sit', -0.6, { seatH: 96 }), fridge: spot(-4.4, 1.15, 'stand', -0.6), fridge_side: spot(-3.6, 1.6, 'stand', -0.5), counter: spot(-0.6, 1.0, 'stand', 0), sink: spot(-2.2, 1.0, 'stand', 0), stove: spot(1.6, 1.0, 'stand', 0), door: spot(6.6, 0.45, 'stand', -0.5), ...STD, center: spot(-1.6, 2.9) },
    surfaces: { table: { x: 2.0, z: 2.4, h: 150 } }, door: { x: 6.6, z: 0.45 } }),

  bedroom: st => ({ indoor: true,
    back(ctx) { room(ctx, st, { wall: '#c5b3f6', wall2: null, floor: '#6c8fd8', ceil: '#f3edff', floorStyle: 'carpet' }); windowPane(ctx, -30, -740, 260, 300, st, { curtain: '#ffd43b' }); picture(ctx, -640, -720, 150, 190, '#e64980', 'abstract', 7);
      for (let i = 0; i < 5; i++) inked(ctx, c => { const x = 380 + i * 70, y = -820 + (i % 2) * 40; for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * 2 * Math.PI / 5, b = a + Math.PI / 5; c.lineTo(x + Math.cos(a) * 22, y + Math.sin(a) * 22); c.lineTo(x + Math.cos(b) * 9, y + Math.sin(b) * 9); } c.closePath(); }, '#ffe066', { shadow: false, lw: 3 });
      wallDoor(ctx, sx(7.1), st, '#7048e8'); ceilingLamp(ctx, 0, st, '#ffc9c9'); },
    items: [item(-3.6, 1.0, F.bed(st)), item(-3.6, 1.16, F.blanket('#5c7cfa')), item(4.1, 0.45, F.desk()), item(4.1, 1.15, F.chair(-1, '#20c997')), item(6.4, 3.9, ctx => plant(ctx, 0, 0, 0.9))],
    obstacles: [{ x0: -6.8, x1: -0.4, z0: 0.3, z1: 1.45, label: 'bed' }, { x0: 2.4, x1: 5.8, z0: 0, z1: 0.85, label: 'desk' }],
    spots: { bed_edge: spot(-1.6, 1.15, 'sit', 0.35, { seatH: 120 }), desk_chair: spot(4.1, 1.2, 'sit', -0.8, { seatH: 96 }), bed: spot(-3.6, 1.08, 'lie', 0, { seatH: 135 }), door: spot(7.1, 0.45, 'stand', -0.5), window: spot(1.1, 1.0, 'stand', 0), ...STD },
    surfaces: { bed_top: { x: -2.2, z: 1.1, h: 135 }, desk: { x: 3.4, z: 0.45, h: 160 } }, door: { x: 7.1, z: 0.45 } }),

  classroom: st => ({ indoor: true,
    back(ctx) { room(ctx, st, { wall: '#f3e1b6', wall2: '#9ad1a5', floor: '#c98d5a', ceil: '#fffaf0' }); windowPane(ctx, 470, -760, 220, 300, st, { curtain: null }); windowPane(ctx, -700, -760, 180, 300, st, { curtain: null }); clock(ctx, -360, -800, 44, st.t);
      for (let i = 0; i < 6; i++) inked(ctx, rr(-330 + i * 110, -890, 70, 50, 3), ['#ff8787', '#ffd43b', '#69db7c', '#4dabf7', '#b197fc', '#ffa94d'][i], { shadow: false, lw: 3 }); ceilingLamp(ctx, -300, st, '#e9ecef'); ceilingLamp(ctx, 300, st, '#e9ecef'); },
    items: [item(0, 0.05, F.board()), item(-4.4, 0.9, F.teacherDesk()), item(-2.6, 2.75, F.studentDesk()), item(2.6, 2.75, F.studentDesk()), item(-2.6, 2.5, F.chair(1, '#4dabf7'))],
    obstacles: [{ x0: -6.1, x1: -2.7, z0: 0.5, z1: 1.2, label: "teacher's desk" }, { x0: -3.9, x1: -1.3, z0: 2.5, z1: 3.0, label: 'desk' }, { x0: 1.3, x1: 3.9, z0: 2.5, z1: 3.0, label: 'desk' }],
    spots: { student1: spot(-2.6, 2.55, 'sit', 0.4, { seatH: 92 }), student2: spot(2.6, 2.55, 'sit', -0.4, { seatH: 92 }), teacher: spot(-1.2, 1.1, 'stand', 0.4), board: spot(1.4, 0.8, 'stand', -0.4), ...STD, center: spot(0, 3.4) },
    surfaces: {}, door: { x: 7.6, z: 0.6, edge: 1 } }),

  park: st => ({ indoor: false,
    back(ctx) { outdoor(ctx, st, { ground: '#7ccf6b', ground2: '#e6c79c' }); tree(ctx, -900, sy(0.2), 1.25, st); tree(ctx, 820, sy(0.1), 1.15, st); for (let i = 0; i < 12; i++) inked(ctx, ell(-1400 + i * 260, sy(4.2) + (i % 2) * 40, 18, 14), ['#ff8787', '#ffd43b', '#ffffff'][i % 3], { shadow: false, lw: 3 }); },
    items: [item(-2.6, 1.4, F.bench()), item(4.6, 0.9, F.cart()), item(6.8, 0.6, F.lampPost(st)), item(-7.2, 0.5, F.lampPost(st))],
    obstacles: [{ x0: -4.8, x1: -0.4, z0: 1.0, z1: 1.7, label: 'bench' }, { x0: 3.0, x1: 6.2, z0: 0.5, z1: 1.2, label: 'cart' }],
    spots: { bench_left: spot(-3.6, 1.5, 'sit', 0.35, { seatH: 100 }), bench_right: spot(-1.6, 1.5, 'sit', -0.35, { seatH: 100 }), cart: spot(3.0, 1.75, 'stand', 0.5), path: spot(0.4, 2.4), far: spot(6.0, 0.4, 'stand', -0.5), ...STD },
    surfaces: {}, door: { x: -9.5, z: 2.4, edge: -1 } }),

  mosque: st => ({ indoor: true,
    back(ctx) { room(ctx, st, { wall: '#f6eedb', wall2: '#e3d5b8', floor: '#a83246', floor2: '#7d2435', ceil: '#fbf6ea', floorStyle: 'prayer' });
      for (const x of [-650, -360, 360, 650]) windowPane(ctx, x - 80, -800, 160, 380, st, { curtain: null, arch: true });
      inked(ctx, c => { c.moveTo(-150, 0); c.lineTo(-150, -520); c.arc(0, -520, 150, Math.PI, 0); c.lineTo(150, 0); c.closePath(); }, '#2b7a4b', { w: 300, h: 670 });
      inked(ctx, c => { c.moveTo(-110, 0); c.lineTo(-110, -500); c.arc(0, -500, 110, Math.PI, 0); c.lineTo(110, 0); c.closePath(); }, '#e7d7a8', { w: 220, h: 610 }); ctx.fillStyle = dots(ctx, 'rgba(43,122,75,0.25)', 10, 2.6); ctx.fill();
      picture(ctx, -100, -880, 200, 90, '#c9a227', 'calligraphy'); wallDoor(ctx, sx(-7.1), st, '#8d5a3b');
      inkLine(ctx, [[0, WALL_TOP - 200], [0, WALL_TOP + 60]], 4, INK, 0); inked(ctx, ell(0, WALL_TOP + 90, 150, 34), '#c9a227', { w: 300, h: 68 }); for (let i = -3; i <= 3; i++) inked(ctx, ell(i * 42, WALL_TOP + 128, 10, 16), '#fff3bf', { shadow: false, lw: 2.5 }); },
    items: [item(-2.6, 2.3, F.cushion()), item(-2.6, 2.75, F.rehal()), item(2.6, 2.3, F.cushion()), item(2.6, 2.75, F.rehal())],
    obstacles: [{ x0: -3.4, x1: -1.8, z0: 2.6, z1: 2.95, label: 'book stand' }, { x0: 1.8, x1: 3.4, z0: 2.6, z1: 2.95, label: 'book stand' }],
    spots: { desk_left: spot(-2.6, 2.32, 'sit', 0.1, { seatH: 30, floorSit: true }), desk_right: spot(2.6, 2.32, 'sit', -0.1, { seatH: 30, floorSit: true }), imam: spot(0, 0.9, 'stand', 0), front_row: spot(0, 1.8, 'stand', 0), door: spot(-7.1, 0.4, 'stand', 0.5), ...STD, center: spot(0, 3.5) },
    surfaces: { book_left: { x: -2.6, z: 2.75, h: 92 } }, door: { x: -7.1, z: 0.4 } }),

  courtyard: st => ({ indoor: false,
    back(ctx) { outdoor(ctx, st, { ground: '#e9d8b4', far: 'none' }); ctx.fillStyle = 'rgba(120,80,40,0.12)'; for (let i = -12; i < 12; i++) { ctx.fillRect(i * 140, -60, 4, 2400); }
      inked(ctx, rr(-1600, -720, 3200, 660, 0), '#f6eedb', { shadow: false, lw: 5 }); for (let i = -5; i <= 5; i++) { const x = i * 300; inked(ctx, c => { c.moveTo(x - 110, -60); c.lineTo(x - 110, -380); c.arc(x, -380, 110, Math.PI, 0); c.lineTo(x + 110, -60); c.closePath(); }, st.time === 'night' ? '#2a2550' : '#c29a5b', { w: 220, h: 430 }); }
      inked(ctx, rr(-1600, -760, 3200, 50, 0), '#e3d5b8', { shadow: false, lw: 4 }); inked(ctx, c => { c.moveTo(560, -760); c.lineTo(560, -1300); c.lineTo(620, -1360); c.lineTo(680, -1300); c.lineTo(680, -760); c.closePath(); }, '#f6eedb', { w: 120, h: 600 });
      inked(ctx, rr(sx(-6.6) - 120, -420, 240, 360, 6), '#3d2b1f', { shadow: false, lw: 5 }); for (let i = 0; i < 6; i++) inkLine(ctx, [[sx(-6.6) - 100 + i * 40, -400], [sx(-6.6) - 100 + i * 40, -60]], 6, '#c9a227', 2.5); },
    items: [item(2.6, 1.2, F.fountain()), item(-2.5, 1.4, F.bench()), item(-6.4, 3.8, ctx => plant(ctx, 0, 0, 1.1)), item(6.6, 3.8, ctx => plant(ctx, 0, 0, 1.1))],
    obstacles: [{ x0: 0.2, x1: 5.0, z0: 0.8, z1: 1.5, label: 'fountain' }, { x0: -4.7, x1: -0.3, z0: 1.0, z1: 1.7, label: 'bench' }],
    spots: { bench_left: spot(-3.5, 1.5, 'sit', 0.3, { seatH: 100 }), bench_right: spot(-1.5, 1.5, 'sit', -0.3, { seatH: 100 }), gate: spot(-6.6, 0.5, 'stand', 0.5), fountain: spot(2.6, 2.1, 'stand', 0), far: spot(6.2, 0.4, 'stand', -0.5), ...STD },
    surfaces: {}, door: { x: -6.6, z: 0.5, gate: true } }),

  town: st => ({ indoor: false,
    back(ctx) { outdoor(ctx, st, { ground: '#d8c3a0', far: 'none' });
      const cols = ['#2fb3a5', '#f28c6b', '#f2c94c', '#7ea6e0', '#e86f8a', '#8fcf7a']; // a row of tall colourful town houses
      for (let i = -6; i <= 6; i++) { const x = i * 250, hgt = 640 + (i % 3) * 90, c = cols[(i + 12) % cols.length];
        inked(ctx, rr(x - 120, -hgt, 240, hgt - 40, 0), st.time === 'night' ? shade(c, -0.45) : c, { w: 240, h: hgt, sdx: -0.15, sdy: 0, tone: false, lw: 4.5 });
        inked(ctx, poly([[x - 140, -hgt], [x, -hgt - 150], [x + 140, -hgt]]), '#5b6b8c', { shadow: false, lw: 4.5 });
        for (let r = 0; r < 3; r++) for (const dx of [-55, 55]) { const wy = -hgt + 70 + r * 170; if (wy > -230) continue; inked(ctx, rr(x + dx - 30, wy, 60, 84, 4), st.time === 'night' ? '#ffe08a' : '#cfe8ff', { shadow: false, lw: 3.5 }); for (const sd of [-1, 1]) inked(ctx, rr(x + dx + sd * 38 - 7, wy, 14, 84, 2), '#ffffff', { shadow: false, lw: 2.5 }); } }
      // bunting across the square
      ctx.strokeStyle = '#3a2214'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-1500, -560); ctx.quadraticCurveTo(0, -380, 1500, -560); ctx.stroke();
      for (let i = 0; i < 24; i++) { const u = i / 23, x = -1500 + u * 3000, y = -560 + 4 * u * (1 - u) * 180; inked(ctx, poly([[x - 18, y], [x + 18, y], [x, y + 36]]), cols[i % cols.length], { shadow: false, lw: 2.5 }); }
      wallDoor(ctx, sx(1.6), st, '#7a4b2a'); inked(ctx, rr(sx(-6.2) - 70, -300, 140, 270, 6), '#5c3a22', { shadow: false, lw: 4 });
      ctx.save(); ctx.strokeStyle = 'rgba(120,90,60,0.25)'; ctx.lineWidth = 2.5; for (let r = 0; r < 14; r++) { const y = 20 + r * r * 9; for (let i = -30; i < 30; i++) { ctx.beginPath(); ctx.ellipse(i * 70 * (1 + y / 1300) + (r % 2) * 35, y, 30 * (1 + y / 1300), 9 * (1 + y / 1300), 0, 0, 7); ctx.stroke(); } } ctx.restore(); },
    items: [item(-2.8, 1.2, ctx => { shadowBlob(ctx, 220); inked(ctx, rr(-100, -110, 200, 110, 10), '#a3a3a3', { w: 200, h: 110 }); for (let i = 0; i < 4; i++) inked(ctx, rr(-100 + i * 50, -110, 50, 26, 3), '#bdbdbd', { shadow: false, lw: 2.5 }); for (const s of [-1, 1]) inkLine(ctx, [[s * 80, -110], [s * 80, -300]], 12, '#7a4b2a', 3.5); inked(ctx, poly([[-130, -290], [130, -290], [0, -370]]), '#c0392b', { w: 260, h: 80 }); inkLine(ctx, [[0, -290], [0, -170]], 3, INK, 0); inked(ctx, rr(-18, -180, 36, 34, 4), '#8d5a3b', { shadow: false, lw: 2.5 }); }),
      item(4.3, 0.9, ctx => { shadowBlob(ctx, 320); inked(ctx, rr(-150, -150, 300, 150, 8), '#b07d52', { w: 300, h: 150 }); for (let i = 0; i < 5; i++) inked(ctx, ell(-110 + i * 55, -160, 22, 16), ['#e03131', '#f2c94c', '#51cf66', '#ff922b', '#be4bdb'][i], { shadow: false, lw: 2.5 }); for (const s of [-1, 1]) inkLine(ctx, [[s * 140, -150], [s * 140, -380]], 9, '#7a4b2a', 3);
        inked(ctx, c => { c.moveTo(-180, -340); c.lineTo(180, -340); c.lineTo(160, -400); c.lineTo(-160, -400); c.closePath(); }, '#e86f8a', { shadow: false, lw: 4 }); ctx.save(); ctx.beginPath(); ctx.rect(-180, -400, 360, 60); ctx.clip(); ctx.fillStyle = '#fff'; for (let i = -4; i < 4; i++) ctx.fillRect(i * 50, -400, 25, 60); ctx.restore(); }),
      item(-6.0, 2.7, F.bench()), item(6.9, 0.6, F.lampPost(st))],
    obstacles: [{ x0: -4.1, x1: -1.5, z0: 0.8, z1: 1.55, label: 'well' }, { x0: 2.6, x1: 6.0, z0: 0.5, z1: 1.2, label: 'market stall' }, { x0: -7.6, x1: -4.3, z0: 2.3, z1: 3.0, label: 'bench' }],
    spots: { bench: spot(-6.0, 2.8, 'sit', 0.35, { seatH: 100 }), well: spot(-2.8, 1.9, 'stand', 0.3), shop_door: spot(1.6, 0.5, 'stand', 0), house_door: spot(-6.2, 0.5, 'stand', 0.4), stall: spot(4.3, 1.6, 'stand', -0.4), far: spot(6.4, 0.4, 'stand', -0.5), ...STD },
    surfaces: { stall_top: { x: 4.3, z: 0.9, h: 160 } }, door: { x: 1.6, z: 0.4 } }),

  forest: st => ({ indoor: false,
    back(ctx) { outdoor(ctx, st, { ground: '#6fae5b', far: 'trees' }); for (let i = 0; i < 9; i++) tree(ctx, -1500 + i * 380 + hash(i + 3) * 120, -30 - hash(i) * 30, 0.95 + hash(i + 5) * 0.3, st, false);
      ctx.fillStyle = 'rgba(40,70,30,0.18)'; for (let i = 0; i < 40; i++) { ctx.beginPath(); ctx.ellipse((hash(i * 3) - 0.5) * 3000, 40 + hash(i * 5) * 700, 40, 10, 0, 0, 7); ctx.fill(); }
      inked(ctx, poly([[-90, -60], [90, -60], [520, 2200], [-520, 2200]]), '#b89b6a', { shadow: false, lw: 3.5 }); },
    items: [item(-5.2, 0.6, ctx => tree(ctx, 0, 0, 1.4, st, false)), item(-1.4, 2.0, ctx => { shadowBlob(ctx, 300); inked(ctx, rr(-150, -60, 300, 60, 30), '#8d5a3b', { w: 300, h: 60 }); inked(ctx, ell(150, -30, 22, 30), '#c9a06a', { shadow: false, lw: 3 }); }),
      item(3.6, 2.2, ctx => { shadowBlob(ctx, 130); inked(ctx, rr(-60, -70, 120, 70, 8), '#8d5a3b', { w: 120, h: 70 }); inked(ctx, ell(0, -70, 60, 14), '#c9a06a', { shadow: false, lw: 3 }); }),
      item(1.3, 1.3, ctx => { shadowBlob(ctx, 160); for (let i = 0; i < 4; i++) inkLine(ctx, [[-60 + i * 10, -6], [60 - i * 10, -24 + i * 4]], 12, '#7a4b2a', 3); const fl = Math.sin((st.t || 0) * 15) * 6;
        inked(ctx, c => { c.moveTo(-40, -20); c.quadraticCurveTo(-30, -90 + fl, 0, -130 - fl); c.quadraticCurveTo(30, -90 - fl, 40, -20); c.closePath(); }, '#ff922b', { shadow: false, lw: 3.5 }); inked(ctx, c => { c.moveTo(-20, -22); c.quadraticCurveTo(-10, -60, 0, -84 + fl); c.quadraticCurveTo(10, -60, 20, -22); c.closePath(); }, '#ffe066', { shadow: false, lw: 2.5 });
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(0, -60, 10, 0, -60, 260); g.addColorStop(0, st.time === 'night' ? 'rgba(255,170,60,0.35)' : 'rgba(255,170,60,0.12)'); g.addColorStop(1, 'rgba(255,170,60,0)'); ctx.fillStyle = g; ctx.fillRect(-260, -320, 520, 520); ctx.restore(); })],
    obstacles: [{ x0: -6.2, x1: -4.2, z0: 0.3, z1: 0.9, label: 'tree' }, { x0: -3.1, x1: 0.3, z0: 1.75, z1: 2.25, label: 'log' }, { x0: 0.5, x1: 2.1, z0: 1.05, z1: 1.55, label: 'campfire' }, { x0: 3.0, x1: 4.2, z0: 1.95, z1: 2.45, label: 'stump' }],
    spots: { log: spot(-1.8, 2.05, 'sit', 0.35, { seatH: 58 }), stump: spot(3.6, 2.25, 'sit', -0.35, { seatH: 70 }), tree: spot(-3.6, 1.0, 'stand', 0.4), path: spot(0.3, 3.0), campfire: spot(1.3, 2.2, 'stand', 0), far: spot(5.8, 0.5, 'stand', -0.5), ...STD, center: spot(-0.6, 3.3) },
    surfaces: { stump_top: { x: 3.6, z: 2.2, h: 72 } }, door: { x: -9.5, z: 3.0, edge: -1 } }),

  castle: st => ({ indoor: true,
    back(ctx) { room(ctx, st, { wall: '#b9b2a6', wall2: null, floor: '#8a8278', floor2: '#77706a', ceil: '#9c958a', floorStyle: 'checker' });
      ctx.save(); ctx.beginPath(); ctx.rect(-900, -950, 1800, 950); ctx.clip(); ctx.strokeStyle = 'rgba(60,50,40,0.28)'; ctx.lineWidth = 3; for (let r = 0; r < 16; r++) { const y = -950 + r * 62; ctx.beginPath(); ctx.moveTo(-900, y); ctx.lineTo(900, y); ctx.stroke(); for (let i = -9; i < 10; i++) { const x = i * 110 + (r % 2) * 55; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 62); ctx.stroke(); } } ctx.restore();
      for (const x of [-620, 620]) { windowPane(ctx, x - 70, -820, 140, 360, st, { curtain: null, arch: true }); }
      for (const x of [-330, 330]) { inked(ctx, c => { c.moveTo(x - 70, -860); c.lineTo(x + 70, -860); c.lineTo(x + 70, -420); c.lineTo(x, -470); c.lineTo(x - 70, -420); c.closePath(); }, '#c0392b', { w: 140, h: 440 }); inked(ctx, c => { for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 12 : 28; c.lineTo(x + Math.cos(a) * r, -700 + Math.sin(a) * r); } c.closePath(); }, '#f2c94c', { shadow: false, lw: 3 }); }
      inked(ctx, poly([[-130, 0], [130, 0], [520, 2200], [-520, 2200]]), '#b3262f', { shadow: false, lw: 3.5 }); wallDoor(ctx, sx(-7.1), st, '#6b4a2b');
      inkLine(ctx, [[0, -1150], [0, -880]], 4, INK, 0); inked(ctx, ell(0, -860, 170, 30), '#6b4a2b', { w: 340, h: 60 }); for (let i = -3; i <= 3; i++) { inked(ctx, rr(i * 48 - 6, -905, 12, 30, 3), '#fff3bf', { shadow: false, lw: 2 }); inked(ctx, ell(i * 48, -915, 6, 10), '#ffd43b', { shadow: false, lw: 2 }); } },
    items: [item(0, 0.55, ctx => { shadowBlob(ctx, 260); inked(ctx, c => { c.moveTo(-110, 0); c.lineTo(-110, -330); c.quadraticCurveTo(0, -420, 110, -330); c.lineTo(110, 0); c.closePath(); }, '#b8860b', { w: 220, h: 420 }); inked(ctx, rr(-80, -300, 160, 200, 30), '#8e1b2a', { w: 160, h: 200 }); inked(ctx, rr(-120, -120, 240, 40, 8), '#b8860b', { w: 240, h: 40 }); for (const s of [-1, 1]) inked(ctx, rr(s * 120 - 18, -170, 36, 170, 6), '#b8860b', { w: 36, h: 170 }); }),
      item(4.6, 2.4, F.table(300, '#8d5a3b'))],
    obstacles: [{ x0: -1.6, x1: 1.6, z0: 0.2, z1: 0.75, label: 'throne' }, { x0: 2.9, x1: 6.3, z0: 2.05, z1: 2.75, label: 'table' }],
    spots: { throne: spot(0, 0.62, 'sit', 0, { seatH: 110 }), throne_side: spot(-2.4, 1.0, 'stand', 0.5), banner: spot(3.0, 0.9, 'stand', -0.4), door: spot(-7.1, 0.4, 'stand', 0.5), ...STD },
    surfaces: { table: { x: 4.6, z: 2.4, h: 150 } }, door: { x: -7.1, z: 0.4 } }),

  beach: st => ({ indoor: false,
    back(ctx) { outdoor(ctx, st, { ground: '#f1d9a6', far: 'none' }); const sea = st.time === 'night' ? '#1f3a6e' : st.time === 'sunset' ? '#e07a5f' : '#2f9fd8';
      inked(ctx, rr(-3200, -260, 6400, 230, 0), sea, { shadow: false, lw: 4 }); ctx.fillStyle = 'rgba(255,255,255,0.5)'; for (let i = 0; i < 30; i++) { const x = (hash(i * 7) - 0.5) * 3000 + Math.sin((st.t || 0) * 0.8 + i) * 20; ctx.fillRect(x, -220 + hash(i) * 160, 60, 5); }
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 7; ctx.beginPath(); for (let x = -3200; x <= 3200; x += 40) ctx.lineTo(x, -34 + Math.sin(x * 0.02 + (st.t || 0) * 2) * 7); ctx.stroke();
      inked(ctx, poly([[300, -280], [360, -420], [420, -280]]), '#ffffff', { shadow: false, lw: 3 }); inked(ctx, rr(280, -282, 160, 18, 6), '#8d5a3b', { shadow: false, lw: 3 });
      for (let i = 0; i < 10; i++) inked(ctx, ell((hash(i * 9) - 0.5) * 2600, 300 + hash(i * 4) * 900, 14, 9), ['#ff8fab', '#ffffff', '#ffd8a8'][i % 3], { shadow: false, lw: 2.5 }); },
    items: [item(-5.6, 0.9, ctx => { shadowBlob(ctx, 200); inked(ctx, c => { c.moveTo(-14, 0); c.quadraticCurveTo(-40, -260, 10, -520); c.lineTo(34, -520); c.quadraticCurveTo(-10, -260, 18, 0); c.closePath(); }, '#a0673f', { w: 50, h: 520 });
        for (let i = 0; i < 6; i++) { ctx.save(); ctx.translate(20, -520); ctx.rotate(i / 6 * Math.PI * 2 + 0.3); inked(ctx, c => { c.moveTo(0, 0); c.quadraticCurveTo(90, -60, 200, 10); c.quadraticCurveTo(100, -10, 0, 10); c.closePath(); }, '#3fa34d', { shadow: false, lw: 3.5 }); ctx.restore(); } }),
      item(4.2, 1.0, ctx => { shadowBlob(ctx, 360); inked(ctx, c => { c.moveTo(-190, -110); c.lineTo(190, -110); c.quadraticCurveTo(170, 0, 120, 0); c.lineTo(-120, 0); c.quadraticCurveTo(-170, 0, -190, -110); c.closePath(); }, '#d9534f', { w: 380, h: 110 }); inked(ctx, rr(-190, -122, 380, 16, 6), '#f8f9fa', { shadow: false, lw: 3 }); inkLine(ctx, [[-60, -120], [80, -200]], 8, '#b5651d', 3); }),
      item(-1.4, 2.7, ctx => { inked(ctx, poly([[-110, -8], [110, -8], [130, 8], [-130, 8]]), '#4dabf7', { shadow: false, lw: 3 }); ctx.fillStyle = '#ffffff'; for (let i = -2; i <= 2; i++) ctx.fillRect(i * 44 - 8, -8, 16, 16); }),
      item(2.6, 2.7, ctx => { shadowBlob(ctx, 170); inked(ctx, c => { c.moveTo(-90, 0); c.quadraticCurveTo(-90, -80, -20, -90); c.quadraticCurveTo(80, -96, 90, 0); c.closePath(); }, '#9aa0a6', { w: 180, h: 96 }); })],
    obstacles: [{ x0: -6.3, x1: -4.9, z0: 0.6, z1: 1.2, label: 'palm tree' }, { x0: 2.1, x1: 6.3, z0: 0.6, z1: 1.3, label: 'boat' }, { x0: 1.6, x1: 3.6, z0: 2.45, z1: 2.95, label: 'rock' }],
    spots: { towel: spot(-1.4, 2.7, 'sit', 0, { seatH: 18, floorSit: true }), rock: spot(2.6, 2.75, 'sit', -0.35, { seatH: 80 }), boat: spot(4.2, 1.6, 'stand', -0.4), shore: spot(0.5, 0.6, 'stand', 0), palm: spot(-4.0, 1.4, 'stand', 0.4), far: spot(6.5, 0.4, 'stand', -0.5), ...STD, center: spot(0.3, 3.4) },
    surfaces: {}, door: { x: -9.5, z: 2.0, edge: -1 } }),

  lab: st => ({ indoor: true,
    back(ctx) { room(ctx, st, { wall: '#dff1f2', wall2: '#9fd3d6', floor: '#c9d3d6', floor2: '#b3bec2', ceil: '#f4fbfb', floorStyle: 'checker' });
      inked(ctx, rr(-40, -800, 460, 300, 8), '#2f5d50', { w: 460, h: 300 }); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 4; ctx.font = '800 34px Montserrat, Arial'; ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillText('E = mc²', 20, -720); ctx.fillText('H₂O', 280, -640); ctx.beginPath(); ctx.arc(120, -600, 40, 0, 7); ctx.stroke();
      for (const y of [-720, -560]) { inked(ctx, rr(-760, y, 380, 18, 4), '#a0673f', { shadow: false, lw: 3.5 }); for (let i = 0; i < 6; i++) inked(ctx, rr(-740 + i * 60, y - 60, 32, 60, 8), ['#74c0fc', '#ff8787', '#69db7c', '#ffd43b', '#b197fc', '#ffa94d'][(i + y) % 6 < 0 ? i : (i + 2) % 6], { shadow: false, lw: 3 }); }
      wallDoor(ctx, sx(6.9), st, '#5c7cfa'); ceilingLamp(ctx, -300, st, '#e9ecef'); ceilingLamp(ctx, 300, st, '#e9ecef'); },
    items: [item(-4.6, 0.5, ctx => { shadowBlob(ctx, 300); inked(ctx, rr(-150, -420, 300, 420, 14), '#868e96', { w: 300, h: 420 }); inked(ctx, rr(-110, -380, 220, 140, 10), '#212529', { w: 220, h: 140, tone: false });
        const on = Math.floor((st.t || 0) * 6); ctx.strokeStyle = '#69db7c'; ctx.lineWidth = 4; ctx.beginPath(); for (let x = -100; x <= 100; x += 8) ctx.lineTo(x, -310 + Math.sin(x * 0.08 + on) * 30); ctx.stroke();
        for (let i = 0; i < 5; i++) inked(ctx, ell(-90 + i * 45, -190, 13, 13), (i + on) % 3 ? '#ffd43b' : '#ff6b6b', { shadow: false, lw: 3 }); for (let i = 0; i < 3; i++) inked(ctx, rr(-100 + i * 75, -130, 50, 90, 6), '#adb5bd', { shadow: false, lw: 3 }); }),
      item(2.6, 1.0, ctx => { shadowBlob(ctx, 420); inked(ctx, rr(-210, -160, 420, 160, 8), '#e9ecef', { w: 420, h: 160 }); inked(ctx, rr(-220, -178, 440, 24, 6), '#343a40', { w: 440, h: 24 });
        for (let i = 0; i < 4; i++) { const x = -150 + i * 90; inked(ctx, c => { c.moveTo(x - 7, -240); c.lineTo(x + 7, -240); c.lineTo(x + 7, -215); c.lineTo(x + 24, -180); c.lineTo(x - 24, -180); c.lineTo(x - 7, -215); c.closePath(); }, ['#69db7c', '#74c0fc', '#ff8787', '#ffd43b'][i], { shadow: false, lw: 3 }); } }),
      item(2.6, 1.85, F.chair(0, '#495057'))],
    obstacles: [{ x0: -6.3, x1: -2.9, z0: 0.2, z1: 0.8, label: 'machine' }, { x0: 0.2, x1: 5.0, z0: 0.6, z1: 1.35, label: 'lab bench' }],
    spots: { stool: spot(2.6, 1.9, 'sit', -0.3, { seatH: 96 }), bench: spot(0.6, 1.7, 'stand', 0.3), machine: spot(-4.6, 1.3, 'stand', -0.3), board: spot(-1.2, 0.9, 'stand', 0.3), door: spot(6.9, 0.45, 'stand', -0.5), ...STD },
    surfaces: { lab_bench: { x: 2.0, z: 1.0, h: 180 } }, door: { x: 6.9, z: 0.45 } }),

  restaurant: st => ({ indoor: true,
    back(ctx) { room(ctx, st, { wall: '#f6c58f', wall2: '#9c3d2e', floor: '#f1ece2', floor2: '#3b3b48', ceil: '#fff1dc', floorStyle: 'checker' });
      inked(ctx, rr(-740, -850, 380, 280, 8), '#6d4c41', { w: 380, h: 280 }); inked(ctx, rr(-722, -832, 344, 244, 4), '#2f4a3f', { shadow: false, lw: 3 }); // menu board
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.font = '900 40px Montserrat, Arial'; ctx.textAlign = 'center'; ctx.fillText('MENU', -550, -782); ctx.textAlign = 'left';
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 4; for (let i = 0; i < 4; i++) { const y = -740 + i * 38; ctx.beginPath(); ctx.moveTo(-700, y); ctx.lineTo(-500 - hash(i) * 50, y); ctx.moveTo(-450, y); ctx.lineTo(-400, y); ctx.stroke(); }
      picture(ctx, -290, -830, 150, 110, '#8d5a3b', 'mountains');
      // the pass-through window into the kitchen: hanging pans and a warm glow behind it
      inked(ctx, rr(0, -720, 430, 300, 6), '#ffffff', { shadow: false, lw: 4.5 }); inked(ctx, rr(16, -704, 398, 268, 2), '#5f6b73', { shadow: false, lw: 3 });
      ctx.save(); ctx.beginPath(); ctx.rect(16, -704, 398, 268); ctx.clip(); ctx.fillStyle = dots(ctx, 'rgba(255,255,255,0.08)', 9, 2); ctx.fillRect(16, -704, 398, 268);
      for (let i = 0; i < 4; i++) { const x = 70 + i * 96; inkLine(ctx, [[x, -704], [x, -604]], 3, INK, 0); inked(ctx, ell(x, -574, 30 - (i % 2) * 6, 30 - (i % 2) * 6), i % 2 ? '#c8865a' : '#868e96', { shadow: false, lw: 3 }); }
      const g = ctx.createRadialGradient(215, -470, 10, 215, -470, 260); g.addColorStop(0, 'rgba(255,190,90,0.45)'); g.addColorStop(1, 'rgba(255,190,90,0)'); ctx.fillStyle = g; ctx.fillRect(16, -704, 398, 268); ctx.restore();
      inked(ctx, rr(-14, -436, 458, 20, 4), '#c8865a', { shadow: false, lw: 3.5 });
      // swinging kitchen door with round windows
      const kx = sx(6.6); inked(ctx, rr(kx - 100, -436, 200, 436, 4), '#ffffff', { shadow: false, lw: 4.5 }); inked(ctx, rr(kx - 84, -420, 168, 420, 2), '#b0b8bf', { shadow: false, lw: 4 }); inkLine(ctx, [[kx, -420], [kx, 0]], 4, INK, 0);
      for (const s of [-1, 1]) { inked(ctx, ell(kx + s * 42, -300, 26, 26), '#ffe8a3', { shadow: false, lw: 3.5 }); inked(ctx, rr(kx + s * 42 - 30, -180, 60, 14, 4), '#868e96', { shadow: false, lw: 2.5 }); }
      wallDoor(ctx, sx(-7.1), st, '#2f5d8c'); for (const x of [-450, 0, 450]) ceilingLamp(ctx, x, st, '#ff8a5c'); },
    items: [item(2.4, 0.3, G.barCounter(500)), item(-3.4, 2.4, G.dinerTable(300)), item(-5.7, 2.35, F.chair(1, '#8d5a3b')), item(-1.1, 2.35, F.chair(-1, '#8d5a3b')),
      item(3.4, 2.4, G.dinerTable(300, '#1c7ed6')), item(1.1, 2.35, F.chair(1, '#8d5a3b')), item(5.7, 2.35, F.chair(-1, '#8d5a3b')), item(-5.0, 0.7, G.podium()), item(6.9, 3.95, ctx => plant(ctx, 0, 0, 0.9))],
    obstacles: [{ x0: 0.1, x1: 4.7, z0: 0, z1: 0.6, label: 'counter' }, { x0: -5.0, x1: -1.8, z0: 2.05, z1: 2.75, label: 'table' }, { x0: 1.8, x1: 5.0, z0: 2.05, z1: 2.75, label: 'table' }, { x0: -5.5, x1: -4.5, z0: 0.45, z1: 0.95, label: 'host stand' }],
    spots: { table1_left: spot(-5.7, 2.4, 'sit', 0.6, { seatH: 96 }), table1_right: spot(-1.1, 2.4, 'sit', -0.6, { seatH: 96 }), table2_left: spot(1.1, 2.4, 'sit', 0.6, { seatH: 96 }), table2_right: spot(5.7, 2.4, 'sit', -0.6, { seatH: 96 }),
      counter: spot(2.4, 1.0, 'stand', 0), kitchen_door: spot(6.6, 0.45, 'stand', -0.5), host: spot(-5.0, 1.35, 'stand', 0.4), door: spot(-7.1, 0.4, 'stand', 0.5), ...STD, center: spot(0, 3.4) },
    surfaces: { table1: { x: -3.4, z: 2.4, h: 150 }, table2: { x: 3.4, z: 2.4, h: 150 }, counter: { x: 2.4, z: 0.3, h: 186 } }, door: { x: -7.1, z: 0.4 } }),

  chefKitchen: st => ({ indoor: true,
    back(ctx) { room(ctx, st, { wall: '#eef3f5', wall2: null, floor: '#c4c9cc', floor2: '#a9afb3', ceil: '#f4f7f8', floorStyle: 'checker' });
      ctx.save(); ctx.beginPath(); ctx.rect(-BACK, -600, BACK * 2, 600); ctx.clip(); ctx.strokeStyle = 'rgba(60,90,110,0.22)'; ctx.lineWidth = 3; for (let x = -BACK; x < BACK; x += 50) { ctx.beginPath(); ctx.moveTo(x, -600); ctx.lineTo(x, 0); ctx.stroke(); } for (let y = -600; y < 0; y += 50) { ctx.beginPath(); ctx.moveTo(-BACK, y); ctx.lineTo(BACK, y); ctx.stroke(); } ctx.restore();
      inked(ctx, rr(-90, -950, 180, 240, 0), shade(steel, -0.06), { w: 180, h: 240 }); inked(ctx, poly([[-270, -560], [270, -560], [180, -720], [-180, -720]]), steel, { w: 540, h: 160 }); inkLine(ctx, [[-250, -568], [250, -568]], 6, steelD, 3); // hood
      inkLine(ctx, [[-830, -650], [-430, -650]], 8, steelD, 3); for (let i = 0; i < 4; i++) { const x = -790 + i * 100, r = 34 - i * 3; inkLine(ctx, [[x, -650], [x, -600 + 34 - r]], 4, '#495057', 2); inked(ctx, ell(x, -566 + 34 - r, r, r), i % 2 ? '#c8865a' : '#495057', { w: 2 * r, h: 2 * r }); }
      inkLine(ctx, [[340, -660], [800, -660]], 8, steelD, 3); for (let i = 0; i < 5; i++) { const x = 360 + i * 88; inked(ctx, poly([[x, -656], [x + 60, -656], [x + 56, -580], [x + 4, -584]]), '#fffaf0', { shadow: false, lw: 3 });
        ctx.strokeStyle = 'rgba(60,40,30,0.6)'; ctx.lineWidth = 2.5; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x + 10, -638 + k * 16); ctx.lineTo(x + 46, -638 + k * 16); ctx.stroke(); } } // order tickets
      inked(ctx, rr(340, -820, 460, 18, 4), steelD, { shadow: false, lw: 3.5 }); for (let i = 0; i < 6; i++) inked(ctx, rr(360 + i * 72, -890, 44, 70, 8), ['#ffd43b', '#ff8787', '#69db7c', '#ffa94d', '#e9ecef', '#b197fc'][i], { shadow: false, lw: 3 });
      wallDoor(ctx, sx(-7.1), st, '#adb5bd'); ceilingLamp(ctx, -430, st, '#e9ecef'); ceilingLamp(ctx, 430, st, '#e9ecef'); },
    items: [item(0, 0.3, G.range(st)), item(-4.4, 0.3, G.steelCounter(380, 'board')), item(4.6, 0.3, G.steelCounter(380, 'plates')), item(2.2, 2.35, G.island(380)), item(-6.4, 2.55, G.stool())],
    obstacles: [{ x0: -2.0, x1: 2.0, z0: 0, z1: 0.6, label: 'stove' }, { x0: -6.2, x1: -2.6, z0: 0, z1: 0.6, label: 'counter' }, { x0: 2.8, x1: 6.4, z0: 0, z1: 0.6, label: 'counter' }, { x0: 0.15, x1: 4.25, z0: 2.05, z1: 2.65, label: 'prep table' }],
    spots: { stool: spot(-6.4, 2.6, 'sit', 0.4, { seatH: 92 }), stove: spot(0, 1.0, 'stand', 0), prep: spot(-4.4, 1.0, 'stand', 0), pass: spot(4.6, 1.0, 'stand', 0), island: spot(2.2, 1.65, 'stand', 0), door: spot(-7.1, 0.4, 'stand', 0.5), ...STD, center: spot(-2.0, 3.0) },
    surfaces: { island: { x: 2.2, z: 2.35, h: 150 }, counter: { x: -3.4, z: 0.3, h: 186 }, pass: { x: 5.6, z: 0.3, h: 186 } }, door: { x: -7.1, z: 0.4 } }),

  shop: st => ({ indoor: true,
    back(ctx) { room(ctx, st, { wall: '#d3f0c2', wall2: '#7fb069', floor: '#efe6d2', floor2: '#dccfb2', ceil: '#f8fff4', floorStyle: 'checker' });
      wallShelves(ctx, -860, -120, -880, 4, 156);
      windowPane(ctx, 160, -740, 300, 280, st, { curtain: null });
      const aw = c => { c.moveTo(130, -790); c.lineTo(490, -790); c.lineTo(520, -730); c.lineTo(100, -730); c.closePath(); }; inked(ctx, aw, '#ffffff', { shadow: false, lw: 4 }); ctx.save(); ctx.beginPath(); aw(ctx); ctx.clip(); ctx.fillStyle = '#e03131'; for (let x = 100; x < 520; x += 60) ctx.fillRect(x, -790, 30, 60); ctx.restore(); ctx.beginPath(); aw(ctx); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
      inked(ctx, rr(250, -540, 120, 50, 8), '#ffffff', { shadow: false, lw: 3 }); ctx.fillStyle = '#e03131'; ctx.font = '900 30px Montserrat, Arial'; ctx.textAlign = 'center'; ctx.fillText('OPEN', 310, -504); ctx.textAlign = 'left';
      wallDoor(ctx, sx(6.9), st, '#2f9e44'); ceilingLamp(ctx, -420, st, '#fff3bf'); ceilingLamp(ctx, 320, st, '#fff3bf'); },
    items: [item(3.4, 1.3, G.cashCounter(360)), item(-4.2, 2.4, G.crates()), item(-6.9, 3.95, ctx => plant(ctx, 0, 0, 0.9))],
    obstacles: [{ x0: 1.6, x1: 5.2, z0: 1.05, z1: 1.55, label: 'counter' }, { x0: -5.6, x1: -2.8, z0: 2.15, z1: 2.65, label: 'fruit crates' }],
    spots: { behind_counter: spot(3.4, 0.6, 'stand', 0), customer: spot(3.0, 2.05, 'stand', 0.2), shelves: spot(-4.4, 0.8, 'stand', 0), crates: spot(-1.9, 2.4, 'stand', -0.4), door: spot(6.9, 0.45, 'stand', -0.5), ...STD, center: spot(0, 3.0) },
    surfaces: { counter: { x: 3.4, z: 1.3, h: 186 } }, door: { x: 6.9, z: 0.45 } }),

  office: st => ({ indoor: true,
    back(ctx) { room(ctx, st, { wall: '#e3e9f3', wall2: null, floor: '#8ea2b8', ceil: '#f6f8fc', floorStyle: 'carpet' });
      const wx = -180, wy = -830, ww = 640, wh = 380, [a, b] = SKY[st.time] || SKY.day; inked(ctx, rr(wx - 18, wy - 18, ww + 36, wh + 36, 4), '#ffffff', { shadow: false, lw: 4.5 });
      ctx.save(); ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip(); const g = ctx.createLinearGradient(0, wy, 0, wy + wh); g.addColorStop(0, a); g.addColorStop(1, b); ctx.fillStyle = g; ctx.fillRect(wx, wy, ww, wh);
      for (let i = 0; i < 9; i++) { const bx = wx + i * 74 - 10, bh = 120 + Math.floor(hash(i * 7) * 220); inked(ctx, rr(bx, wy + wh - bh, 64, bh + 10, 0), st.time === 'night' ? '#2c3463' : ['#8aa1c1', '#a7b7d1', '#7d93b5'][i % 3], { shadow: false, lw: 3 });
        ctx.fillStyle = st.time === 'night' ? '#ffe08a' : 'rgba(255,255,255,0.6)'; for (let r = 0; r < bh / 34 - 1; r++) for (let k = 0; k < 3; k++) if (hash(i * 31 + r * 7 + k) > 0.35) ctx.fillRect(bx + 8 + k * 18, wy + wh - bh + 12 + r * 34, 10, 16); }
      ctx.restore(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.strokeRect(wx, wy, ww, wh); for (const k of [1, 2]) inkLine(ctx, [[wx + ww * k / 3, wy], [wx + ww * k / 3, wy + wh]], 8, '#ffffff', 3.5);
      inked(ctx, rr(-800, -820, 340, 250, 6), '#ffffff', { w: 340, h: 250 }); [60, 110, 90, 170].forEach((h, i) => inked(ctx, rr(-770 + i * 76, -596 - h, 50, h, 3), ['#4dabf7', '#69db7c', '#ffd43b', '#ff6b6b'][i], { shadow: false, lw: 3 }));
      clock(ctx, 680, -800, 44, st.t); wallDoor(ctx, sx(-7.1), st, '#5c7cfa'); ceilingLamp(ctx, -350, st, '#e9ecef'); ceilingLamp(ctx, 350, st, '#e9ecef'); },
    items: [item(-3.4, 0.45, G.officeDesk()), item(-3.4, 1.15, F.chair(1, '#495057')), item(3.4, 0.45, G.officeDesk()), item(3.4, 1.15, F.chair(-1, '#495057')), item(6.7, 0.45, G.cooler()), item(-6.8, 3.95, ctx => plant(ctx, 0, 0, 1.0))],
    obstacles: [{ x0: -5.1, x1: -1.7, z0: 0, z1: 0.85, label: 'desk' }, { x0: 1.7, x1: 5.1, z0: 0, z1: 0.85, label: 'desk' }, { x0: 6.2, x1: 7.2, z0: 0.15, z1: 0.75, label: 'water cooler' }],
    spots: { desk_left: spot(-3.4, 1.2, 'sit', 0.8, { seatH: 96 }), desk_right: spot(3.4, 1.2, 'sit', -0.8, { seatH: 96 }), chart: spot(-6.1, 1.2, 'stand', 0.4), window: spot(0, 1.0, 'stand', 0), cooler: spot(6.0, 1.3, 'stand', -0.4), door: spot(-7.1, 0.4, 'stand', 0.5), ...STD, center: spot(0, 3.0) },
    surfaces: { desk_left: { x: -2.5, z: 0.45, h: 160 }, desk_right: { x: 4.3, z: 0.45, h: 160 } }, door: { x: -7.1, z: 0.4 } }),

  hospital: st => ({ indoor: true,
    back(ctx) { room(ctx, st, { wall: '#d9f2ef', wall2: '#a9ddd6', floor: '#e8eef0', floor2: '#d2dbdf', ceil: '#f7fdfc', floorStyle: 'checker' });
      windowPane(ctx, 160, -760, 280, 280, st, { curtain: '#74c0fc' });
      inked(ctx, c => { const x = -220, y = -760, a = 26, b = 70; c.moveTo(x - a, y - b); c.lineTo(x + a, y - b); c.lineTo(x + a, y - a); c.lineTo(x + b, y - a); c.lineTo(x + b, y + a); c.lineTo(x + a, y + a); c.lineTo(x + a, y + b); c.lineTo(x - a, y + b); c.lineTo(x - a, y + a); c.lineTo(x - b, y + a); c.lineTo(x - b, y - a); c.lineTo(x - a, y - a); c.closePath(); }, '#2fb380', { w: 140, h: 140 }); // a green plus, not the protected red cross
      inkLine(ctx, [[-900, -880], [-500, -880]], 6, steelD, 3); inked(ctx, c => { c.moveTo(-900, -876); c.lineTo(-540, -876); for (let i = 0; i <= 6; i++) c.lineTo(-540 - i * 60, -300 + (i % 2) * 26); c.closePath(); }, '#9ad1e8', { w: 360, h: 580, sdx: 0.2, sdy: 0 });
      wallDoor(ctx, sx(7.1), st, '#74c0fc'); ceilingLamp(ctx, -250, st, '#e9ecef'); ceilingLamp(ctx, 350, st, '#e9ecef'); },
    items: [item(-3.2, 1.0, G.hbed()), item(-3.2, 1.16, F.blanket('#74c0fc')), item(-7.0, 0.55, G.monitor(st)), item(1.4, 1.6, F.chair(-1, '#4dabf7'))],
    obstacles: [{ x0: -6.4, x1: 0.0, z0: 0.3, z1: 1.45, label: 'bed' }, { x0: -7.5, x1: -6.5, z0: 0.3, z1: 0.8, label: 'monitor' }],
    spots: { visitor_chair: spot(1.4, 1.65, 'sit', -0.5, { seatH: 96 }), bed: spot(-3.2, 1.08, 'lie', 0, { seatH: 135 }), bedside: spot(-1.8, 2.0, 'stand', -0.2), doctor: spot(0.65, 0.5, 'stand', -0.3), window: spot(3.4, 1.0, 'stand', -0.3), door: spot(7.1, 0.45, 'stand', -0.5), ...STD, center: spot(0.6, 3.0) },
    surfaces: {}, door: { x: 7.1, z: 0.45 } }),

  farm: st => ({ indoor: false,
    back(ctx) { outdoor(ctx, st, { ground: '#8fcf6b', far: 'trees' }); const night = st.time === 'night';
      inked(ctx, rr(-880, -560, 560, 500, 0), night ? '#7a2b2b' : '#c0392b', { w: 560, h: 500 }); inked(ctx, poly([[-920, -560], [-600, -800], [-280, -560]]), night ? '#5a1f1f' : '#9c2a20', { w: 640, h: 240 });
      inked(ctx, rr(-710, -360, 220, 300, 2), night ? '#5a1f1f' : '#a93226', { shadow: false, lw: 4 }); inkLine(ctx, [[-710, -360], [-490, -60]], 10, '#ffffff', 3); inkLine(ctx, [[-490, -360], [-710, -60]], 10, '#ffffff', 3);
      inked(ctx, rr(-650, -530, 100, 90, 2), '#ffffff', { shadow: false, lw: 3.5 }); inked(ctx, rr(-638, -518, 76, 66, 2), '#3a2214', { shadow: false, lw: 3 });
      inked(ctx, rr(-300, -720, 150, 660, 0), '#adb5bd', { w: 150, h: 660 }); inked(ctx, c => { c.arc(-225, -720, 75, Math.PI, 0); c.closePath(); }, '#868e96', { w: 150, h: 75 }); for (let y = -640; y < -60; y += 90) inkLine(ctx, [[-300, y], [-150, y]], 3, '#6c757d', 0);
      for (let x = -120; x <= 1600; x += 120) inked(ctx, rr(x - 10, -210, 20, 170, 3), '#c8865a', { shadow: false, lw: 3.5 }); for (const y of [-180, -112]) inked(ctx, rr(-130, y, 1740, 18, 3), '#d9a066', { shadow: false, lw: 3.5 });
      for (let r = 0; r < 6; r++) { const y = 40 + r * r * 22 + r * 30, f = 1 + y / 1300; for (let i = 0; i < 12; i++) inked(ctx, ell(320 + i * 100 * f, y, 26 * f, 14 * f), night ? '#2b6a3a' : '#3f9e46', { shadow: false, lw: 3 }); }
      tree(ctx, 1250, -40, 1.1, st); },
    items: [item(-1.6, 2.2, G.hay()), item(4.2, 1.2, G.trough())],
    obstacles: [{ x0: -2.8, x1: -0.4, z0: 1.95, z1: 2.45, label: 'hay bale' }, { x0: 2.9, x1: 5.5, z0: 0.95, z1: 1.45, label: 'trough' }],
    spots: { hay: spot(-1.6, 2.25, 'sit', 0.3, { seatH: 100 }), barn: spot(-6.6, 0.5, 'stand', 0.4), field: spot(2.0, 2.4, 'stand', 0), trough: spot(4.2, 1.9, 'stand', -0.3), fence: spot(0.8, 0.5, 'stand', 0), far: spot(6.4, 0.4, 'stand', -0.5), ...STD, center: spot(0.6, 3.2) },
    surfaces: {}, door: { x: -9.5, z: 2.6, edge: -1 } }),

  street: st => ({ indoor: false,
    back(ctx) { outdoor(ctx, st, { ground: '#c9cdd1', far: 'none' }); const night = st.time === 'night';
      for (let i = 0; i < 12; i++) { const x = -1700 + i * 300 + hash(i) * 60, h = 900 + hash(i * 3) * 600; inked(ctx, rr(x, -h, 240, h - 600, 0), night ? '#2b3266' : ['#9fb3cf', '#b7c4d9', '#8ea4c4'][i % 3], { shadow: false, lw: 4 });
        ctx.fillStyle = night ? 'rgba(255,224,138,0.8)' : 'rgba(255,255,255,0.45)'; for (let y = -h + 30; y < -660; y += 60) for (let k = 0; k < 4; k++) if (hash(i * 13 + y + k) > 0.3) ctx.fillRect(x + 20 + k * 56, y, 30, 34); }
      const cols = ['#f28c6b', '#2fb3a5', '#f2c94c', '#7ea6e0', '#e86f8a']; for (let i = -3; i <= 3; i++) { const x = i * 440, c = cols[(i + 7) % cols.length];
        inked(ctx, rr(x - 210, -760, 420, 720, 0), night ? shade(c, -0.45) : c, { w: 420, h: 720, sdx: -0.12, sdy: 0, tone: false, lw: 4.5 });
        for (const k of [-1, 1]) inked(ctx, rr(x + k * 100 - 40, -720, 80, 100, 4), night ? '#ffe08a' : '#cfe8ff', { shadow: false, lw: 3.5 });
        const aw = c2 => { c2.moveTo(x - 196, -540); c2.lineTo(x + 196, -540); c2.lineTo(x + 222, -470); c2.lineTo(x - 222, -470); c2.closePath(); }; inked(ctx, aw, '#ffffff', { shadow: false, lw: 4 }); ctx.save(); ctx.beginPath(); aw(ctx); ctx.clip(); ctx.fillStyle = shade(c, -0.2); for (let s = x - 230; s < x + 230; s += 56) ctx.fillRect(s, -540, 28, 70); ctx.restore(); ctx.beginPath(); aw(ctx); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
        if (i === 0) inked(ctx, rr(0, -420, 190, 230, 4), night ? '#ffe08a' : '#cfe8ff', { shadow: false, lw: 4 }); else inked(ctx, rr(x - 170, -420, 340, 230, 4), night ? '#ffe08a' : '#cfe8ff', { shadow: false, lw: 4 }); }
      wallDoor(ctx, sx(-1.3), st, "#2f5d8c");
      ctx.save(); ctx.strokeStyle = 'rgba(80,80,90,0.22)'; ctx.lineWidth = 3; for (let r = 1; r < 9; r++) { const y = r * r * 9; ctx.beginPath(); ctx.moveTo(-3200, y); ctx.lineTo(3200, y); ctx.stroke(); } ctx.restore(); // paving
      const ry = sy(4.05); inked(ctx, rr(-3200, ry - 16, 6400, 20, 0), '#e9ecef', { shadow: false, lw: 4 }); inked(ctx, rr(-3200, ry + 4, 6400, 2400, 0), '#55595e', { shadow: false, lw: 4 });
      ctx.fillStyle = '#f1f3f5'; for (let r = 0; r < 6; r++) { const y0 = ry + 24 + r * 70, f = 1 + y0 / 1370; ctx.fillRect(-230 * f, y0, 460 * f, 34); } },
    items: [item(4.0, 0.9, G.shelter()), item(0.9, 0.7, G.hydrant()), item(-6.6, 0.6, F.lampPost(st)), item(-7.2, 3.9, G.trafficLight(st))],
    obstacles: [{ x0: 2.5, x1: 5.5, z0: 0.6, z1: 1.1, label: 'bus stop' }, { x0: 0.55, x1: 1.25, z0: 0.5, z1: 0.9, label: 'hydrant' }, { x0: -7.5, x1: -6.9, z0: 3.7, z1: 4.1, label: 'traffic light' }],
    spots: { bus_bench: spot(4.0, 1.0, 'sit', -0.2, { seatH: 100 }), shop_door: spot(-1.3, 0.5, 'stand', 0), shop_window: spot(-4.4, 0.7, 'stand', 0.2), corner: spot(-5.0, 2.2, 'stand', 0.3), far: spot(6.4, 0.45, 'stand', -0.5), ...STD, center: spot(0, 2.8) },
    surfaces: {}, door: { x: -9.5, z: 2.4, edge: -1 } }),

  stage: st => ({ indoor: true, stage: true,
    back(ctx) { ctx.fillStyle = '#1a1446'; ctx.fillRect(-3200, -2400, 6400, 4800); ctx.fillStyle = dots(ctx, 'rgba(120,90,255,0.25)', 14, 3.5); ctx.fillRect(-3200, -2400, 6400, 4800);
      for (let i = 0; i < 18; i++) { ctx.save(); ctx.rotate(i / 18 * Math.PI * 2 + (st.t || 0) * 0.05); ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(255,200,80,0.05)'; ctx.beginPath(); ctx.moveTo(0, -300); ctx.lineTo(-260, -3000); ctx.lineTo(260, -3000); ctx.fill(); ctx.restore(); }
      inked(ctx, ell(0, sy(2.5), 900, 220), '#2d2470', { shadow: false, lw: 5 }); ctx.fillStyle = dots(ctx, 'rgba(255,255,255,0.12)', 10, 2.5); ctx.beginPath(); ell(0, sy(2.5), 900, 220)(ctx); ctx.fill(); },
    items: [], obstacles: [], spots: { ...STD, center: spot(0, 2.6) }, surfaces: {}, door: { x: -9.5, z: 2.6, edge: -1 } }),
};
export const BOUNDS = { x0: -7.6, x1: 7.6, z0: 0.3, z1: 4.3 };
export const VIEW = { x0: -1500, x1: 1500, y0: -1500, y1: 1700 }; // how far the camera may look
