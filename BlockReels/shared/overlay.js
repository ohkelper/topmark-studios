// Draws the engine's on-screen layer (title, captions with <y> highlights, big text, end card, flash/fade, vignette)
// into a 2D canvas, so what you preview is exactly what gets exported.
const FONT = 'Montserrat, "Arial Black", Arial, sans-serif';
export function createCanvasUI() {
  return {
    reset() { Object.assign(this, { title: '', titleOp: 0, sub: null, big: '', bigOp: 0, bigY: 470, flash: 0, black: 0, endA: '', endB: '', endOp: 0 }); },
    apply() {},
  };
}
// split "a <y>b</y> c" into runs [{t, y}]
function runs(html) { const out = []; let y = false; for (const part of String(html).split(/(<\/?y>|<span class="y">|<\/span>)/)) { if (part === '<y>' || part === '<span class="y">') y = true; else if (part === '</y>' || part === '</span>') y = false; else if (part) out.push({ t: part.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&'), y }); } return out; }
// captions: white text on a dark rounded box (like broadcast subtitles), highlighted words in warm yellow
function subBox(ctx, html) { ctx.save(); ctx.font = `800 40px ${FONT}`; ctx.textBaseline = 'top'; const ls = wrap(ctx, runs(html), 600), lh = 50;
  const ws = ls.map(l => l.reduce((s, w) => s + ctx.measureText(w.t).width, 0)), bw = Math.max(...ws) + 44, bh = ls.length * lh + 24, top = 1000 - bh / 2;
  ctx.fillStyle = 'rgba(14,16,24,0.78)'; ctx.beginPath(); ctx.roundRect(360 - bw / 2, top, bw, bh, 16); ctx.fill();
  ls.forEach((l, i) => { let x = 360 - ws[i] / 2; for (const w of l) { ctx.fillStyle = w.y ? '#ffd166' : '#ffffff'; ctx.fillText(w.t, x, top + 14 + i * lh); x += ctx.measureText(w.t).width; } }); ctx.restore(); }
// word-wrap runs into lines no wider than maxW
function wrap(ctx, rs, maxW) { const words = []; for (const r of rs) for (const w of r.t.split(/(\s+)/)) if (w) words.push({ t: w, y: r.y });
  const lines = [[]]; let w = 0; for (const wd of words) { const ww = ctx.measureText(wd.t).width; if (/^\s+$/.test(wd.t)) { if (lines.at(-1).length) { lines.at(-1).push(wd); w += ww; } continue; }
    if (w + ww > maxW && lines.at(-1).length) { while (lines.at(-1).length && /^\s+$/.test(lines.at(-1).at(-1).t)) lines.at(-1).pop(); lines.push([]); w = 0; } lines.at(-1).push(wd); w += ww; }
  return lines.map(l => { while (l.length && /^\s+$/.test(l.at(-1).t)) l.pop(); return l; }); }
function textBlock(ctx, html, { x = 360, top, size, stroke, color = '#fff', yColor = '#ffd400', maxW = 648, op = 1, lh = 1.15 }) {
  if (!html || op <= 0) return top; ctx.save(); ctx.globalAlpha = op; ctx.font = `900 ${size}px ${FONT}`; ctx.textBaseline = 'top'; ctx.lineJoin = 'round'; ctx.miterLimit = 2;
  const lines = wrap(ctx, runs(html), maxW); let yy = top;
  for (const l of lines) { const lw = l.reduce((s, w) => s + ctx.measureText(w.t).width, 0); let xx = x - lw / 2;
    for (const w of l) { ctx.lineWidth = stroke; ctx.strokeStyle = '#000'; ctx.strokeText(w.t, xx, yy); xx += ctx.measureText(w.t).width; }
    xx = x - lw / 2; for (const w of l) { ctx.fillStyle = w.y ? yColor : color; ctx.fillText(w.t, xx, yy); xx += ctx.measureText(w.t).width; }
    yy += size * lh; }
  ctx.restore(); return yy; }
export function drawUI(ctx, ui, W = 720, H = 1280) {
  // vignette
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.62); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.38)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  textBlock(ctx, ui.title, { top: 110, size: 50, stroke: 10, op: ui.titleOp });
  if (ui.big && ui.bigOp > 0) { const [main, ...rest] = String(ui.big).split(/<small[^>]*>/); const sm = rest.join(' ').replace(/<\/small>/g, '');
    const m = main.match(/font-size:(\d+)px/); const size = m ? +m[1] : 112;
    let y = textBlock(ctx, main, { top: ui.bigY, size, stroke: m ? 10 : 14, color: '#ffd400', op: ui.bigOp });
    for (const ln of sm.split(/<br\s*\/?>/)) y = textBlock(ctx, ln, { top: y + 8, size: 44, stroke: 9, op: ui.bigOp, lh: 1.3 }) - 8; }
  if (ui.sub) subBox(ctx, ui.sub);
  if (ui.endOp > 0) { const y = textBlock(ctx, ui.endA, { top: 470, size: 78, stroke: 12, color: '#ffd400', op: ui.endOp }); textBlock(ctx, ui.endB, { top: y + 10, size: 42, stroke: 9, op: ui.endOp }); }
  if (ui.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${ui.flash})`; ctx.fillRect(0, 0, W, H); }
  if (ui.black > 0) { ctx.fillStyle = `rgba(0,0,0,${ui.black})`; ctx.fillRect(0, 0, W, H); }
}
