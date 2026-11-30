// Prop library. PROPS.make(scene, name) -> Group. Unknown names get a neutral labeled box so a screenplay never breaks.
import { THREE, V, D, box, cyl, sphere, mat, textTex, hash } from './core.js';
const G = (scene) => { const g = new THREE.Group(); g.userData.isProp = true; scene.add(g); g.visible = false; return g; };
const M = {
  pizza: s => { const g = G(s); const m = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.1, 3, 1, false, 0, Math.PI / 3), mat('#f2c14e')); m.rotation.x = Math.PI / 2; m.position.z = -0.3; g.add(m); box(0.14, 0.14, 0.08, '#d84315', 0.15, 0.25, -0.26, g, { r: 0.04 }); box(0.12, 0.12, 0.08, '#d84315', 0.05, 0.5, -0.26, g, { r: 0.04 }); return g; },
  pizza_box: s => { const g = G(s); box(1.8, 0.25, 1.8, '#f2e1c0', 0, 0.12, 0, g, { r: 0.03 }); box(1.0, 0.02, 0.6, '#d84315', 0, 0.26, 0, g, { r: 0 }); return g; },
  plate: s => { const g = G(s); cyl(0.6, 0.5, 0.08, '#ffffff', 0, 0, 0, g, { seg: 28 }); return g; },
  phone: s => { const g = G(s); box(0.55, 1.0, 0.1, '#111111', 0, 0, 0, g, { r: 0.06 }); box(0.47, 0.88, 0.02, mat('#59c3ff', { basic: true }), 0, 0, 0.06, g, { r: 0 }); g.userData.holdRot = [-0.3, 0, 0]; return g; },
  book: s => { const g = G(s); box(1.1, 1.4, 0.25, '#d33', 0, 0, 0, g, { r: 0.04 }); box(1.0, 1.32, 0.2, '#fff', 0.05, 0, 0, g, { r: 0.02 }); g.userData.holdRot = [0, Math.PI / 4, 0]; g.userData.upright = true; return g; },
  cup: s => { const g = G(s); cyl(0.3, 0.26, 0.6, '#ffffff', 0, 0, 0, g); cyl(0.26, 0.26, 0.02, '#6b3a1e', 0, 0.3, 0, g); return g; },
  ball: s => { const g = G(s); sphere(0.45, '#ff5722', 0, 0, 0, g); return g; },
  duck: s => { const g = G(s); box(0.8, 0.6, 1.0, '#ffd400', 0, 0.3, 0, g, { r: 0.2 }); box(0.55, 0.5, 0.55, '#ffd400', 0, 0.85, 0.25, g, { r: 0.18 }); box(0.3, 0.12, 0.3, '#ff8f00', 0, 0.8, 0.6, g, { r: 0.04 }); return g; },
  trophy: s => { const g = G(s); cyl(0.45, 0.25, 0.7, mat('#ffd400', { metal: 0.6, rough: 0.3 }), 0, 0.5, 0, g); cyl(0.12, 0.12, 0.4, '#ffd400', 0, 0, 0, g); box(0.7, 0.2, 0.7, '#7a5230', 0, -0.25, 0, g, { r: 0.03 }); return g; },
  cake: s => { const g = G(s); cyl(0.9, 0.9, 0.7, '#ffcde0', 0, 0.35, 0, g); cyl(0.92, 0.92, 0.12, '#ff6fa0', 0, 0.7, 0, g); cyl(0.05, 0.05, 0.4, '#5ec8ff', 0, 0.95, 0, g); sphere(0.07, mat('#ffcc00', { emissive: '#ff9900' }), 0, 1.2, 0, g); return g; },
  ice_cream: s => { const g = G(s); cyl(0.3, 0.02, 0.9, '#d9a35c', 0, 0, 0, g, { seg: 12 }); sphere(0.36, '#ff9ec7', 0, 0.55, 0, g); sphere(0.3, '#fff3c4', 0, 0.9, 0, g); g.userData.holdRot = [Math.PI / 2, 0, 0]; return g; },
  remote: s => { const g = G(s); box(0.35, 1.0, 0.15, '#222', 0, 0, 0, g, { r: 0.06 }); box(0.12, 0.12, 0.05, '#e53935', 0, 0.3, 0.08, g, { r: 0.03 }); return g; },
  gift: s => { const g = G(s); box(1.2, 1.0, 1.2, '#7e57c2', 0, 0, 0, g, { r: 0.06 }); box(1.24, 1.04, 0.2, '#ffd54f', 0, 0, 0, g, { r: 0.02 }); box(0.2, 1.04, 1.24, '#ffd54f', 0, 0, 0, g, { r: 0.02 }); return g; },
  apple: s => { const g = G(s); sphere(0.4, '#d23b2f', 0, 0, 0, g); box(0.06, 0.2, 0.06, '#5b3b22', 0, 0.45, 0, g, { r: 0.01 }); return g; },
  note: s => { const g = G(s); box(1.0, 1.0, 0.03, '#fff176', 0, 0, 0, g, { r: 0.01 }); return g; },
  laptop: s => { const g = G(s); box(1.8, 0.1, 1.2, '#9e9e9e', 0, 0, 0, g, { r: 0.04 }); const s2 = box(1.8, 1.2, 0.08, '#9e9e9e', 0, 0.6, -0.6, g, { r: 0.04 }); s2.rotation.x = -0.25; return g; },
  backpack: s => { const g = G(s); box(1.2, 1.5, 0.7, '#1e88e5', 0, 0, 0, g, { r: 0.2 }); box(0.9, 0.6, 0.2, '#1565c0', 0, -0.2, 0.42, g, { r: 0.08 }); return g; },
  popcorn: s => { const g = G(s); cyl(0.45, 0.35, 0.9, '#e53935', 0, 0, 0, g); for (let i = 0; i < 6; i++) sphere(0.16, '#fff8e1', Math.cos(i) * 0.25, 0.5 + (i % 2) * 0.1, Math.sin(i) * 0.25, g, { seg: 8 }); return g; },
  slipper: s => { const g = G(s); box(0.7, 0.18, 1.6, '#ff5fa2', 0, 0, 0, g, { r: 0.08 }); box(0.75, 0.32, 0.35, '#ffe14d', 0, 0.2, 0.25, g, { r: 0.08 }); return g; },
  controller: s => { const g = G(s); box(1.3, 0.5, 0.3, '#2b2b33', 0, 0, 0, g, { r: 0.18 }); return g; },
};
export const PROPS = {
  names: Object.keys(M),
  make(scene, name) { const key = name.replace(/\d+$/, ''); if (M[key]) { const g = M[key](scene); if (['cup', 'plate', 'pizza', 'cake', 'popcorn', 'trophy', 'gift', 'apple', 'ice_cream', 'pizza_box', 'book', 'note', 'duck', 'ball'].includes(key)) g.userData.upright = true; return g; }
    const g = G(scene); const c = ['#ef5350', '#ab47bc', '#42a5f5', '#26a69a', '#ffca28', '#8d6e63'][Math.floor(hash(name.length * 7.3) * 6)]; box(0.9, 0.9, 0.9, c, 0, 0, 0, g, { r: 0.12 }); return g; },
};
