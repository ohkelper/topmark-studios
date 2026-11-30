// Sets. Each returns { group, spots, doors, bounds, setTime(time) }. The walkable floor map (nav grid) is
// computed automatically from the solid furniture, so characters can never be routed through objects.
// Spot types: stand (pos+facing), sit (seat: pos at seat center, seatTop, facing), lie (bed), surface (prop place).
import { THREE, D, V, box, cyl, sphere, mat, noiseTex, canvasTex, textTex, panel } from './core.js';

// smooth two-tone toy room: pastel upper wall, coloured lower band, a thick trim line, glossy floor
function room(g, { floor = '#d9a066', wall = '#f4dfbd', side = null, low = '#e9b07a', trim = '#f2c232', carpet = null, tiles = false, roof = '#c8553d', outside = '#f1e4cc', dome = null }) {
  side = side || shade(wall, -10);
  let fm;
  if (carpet) fm = new THREE.MeshStandardMaterial({ map: canvasTex(512, 512, c => { c.fillStyle = carpet; c.fillRect(0, 0, 512, 512); c.fillStyle = '#f2c232'; for (let i = 0; i < 4; i++) c.fillRect(0, i * 128 + 2, 512, 10); }, [1, 6]), roughness: 0.9 });
  else if (tiles) fm = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, c => { c.fillStyle = '#f1ece0'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#e2dccd'; c.fillRect(0, 0, 128, 128); c.fillRect(128, 128, 128, 128); }, [12, 12]), roughness: 0.45 });
  else fm = new THREE.MeshStandardMaterial({ map: canvasTex(512, 512, c => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? floor : shade(floor, -12); c.fillRect(0, i * 64, 512, 64); c.fillStyle = 'rgba(0,0,0,.10)'; c.fillRect(0, i * 64, 512, 2); } }, [6, 6]), roughness: 0.5 });
  // a dollhouse room: floor, three walls (open towards the camera) standing on a big lawn, so far shots show the whole place
  const RX0 = -12.2, RX1 = 16.2, RZ0 = -8.4, RZ1 = 15.5, W = RX1 - RX0, Dp = RZ1 - RZ0, CX = (RX0 + RX1) / 2, CZ = (RZ0 + RZ1) / 2, WH = 11;
  const f = new THREE.Mesh(new THREE.BoxGeometry(W, 0.4, Dp), fm); f.position.set(CX, -0.2, CZ); f.receiveShadow = true; f.userData.deco = true; g.add(f);
  box(W + 0.6, 0.5, 0.6, mat(shade(floor, -25), { rough: 0.7 }), CX, -0.15, RZ1 + 0.2, g, { r: 0.08, solid: false }); // floor edge
  lawn(g);
  const paper = c => canvasTex(256, 256, x => { x.fillStyle = c; x.fillRect(0, 0, 256, 256); x.fillStyle = shade(c, -6); for (let i = 0; i < 256; i += 64) x.fillRect(i, 0, 22, 256); x.fillStyle = shade(c, 8); for (let i = 32; i < 256; i += 64) x.fillRect(i, 0, 4, 256); }, [6, 2]);
  const wm = mat('#ffffff', { rough: 0.8, map: paper(wall) }), sm = mat('#ffffff', { rough: 0.8, map: paper(side) }), cap = mat(shade(wall, -18), { rough: 0.7 });
  box(W + 0.8, WH, 0.6, wm, CX, WH / 2, -8.5, g, { r: 0, name: 'back wall' });
  box(0.6, WH, Dp, sm, -12.3, WH / 2, CZ, g, { r: 0, name: 'left wall' }); box(0.6, WH, Dp, sm, 16.3, WH / 2, CZ, g, { r: 0, name: 'right wall' });
  box(W + 1.0, 0.4, 0.9, cap, CX, WH + 0.2, -8.5, g, { r: 0.08, solid: false }); box(0.9, 0.4, Dp, cap, -12.3, WH + 0.2, CZ, g, { r: 0.08, solid: false }); box(0.9, 0.4, Dp, cap, 16.3, WH + 0.2, CZ, g, { r: 0.08, solid: false });
  // lower band + trim (decor, flush with the walls)
  const lm = mat(low, { rough: 0.7 }), lm2 = mat(shade(low, -8), { rough: 0.7 }), tm = mat(trim, { rough: 0.5 });
  box(W, 3.2, 0.12, lm, CX, 1.6, -8.14, g, { r: 0, solid: false }); box(0.12, 3.2, Dp, lm2, -11.96, 1.6, CZ, g, { r: 0, solid: false }); box(0.12, 3.2, Dp, lm2, 15.96, 1.6, CZ, g, { r: 0, solid: false });
  box(W, 0.34, 0.24, tm, CX, 3.3, -8.08, g, { r: 0.05, solid: false }); box(0.24, 0.34, Dp, tm, -11.9, 3.3, CZ, g, { r: 0.05, solid: false }); box(0.24, 0.34, Dp, tm, 15.9, 3.3, CZ, g, { r: 0.05, solid: false });
  // closed room: front wall (with windows) + ceiling with lamps. They let sunlight through (no shadow casting) so the inside stays bright.
  box(W + 0.8, WH, 0.6, wm, CX, WH / 2, RZ1 + 0.3, g, { r: 0, name: 'front wall' });
  box(W, 3.2, 0.12, lm, CX, 1.6, RZ1 - 0.04, g, { r: 0, solid: false }); box(W, 0.34, 0.24, tm, CX, 3.3, RZ1 - 0.1, g, { r: 0.05, solid: false });
  const ceil = box(W + 0.8, 0.5, Dp + 0.6, mat(shade(wall, 6), { rough: 0.9 }), CX, WH + 0.25, CZ, g, { r: 0, name: 'ceiling', solid: false });
  for (const [lx, lz] of [[CX - 7, -1], [CX + 7, -1], [CX - 7, 8], [CX + 7, 8]]) { box(2.6, 0.18, 2.6, mat('#fffaf0', { emissive: '#fff4d6', ei: 1.2 }), lx, WH - 0.1, lz, g, { r: 0.06, solid: false }); }
  // outside: facade trim, door, windows, roof
  const om = mat(outside, { rough: 0.85 });
  box(W + 1.2, 1.2, 0.8, mat(shade(outside, -20), { rough: 0.8 }), CX, 0.6, RZ1 + 0.4, g, { r: 0.05, solid: false });
  box(3.4, 6.6, 0.3, mat('#ffffff'), CX + 6, 3.3, RZ1 + 0.72, g, { r: 0.05, solid: false }); box(2.8, 6.2, 0.2, mat('#8a5a32'), CX + 6, 3.1, RZ1 + 0.84, g, { r: 0.04, solid: false });
  for (const wx of [CX - 8, CX - 2]) { box(4.2, 3.6, 0.3, mat('#ffffff'), wx, 5.4, RZ1 + 0.72, g, { r: 0.08, solid: false }); box(3.6, 3.0, 0.2, mat('#9fd3f5', { rough: 0.15 }), wx, 5.4, RZ1 + 0.82, g, { r: 0.02, solid: false }); }
  for (const m of [ceil]) m.castShadow = false;
  if (dome) { box(W + 1.6, 1.2, Dp + 1.6, mat(shade(outside, -10), { rough: 0.8 }), CX, WH + 1.0, CZ, g, { r: 0.1, solid: false });
    const d = new THREE.Mesh(new THREE.SphereGeometry(8, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), mat(dome, { rough: 0.35 })); d.position.set(CX, WH + 1.6, CZ - 1); d.userData.deco = true; d.castShadow = true; g.add(d);
    sphere(0.6, '#f2c232', CX, WH + 10.2, CZ - 1, g, { solid: false });
    for (const mx of [RX0 - 0.5, RX1 + 0.5]) { cyl(1.1, 1.2, WH + 12, outside, mx, (WH + 12) / 2, RZ1 - 1, g, { solid: false }); cyl(1.6, 1.6, 0.7, dome, mx, WH + 7, RZ1 - 1, g, { solid: false });
      const c = new THREE.Mesh(new THREE.ConeGeometry(1.3, 3.2, 24), mat(dome, { rough: 0.4 })); c.position.set(mx, WH + 13.6, RZ1 - 1); c.userData.deco = true; g.add(c); }
  } else { // gable roof
    const sh = new THREE.Shape(); sh.moveTo(-W / 2 - 1.4, 0); sh.lineTo(0, 6.2); sh.lineTo(W / 2 + 1.4, 0); sh.lineTo(-W / 2 - 1.4, 0);
    const r = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: Dp + 2.4, bevelEnabled: false }), mat(roof, { rough: 0.7 })); r.position.set(CX, WH + 0.5, RZ0 - 1.2); r.userData.deco = true; r.castShadow = false; g.add(r);
    box(1.6, 4, 1.6, mat('#b5532f'), CX + 7, WH + 4, CZ, g, { r: 0.1, solid: false }); }
  g.userData.room = { RX0, RX1, RZ0, RZ1, WH, CX, CZ };
  decorate(g, { RX0, RX1, RZ0, RZ1, WH, CX, CZ, floor, wall, trim, mosque: !!dome });
  g.traverse(m => { if (m.isMesh && /wall/.test(m.userData.label || '')) m.castShadow = false; });
}
// interior detail: baseboards, framed pictures, a wall clock, high shelves with books and pots, corner plants, a ceiling fan
function decorate(g, R) {
  const D2 = (m) => { m.traverse(x => { if (x.isMesh) x.userData.deco = true; }); return m; };
  const bm = mat(shade(R.floor, -30), { rough: 0.6 });
  box(R.RX1 - R.RX0, 0.5, 0.16, bm, R.CX, 0.25, R.RZ0 + 0.2, g, { r: 0.03, solid: false }); box(0.16, 0.5, R.RZ1 - R.RZ0, bm, R.RX0 + 0.2, 0.25, R.CZ, g, { r: 0.03, solid: false }); box(0.16, 0.5, R.RZ1 - R.RZ0, bm, R.RX1 - 0.2, 0.25, R.CZ, g, { r: 0.03, solid: false });
  const art = (seed) => canvasTex(128, 128, c => { const cols = ['#f6c85f', '#6f4e7c', '#0b84a5', '#9dd866', '#ca472f', '#ffa056', '#8dddd0'];
    c.fillStyle = cols[seed % 7]; c.fillRect(0, 0, 128, 128); if (R.mosque) { c.strokeStyle = '#f2c232'; c.lineWidth = 6; for (let r = 14; r < 64; r += 14) { c.beginPath(); for (let k = 0; k <= 8; k++) { const a = k / 8 * Math.PI * 2 + (r / 14) * 0.4; c.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } c.stroke(); } return; }
    c.fillStyle = cols[(seed + 3) % 7]; c.beginPath(); c.arc(40 + seed * 7 % 40, 50, 26, 0, 7); c.fill(); c.fillStyle = cols[(seed + 5) % 7]; c.fillRect(0, 86, 128, 42); c.fillStyle = '#ffffff55'; c.fillRect(70, 20, 40, 8); });
  const frame = (x, y, z, w, h, ry, seed) => { const fg = new THREE.Group(); fg.position.set(x, y, z); fg.rotation.y = ry; g.add(fg); box(w + 0.3, h + 0.3, 0.14, '#5a3b22', 0, 0, 0, fg, { r: 0.04, solid: false });
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat('#ffffff', { rough: 0.6, map: art(seed) })); pic.position.z = 0.08; fg.add(pic); D2(fg); };
  frame(R.RX0 + 0.3, 6.4, R.CZ - 3, 2.6, 1.9, Math.PI / 2, 1); frame(R.RX0 + 0.3, 6.6, R.CZ + 3.5, 1.8, 2.4, Math.PI / 2, 4); frame(R.RX1 - 0.3, 6.5, R.CZ, 2.8, 2.0, -Math.PI / 2, 2);
  // wall clock (back wall, high)
  const ck = new THREE.Group(); ck.position.set(R.CX + 2.2, R.WH - 1.6, R.RZ0 + 0.32); ck.userData.clock = true; g.add(ck); // moved clear of other wall decor once the set is built const face = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.12, 32), mat('#ffffff')); face.rotation.x = Math.PI / 2; ck.add(face);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.09, 8, 32), mat('#2f2f38')); ck.add(rim); box(0.06, 0.5, 0.04, '#222', 0, 0.2, 0.08, ck, { r: 0, solid: false }); box(0.35, 0.06, 0.04, '#222', 0.15, 0, 0.08, ck, { r: 0, solid: false }); D2(ck);
  // high shelf on the right wall with books and pots
  const sh = new THREE.Group(); sh.position.set(R.RX1 - 0.45, 8.2, R.CZ + 6); g.add(sh); box(0.6, 0.14, 4.4, '#8a5a32', 0, 0, 0, sh, { r: 0.03, solid: false });
  ['#c0392b', '#2f6fbf', '#f2c232', '#2f8f5b', '#7d4aa8', '#e67e22'].forEach((c, i) => box(0.42, 0.7 + (i % 3) * 0.12, 0.22, c, -0.02, 0.45, -1.8 + i * 0.3, sh, { r: 0.03, solid: false }));
  cyl(0.22, 0.18, 0.4, '#c8553d', 0, 0.27, 1.0, sh, { solid: false }); sphere(0.3, '#3fae55', 0, 0.62, 1.0, sh, { solid: false }); cyl(0.2, 0.2, 0.5, '#9fd3f5', 0, 0.32, 1.7, sh, { solid: false }); D2(sh);
  // potted plants in the two front corners (solid: people walk around them)
  for (const [px, pz] of [[R.RX0 + 1.3, R.RZ1 - 1.4], [R.RX1 - 1.3, R.RZ1 - 1.4]]) { cyl(0.6, 0.45, 1.2, '#c8553d', px, 0.6, pz, g, { name: 'plant pot' });
    for (const [lx, ly, lz, r] of [[0, 2.0, 0, 0.75], [0.35, 2.6, 0.1, 0.55], [-0.3, 2.5, -0.15, 0.55], [0.05, 3.1, 0, 0.45]]) sphere(r, ly > 2.5 ? '#4cc463' : '#3fae55', px + lx, ly, pz + lz, g, { solid: false }); }
  // ceiling fan / pendant lamp
  const fan = new THREE.Group(); fan.position.set(R.CX, R.WH - 0.2, R.CZ); g.add(fan); cyl(0.08, 0.08, 1.2, '#3b3b44', 0, -0.6, 0, fan, { solid: false }); cyl(0.45, 0.35, 0.4, '#f4f1ea', 0, -1.3, 0, fan, { solid: false });
  if (!R.mosque) for (let k = 0; k < 4; k++) { const bl = box(2.4, 0.06, 0.5, '#8a5a32', 0, -1.2, 0, fan, { r: 0.03, solid: false }); bl.geometry = bl.geometry.clone().translate(1.4, 0, 0); bl.rotation.y = k * Math.PI / 2; } // clone: box() shares cached geometry (translating it moved every blade, one ended up outside the house)
  D2(fan);
}

