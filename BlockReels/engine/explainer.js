// Explainer visuals for informative videos (shown in a "stage" scene or over any set).
// beat.visual = { type, ... }:
//   compare: { items:[{label, size, color}] }            sizes relative; drawn as spheres side by side (log-scaled if huge)
//   counter: { from, to, label, prefix?, suffix? }        big number counts up
//   travel:  { from:{label,color,size}, to:{label,color,size}, distance_label, time_label, seconds_label? } beam travels with a timer
//   orbit:   { center:{label,color,size}, planets:[{label,color,size,radius,speed}] }
//   list:    { title, items:[text] }                      bullet facts appear one by one
//   bars:    { items:[{label, value, color}], unit }      bar chart grows
import { THREE, V, D, sphere, box, mat, canvasTex, seg, eout, eio, lerp } from './core.js';

function label(text, { color = '#ffffff', size = 64, bg = null } = {}) {
  const tex = canvasTex(1024, 160, (g, w, h) => { g.font = `900 ${size}px Montserrat, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    g.lineWidth = 14; g.strokeStyle = '#000'; g.strokeText(text, w / 2, h / 2); g.fillStyle = color; g.fillText(text, w / 2, h / 2); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })); s.scale.set(8, 1.25, 1); s.renderOrder = 10; return s;
}
function glowTex() { return canvasTex(256, 256, (g) => { const gr = g.createRadialGradient(128, 128, 30, 128, 128, 128); gr.addColorStop(0, 'rgba(255,220,120,.95)'); gr.addColorStop(.5, 'rgba(255,160,40,.35)'); gr.addColorStop(1, 'rgba(255,140,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }); }
function stars(group) { const geo = new THREE.BufferGeometry(); const p = []; for (let i = 0; i < 1800; i++) { const r = 300 + (i * 37 % 300), th = i * 2.399, ph = Math.acos(1 - 2 * ((i * 0.618) % 1)); p.push(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)); }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); group.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false }))); }
function body(color, r) { const isSun = /sun|star/i.test(color.name || ''); const m = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 24), new THREE.MeshStandardMaterial({ color: color.c || color, roughness: 0.7, emissive: color.glow ? color.c : '#000', emissiveIntensity: color.glow ? 0.9 : 0 })); return m; }

export function buildVisual(scene, v, parent) {
  const group = new THREE.Group(); (parent || scene).add(group); group.visible = false; const off = parent ? 0 : 0;
  const amb = new THREE.AmbientLight('#ffffff', 0.5); group.add(amb); const sun = new THREE.PointLight('#fff2d0', 2.5, 0, 0); sun.position.set(-20, 20, 30); group.add(sun);
  stars(group);
  const out = { group, update() {} };
  if (v.type === 'compare') {
    const items = v.items || []; const max = Math.max(...items.map(i => i.size || 1)); const useLog = max / Math.min(...items.map(i => i.size || 1)) > 30;
    const radii = items.map(i => useLog ? 1 + Math.log10(i.size || 1) * 3.2 : 1 + (i.size || 1) / max * 6);
    let x = -radii.reduce((a, r) => a + r * 2 + 1.5, 0) / 2; const objs = items.map((it, i) => { const r = radii[i]; x += r; const m = body({ c: it.color || '#2f7fd1', glow: /sun|star|fire/i.test(it.label) }, 1); m.position.set(x, r - 6, 0); group.add(m); const lb = label(it.label + (it.note ? ` · ${it.note}` : '')); lb.position.set(x, r * 2 - 6 + 1.6, 0); group.add(lb); x += r + 1.5; return { m, r, lb }; });
    out.update = (lt) => objs.forEach((o, i) => { const g = eout(seg(lt, 0.3 + i * 0.6, 1.2 + i * 0.6)); o.m.scale.setScalar(Math.max(0.001, o.r * g)); o.lb.material.opacity = g; });
    out.camera = { pos: V(0, 2, 34), look: V(0, -1, 0) };
  } else if (v.type === 'counter') {
    out.update = (lt, dur, ui) => { const g = eio(seg(lt, 0.3, Math.max(0.8, dur - 0.6))); const n = lerp(v.from || 0, v.to, g); const s = Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      ui.big = `${v.prefix || ''}${s}${v.suffix || ''}<small>${v.label || ''}</small>`; ui.bigOp = 1; ui.bigY = 520; };
    const ring = new THREE.Mesh(new THREE.TorusGeometry(7, 0.25, 12, 64), mat('#ffd400', { emissive: '#ffb300' })); ring.position.set(0, 1, -4); group.add(ring); out.update2 = (lt) => { ring.rotation.z = lt; };
    const u = out.update; out.update = (lt, dur, ui) => { u(lt, dur, ui); ring.rotation.z = lt * 0.8; ring.scale.setScalar(1 + Math.sin(lt * 3) * 0.03); };
    out.camera = { pos: V(0, 1, 26), look: V(0, 1, 0) };
  } else if (v.type === 'travel') {
    const a = body({ c: v.from?.color || '#ffb300', glow: true }, v.from?.size || 3.2); a.position.set(0, 14, 0); group.add(a); const ga = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), transparent: true, depthWrite: false })); ga.scale.setScalar(14); ga.position.copy(a.position); group.add(ga);
    const b = body({ c: v.to?.color || '#2f7fd1' }, v.to?.size || 1.6); b.position.set(0, -14, 0); group.add(b);
    const la = label(v.from?.label || 'A'); la.position.set(8, 14, 0); group.add(la); const lb2 = label(v.to?.label || 'B'); lb2.position.set(7, -14, 0); group.add(lb2);
    const dash = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 10.5, 0), V(0, -12, 0)]), new THREE.LineDashedMaterial({ color: '#ffffff', dashSize: 0.8, gapSize: 0.6 })); dash.computeLineDistances(); group.add(dash);
    const beam = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 8), mat('#fff6a0', { basic: true })); group.add(beam); const bg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), transparent: true, depthWrite: false })); bg.scale.setScalar(5); group.add(bg);
    const dl = label(v.distance_label || '', { color: '#ffd400' }); dl.position.set(-6.5, 0, 0); group.add(dl);
    out.update = (lt, dur, ui) => { const f = seg(lt, 0.6, dur - 0.5); const y = lerp(10.5, -12, f); beam.position.set(0, y, 0); bg.position.copy(beam.position); beam.visible = bg.visible = f > 0 && f < 1;
      if (v.time_label) { const secs = Math.round(f * (v.seconds || 500)); ui.big = (v.seconds ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` : '') + `<small>${v.time_label}</small>`; ui.bigOp = f > 0 ? 1 : 0; ui.bigY = 120; } };
    out.camera = { pos: V(-4, 0, 44), look: V(-2, 0, 0) };
  } else if (v.type === 'orbit') {
    const c = body({ c: v.center?.color || '#ffb300', glow: true }, v.center?.size || 3); group.add(c); const g2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), transparent: true, depthWrite: false })); g2.scale.setScalar((v.center?.size || 3) * 4.5); group.add(g2);
    const cl2 = label(v.center?.label || ''); cl2.position.set(0, (v.center?.size || 3) + 1.5, 0); group.add(cl2);
    const ps = (v.planets || []).map((p, i) => { const m = body({ c: p.color || '#2f7fd1' }, p.size || 0.8); group.add(m); const r = p.radius || 6 + i * 3; const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.03, 6, 96), mat('#ffffff', { basic: true })); ring.rotation.x = Math.PI / 2; group.add(ring); const l = label(p.label || '', { size: 52 }); l.scale.set(6, 0.95, 1); group.add(l); return { m, r, l, sp: p.speed || 1 / (1 + i) }; });
    out.update = (lt) => ps.forEach((p, i) => { const a = lt * p.sp * 1.4 + i * 1.7; p.m.position.set(Math.cos(a) * p.r, 0, Math.sin(a) * p.r); p.l.position.copy(p.m.position).add(V(0, 1.6, 0)); });
    out.camera = { pos: V(0, 22, 30), look: V(0, -2, 0) };
  } else if (v.type === 'list') {
    out.update = (lt, dur, ui) => { const n = (v.items || []).length; const shown = Math.min(n, Math.floor(lt / Math.max(0.6, (dur - 0.4) / n)) + 1);
      ui.big = `<span style="font-size:58px">${v.title || ''}</span><small style="text-align:left;line-height:1.35">${(v.items || []).slice(0, shown).map(x => '• ' + x).join('<br>')}</small>`; ui.bigOp = 1; ui.bigY = 300; };
    out.camera = { pos: V(0, 0, 30), look: V(0, 0, 0) };
  } else if (v.type === 'bars') {
    const items = v.items || []; const max = Math.max(...items.map(i => i.value)); const w = 2.4; const bars = items.map((it, i) => { const x = (i - (items.length - 1) / 2) * (w + 1.2); const b = box(w, 1, w, it.color || '#42a5f5', x, 0, 0, group, { r: 0.1 }); const l = label(it.label, { size: 48 }); l.scale.set(5, 0.8, 1); l.position.set(x, -7.5, 0); group.add(l); const vl = label(String(it.value) + (v.unit || ''), { color: '#ffd400', size: 52 }); vl.scale.set(5, 0.8, 1); group.add(vl); return { b, h: it.value / max * 12, vl, x }; });
    out.update = (lt) => bars.forEach((o, i) => { const g = eout(seg(lt, 0.3 + i * 0.4, 1.3 + i * 0.4)); const h = Math.max(0.01, o.h * g); o.b.scale.y = h; o.b.position.y = -6.5 + h / 2; o.vl.position.set(o.x, -6.5 + h + 1, 0); o.vl.material.opacity = g; });
    out.camera = { pos: V(0, 0, 30), look: V(0, 0, 0) };
  }
  return out;
}
