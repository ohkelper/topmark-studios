// Produced-sounding background music (port of the channel pipeline's music.py): punchy pop, bouncy comedy, phonk, lofi,
// cinematic and piano, with sidechain pump, reverb/delay, an intro riser+impact, whoosh+impact on scene cuts.
export const SR = 44100;
let s0 = 1; const rnd = () => { s0 = (s0 * 1664525 + 1013904223) >>> 0; return s0 / 4294967296; };
const gauss = () => { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
const N = d => Math.max(1, Math.floor(SR * d)); const hz = n => 440 * 2 ** ((n - 69) / 12);
function biq(x, f, type, q = 0.7071) { const w = 2 * Math.PI * Math.min(f, SR * 0.45) / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q); let b0, b1, b2;
  if (type === 'low') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else if (type === 'high') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; } else { b0 = al; b1 = 0; b2 = -al; }
  const a0 = 1 + al, a1 = -2 * c, a2 = 1 - al; const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; }
const lp = (x, f) => biq(x, f, 'low'), hp = (x, f) => biq(biq(x, f, 'high'), f, 'high'), bp = (x, lo, hi) => biq(biq(x, hi, 'low'), lo, 'high');
const gen = (d, fn) => { const n = N(d), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = fn(i / SR, i, n); return a; };
const noise = d => gen(d, () => gauss());
const mulf = (a, fn) => { for (let i = 0; i < a.length; i++) a[i] *= fn(i / SR, i, a.length); return a; };
export function put(buf, sig, t, g = 1) { const i0 = Math.floor(t * SR); for (let i = 0; i < sig.length; i++) { const j = i0 + i; if (j >= 0 && j < buf.length) buf[j] += sig[i] * g; } }
function adsr(n, a = 0.005, d = 0.1, s = 0.6, r = 0.1) { const e = new Float32Array(n); const na = Math.min(n, a * SR | 0), nd = Math.min(n - na, d * SR | 0), nr = Math.min(n, r * SR | 0);
  for (let i = 0; i < n; i++) e[i] = i < na ? i / na : i < na + nd ? 1 - (1 - s) * (i - na) / nd : s; for (let i = 0; i < nr; i++) e[n - 1 - i] *= i / nr; return e; }
const env = (a, e) => { for (let i = 0; i < a.length; i++) a[i] *= e[i]; return a; };
// drums
const kick = (p = 1) => { let ph = 0; const cl = hp(noise(0.45), 3000); return gen(0.45, (t, i) => { ph += 2 * Math.PI * (48 + 110 * Math.exp(-t * 32)) / SR; return Math.tanh((Math.sin(ph) * Math.exp(-t * 7) + cl[i] * Math.exp(-t * 200) * 0.35) * 1.8 * p) * 0.9; }); };
const snare = () => { const z = bp(noise(0.3), 1500, 9000); return gen(0.3, (t, i) => Math.tanh((Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t * 22) * 0.6 + z[i] * Math.exp(-t * 16) * 0.8) * 1.3) * 0.7); };
const clap = () => { const out = new Float32Array(N(0.35)); for (const o of [0, 0.011, 0.022]) put(out, mulf(bp(noise(0.02), 900, 5000), (t) => 1 - t / 0.025), o, 0.8); const tail = mulf(bp(noise(0.35), 900, 5000), t => Math.exp(-t * 13) * 0.5); for (let i = 0; i < out.length; i++) out[i] = (out[i] + tail[i]) * 0.7; return out; };
const hat = (open = false) => mulf(hp(noise(open ? 0.25 : 0.045), 7500), t => Math.exp(-t * (open ? 10 : 70)) * 0.35);
const cowbell = () => bp(gen(0.35, t => (Math.sign(Math.sin(2 * Math.PI * 540 * t)) + Math.sign(Math.sin(2 * Math.PI * 800 * t))) * 0.5 * Math.exp(-t * 12) * 0.35), 400, 3000);
const shaker = () => mulf(hp(noise(0.08), 5000), t => Math.sin(Math.PI * t / 0.08) ** 2 * 0.18);
const crash = () => mulf(hp(noise(1.8), 4000), t => Math.exp(-t * 2.4) * 0.28);
// instruments
const supersaw = (f, d, cut, vol) => { const ph = [0, 1, 2, 3, 4, 5, 6].map(() => rnd()); const det = [-0.11, -0.06, -0.02, 0, 0.02, 0.06, 0.11].map(x => f * 2 ** (x / 12));
  return env(lp(gen(d, t => det.reduce((s, ff, k) => s + 2 * ((t * ff + ph[k]) % 1) - 1, 0) / 7), cut), adsr(N(d), 0.01, 0.2, 0.75, 0.08)).map(x => x * vol); };