// big lawn + distant scenery around a set, so wide and far shots never show the void
export function lawn(g, { color = '#8fcf6a', trees = true } = {}) {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshStandardMaterial({ color, roughness: 0.95 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.42; ground.receiveShadow = true; ground.userData.deco = true; g.add(ground);
  if (!trees) return;
  const spots = []; for (let i = 0; i < 46; i++) { const a = i * 2.399, r = 34 + (i * 37 % 60); const x = 2 + Math.cos(a) * r * 1.2, z = -6 + Math.sin(a) * r; if (z > 6 && Math.abs(x) < 40) continue; spots.push([x, z, 0.8 + (i * 13 % 7) / 6]); }
  for (const [x, z, k] of spots) { const tr = new THREE.Group(); tr.position.set(x, 0, z); tr.scale.setScalar(k * 1.6); g.add(tr); cyl(0.35, 0.45, 2.4, '#7a4e2a', 0, 1.2, 0, tr, { solid: false });
    sphere(1.7, (x + z) % 2 > 0 ? '#3fae55' : '#4cc463', 0, 3.6, 0, tr, { solid: false }); sphere(1.2, '#5ad06e', 0.7, 4.3, 0.3, tr, { solid: false }); tr.traverse(m => { if (m.isMesh) m.userData.deco = true; }); }
  // a little neighbourhood in the distance: houses with roofs, lamp posts, a fence line
  const HS = [[-48, -40, '#f3e1c2', '#c8553d'], [-28, -52, '#e9d7f2', '#3f7fbf'], [30, -50, '#fff1c9', '#2f8f5b'], [52, -36, '#d6ecf3', '#c8553d'], [-60, -8, '#fde2c8', '#7d4aa8'], [64, 0, '#e8f3d6', '#d35400'], [-44, 30, '#f2dede', '#2f6fbf'], [48, 34, '#fff6dc', '#16a085']];
  for (const [x, z, col, rf] of HS) { const h = new THREE.Group(); h.position.set(x, 0, z); h.rotation.y = Math.atan2(-x, -z) + Math.PI; g.add(h);
    box(9, 6.5, 8, col, 0, 3.25, 0, h, { r: 0.2, solid: false }); const sh = new THREE.Shape(); sh.moveTo(-5.4, 0); sh.lineTo(0, 3.8); sh.lineTo(5.4, 0); sh.lineTo(-5.4, 0);
    const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 9, bevelEnabled: false }), mat(rf, { rough: 0.7 })); roof.position.set(0, 6.5, -4.5); h.add(roof);
    box(1.8, 3.4, 0.2, '#8a5a32', 0, 1.7, 4.05, h, { r: 0.05, solid: false }); for (const wx of [-2.8, 2.8]) box(1.8, 1.6, 0.2, '#9fd3f5', wx, 4.2, 4.05, h, { r: 0.05, solid: false });
    h.traverse(m => { if (m.isMesh) m.userData.deco = true; }); }
  const cl = new THREE.Group(); g.add(cl); for (let i = 0; i < 14; i++) { const cx = -160 + i * 25 + (i * 37 % 13), cz = -140 - (i * 53 % 60), cy = 45 + (i * 17 % 25);
    for (let k = 0; k < 4; k++) sphere(5 + (k * 7 + i) % 4, '#ffffff', cx + k * 5.5 - 8, cy + (k % 2) * 2.5, cz, cl, { solid: false }); } cl.traverse(m => { if (m.isMesh) { m.userData.deco = true; m.castShadow = false; m.material = mat('#ffffff', { basic: true }); } });
  for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, r = 28 + (i * 7 % 5); const x = 2 + Math.cos(a) * r * 1.15, z = 4 + Math.sin(a) * r; if (z > 10 && Math.abs(x - 2) < 26) continue;
    const b2 = sphere(1.1 + (i % 3) * 0.3, i % 2 ? '#3a9e4c' : '#47b35a', x, 0.7, z, g, { solid: false }); b2.scale.y = 0.75; b2.userData.deco = true;
    if (i % 3 === 0) for (let f = 0; f < 5; f++) { const fl = sphere(0.22, ['#ff6b8a', '#ffd23f', '#ffffff', '#b38cff'][(i + f) % 4], x + Math.cos(f) * 1.3, 0.35, z + Math.sin(f) * 1.3, g, { solid: false }); fl.userData.deco = true; } }
  for (let x = -60; x <= 64; x += 4) { box(0.25, 1.6, 0.25, '#f4f1ea', x, 0.8, -30, g, { r: 0.04, solid: false }); } box(124, 0.18, 0.12, '#f4f1ea', 2, 1.3, -30, g, { r: 0.03, solid: false }); box(124, 0.18, 0.12, '#f4f1ea', 2, 0.6, -30, g, { r: 0.03, solid: false });
  box(160, 0.06, 8, '#55565f', 2, -0.38, 30, g, { r: 0, solid: false }); for (let x = -76; x < 80; x += 8) box(3, 0.08, 0.35, '#f4f1ea', x, -0.33, 30, g, { r: 0, solid: false });
  const car = (x, col) => { const c = new THREE.Group(); c.position.set(x, 0, 27.5); g.add(c); box(5.2, 1.4, 2.4, col, 0, 1.1, 0, c, { r: 0.4, solid: false }); box(3.0, 1.1, 2.2, col, -0.3, 2.2, 0, c, { r: 0.4, solid: false }); box(2.8, 0.9, 2.26, '#9fd3f5', -0.3, 2.25, 0, c, { r: 0.3, solid: false });
    for (const [wx, wz] of [[-1.7, 1.2], [1.7, 1.2], [-1.7, -1.2], [1.7, -1.2]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 16), mat('#222')); w.rotation.x = Math.PI / 2; w.position.set(wx, 0.55, wz); c.add(w); } c.traverse(m => { if (m.isMesh) m.userData.deco = true; }); };
  car(-34, '#e74c3c'); car(38, '#3d7fd1'); car(52, '#f1c40f');
  for (let i = -5; i <= 5; i++) { const x = i * 9; if (Math.abs(x) < 30) continue; cyl(0.18, 0.22, 6, '#3b3b44', x, 3, 22, g, { solid: false }); sphere(0.6, '#fff3c4', x, 6.2, 22, g, { solid: false }); }
  for (const [x, z, r, c] of [[-90, -120, 60, '#7cc35a'], [40, -150, 80, '#86c862'], [150, -100, 55, '#76bd57'], [-170, -40, 70, '#80c45e']]) { const h = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16), mat(c, { rough: 1 })); h.scale.y = 0.35; h.position.set(x, -2, z); h.userData.deco = true; g.add(h); }
}
function shade(hex, amt) { const n = parseInt(hex.slice(1), 16); const r = Math.max(0, Math.min(255, (n >> 16) + amt)), g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt)), b = Math.max(0, Math.min(255, (n & 255) + amt)); return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0'); }
// what you see through a window: sky, hills, trees, rooftops (painted once, shared)
let _view = null;
function outsideView() { if (_view) return _view; _view = canvasTex(512, 512, c => { const g = c.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#6fc0f5'); g.addColorStop(0.6, '#cdeeff'); c.fillStyle = g; c.fillRect(0, 0, 512, 512);
  c.fillStyle = '#ffffff'; for (const [x, y, r] of [[90, 90, 34], [130, 80, 44], [170, 95, 30], [380, 140, 30], [410, 128, 40]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  c.fillStyle = '#9bd17a'; c.beginPath(); c.ellipse(140, 470, 260, 120, 0, 0, 7); c.ellipse(420, 480, 220, 110, 0, 0, 7); c.fill();
  for (const [x, w, h, col, rf] of [[40, 90, 110, '#f3e1c2', '#c8553d'], [300, 120, 140, '#e9d7f2', '#3f7fbf'], [420, 80, 90, '#fff1c9', '#2f8f5b']]) { c.fillStyle = col; c.fillRect(x, 512 - h - 40, w, h); c.fillStyle = rf; c.beginPath(); c.moveTo(x - 8, 512 - h - 40); c.lineTo(x + w / 2, 512 - h - 85); c.lineTo(x + w + 8, 512 - h - 40); c.fill(); c.fillStyle = '#9fd3f5'; c.fillRect(x + 15, 512 - h - 15, 22, 22); c.fillRect(x + w - 37, 512 - h - 15, 22, 22); }
  for (const [x, y, r] of [[200, 400, 46], [250, 380, 40], [470, 390, 36], [20, 410, 40]]) { c.fillStyle = '#6b4424'; c.fillRect(x - 6, y, 12, 70); c.fillStyle = '#3fae55'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  c.fillStyle = '#7cc35a'; c.fillRect(0, 472, 512, 40); }); return _view; }
function windowOn(g, x, y, w = 4.4, h = 3.6, fc = '#f2c232') { box(w + 0.7, h + 0.7, 0.3, fc, x, y, -7.92, g, { r: 0.1, name: 'window', solid: false }); const sky = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: outsideView() })); sky.position.set(x, y, -7.74); g.add(sky);
  box(0.24, h, 0.2, fc, x, y, -7.68, g, { r: 0.06, solid: false }); box(w, 0.24, 0.2, fc, x, y, -7.68, g, { r: 0.06, solid: false });
  const cm = mat('#ffffff', { rough: 0.9, map: canvasTex(64, 64, c => { c.fillStyle = '#f7efe2'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#eadcc6'; for (let i = 0; i < 64; i += 16) c.fillRect(i, 0, 7, 64); }, [2, 1]) });
  for (const sgn of [-1, 1]) box(1.1, h + 1.4, 0.18, cm, x + sgn * (w / 2 + 0.75), y - 0.2, -7.6, g, { r: 0.08, solid: false });
  box(w + 3.4, 0.14, 0.14, '#5a3b22', x, y + h / 2 + 0.6, -7.55, g, { r: 0.05, solid: false }); return sky; }
function frame(g, x, y, color) { box(2.4, 1.8, 0.12, '#6b4b2a', x, y, -7.95, g, { r: 0.03, solid: false }); box(2.0, 1.4, 0.06, color, x, y, -7.88, g, { r: 0.01, solid: false }); }
function plant(g, x, z) { box(1.0, 1.2, 1.0, '#c0703f', x, 0.6, z, g, { r: 0.1, name: 'plant pot' }); sphere(0.9, '#3fae55', x, 2.0, z, g, { name: 'plant' }); sphere(0.6, '#4cc463', x + 0.3, 2.7, z - 0.1, g, { name: 'plant' }); }
function door(g, x, name = 'door') { box(3.3, 6.8, 0.3, '#ffffff', x, 3.4, -8.0, g, { r: 0.03, name: 'door frame', solid: false }); box(2.8, 6.3, 0.1, '#2a1e14', x, 3.15, -8.04, g, { r: 0, solid: false });
  const pv = new THREE.Group(); pv.position.set(x - 1.4, 0, -7.78); g.add(pv); const dm = box(2.8, 6.3, 0.22, '#8a5a32', 1.4, 3.15, 0, pv, { r: 0.04, name }); box(0.22, 0.22, 0.4, '#e8c547', 2.45, 3.1, 0.15, pv, { r: 0.05, solid: false });
  box(2.3, 2.4, 0.06, shade('#8a5a32', -14), 1.4, 4.5, 0.12, pv, { r: 0.02, solid: false }); box(2.3, 2.4, 0.06, shade('#8a5a32', -14), 1.4, 1.6, 0.12, pv, { r: 0.02, solid: false }); return pv; }
function chair(g, x, z, rotY, color = '#7a4e2a', seatTop = 1.5) { const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = rotY; g.add(c);
  box(2.0, 0.22, 1.8, color, 0, seatTop - 0.11, 0, c, { r: 0.05, name: 'chair' }); box(2.0, 2.4, 0.22, color, 0, seatTop + 1.1, -0.85, c, { r: 0.05, name: 'chair back' });
  [[-0.85, 0.75], [0.85, 0.75], [-0.85, -0.75], [0.85, -0.75]].forEach(([a, b]) => box(0.18, seatTop - 0.22, 0.18, shade(color, -25), a, (seatTop - 0.22) / 2, b, c, { r: 0.03, name: 'chair leg' })); return c; }
// sit spot for a chair at (x,z) rotated rotY: character sits with hips over the seat center, facing the chair's front
// The hip goes (halfDepth - 0.5) in front of the seat center so the knees clear the front edge by 0.5 (shins hang free).
function seatSpot(x, z, rotY, seatTop, halfDepth = 0.9) { const f = halfDepth - 0.5; return { type: 'sit', pos: V(x + Math.sin(rotY) * f, 0, z + Math.cos(rotY) * f), facing: rotY, seatTop }; }

export const SETS = {};
SETS.livingRoom = (scene) => {
  const g = new THREE.Group(); scene.add(g); room(g, { wall: '#f6e2c0', low: '#e58f6a' });
  const sky = windowOn(g, -6, 7); frame(g, 1.5, 8, '#3fa66a'); frame(g, 4.6, 8.3, '#e0a43c');
  box(10, 0.06, 6, '#c84a4f', -1.5, 0.03, -2.0, g, { r: 0.02, solid: false, name: 'rug' });
  // couch (two seats), seat top 1.55
  box(6.4, 1.1, 2.4, '#4a6fd1', -2, 0.75, -4.6, g, { r: 0.2, name: 'couch' }); box(6.4, 2.4, 0.8, '#3d5fbd', -2, 2.0, -5.6, g, { r: 0.25, name: 'couch back' });
  box(0.8, 2.0, 2.4, '#3d5fbd', -5.6, 1.3, -4.6, g, { r: 0.25, name: 'couch arm' }); box(0.8, 2.0, 2.4, '#3d5fbd', 1.6, 1.3, -4.6, g, { r: 0.25, name: 'couch arm' });
  box(2.6, 0.3, 2.0, '#5b80e0', -3.45, 1.45, -4.45, g, { r: 0.12, name: 'cushion' }); box(2.6, 0.3, 2.0, '#5b80e0', -0.55, 1.45, -4.45, g, { r: 0.12, name: 'cushion' });
  // coffee table
  box(3.6, 0.25, 1.8, '#8a5a32', -2, 1.4, -0.6, g, { r: 0.06, name: 'coffee table' }); [[-1.6, -0.75], [1.6, -0.75], [-1.6, 0.75], [1.6, 0.75]].forEach(([a, b]) => box(0.2, 1.3, 0.2, '#6b4424', -2 + a * 0.95, 0.65, -0.6 + b * 0.8, g, { r: 0.03, name: 'coffee table leg' }));
  // tv stand + tv on the left wall
  box(1.6, 1.4, 5, '#5a3a20', -10.9, 0.7, -2, g, { r: 0.05, name: 'tv stand' }); box(0.25, 2.6, 4.4, '#111111', -10.9, 2.9, -2, g, { r: 0.05, name: 'tv' }); box(0.05, 2.3, 4.1, '#1e3a5f', -10.75, 2.9, -2, g, { r: 0, solid: false });
  const d = door(g, 7.5, 'front door'); plant(g, 10.8, -6.6); plant(g, -10.5, -6.6);
  return { group: g, sky, doors: { door: d }, bounds: { x0: -11.4, x1: 14, z0: -7.6, z1: 12 },
    spots: { couch_left: { type: 'sit', pos: V(-3.35, 0, -3.85), facing: 0, seatTop: 1.6 }, couch_right: { type: 'sit', pos: V(-0.65, 0, -3.85), facing: 0, seatTop: 1.6 },
      door: { type: 'stand', pos: V(7.5, 0, -6.2), facing: 0 }, center: { type: 'stand', pos: V(3, 0, 1.5), facing: 0 }, tv: { type: 'stand', pos: V(-7.5, 0, -2), facing: -90 * D },
      window: { type: 'stand', pos: V(-6, 0, -6.0), facing: 180 * D }, front_left: { type: 'stand', pos: V(-4.5, 0, 3.5), facing: 0 }, front_right: { type: 'stand', pos: V(5, 0, 3.5), facing: 0 },
      coffee_table: { type: 'surface', pos: V(-2, 1.53, -0.6) } } };
};
SETS.kitchen = (scene) => {
  const g = new THREE.Group(); scene.add(g); room(g, { wall: '#fdf0c4', low: '#7cc6a4', tiles: true });
  box(13, 3.0, 2.3, '#ffffff', -2, 1.5, -6.85, g, { r: 0.05, name: 'counter' }); box(13.2, 0.25, 2.5, '#3d3d3d', -2, 3.12, -6.85, g, { r: 0.04, name: 'countertop' });
  for (let i = 0; i < 5; i++) box(2.3, 2.5, 0.06, '#f4f4f4', -6.8 + i * 2.5, 1.5, -5.68, g, { r: 0.02, solid: false });
  box(13, 2.2, 1.0, '#ffffff', -2, 8.2, -7.5, g, { r: 0.05, name: 'cabinet' }); box(1.8, 0.1, 1.4, '#222', -5.5, 3.28, -6.8, g, { r: 0.02, name: 'stove', solid: false }); box(2.0, 0.08, 1.2, '#9fb3bf', 0.5, 3.27, -6.8, g, { r: 0.02, name: 'sink', solid: false });
  // fridge with an opening door (hinge on the right)
  box(3.0, 7.2, 2.3, '#dfe6ea', 7.5, 3.6, -6.85, g, { r: 0.12, name: 'fridge' });
  const inside = new THREE.Group(); g.add(inside); box(2.6, 6.6, 0.1, new THREE.MeshBasicMaterial({ color: '#fff4c8' }), 7.5, 3.6, -5.74, inside, { r: 0, solid: false });
  for (let i = 0; i < 3; i++) box(2.6, 0.08, 0.5, mat('#ffffff', { basic: true }), 7.5, 1.7 + i * 1.8, -5.5, inside, { r: 0, solid: false });
  box(0.8, 0.8, 0.5, '#f44336', 7.0, 2.15, -5.5, inside, { r: 0.05, solid: false }); box(0.6, 1.0, 0.5, '#90caf9', 8.2, 4.0, -5.5, inside, { r: 0.05, solid: false }); box(1.2, 0.18, 0.5, '#f2c14e', 7.4, 5.6, -5.5, inside, { r: 0.03, solid: false }); inside.visible = false;
  const fd = new THREE.Group(); fd.position.set(9.0, 0, -5.62); g.add(fd); box(2.95, 7.1, 0.24, '#e8eef1', -1.47, 3.6, 0, fd, { r: 0.08, name: 'fridge door' }); box(0.16, 1.8, 0.24, '#9e9e9e', -2.7, 4.5, 0.2, fd, { r: 0.05, solid: false });
  const fl = new THREE.PointLight('#ffe9a8', 0, 14, 1.2); fl.position.set(7.5, 4, -4.4); g.add(fl);
  // table + 2 chairs (seat top 1.5), table top 2.8
  box(5.2, 0.28, 3.0, '#a8743f', -1, 2.7, 0.5, g, { r: 0.06, name: 'table' }); [[-2.3, -1.2], [2.3, -1.2], [-2.3, 1.2], [2.3, 1.2]].forEach(([a, b]) => box(0.24, 2.55, 0.24, '#7a4e2a', -1 + a, 1.28, 0.5 + b, g, { r: 0.04, name: 'table leg' }));
  chair(g, -1, -2.25, 0); chair(g, -1, 3.25, Math.PI);
  windowOn(g, -2, 7.2, 4, 2.4); const d = door(g, -9.3, 'kitchen door');
  return { group: g, doors: { door: d, fridge: fd }, fridgeInside: inside, fridgeLight: fl, bounds: { x0: -11.4, x1: 14, z0: -7.6, z1: 12 },
    spots: { fridge: { type: 'stand', pos: V(6.6, 0, -3.0), facing: 180 * D }, fridge_side: { type: 'stand', pos: V(11.2, 0, -3.2), facing: -90 * D }, counter: { type: 'stand', pos: V(-3, 0, -4.2), facing: 180 * D },
      sink: { type: 'stand', pos: V(0.5, 0, -4.2), facing: 180 * D }, stove: { type: 'stand', pos: V(-5.5, 0, -4.2), facing: 180 * D }, door: { type: 'stand', pos: V(-9.3, 0, -5.8), facing: 0 },
      table_back: seatSpot(-1, -2.25, 0, 1.5), table_front: seatSpot(-1, 3.25, Math.PI, 1.5), center: { type: 'stand', pos: V(4, 0, 2.5), facing: 0 },
      front_left: { type: 'stand', pos: V(-6, 0, 4), facing: 0 }, front_right: { type: 'stand', pos: V(6.5, 0, 4.5), facing: 0 }, table: { type: 'surface', pos: V(-1, 2.85, 0.5) } } };
};
SETS.bedroom = (scene) => {
  const g = new THREE.Group(); scene.add(g); room(g, { wall: '#cfe3f7', low: '#7aa7e0', trim: '#ffffff', floor: '#c9925e' });
  const sky = windowOn(g, -8.5, 8.2, 3.6, 2.6);
  // bed: frame top 1.1, mattress top 1.75, blanket on top (lie height 1.95)
  box(5.4, 1.1, 7.6, '#6a4a8c', 4, 0.55, -4.0, g, { r: 0.12, name: 'bed frame' }); box(5.0, 0.65, 7.2, '#f4f4f4', 4, 1.42, -4.0, g, { r: 0.18, name: 'mattress' });
  box(5.4, 3.2, 0.5, '#6a4a8c', 4, 1.9, -7.9, g, { r: 0.12, name: 'headboard' }); box(3.6, 0.45, 1.3, '#ffffff', 4, 1.95, -6.8, g, { r: 0.2, name: 'pillow', solid: false });
  box(5.1, 0.18, 5.0, '#4a8fd1', 4, 1.84, -2.9, g, { r: 0.08, name: 'blanket', solid: false });
  box(4.0, 0.28, 2.2, '#8a5a32', -9.0, 2.75, -6.4, g, { r: 0.05, name: 'desk' }); box(0.28, 2.6, 2.0, '#7a4e2a', -10.8, 1.3, -6.4, g, { r: 0.03, name: 'desk leg' }); box(0.28, 2.6, 2.0, '#7a4e2a', -7.2, 1.3, -6.4, g, { r: 0.03, name: 'desk leg' });
  box(1.8, 1.2, 0.15, '#111', -9, 3.6, -7.0, g, { r: 0.04, name: 'monitor', solid: false }); box(1.6, 1.0, 0.05, '#3cf', -9, 3.6, -6.92, g, { r: 0, solid: false });
  chair(g, -9, -4.0, Math.PI, '#e53935', 1.6);
  box(2.5, 5.5, 1.6, '#c79a5b', 10.8, 2.75, -6.8, g, { r: 0.06, name: 'wardrobe' }); plant(g, -10.5, 2);
  const d = door(g, -2.6, 'bedroom door');
  return { group: g, sky, doors: { door: d }, bounds: { x0: -11.4, x1: 14, z0: -7.6, z1: 12 },
    spots: { bed: { type: 'lie', pos: V(4, 1.93, -1.9), facing: 0 }, bed_edge: { type: 'sit', pos: V(1.75, 0, -2.6), facing: -90 * D, seatTop: 1.8 }, bed_top: { type: 'surface', pos: V(4.6, 1.95, -2.4) }, desk: { type: 'surface', pos: V(-8.2, 2.92, -6.0) }, desk_chair: seatSpot(-9, -4.0, Math.PI, 1.6),
      door: { type: 'stand', pos: V(-2.6, 0, -5.9), facing: 0 }, center: { type: 'stand', pos: V(-2, 0, 1.5), facing: 0 }, window: { type: 'stand', pos: V(-8.5, 0, -1.5), facing: 180 * D },
      front_left: { type: 'stand', pos: V(-5, 0, 4), facing: 0 }, front_right: { type: 'stand', pos: V(5, 0, 4.5), facing: 0 } } };
};
SETS.classroom = (scene, opts = {}) => {
  const g = new THREE.Group(); scene.add(g); room(g, { wall: '#f4dfbd', low: '#3a9a6a', floor: '#c98d58' });
  const board = panel(9, 4.4, textTex(opts.board || ['TODAY:', 'SCIENCE!'], { size: 84 }), 1.5, 6.2, -7.92, g); box(9.6, 5.0, 0.2, '#5b3b22', 1.5, 6.2, -8.02, g, { r: 0.04, solid: false }); box(9.6, 0.25, 0.5, '#7a5230', 1.5, 3.8, -7.75, g, { r: 0.03, name: 'chalk ledge', solid: false });
  windowOn(g, -8, 6.5, 3.4, 3.4);
  box(4.4, 0.28, 2.2, '#8a5a32', 6.2, 2.75, -5.0, g, { r: 0.05, name: 'teacher desk' }); box(4.2, 2.6, 0.2, '#7a4e2a', 6.2, 1.3, -5.9, g, { r: 0.03, name: 'teacher desk panel' }); box(0.28, 2.6, 2.0, '#7a4e2a', 4.2, 1.3, -5.0, g, { r: 0.03, name: 'desk leg' }); box(0.28, 2.6, 2.0, '#7a4e2a', 8.2, 1.3, -5.0, g, { r: 0.03, name: 'desk leg' });
  sphere(0.55, mat('#2f7fd1'), 5.0, 3.5, -5.0, g, { name: 'globe' }); box(0.6, 0.6, 0.6, '#d23b2f', 7.4, 3.2, -4.8, g, { r: 0.12, name: 'apple' });
  // student desk + chair (desk top 3.2 so knees fit under)
  const sd = (x, z) => { box(5.0, 0.24, 2.0, '#c79a5b', x, 3.85, z, g, { r: 0.05, name: 'student desk' }); [[-2.3, -0.85], [2.3, -0.85], [-2.3, 0.85], [2.3, 0.85]].forEach(([a, b]) => box(0.2, 3.7, 0.2, '#9c7442', x + a, 1.85, z + b, g, { r: 0.03, name: 'desk leg' })); chair(g, x, z - 2.4, 0, '#3c6ea8', 1.5); return seatSpot(x, z - 2.4, 0, 1.5); };
  const s1 = sd(-3.0, 1.0), s2 = sd(-9.0, 1.0);
  return { group: g, board, doors: {}, bounds: { x0: -11.4, x1: 14, z0: -7.6, z1: 12 },
    spots: { student1: s1, student2: s2, teacher: { type: 'stand', pos: V(1.2, 0, -4.0), facing: -20 * D }, board: { type: 'stand', pos: V(-1.5, 0, -6.0), facing: 0 },
      center: { type: 'stand', pos: V(2, 0, 3), facing: 0 }, front_left: { type: 'stand', pos: V(-5, 0, 6), facing: 0 }, front_right: { type: 'stand', pos: V(5.5, 0, 4), facing: 0 } } };
};
SETS.park = (scene) => {
  const g = new THREE.Group(); scene.add(g);
  const grass = new THREE.Mesh(new THREE.BoxGeometry(90, 0.4, 90), new THREE.MeshStandardMaterial({ map: noiseTex('#5cb85c', 22, 128, [14, 14]), roughness: 1 })); grass.position.set(0, -0.2, 0); grass.receiveShadow = true; grass.userData.deco = true; g.add(grass);
  lawn(g, { color: '#7cc35a' });
  box(5, 0.05, 60, '#d8c49a', 0, 0.02, 0, g, { r: 0, solid: false, name: 'path' });
  const bench = (x, z, rot) => { const b = new THREE.Group(); b.position.set(x, 0, z); b.rotation.y = rot; g.add(b); box(5.0, 0.25, 1.6, '#8d6e4f', 0, 1.42, 0, b, { r: 0.05, name: 'bench' }); box(5.0, 1.6, 0.22, '#8d6e4f', 0, 2.5, -0.75, b, { r: 0.05, name: 'bench back' });
    [[-2.2, 0], [2.2, 0]].forEach(([a]) => box(0.25, 1.3, 1.4, '#424242', a, 0.65, 0, b, { r: 0.03, name: 'bench leg' })); };
  bench(-6, -3, 0);
  const tree = (x, z, s = 1) => { box(1.0 * s, 4 * s, 1.0 * s, '#7a4e2a', x, 2 * s, z, g, { r: 0.1, name: 'tree trunk' }); sphere(2.4 * s, '#2e8b57', x, 5.2 * s, z, g, { name: 'tree', solid: false }); sphere(1.8 * s, '#36a362', x + 1.2 * s, 6 * s, z + 0.5, g, { name: 'tree', solid: false }); };
  tree(-12, -8, 1.2); tree(10, -10, 1.4); tree(14, 2, 1.0); tree(-15, 6, 1.1); tree(4, -16, 1.3);
  // ice-cream cart
  box(3.4, 2.4, 1.8, '#ff8fb1', 8, 1.6, -4, g, { r: 0.1, name: 'cart' }); box(3.8, 0.2, 2.2, '#ffffff', 8, 4.6, -4, g, { r: 0.05, name: 'cart roof', solid: false }); box(0.15, 1.8, 0.15, '#ddd', 6.4, 3.6, -3.1, g, { r: 0.02, solid: false }); box(0.15, 1.8, 0.15, '#ddd', 9.6, 3.6, -3.1, g, { r: 0.02, solid: false });
  cyl(0.5, 0.5, 0.3, '#333', 6.8, 0.4, -3.0, g, {}); cyl(0.5, 0.5, 0.3, '#333', 9.2, 0.4, -3.0, g, {});
  return { group: g, outdoor: true, doors: {}, bounds: { x0: -14, x1: 14, z0: -9, z1: 14 },
    spots: { bench_left: { type: 'sit', pos: V(-7.3, 0, -2.6), facing: 0, seatTop: 1.55 }, bench_right: { type: 'sit', pos: V(-4.5, 0, -2.6), facing: 0, seatTop: 1.55 },
      cart: { type: 'stand', pos: V(8, 0, -1.4), facing: 180 * D }, path: { type: 'stand', pos: V(0, 0, 2), facing: 0 }, center: { type: 'stand', pos: V(1, 0, 3), facing: 0 },
      front_left: { type: 'stand', pos: V(-5, 0, 5), facing: 0 }, front_right: { type: 'stand', pos: V(5, 0, 5), facing: 0 }, far: { type: 'stand', pos: V(0, 0, -7), facing: 0 } } };
};

// low wooden book stand (rehal) on a small table
function rehal(g, x, z, rot = 0) { const r = new THREE.Group(); r.position.set(x, 0, z); r.rotation.y = rot; g.add(r);
  box(2.4, 0.22, 1.3, '#b07a45', 0, 2.0, 0, r, { r: 0.05, name: 'book stand' }); [[-1, -0.5], [1, -0.5], [-1, 0.5], [1, 0.5]].forEach(([a, b]) => box(0.18, 1.9, 0.18, '#8a5a32', a, 0.95, b, r, { r: 0.04, name: 'book stand leg' }));
  const bk = new THREE.Group(); bk.position.set(0, 2.15, 0); r.add(bk); box(0.9, 0.06, 1.2, '#f4f0dc', -0.48, 0.1, 0, bk, { r: 0.02, solid: false }).rotation.z = 0.25; box(0.9, 0.06, 1.2, '#f4f0dc', 0.48, 0.1, 0, bk, { r: 0.02, solid: false }).rotation.z = -0.25; return r; }
function stool(g, x, z, top = 1.3) { box(1.7, 0.3, 1.5, '#a5703f', x, top - 0.15, z, g, { r: 0.1, name: 'stool' }); box(1.4, top - 0.3, 1.2, '#8a5a32', x, (top - 0.3) / 2, z, g, { r: 0.08, name: 'stool base' }); }
function arch(g, x, y, w, h, color, z = -7.9) { // arched window / niche on the back wall
  const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(-w / 2, h - w / 2); sh.absarc(0, h - w / 2, w / 2, Math.PI, 0, true); sh.lineTo(w / 2, 0); sh.lineTo(-w / 2, 0);
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 }), mat(color, { rough: 0.5 })); m.position.set(x, y, z); m.userData.deco = true; g.add(m); return m; }

SETS.mosque = (scene) => {
  const g = new THREE.Group(); scene.add(g); room(g, { wall: '#efcf9c', low: '#2f8f5b', trim: '#f2c232', carpet: '#b8322f', dome: '#2f9a6a', outside: '#f4e6c4' });
  for (const x of [-7.5, -2.5, 2.5, 7.5]) { arch(g, x, 4.4, 3.2, 5.2, '#f2c232'); arch(g, x, 4.7, 2.5, 4.6, '#fff6dc', -7.86); }
  // mihrab niche + shelf of books
  arch(g, 11.6, 0.0, 3.6, 7.6, '#2f8f5b', -7.86); arch(g, 11.6, 0.3, 2.8, 6.8, '#e7c27a', -7.8);
  box(0.9, 5.4, 4.6, '#8a5a32', -11.2, 2.7, 3.5, g, { r: 0.08, name: 'bookshelf' });
  ['#2f8f5b', '#c0392b', '#2f6fbf', '#f2c232', '#7d4aa8'].forEach((c, i) => { for (let r = 0; r < 3; r++) box(0.7, 1.0, 0.36, c, -10.75, 0.9 + r * 1.7, 1.7 + i * 0.75 + (r % 2) * 0.2, g, { r: 0.05, solid: false }); });
  rehal(g, -3.2, 0.7); rehal(g, 3.2, 0.7); stool(g, -3.2, -2.0); stool(g, 3.2, -2.0);
  return { group: g, doors: {}, bounds: { x0: -11.4, x1: 14, z0: -7.6, z1: 12 },
    spots: { desk_left: seatSpot(-3.2, -2.0, 0, 1.3, 0.75), desk_right: seatSpot(3.2, -2.0, 0, 1.3, 0.75), book_left: { type: 'surface', pos: V(-3.2, 2.12, 0.7) },
      imam: { type: 'stand', pos: V(10, 0, -4.6), facing: 0 }, front_row: { type: 'stand', pos: V(0, 0, -5.2), facing: 0 }, door: { type: 'stand', pos: V(12, 0, 6), facing: -90 * D },
      center: { type: 'stand', pos: V(0, 0, 4), facing: 0 }, front_left: { type: 'stand', pos: V(-5, 0, 6), facing: 0 }, front_right: { type: 'stand', pos: V(5, 0, 6), facing: 0 } } };
};

SETS.courtyard = (scene) => {
  const g = new THREE.Group(); scene.add(g);
  const ground = new THREE.Mesh(new THREE.BoxGeometry(90, 0.4, 90), new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, c => { c.fillStyle = '#f1dca8'; c.fillRect(0, 0, 256, 256); c.strokeStyle = 'rgba(160,120,60,.18)'; c.lineWidth = 3; for (let i = 0; i <= 256; i += 64) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 256); c.moveTo(0, i); c.lineTo(256, i); c.stroke(); } }, [16, 16]), roughness: 0.8 }));
  ground.position.y = -0.2; ground.receiveShadow = true; ground.userData.deco = true; g.add(ground); lawn(g, { color: '#e9d39c' });
  // long cream wall with a green stripe, a dome and minaret beyond it
  box(60, 7, 1.2, mat('#f4e6c4', { rough: 0.8 }), 0, 3.5, -9.5, g, { r: 0.1, name: 'courtyard wall' }); box(60, 0.5, 1.3, mat('#2f8f5b', { rough: 0.6 }), 0, 4.6, -9.45, g, { r: 0.05, solid: false }); box(60, 0.4, 1.5, mat('#e2cf9e', { rough: 0.7 }), 0, 7.1, -9.5, g, { r: 0.1, solid: false });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(5, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), mat('#2f9a6a', { rough: 0.5 })); dome.position.set(6, 7, -16); dome.userData.deco = true; g.add(dome);
  box(10.4, 1.0, 10.4, '#e2cf9e', 6, 6.6, -16, g, { r: 0.1, solid: false }); sphere(0.4, '#f2c232', 6, 12.4, -16, g, { solid: false });
  cyl(0.9, 1.0, 14, '#f4e6c4', -12, 7, -15, g, { solid: false }); cyl(1.3, 1.3, 0.6, '#2f8f5b', -12, 12, -15, g, { solid: false }); const cone = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.4, 24), mat('#2f9a6a')); cone.position.set(-12, 15.2, -15); g.add(cone);
  // wooden gate with a little green roof
  box(5.4, 6.2, 0.5, '#8a5a32', -6, 3.1, -8.7, g, { r: 0.08, name: 'gate' }); [1.6, 3.2, 4.8].forEach(y => box(4.8, 0.14, 0.1, '#e8b04a', -6, y, -8.42, g, { r: 0.03, solid: false }));
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 4.0, 1.4, 4, 1), mat('#2f8f5b', { rough: 0.6 })); roof.rotation.y = Math.PI / 4; roof.scale.set(1.0, 1, 0.45); roof.position.set(-6, 6.9, -8.5); g.add(roof);
  // bench, fountain, potted trees
  box(5.0, 0.3, 1.6, '#8a5a32', 3, 1.45, -6.6, g, { r: 0.08, name: 'bench' }); [1.0, 5.0].forEach(x => box(0.4, 1.3, 1.4, '#6b4424', x, 0.65, -6.6, g, { r: 0.06, name: 'bench leg' }));
  cyl(2.6, 2.8, 1.2, '#e9d7a8', 9, 0.6, 2, g, { name: 'fountain' }); cyl(2.2, 2.2, 0.1, '#7fd0ff', 9, 1.22, 2, g, { solid: false }); cyl(0.4, 0.5, 2.4, '#e9d7a8', 9, 1.6, 2, g, { name: 'fountain' });
  const tree = (x, z) => { box(1.4, 1.4, 1.4, '#c0703f', x, 0.7, z, g, { r: 0.2, name: 'planter' }); box(0.5, 3.0, 0.5, '#7a4e2a', x, 2.6, z, g, { r: 0.1, name: 'tree trunk' }); sphere(1.8, '#3fae55', x, 5.0, z, g, { name: 'tree', solid: false }); sphere(1.3, '#4cc463', x + 0.8, 5.7, z + 0.3, g, { name: 'tree', solid: false }); };
  tree(-11, -5); tree(12.5, -8.2);
  return { group: g, outdoor: true, doors: {}, bounds: { x0: -14, x1: 14, z0: -7.8, z1: 14 },
    spots: { bench_left: { type: 'sit', pos: V(1.8, 0, -5.8), facing: 0, seatTop: 1.6 }, bench_right: { type: 'sit', pos: V(4.2, 0, -5.8), facing: 0, seatTop: 1.6 },
      gate: { type: 'stand', pos: V(-6, 0, -5.6), facing: 0 }, door: { type: 'stand', pos: V(-6, 0, -5.6), facing: 0 }, fountain: { type: 'stand', pos: V(9, 0, 6.4), facing: 180 * D },
      center: { type: 'stand', pos: V(0, 0, 2), facing: 0 }, front_left: { type: 'stand', pos: V(-5, 0, 5), facing: 0 }, front_right: { type: 'stand', pos: V(4, 0, 6), facing: 0 }, far: { type: 'stand', pos: V(-1, 0, -4), facing: 0 } } };
};

