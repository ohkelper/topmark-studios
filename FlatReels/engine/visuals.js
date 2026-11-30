// Informative cutaways as full comic panels: compare, counter, travel, orbit, list, bars. The speaker sits in a corner inset.
import { W, H, INK, inked, inkLine, rr, ell, dots, lines, shade, cl, eout, eback, eio, hash } from './core.js';

const FONT = 'Montserrat, "Arial Black", Arial, sans-serif';
function txt(ctx, s, x, y, size, color = '#fff', align = 'center', stroke = 10) { ctx.font = `900 ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = stroke; ctx.strokeStyle = INK; ctx.strokeText(s, x, y); ctx.fillStyle = color; ctx.fillText(s, x, y); }
function fitTxt(ctx, s, x, y, size, maxW, color, align) { ctx.font = `900 ${size}px ${FONT}`; const w = ctx.measureText(s).width; txt(ctx, s, x, y, w > maxW ? Math.floor(size * maxW / w) : size, color, align); }
const nice = n => { const a = Math.abs(n); if (a >= 1e12) return +(n / 1e12).toFixed(1) + ' trillion'; if (a >= 1e9) return +(n / 1e9).toFixed(1) + ' billion'; if (a >= 1e6) return +(n / 1e6).toFixed(a >= 1e8 ? 0 : 1) + ' million'; return Math.round(n).toLocaleString('en-US'); };
const PAL = ['#4dabf7', '#ff922b', '#69db7c', '#f783ac', '#ffd43b', '#9775fa'];

export function drawVisual(ctx, v, dt, dur, drawSpeaker) {
  const inK = eout(cl(dt / 0.3)); ctx.save();
  // panel: tilted halftone background inside a thick border
  ctx.translate(0, (1 - inK) * H * 0.15); ctx.globalAlpha = inK;
  ctx.fillStyle = '#1f2a6b'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = dots(ctx, 'rgba(120,170,255,0.25)', 16, 4.5); ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(W / 2, H * 0.42); for (let i = 0; i < 16; i++) { ctx.rotate(Math.PI / 8); ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,212,59,0.06)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-180, -1400); ctx.lineTo(180, -1400); ctx.fill(); } ctx.restore();
  ctx.lineWidth = 14; ctx.strokeStyle = INK; ctx.strokeRect(7, 7, W - 14, H - 14);
  const u = cl((dt - 0.25) / Math.max(0.6, Math.min(dur * 0.7, 3.2))); const t = dt;
  const type = v.type;
  if (type === 'compare') { const items = (v.items || []).slice(0, 4); const max = Math.max(...items.map(i => +i.size || 1)); const n = items.length;
    items.forEach((it, i) => { const ratio = (+it.size || 1) / max; const r = Math.max(10, 230 * Math.sqrt(ratio)) * eback(cl(u * n - i * 0.7)); const x = W * (n === 1 ? 0.5 : 0.22 + i * 0.56 / Math.max(1, n - 1)), y = H * 0.42 + (i % 2 ? 40 : -40);
      if (r > 1) inked(ctx, ell(x, y, r, r), it.color || PAL[i], { w: 2 * r, h: 2 * r });
      fitTxt(ctx, String(it.label || ''), x, y + Math.max(r, 30) + 50, 46, 300); });
    if (items.length === 2) { const a = +items[0].size || 1, b = +items[1].size || 1; const k = Math.max(a, b) / Math.min(a, b); if (u > 0.7) txt(ctx, `${nice(k)}× bigger!`, W / 2, H * 0.18, 58, '#ffd43b'); } }
  else if (type === 'counter') { const val = (+v.from || 0) + ((+v.to || 0) - (+v.from || 0)) * eio(u); const s = `${v.prefix || ''}${nice(val)}${v.suffix || ''}`;
    ctx.save(); ctx.translate(W / 2, H * 0.4); ctx.rotate(-0.04); ctx.scale(1 + 0.04 * Math.sin(t * 12), 1 + 0.04 * Math.sin(t * 12));
    inked(ctx, c => { for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, r = i % 2 ? 210 : 290; c.lineTo(Math.cos(a) * r * 1.15, Math.sin(a) * r * 0.75); } c.closePath(); }, '#ffd43b', { w: 600, h: 400, tone: true, sdx: 0.1, sdy: 0.2 });
    fitTxt(ctx, s, 0, 0, 104, 560, '#ffffff'); ctx.restore(); fitTxt(ctx, String(v.label || ''), W / 2, H * 0.62, 50, 640, '#ffffff'); }
  else if (type === 'travel') { const y0 = H * 0.2, y1 = H * 0.62; const x = W * 0.5;
    inked(ctx, ell(x, y0, 70, 70), '#ffd43b', { w: 140, h: 140 }); inked(ctx, ell(x, y1, 52, 52), '#4dabf7', { w: 104, h: 104 });
    txt(ctx, String(v.from?.label || 'A'), x + 120, y0, 44, '#fff', 'left'); txt(ctx, String(v.to?.label || 'B'), x + 100, y1, 44, '#fff', 'left');
    ctx.setLineDash([18, 16]); ctx.lineWidth = 8; ctx.strokeStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(x, y0 + 80); ctx.lineTo(x, y1 - 60); ctx.stroke(); ctx.setLineDash([]);
    const py = y0 + 80 + (y1 - 140 - y0) * eio(u); inked(ctx, ell(x, py, 18, 30), '#fff3bf', { shadow: false, lw: 5 }); for (let i = 1; i < 5; i++) inkLine(ctx, [[x - 40 + i * 16, py - 40 - i * 4], [x - 40 + i * 16, py - 90 - i * 10]], 4, '#ffffff', 2);
    fitTxt(ctx, String(v.distance_label || ''), W / 2, H * 0.72, 46, 640, '#ffd43b'); if (v.seconds) { const s = Math.round((+v.seconds) * eio(u)); fitTxt(ctx, `${String(v.time_label || 'time')}: ${s >= 120 ? Math.floor(s / 60) + ' min ' + (s % 60) + ' s' : s + ' s'}`, W / 2, H * 0.12, 40, 640, '#fff'); } }
  else if (type === 'orbit') { const cx = W / 2, cy = H * 0.4; inked(ctx, ell(cx, cy, 80, 80), v.center?.color || '#ffd43b', { w: 160, h: 160 }); txt(ctx, String(v.center?.label || ''), cx, cy, 34, '#fff');
    (v.planets || []).slice(0, 5).forEach((p, i) => { const R = 150 + i * 70; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(cx, cy, R, R * 0.55, 0, 0, 7); ctx.stroke(); const a = t * (1.6 / (i + 1)) + i * 1.3; const px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R * 0.55;
      inked(ctx, ell(px, py, 22 + i * 3, 22 + i * 3), p.color || PAL[i], { w: 50, h: 50 }); txt(ctx, String(p.label || ''), px, py - 50, 30, '#fff'); }); }
  else if (type === 'list') { fitTxt(ctx, String(v.title || ''), W / 2, H * 0.12, 62, 640, '#ffd43b'); const items = (v.items || []).slice(0, 5);
    items.forEach((it, i) => { const k = eback(cl(u * items.length * 1.2 - i)); if (k <= 0) return; const y = H * 0.24 + i * 130; ctx.save(); ctx.translate(W / 2 + (1 - k) * 400, y); ctx.rotate((i % 2 ? 1 : -1) * 0.02);
      inked(ctx, rr(-310, -50, 620, 100, 14), i % 2 ? '#ffffff' : '#fff3bf', { w: 620, h: 100, tone: false }); inked(ctx, ell(-255, 0, 32, 32), PAL[i], { shadow: false, lw: 5 }); txt(ctx, String(i + 1), -255, 2, 38, '#fff', 'center', 8);
      ctx.font = `900 34px ${FONT}`; ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; let s = String(it); while (ctx.measureText(s).width > 500 && s.length > 4) s = s.slice(0, -2); if (s !== String(it)) s += '…'; ctx.fillText(s, -205, 2); ctx.restore(); }); }
  else if (type === 'bars') { const items = (v.items || []).slice(0, 6); const max = Math.max(...items.map(i => +i.value || 0), 1);
    items.forEach((it, i) => { const y = H * 0.16 + i * 120; const w = 560 * ((+it.value || 0) / max) * eout(cl(u * 1.4 - i * 0.12)); fitTxt(ctx, String(it.label || ''), 80, y, 36, 600, '#fff', 'left');
      if (w > 2) inked(ctx, rr(80, y + 28, w, 50, 10), it.color || PAL[i], { w, h: 50 }); txt(ctx, nice((+it.value || 0) * eout(cl(u * 1.4 - i * 0.12))), 80 + w + 14, y + 54, 32, '#fff', 'left', 8); }); }
  // speaker inset (bottom-left), so the face and lip sync stay on screen
  if (drawSpeaker) { const x = 130, y = H - 120; ctx.save(); ctx.beginPath(); ctx.arc(x, y - 70, 105, 0, 7); ctx.fillStyle = '#ffd43b'; ctx.fill(); ctx.fillStyle = dots(ctx, 'rgba(255,120,0,0.35)', 9, 2.4); ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke();
    ctx.clip(); ctx.translate(x, y - 75); drawSpeaker(ctx, 0.95); ctx.restore(); ctx.beginPath(); ctx.arc(x, y - 70, 105, 0, 7); ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke(); }
  ctx.restore();
}