const pluck = (f, d = 0.35, vol = 0.22) => mulf(lp(gen(d, t => 2 * ((t * f) % 1) - 1), 5000), t => Math.exp(-t * 9) * vol);
const bell = (f, d = 0.8, vol = 0.13) => gen(d, t => Math.sin(2 * Math.PI * f * t + Math.sin(2 * Math.PI * f * 3.5 * t) * 2.2 * Math.exp(-t * 6)) * Math.exp(-t * 5) * vol);
const marimba = (f, d = 0.35, vol = 0.3) => gen(d, t => (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(8 * Math.PI * f * t) * Math.exp(-t * 30)) * Math.exp(-t * 11) * vol);
const pizz = (f, d = 0.3, vol = 0.25) => mulf(lp(gen(d, t => 2 * ((t * f) % 1) - 1), 1800), t => Math.exp(-t * 14) * vol);
const epiano = (f, d = 0.9, vol = 0.16) => env(gen(d, t => Math.sin(2 * Math.PI * f * t + Math.sin(2 * Math.PI * f * t) * 1.2 * Math.exp(-t * 3)) + 0.3 * Math.sin(4 * Math.PI * f * t)), adsr(N(d), 0.005, 0.5, 0.4, 0.2)).map(x => x * vol);
const piano = (f, d = 1.4, vol = 0.2) => gen(d, t => { let s = 0; for (let k = 1; k < 7; k++) s += Math.sin(2 * Math.PI * f * k * t * (1 + 0.0004 * k * k)) / k ** 1.3 * Math.exp(-t * (1.6 + k * 0.6)); return s * vol * (1 - Math.exp(-t * 300)); });
const bass808 = (f, d, vol = 0.5, from = null) => { let ph = 0; return env(gen(d, t => { const ff = from ? f + (from - f) * Math.exp(-t * 18) : f; ph += 2 * Math.PI * ff / SR; return Math.tanh(Math.sin(ph) * 2.2); }), adsr(N(d), 0.004, 0.3, 0.8, 0.06)).map(x => x * vol); };
const subbass = (f, d, vol = 0.3) => env(gen(d, t => Math.sin(2 * Math.PI * f * t)), adsr(N(d), 0.01, 0.1, 0.9, 0.05)).map(x => x * vol);
const pad = (fr, d, vol = 0.16) => { const ph = fr.flatMap(() => [rnd(), rnd()]); return env(lp(gen(d, t => fr.reduce((s, f, k) => s + 2 * ((t * f * 2 ** (-0.07 / 12) + ph[2 * k]) % 1) - 1 + 2 * ((t * f * 2 ** (0.07 / 12) + ph[2 * k + 1]) % 1) - 1, 0) / (2 * fr.length)), 1500), adsr(N(d), Math.min(0.5, d / 3), 0.3, 0.9, Math.min(0.6, d / 3))).map(x => x * vol); };
function delay(x, t, fb = 0.35, mix = 0.3) { const n = N(t), y = Float32Array.from(x); for (let k = 1; k < 6; k++) { const o = n * k; if (o >= x.length) break; const g = fb ** k * mix; for (let i = o; i < x.length; i++) y[i] += x[i - o] * g; } return y; }
function reverb(x, mix = 0.22) { // 4 parallel feedback combs + 2 allpasses (Schroeder)
  const out = new Float32Array(x.length); for (const [dl, g] of [[0.0297, 0.8], [0.0371, 0.78], [0.0411, 0.77], [0.0437, 0.75]]) { const n = N(dl), b = new Float32Array(n); let k = 0, lpz = 0;
    for (let i = 0; i < x.length; i++) { const y = b[k]; lpz = y * 0.6 + lpz * 0.4; b[k] = x[i] + lpz * g; k = (k + 1) % n; out[i] += y * 0.25; } }
  for (const [dl, g] of [[0.005, 0.7], [0.0017, 0.7]]) { const n = N(dl), b = new Float32Array(n); let k = 0; for (let i = 0; i < out.length; i++) { const bv = b[k]; const y = -g * out[i] + bv; b[k] = out[i] + g * y; out[i] = y; k = (k + 1) % n; } }
  for (let i = 0; i < x.length; i++) out[i] = x[i] * (1 - mix) + out[i] * mix; return out; }