// the wall clock goes on a free patch of the back wall: never over pictures, boards, windows, doors or cabinets
function placeClock(g, R) { let ck = null; g.traverse(o => { if (o.userData.clock) ck = o; }); if (!ck) return;
  g.updateMatrixWorld(true); const rects = [], bb = new THREE.Box3();
  g.traverse(o => { if (!o.isMesh) return; let p = o; while (p) { if (p === ck) return; p = p.parent; } bb.setFromObject(o);
    if (bb.max.z < R.RZ0 + 0.05 || bb.min.z > R.RZ0 + 2.6 || bb.max.x - bb.min.x > 20 || bb.max.y < 3.6) return; rects.push([bb.min.x, bb.max.x, bb.min.y, bb.max.y]); });
  const free = (x, y) => x - 1.1 > R.RX0 + 0.5 && x + 1.1 < R.RX1 - 0.5 && rects.every(([x0, x1, y0, y1]) => x + 1.1 < x0 || x - 1.1 > x1 || y + 1.1 < y0 || y - 1.1 > y1);
  for (const y of [R.WH - 1.6, R.WH - 2.6]) for (const dx of [2.2, 5, -1, 8, -4, 11, -7, -10, 13]) if (free(R.CX + dx, y)) { ck.position.set(R.CX + dx, y, R.RZ0 + 0.32); return; }
  ck.visible = false; } // no room for it: leave it out rather than overlap something
