// Comic effects: focus lines for punchlines, onomatopoeia for impact sounds, speed lines, narration boxes, panel wipes.
import { W, H, INK, hash, eback, eout, cl, dots, inked } from './core.js';

const FONT = 'Montserrat, "Arial Black", Arial, sans-serif';
export const IMPACT = { boom: 'BOOM!', bonk: 'BONK!', pop: 'POP!', whoosh: 'WHOOSH', splash: 'SPLASH!', slide: 'SKRRT!', ding: 'DING!', scratch: 'SCRATCH', dundun: 'DUN DUN!', door: 'SLAM!', gulp: 'GULP', growl: 'GRRR', sparkle: '✦ ✦', trombone: 'WAH-WAH', run: 'ZOOM!', snore: 'ZZZ' };
const COLORS = ['#ffd43b', '#ff6b6b', '#4dabf7', '#69db7c', '#ff922b', '#f783ac'];

export function focusLines(ctx, t, seed) {
  ctx.save(); const cx = W / 2, cy = H * 0.42; const n = 64;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + hash(i + seed + Math.floor(t * 12)) * 0.08; const r0 = 300 + hash(i * 3 + Math.floor(t * 12)) * 160; const w = 0.012 + hash(i * 7) * 0.02;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a - w) * 1400, cy + Math.sin(a - w) * 1400); ctx.lineTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 1.4); ctx.lineTo(cx + Math.cos(a + w) * 1400, cy + Math.sin(a + w) * 1400); ctx.closePath(); ctx.fillStyle = 'rgba(15,10,20,0.85)'; ctx.fill(); }
  ctx.restore();
}
export function impactWord(ctx, word, dt, seed) {
  const pop = eback(cl(dt / 0.18)); const fade = 1 - cl((dt - 0.6) / 0.3); if (fade <= 0) return;
  const x = W * (0.25 + hash(seed) * 0.5), y = H * (0.18 + hash(seed + 1) * 0.12); const rot = (hash(seed + 2) - 0.5) * 0.35; const col = COLORS[Math.floor(hash(seed + 3) * COLORS.length)];
  ctx.save(); ctx.globalAlpha = fade; ctx.translate(x, y); ctx.rotate(rot); ctx.scale(pop, pop);
  // burst behind the word
  ctx.beginPath(); const R = 150; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, r = i % 2 ? R * 0.62 : R * (0.95 + hash(i + seed) * 0.25); ctx.lineTo(Math.cos(a) * r * 1.35, Math.sin(a) * r * 0.75); } ctx.closePath();
  ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke(); ctx.fillStyle = dots(ctx, 'rgba(255,80,80,0.35)', 9, 2.5); ctx.fill();
  ctx.font = `900 ${word.length > 6 ? 62 : 78}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.transform(1, 0, -0.18, 1, 0, 0); ctx.lineWidth = 16; ctx.strokeStyle = INK; ctx.strokeText(word, 0, 0); ctx.fillStyle = col; ctx.fillText(word, 0, 0);
  ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff'; ctx.strokeText(word, -3, -4);
  ctx.restore();
}
// streaks behind a running character (drawn in the character's own space; dir = which way they face)
export function speedLines(ctx, dir, h, t) {
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) { const y = -h * (0.2 + i * 0.13); const len = 90 + hash(i + Math.floor(t * 24)) * 120; const x0 = -dir * (70 + hash(i * 3) * 30);
    ctx.lineWidth = 10; ctx.strokeStyle = INK; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 - dir * len, y); ctx.stroke(); ctx.lineWidth = 5; ctx.strokeStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 - dir * len, y); ctx.stroke(); }
  ctx.restore();
}
// yellow narration box, slides in like a comic caption ("7:00 AM", "3 HOURS LATER...")
export function titleBox(ctx, text, dt) {
  const k = eout(cl(dt / 0.25)), out = cl((dt - 1.9) / 0.3); ctx.save(); ctx.globalAlpha = 1 - out;
  ctx.font = `900 44px ${FONT}`; const w = ctx.measureText(text).width + 56; const x = 36 - (1 - k) * (w + 60), y = 230;
  ctx.translate(x, y); ctx.rotate(-0.025); inked(ctx, c => c.rect(0, 0, w, 78), '#ffe066', { shadow: false, lw: 6 }); ctx.fillStyle = dots(ctx, 'rgba(255,140,0,0.25)', 8, 2); ctx.fillRect(0, 0, w, 78);
  ctx.fillStyle = INK; ctx.textBaseline = 'middle'; ctx.fillText(text, 28, 41); ctx.restore();
}
// panel wipe between scenes: a slanted ink bar sweeps across, revealing the new scene
export function wipe(ctx, u) {
  if (u >= 1) return; const x = -300 + u * (W + 700); ctx.save(); ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(W + 400, 0); ctx.lineTo(W + 400, H); ctx.lineTo(x - 260, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = dots(ctx, 'rgba(0,0,0,0.5)', 12, 4); ctx.fill();
  ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(x - 24, 0); ctx.lineTo(x + 24, 0); ctx.lineTo(x - 236, H); ctx.lineTo(x - 284, H); ctx.closePath(); ctx.fill(); ctx.restore();
}
// Word-by-word captions: 1-3 words at a time, popping on as the voice says them (big white letters, dark edge).
const chunkCache = new WeakMap();
function chunks(line) {
  if (chunkCache.has(line)) return chunkCache.get(line); const out = []; let cur = null;
  for (const w of line.words || []) { if (!cur || cur.words.length >= 3 || cur.chars + w.w.length > 15 || /[.,!?;:…]$/.test(cur.words.at(-1).w)) { cur = { words: [], chars: 0, t0: w.t0 }; out.push(cur); } cur.words.push(w); cur.chars += w.w.length + 1; }
  chunkCache.set(line, out); return out;
}
export function drawWords(ctx, line, dt, character) {
  const cs = chunks(line); let c = null; for (const q of cs) if (q.t0 <= dt) c = q; if (!c || dt > line.dur + 0.3) return;
  const land = W > H, size = land ? 38 : 50; ctx.save(); ctx.font = `800 ${size}px ${FONT}`; ctx.textBaseline = 'middle';
  const parts = c.words.map(w => ({ ...w, w: w.w.replace(/^["“(]|["”)]$/g, '') })); const sp = ctx.measureText(' ').width; const widths = parts.map(p => ctx.measureText(p.w).width); const total = widths.reduce((a, b) => a + b, 0) + sp * (parts.length - 1);
  const fit = Math.min(1, (W - 110) / total), a = cl((dt - c.t0) / 0.12); ctx.globalAlpha = a; ctx.translate(W / 2, land ? H * 0.87 : H * 0.75); ctx.rotate((hash(c.t0 * 13) - 0.5) * 0.025); ctx.scale(fit, fit);
  const pw = total + 46, ph = size + 28; // cut-out paper strip with a hard shadow, ink text
  ctx.fillStyle = 'rgba(36,20,12,0.35)'; ctx.beginPath(); ctx.roundRect(-pw / 2 + 6, -ph / 2 + 7, pw, ph, 6); ctx.fill();
  ctx.fillStyle = character ? '#e7f5ff' : '#fbf3e2'; ctx.beginPath(); ctx.roundRect(-pw / 2, -ph / 2, pw, ph, 6); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
  let x = -total / 2; parts.forEach((p, i) => { const said = dt >= p.t0 - 0.02; ctx.fillStyle = p.y ? '#c2410c' : INK; ctx.globalAlpha = a * (said ? 1 : 0.4); ctx.fillText(p.w, x, 2); x += widths[i] + sp; });
  ctx.restore();
}