const MAJ = [0, 4, 7], MIN = [0, 3, 7];
const GENRES = {
  happy: { bpm: 124, prog: [[60, MAJ], [67, MAJ], [69, MIN], [65, MAJ]], drums: 'four', lead: 'pluck', bass: 'sub', chords: 'saw', motif: [0, 4, 7, 9, 7, 4, 2, 4] },
  quirky: { bpm: 112, prog: [[60, MAJ], [65, MAJ], [67, MAJ], [60, MAJ]], drums: 'bounce', lead: 'marimba', bass: 'pizz', chords: null, motif: [0, 2, 4, 7, 4, 2, 0, -5] },
  chase: { bpm: 140, prog: [[57, MIN], [53, MAJ], [55, MAJ], [52, MIN]], drums: 'phonk', lead: 'bell', bass: '808', chords: 'saw', motif: [0, 3, 7, 3, 10, 7, 3, 2] },
  tension: { bpm: 130, prog: [[50, MIN], [50, MIN], [51, MAJ], [49, MAJ]], drums: 'trap', lead: null, bass: '808', chords: 'pad', motif: [] },
  lofi: { bpm: 84, prog: [[62, [0, 3, 7, 10]], [67, [0, 4, 7, 10]], [60, [0, 4, 7, 11]], [57, [0, 3, 7, 10]]], drums: 'boombap', lead: 'epiano', bass: 'sub', chords: 'epiano', motif: [7, 10, 12, 10, 7, 5, 3, 5] },
  chill: { bpm: 96, prog: [[60, [0, 4, 7, 11]], [57, [0, 3, 7, 10]], [65, [0, 4, 7, 11]], [67, [0, 4, 7, 10]]], drums: 'boombap', lead: 'bell', bass: 'sub', chords: 'epiano', motif: [12, 11, 7, 4, 7, 9, 7, 4] },
  space: { bpm: 100, prog: [[57, MIN], [53, MAJ], [60, MAJ], [55, MAJ]], drums: 'cine', lead: 'bell', bass: 'sub', chords: 'pad', motif: [0, 7, 12, 7, 15, 12, 7, 3] },
  sad: { bpm: 72, prog: [[57, MIN], [53, MAJ], [60, MAJ], [55, MAJ]], drums: null, lead: 'piano', bass: null, chords: 'piano', motif: [12, 11, 9, 7, 9, 7, 4, null] },
};
export const STYLES = Object.keys(GENRES);
export function render(style, dur, seed = 0) {
  s0 = 1000 + seed; const G = GENRES[style] || GENRES.quirky; const beat = 60 / (G.bpm * (1 + 0.02 * ((seed % 5) - 2))), bar = 4 * beat, tr = [0, 2, -3, 5, -2][seed % 5];
  const n = N(dur + 2); const drums = new Float32Array(n), bass = new Float32Array(n), mel = new Float32Array(n), ch = new Float32Array(n); const kicks = [];
  const nb = Math.ceil(dur / bar) + 1; const sum = arrs => { const o = new Float32Array(Math.max(...arrs.map(a => a.length))); for (const a of arrs) for (let i = 0; i < a.length; i++) o[i] += a[i]; return o; };
  for (let b = 0; b < nb; b++) { const t0 = b * bar; const [r0, q] = G.prog[b % G.prog.length]; const root = r0 + tr; const sec = b < 1 ? 'intro' : b % 8 === 7 ? 'break' : 'main'; const fr = q.map(i => hz(root + i));
    if (G.chords && sec !== 'break') { if (G.chords === 'saw') for (let k = 0; k < 4; k++) put(ch, sum(fr.map(f => supersaw(f, beat * 0.95, sec === 'main' ? 3000 : 2200, 0.06))), t0 + k * beat);
      else if (G.chords === 'pad') put(ch, pad(fr, bar), t0); else if (G.chords === 'epiano') for (const o of [0, 1.5, 2.5]) put(ch, sum(fr.map(f => epiano(f, beat * 1.4, 0.07))), t0 + o * beat);
      else put(ch, sum(fr.map((f, i) => piano(i ? f : f / 2, bar, 0.12))), t0); }
    if (G.bass) { const fb = hz(root - 24); if (G.bass === '808') for (const [o, d] of [[0, 1.5], [1.75, 0.75], [2.5, 1.5]]) put(bass, bass808(fb, d * beat, 0.5, o === 2.5 && b % 2 ? fb * 1.5 : null), t0 + o * beat);
      else if (G.bass === 'pizz') for (let k = 0; k < 8; k++) put(bass, pizz(k % 2 ? fb * 2 : fb * 3), t0 + k * beat / 2); else for (let k = 0; k < 4; k++) put(bass, subbass(fb, beat * 0.9), t0 + k * beat); }
    if (G.lead && sec === 'main') G.motif.forEach((m, k) => { if (m == null || (b % 2 && k >= 6)) return; const f = hz(root + 12 + m); put(mel, { pluck, marimba, bell, epiano: (x) => epiano(x, 0.6, 0.12), piano: (x) => piano(x, 1.0, 0.16) }[G.lead](f), t0 + k * beat / 2); });
    const dk = G.drums; if (dk && sec !== 'intro') { for (let k = 0; k < 16; k++) { const tt = t0 + k * beat / 4 + (dk === 'boombap' && k % 2 ? beat / 4 * 0.12 : 0), v = k % 4 === 0 ? 1 : 0.75;
        if (dk === 'four') { if (k % 4 === 0) { put(drums, kick(), tt); kicks.push(tt); } if (k % 8 === 4) put(drums, clap(), tt, 0.8); if (k % 4 === 2) put(drums, hat(true), tt, 0.5); else if (k % 2) put(drums, hat(), tt, 0.4 * v); }
        else if (dk === 'bounce') { if ([0, 6, 10].includes(k)) { put(drums, kick(0.8), tt, 0.8); kicks.push(tt); } if (k === 4 || k === 12) put(drums, snare(), tt, 0.55); if (k % 2 === 0) put(drums, shaker(), tt, v); }
        else if (dk === 'phonk' || dk === 'trap') { if ([0, 7, 10].includes(k)) { put(drums, kick(1.2), tt); kicks.push(tt); } if (k === 8) put(drums, clap(), tt, 0.9); if (dk === 'phonk' && [0, 3, 6, 10, 13].includes(k)) put(drums, cowbell(), tt, k ? 0.6 : 0.8); if (k % 2 === 0 || (b % 2 && k > 12)) put(drums, hat(), tt, 0.35 * v); }
        else if (dk === 'boombap') { if ([0, 7, 10].includes(k)) { put(drums, kick(0.8), tt, 0.85); kicks.push(tt); } if (k === 4 || k === 12) put(drums, snare(), tt, 0.5); if (k % 2 === 0) put(drums, hat(), tt, 0.25 * v); }
        else if (dk === 'cine') { if (k === 0 || k === 10) { put(drums, kick(0.9), tt, 0.7); kicks.push(tt); } if (k === 8) put(drums, snare(), tt, 0.4); } }
      if (b % 8 === 0 && b > 0) put(drums, crash(), t0, 0.8); } }
  const pump = new Float32Array(n).fill(1); for (const tt of kicks) { const i = Math.floor(tt * SR), m = Math.min(n - i, N(0.32)); for (let j = 0; j < m; j++) pump[i + j] = Math.min(pump[i + j], 1 - 0.55 * Math.exp(-j / SR * 14)); }
  const dl = delay(mel, beat * 0.75); for (let i = 0; i < n; i++) dl[i] += ch[i]; const mb = reverb(dl);
  const L = N(dur), out = new Float32Array(L); let rms = 0; for (let i = 0; i < L; i++) { out[i] = drums[i] * 0.95 + (bass[i] * 0.8 + mb[i]) * pump[i]; rms += out[i] * out[i]; }
  rms = Math.sqrt(rms / L) + 1e-9; const g = 0.14 / rms * 1.2; for (let i = 0; i < L; i++) out[i] = Math.tanh(out[i] * g) / 1.2; const f = N(0.03); for (let i = 0; i < f; i++) out[i] *= i / f; return out;
}
export function hook() { let ph = 0; const z = hp(noise(1.1), 3000); const r = gen(1.1, (t, i) => { ph += 2 * Math.PI * (250 + 2200 * (t / 1.1) ** 2) / SR; return Math.sin(ph) * (t / 1.1) ** 2 * 0.09 + z[i] * (t / 1.1) ** 3 * 0.12; });
  const out = new Float32Array(N(3.3)); put(out, r, 0); put(out, impact(), 1.1, 1.1); return out; }
export function impact() { let ph = 0; const z = hp(noise(1.6), 2500); return gen(1.6, (t, i) => { ph += 2 * Math.PI * (40 + 80 * Math.exp(-t * 10)) / SR; return Math.tanh(Math.sin(ph) * 2.5) * Math.exp(-t * 3) * 0.7 + z[i] * Math.exp(-t * 5) * 0.2; }); }
export function whoosh(d = 0.7) { const z = noise(d), n = z.length, out = new Float32Array(n); for (let k = 0; k < 6; k++) { const c = 600 + k * 880; const b = bp(z, c * 0.6, c); for (let i = (k * n / 6) | 0; i < ((k + 1) * n / 6) | 0; i++) out[i] = b[i]; }
  return mulf(lp(out, 6000), (t, i) => Math.sin(Math.PI * i / n) ** 2 * 0.45); }