// every room-based set: mark as indoor and give the camera the room's inside to work in
for (const k of ['livingRoom', 'kitchen', 'bedroom', 'classroom', 'mosque']) { const f = SETS[k]; if (!f) continue; SETS[k] = (scene, opts) => { const set = f(scene, opts); const R = set.group.userData.room;
  if (R) { placeClock(set.group, R); set.indoor = true; set.cameraBox = { x0: R.RX0 + 0.9, x1: R.RX1 - 0.9, z0: R.RZ0 + 0.9, z1: R.RZ1 - 0.9, y0: 0.8, y1: R.WH - 0.9 };
    set.exterior = { pos: V(R.CX + 5, 24, R.RZ1 + 64), look: V(R.CX, R.WH * 0.6, R.CZ) }; } return set; }; }

// background extras per set (set-local coordinates, always outside the cast's area)
function bench(g, x, z, rot = 0) { const b = new THREE.Group(); b.position.set(x, 0, z); b.rotation.y = rot; g.add(b); box(5.0, 0.3, 1.6, '#8a5a32', 0, 1.45, 0, b, { r: 0.08, name: 'bench' }); box(5.0, 1.2, 0.25, '#8a5a32', 0, 2.3, -0.75, b, { r: 0.06, name: 'bench back' }); [-2, 2].forEach(a => box(0.4, 1.3, 1.4, '#6b4424', a, 0.65, 0, b, { r: 0.06, name: 'bench leg' })); }
const EXTRAS = {
  classroom: [{ kind: 'talk', pos: V(10.2, 0, -5.6), facing: 53 * D }, { kind: 'talk', pos: V(13.4, 0, -3.2), facing: 233 * D }, { kind: 'idle', pos: V(-9.4, 0, -5.6), facing: 25 * D }],
  mosque: [{ kind: 'idle', pos: V(-9.0, 0, -5.4), facing: 180 * D, outfit: { shirt: '#f4f1ea', pants: '#f4f1ea', robe: true, hat: 'kufi' }, modest: false }, { kind: 'idle', pos: V(-9.4, 0, 9.6), facing: -90 * D }],
  courtyard: [{ kind: 'walk', pos: V(-16, 0, -5), to: V(-16, 0, 10) }, { kind: 'talk', pos: V(15.4, 0, -6.2), facing: 38 * D }, { kind: 'talk', pos: V(17.9, 0, -3.0), facing: 218 * D }, { kind: 'sit', pos: V(16.7, 0, 8.0), facing: -90 * D, seatTop: 1.6 }],
  park: [{ kind: 'jog', pos: V(16, 0, -6), to: V(16, 0, 8) }, { kind: 'walk', pos: V(-16, 0, -6), to: V(-16, 0, 1) }, { kind: 'sit', pos: V(-16.7, 0, 6.0), facing: 90 * D, seatTop: 1.6 }, { kind: 'idle', pos: V(15.5, 0, 12.5), facing: -60 * D, gesture: 'phone' }],
};
for (const k of Object.keys(EXTRAS)) { const f = SETS[k]; if (!f) continue; SETS[k] = (scene, opts) => { const set = f(scene, opts); set.extras = EXTRAS[k];
  if (k === 'courtyard') bench(set.group, 17.0, 8.0, -90 * D); if (k === 'park') bench(set.group, -17.0, 6.0, 90 * D); return set; }; }
