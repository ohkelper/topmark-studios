// FlatReels 2D engine core: stage coordinates, easing, colour helpers and the comic "ink" drawing kit.
// Stage space (pixels at zoom 1): x = world x * UX, feet y = depth z * UZ (z 0 = back wall, 4 = front).
export let W = 720, H = 1280;     // frame size: vertical by default, 1280x720 for landscape videos (setFrame)
export function setFrame(w, h) { W = w; H = h; }
export const FPS = 24;              // output frame rate
export const UX = 90, UZ = 150;     // world -> stage pixels
export const INK = '#3a2214';       // outline colour: dark brown, like inked paper cut-outs
export const sx = x => x * UX;
export const sy = z => z * UZ;
export const depthScale = z => 0.8 + 0.07 * z;   // further away = smaller

export const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const seg = (t, a, b) => (b <= a ? (t >= b ? 1 : 0) : cl((t - a) / (b - a)));
export const lerp = (a, b, x) => a + (b - a) * x;
export const eio = x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
export const eout = x => 1 - Math.pow(1 - x, 3);
export const ein = x => x * x * x;
export const eback = x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
export function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
export const hs = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 100003; return h; };

// "on twos": a new drawing every 2 output frames (12 drawings/s); "on ones": every frame (24/s) for fast action.
export const onTwos = t => Math.floor(t * 12 + 1e-6) / 12;
export const onOnes = t => Math.floor(t * 24 + 1e-6) / 24;

/* ---------- colour ---------- */
function hex2rgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
const toHex = (r, g, b) => '#' + [r, g, b].map(v => Math.round(cl(v, 0, 255)).toString(16).padStart(2, '0')).join('');
export function shade(c, k) { const [r, g, b] = hex2rgb(c); return k < 0 ? toHex(r * (1 + k), g * (1 + k), b * (1 + k)) : toHex(r + (255 - r) * k, g + (255 - g) * k, b + (255 - b) * k); }
export function mix(a, b, k) { const A = hex2rgb(a), B = hex2rgb(b); return toHex(lerp(A[0], B[0], k), lerp(A[1], B[1], k), lerp(A[2], B[2], k)); }
// comic shadows lean cool/purple instead of just darker
export const cel = c => mix(shade(c, -0.28), '#3a2a6e', 0.18);

/* ---------- halftone + paper ---------- */
const patCache = new Map();
export function dots(ctx, color = 'rgba(0,0,0,0.25)', size = 9, r = 2.2) {
  const key = color + size + r; if (patCache.has(key)) return patCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size * 2; const g = c.getContext('2d'); g.fillStyle = color;
  for (const [x, y] of [[size / 2, size / 2], [size * 1.5, size * 1.5]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  const p = ctx.createPattern(c, 'repeat'); patCache.set(key, p); return p;
}
export function lines(ctx, color = 'rgba(0,0,0,0.18)', gap = 8, w = 1.6) {
  const key = 'l' + color + gap + w; if (patCache.has(key)) return patCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = gap * 4; const g = c.getContext('2d'); g.strokeStyle = color; g.lineWidth = w;
  for (let i = -4; i < 8; i++) { g.beginPath(); g.moveTo(i * gap, 0); g.lineTo(i * gap + gap * 4, gap * 4); g.stroke(); }
  const p = ctx.createPattern(c, 'repeat'); patCache.set(key, p); return p;
}
let paper = null;
export function paperTex() {
  if (paper) return paper; const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); const id = g.createImageData(256, 256);
  for (let i = 0; i < id.data.length; i += 4) { const n = 128 + (hash(i * 0.731) - 0.5) * 70 + (hash(Math.floor(i / 4 / 256) * 3.1) - 0.5) * 18; id.data[i] = id.data[i + 1] = id.data[i + 2] = n; id.data[i + 3] = 255; }
  g.putImageData(id, 0, 0); paper = c; return c;
}

/* ---------- ink drawing kit ---------- */
// outlined fill: fill with colour, add a cel-shadow (shape minus itself shifted toward the light), halftone in the shadow, then ink outline.
export function inked(ctx, path, color, { lw = 4.5, shadow = true, sdx = -0.22, sdy = -0.14, w = 100, h = 100, tone = true, stroke = INK, alpha = 1, shadowColor = null } = {}) {
  ctx.save(); if (alpha !== 1) ctx.globalAlpha = alpha;
  ctx.beginPath(); path(ctx); ctx.fillStyle = color; ctx.fill();
  if (shadow) {
    ctx.save(); ctx.beginPath(); path(ctx); ctx.clip();
    ctx.beginPath(); ctx.rect(-1e4, -1e4, 2e4, 2e4); ctx.translate(sdx * w, sdy * h); path(ctx); ctx.translate(-sdx * w, -sdy * h);
    ctx.fillStyle = shadowColor || cel(color); ctx.fill('evenodd');
    if (tone) { ctx.fillStyle = dots(ctx, 'rgba(30,10,60,0.22)', 8, 1.9); ctx.fill('evenodd'); }
    ctx.restore();
  }
  if (lw > 0) { ctx.beginPath(); path(ctx); ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
  ctx.restore();
}
// outlined thick stroke (limbs, poles, cables): ink stroke underneath, colour stroke on top
export function inkLine(ctx, pts, width, color, lw = 4.5) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]);
  ctx.strokeStyle = INK; ctx.lineWidth = width + lw * 2; ctx.stroke(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); ctx.restore();
}
export const rr = (x, y, w, h, r) => c => { r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); };
export const ell = (x, y, rx, ry, rot = 0) => c => c.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot, 0, Math.PI * 2);
export const poly = pts => c => { c.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) c.lineTo(p[0], p[1]); c.closePath(); };
export function box(ctx, x, y, w, h, color, o = {}) { inked(ctx, rr(x, y, w, h, o.r ?? 6), color, { w, h, ...o }); }
