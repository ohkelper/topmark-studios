// Engine v2 core: renderer, scene, materials, geometry helpers. No video-specific code here.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export { THREE };

export const W = 720, H = 1280;
export const D = Math.PI / 180;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const seg = (t, a, b) => (b <= a ? (t >= b ? 1 : 0) : cl((t - a) / (b - a)));
export const lerp = (a, b, x) => a + (b - a) * x;
export const eio = x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
export const eout = x => 1 - Math.pow(1 - x, 3);
export const ein = x => x * x * x;
export const eback = x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }; // overshoot
export const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
export const lerpAng = (a, b, x) => a + angDiff(a, b) * x;
export function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

export function createRenderer(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  r.setSize(W, H, false); r.setPixelRatio(1);
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.98;
  return r;
}

/* ---------- materials ---------- */
const matCache = new Map();
export function mat(color, { rough = 0.85, metal = 0, emissive = null, basic = false, map = null } = {}) {
  const key = [color, rough, metal, emissive, basic, map ? map.uuid : ''].join('|');
  if (matCache.has(key)) return matCache.get(key);
  const m = basic ? new THREE.MeshBasicMaterial({ color, map }) : new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, map, emissive: emissive || '#000000' });
  matCache.set(key, m); return m;
}
export function canvasTex(w, h, draw, repeat) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
// subtle noise texture so flat colors don't look plasticky
export function noiseTex(base, amount = 14, size = 128, repeat = [4, 4]) {
  return canvasTex(size, size, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); const id = g.getImageData(0, 0, w, h);
    for (let i = 0; i < id.data.length; i += 4) { const n = (hash(i * 0.37) - 0.5) * amount; id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n; } g.putImageData(id, 0, 0); }, repeat);
}

/* ---------- geometry ---------- */
const geoCache = new Map();
function rbox(w, h, d, r) { const key = [w, h, d, r].map(v => v.toFixed(3)).join(','); if (!geoCache.has(key)) geoCache.set(key, r > 0 ? new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d)); return geoCache.get(key); }
// box(): rounded box mesh. opts: r (corner radius), solid (collides; default true), name, parent, mats (array for per-face)
export function box(w, h, d, material, x = 0, y = 0, z = 0, parent, opts = {}) {
  const m = new THREE.Mesh(rbox(w, h, d, opts.r ?? 0.06), typeof material === 'string' ? mat(material) : material);
  m.position.set(x, y, z); m.castShadow = opts.shadow ?? true; m.receiveShadow = true;
  if (opts.name) m.userData.label = opts.name; if (opts.solid === false) m.userData.deco = true;
  (parent || opts.parent).add(m); return m;
}
export function cyl(rTop, rBot, h, material, x, y, z, parent, opts = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, opts.seg || 24), typeof material === 'string' ? mat(material) : material);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; if (opts.name) m.userData.label = opts.name; if (opts.solid === false) m.userData.deco = true; parent.add(m); return m;
}
export function sphere(r, material, x, y, z, parent, opts = {}) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, opts.seg || 32, 16), typeof material === 'string' ? mat(material) : material);
  m.position.set(x, y, z); m.castShadow = true; if (opts.name) m.userData.label = opts.name; if (opts.solid === false) m.userData.deco = true; parent.add(m); return m;
}
export function textTex(lines, { w = 1024, h = 512, bg = '#24493a', fg = '#ffffff', size = 80, font = 'Montserrat, Arial, sans-serif', weight = 800 } = {}) {
  return canvasTex(w, h, g => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = `${weight} ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.2)); });
}
export function panel(w, h, tex, x, y, z, parent, rotY = 0) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 })); m.position.set(x, y, z); m.rotation.y = rotY; m.userData.deco = true; parent.add(m); return m; }
