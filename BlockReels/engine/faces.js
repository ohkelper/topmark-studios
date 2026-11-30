// Face decals in a soft toy style: little black oval eyes, thin ink smiles, big round eyes for shock.
// Transparent background: the decal floats just in front of the rounded head.
// faceTex(expression, mouth 0..3, skin, {glasses, blink, lookX, lookY})
import { canvasTex } from './core.js';

export const EXPRESSIONS = ['neutral', 'happy', 'laugh', 'smug', 'curious', 'think', 'shock', 'scared', 'nervous', 'stare', 'angry', 'sad', 'cry', 'dizzy', 'wink', 'cool', 'love', 'sleepy', 'determined', 'disgust'];
const cache = new Map();
const INK = '#141414';

export function faceTex(kind, mouth, skin, { glasses = false, blink = false, lookX = 0, lookY = 0, iris = '#5a3a22', lashes = false } = {}) {
  if (['happy', 'laugh', 'cry', 'dizzy', 'cool', 'sleepy', 'love', 'wink'].includes(kind)) blink = false;
  const key = [kind, mouth, glasses, blink, lookX.toFixed(1), lookY.toFixed(1), iris, lashes].join('|'); if (cache.has(key)) return cache.get(key);
  const t = canvasTex(512, 512, g => {
    g.clearRect(0, 0, 512, 512); g.scale(2, 2); g.lineCap = 'round'; g.lineJoin = 'round';
    const lx = lookX * 4, ly = lookY * 3;
    // glossy toy eyes: white with a soft outline, a coloured iris that follows the look direction, pupil, two highlights
    const dot = (x, y, h = 1) => { const side = x < 128 ? -1 : 1;
      if (blink) { g.strokeStyle = INK; g.lineWidth = 4.5; g.beginPath(); g.moveTo(x - 11, y + 1); g.quadraticCurveTo(x, y + 7, x + 11, y + 1); g.stroke(); if (lashes) line(x + side * 11, y + 1, x + side * 15, y - 2, 3); return; }
      const ry = 14 * h, rx = 11.5;
      g.save(); g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fillStyle = '#ffffff'; g.fill(); g.clip();
      g.fillStyle = iris; g.beginPath(); g.arc(x + lx, y + ly + 1.5, 8.6, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.arc(x + lx, y + ly + 4.5, 5.5, 0, Math.PI); g.fill();
      g.fillStyle = INK; g.beginPath(); g.arc(x + lx, y + ly + 1.5, 4.6, 0, 7); g.fill();
      g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x - rx, y - ry, rx * 2, ry * 0.45); g.restore();       // upper-lid shadow
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x + lx - 3.2, y + ly - 3, 2.9, 0, 7); g.fill(); g.beginPath(); g.arc(x + lx + 3.4, y + ly + 4.2, 1.3, 0, 7); g.fill();
      g.strokeStyle = INK; g.lineWidth = 2.6; g.beginPath(); g.ellipse(x, y, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();  // upper lid line
      g.strokeStyle = 'rgba(20,20,20,.35)'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(x, y, rx, ry, 0, Math.PI * 0.1, Math.PI * 0.9); g.stroke();
      if (lashes) { g.strokeStyle = INK; g.lineWidth = 2.6; for (const [a, l] of [[0.0, 6], [0.28, 5]]) { const ang = side > 0 ? -a - 0.25 : Math.PI + a + 0.25; const ex = x + Math.cos(ang) * rx * 0.98, ey = y + Math.sin(ang) * ry * 0.7 - ry * 0.25; g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + side * l, ey - l * 0.7); g.stroke(); } } };
    const eyes = (h = 1, y = 104) => { dot(100, y, h); dot(156, y, h); };
    const big = (y = 102, r = 22, p = 6) => { for (const x of [96, 160]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = INK; g.lineWidth = 3.5; g.stroke(); g.fillStyle = INK; g.beginPath(); g.arc(x + lx * 1.2, y + ly * 1.2, p, 0, 7); g.fill(); } };
    const line = (x1, y1, x2, y2, w = 4.5) => { g.strokeStyle = INK; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
    const arc = (x1, y1, cx, cy, x2, y2, w = 4.5) => { g.strokeStyle = INK; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(cx, cy, x2, y2); g.stroke(); };
    const happyEye = (x, y) => arc(x - 11, y + 4, x, y - 12, x + 11, y + 4, 5);
    const blush = (a = 0.35) => { g.fillStyle = `rgba(255,120,130,${a})`; g.beginPath(); g.ellipse(76, 138, 13, 7, 0, 0, 7); g.ellipse(180, 138, 13, 7, 0, 0, 7); g.fill(); };
    const brow = (x1, y1, x2, y2) => line(x1, y1, x2, y2, 4);
    // talking mouth: black rounded opening, tongue, sized by mouth 1..3
    const talk = (cx = 128, cy = 152, smile = 0) => { const [w, h] = [[0, 0], [9, 5], [13, 9], [17, 13]][mouth];
      g.fillStyle = INK; g.beginPath(); g.ellipse(cx, cy + smile, w, h, 0, 0, 7); g.fill();
      g.fillStyle = '#e8737a'; g.beginPath(); g.ellipse(cx, cy + h * 0.5 + smile, w * 0.55, h * 0.4, 0, 0, Math.PI); g.fill(); };
    const T = mouth > 0;
    // a closed smile that can open while talking
    const smile = (cy = 150, w = 20, d = 12) => T ? talk(128, cy, 2) : arc(128 - w, cy - 4, 128, cy + d, 128 + w, cy - 4);
    const grin = (cy = 144, w = 26, d = 30) => { g.fillStyle = INK; g.beginPath(); g.moveTo(128 - w, cy); g.quadraticCurveTo(128, cy + d + mouth * 3, 128 + w, cy); g.closePath(); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(128 - w + 5, cy + 2); g.lineTo(128 + w - 5, cy + 2); g.lineTo(128 + w - 9, cy + 8); g.lineTo(128 - w + 9, cy + 8); g.closePath(); g.fill();
      g.fillStyle = '#e8737a'; g.beginPath(); g.ellipse(128, cy + d * 0.55 + mouth * 1.5, w * 0.45, 6, 0, 0, Math.PI); g.fill(); };
    const drop = (x, y) => { g.fillStyle = '#7fd0ff'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 12, y + 18, x, y + 26); g.quadraticCurveTo(x - 12, y + 18, x, y); g.fill(); g.strokeStyle = '#3aa0e0'; g.lineWidth = 1.5; g.stroke(); };
    switch (kind) {
      case 'happy': happyEye(100, 106); happyEye(156, 106); blush(); T ? talk(128, 150, 2) : arc(106, 144, 128, 166, 150, 144); break;
      case 'laugh': happyEye(100, 104); happyEye(156, 104); blush(.45); grin(140, 30, 34); break;
      case 'smug': eyes(0.6, 108); brow(86, 88, 112, 92); brow(144, 86, 170, 80); T ? talk(136, 152) : arc(110, 152, 140, 160, 154, 142); break;
      case 'curious': eyes(1.1); brow(88, 80, 112, 82); brow(144, 80, 168, 74); T ? talk() : (g.fillStyle = INK, g.beginPath(), g.ellipse(130, 152, 5, 5, 0, 0, 7), g.fill()); break;
      case 'think': eyes(0.95, 102); brow(86, 82, 112, 78); brow(144, 72, 170, 80); T ? talk(132, 154) : line(116, 154, 142, 150); break;
      case 'shock': big(100, 22, 6); T ? talk(128, 156) : (g.fillStyle = INK, g.beginPath(), g.ellipse(128, 156, 8, 10, 0, 0, 7), g.fill()); break;
      case 'scared': big(100, 21, 5); drop(200, 70); g.fillStyle = INK; g.beginPath(); g.ellipse(128, 156, 10 + mouth * 2, 12 + mouth * 2, 0, 0, 7); g.fill(); break;
      case 'nervous': eyes(0.9); brow(86, 86, 112, 80); brow(144, 80, 170, 86); drop(196, 72);
        if (T) talk(); else { g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); [[108, 154], [116, 148], [124, 154], [132, 148], [140, 154], [148, 148]].forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); } break;
      case 'stare': line(86, 106, 114, 106, 6); line(142, 106, 170, 106, 6); T ? talk(128, 152) : line(116, 152, 140, 152); break;
      case 'angry': eyes(0.8, 108); line(84, 86, 114, 98, 5.5); line(172, 86, 142, 98, 5.5); T ? talk(128, 156) : arc(112, 158, 128, 146, 144, 158); break;
      case 'sad': eyes(0.85, 108); brow(88, 92, 110, 84); brow(146, 84, 168, 92); T ? talk(128, 158) : arc(112, 160, 128, 146, 144, 160); drop(168, 120); break;
      case 'cry': arc(88, 104, 100, 114, 112, 104, 5); arc(144, 104, 156, 114, 168, 104, 5); g.fillStyle = 'rgba(120,205,255,.85)'; g.fillRect(94, 112, 10, 60); g.fillRect(152, 112, 10, 60);
        g.fillStyle = INK; g.beginPath(); g.ellipse(128, 156, 14, 9 + mouth * 3, 0, 0, 7); g.fill(); break;
      case 'dizzy': g.strokeStyle = INK; g.lineWidth = 3.5; for (const x of [100, 156]) { g.beginPath(); for (let a = 0; a < 12; a += 0.3) { const r = a * 1.1; g.lineTo(x + Math.cos(a) * r, 104 + Math.sin(a) * r); } g.stroke(); } arc(112, 154, 128, 146, 144, 158); break;
      case 'wink': dot(100, 104); happyEye(156, 106); blush(); T ? talk(128, 150, 2) : arc(108, 144, 128, 164, 148, 144); break;
      case 'cool': g.fillStyle = INK; g.beginPath(); g.roundRect(76, 88, 46, 28, 9); g.roundRect(134, 88, 46, 28, 9); g.fill(); g.fillRect(118, 94, 20, 5); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(84, 93, 10, 4); g.fillRect(142, 93, 10, 4);
        T ? talk(132, 150) : arc(112, 148, 136, 158, 150, 142); break;
      case 'love': for (const x of [100, 156]) { g.fillStyle = '#ff3b6b'; const y = 104; g.beginPath(); g.moveTo(x, y + 11); g.bezierCurveTo(x - 18, y - 2, x - 8, y - 17, x, y - 6); g.bezierCurveTo(x + 8, y - 17, x + 18, y - 2, x, y + 11); g.fill(); } blush(.45); smile(); break;
      case 'sleepy': line(88, 108, 112, 108, 4.5); line(144, 108, 168, 108, 4.5); T ? talk(128, 154) : (g.fillStyle = INK, g.beginPath(), g.ellipse(128, 154, 5, 6, 0, 0, 7), g.fill()); break;
      case 'determined': eyes(0.85, 106); line(86, 86, 114, 94, 5); line(170, 86, 142, 94, 5); T ? talk() : line(114, 152, 142, 152); break;
      case 'disgust': eyes(0.7, 106); brow(88, 84, 112, 90); brow(144, 90, 168, 84); T ? talk(136, 154) : (g.strokeStyle = INK, g.lineWidth = 4, g.beginPath(), g.moveTo(110, 156), g.quadraticCurveTo(124, 146, 134, 154), g.quadraticCurveTo(144, 160, 150, 150), g.stroke()); break;
      default: eyes(); brow(88, 84, 112, 82); brow(144, 82, 168, 84); blush(0.16); smile(); }
    if (glasses) { g.strokeStyle = INK; g.lineWidth = 3.5; g.beginPath(); g.roundRect(80, 86, 40, 36, 10); g.roundRect(136, 86, 40, 36, 10); g.stroke(); line(120, 100, 136, 100, 3.5); }
  });
  cache.set(key, t); return t;
}
