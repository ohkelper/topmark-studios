import * as MUS from './music.js';
// Procedural music + sound effects + voice mix, all generated in the browser (no samples, no licences).
// mixSoundtrack({total, lines:[{start, audio(24k Float32Array)}], music:[{style,from,to}], sfx:[{name,at,vol}]}) -> Float32Array @ 44.1 kHz
export const SR = 44100;
let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const hz = n => 440 * 2 ** ((n - 69) / 12);
const N = d => Math.max(1, Math.floor(SR * d));
const noise = n => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = gauss(); return a; };
// RBJ biquad (2nd-order Butterworth-ish, Q = 0.707)
function biquad(x, f, type) { const w = 2 * Math.PI * Math.min(f, SR * 0.45) / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * 0.7071);
  let b0, b1, b2; if (type === 'low') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; } else { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; }
  const a0 = 1 + al, a1 = -2 * c, a2 = 1 - al; const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; }
const lp = (x, f) => biquad(x, f, 'low'), hp = (x, f) => biquad(x, f, 'high');
function env(n, a, r) { const e = new Float32Array(n).fill(1); const na = Math.min(Math.floor(a * SR), n >> 1), nr = Math.min(Math.floor(r * SR), n >> 1);
  for (let i = 0; i < na; i++) e[i] = i / na; for (let i = 0; i < nr; i++) e[n - 1 - i] *= i / nr; return e; }
const gen = (d, fn) => { const n = N(d), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = fn(i / SR, i, n); return a; };
const mul = (a, b) => { for (let i = 0; i < a.length; i++) a[i] *= b[i]; return a; };
const scale = (a, g) => { for (let i = 0; i < a.length; i++) a[i] *= g; return a; };
const addInto = (out, s, at, g = 1) => { const i0 = Math.floor(at * SR); for (let i = 0; i < s.length && i0 + i < out.length; i++) if (i0 + i >= 0) out[i0 + i] += s[i] * g; return out; };
const chirp = (d, ffn, amp = 1) => { let ph = 0; return gen(d, t => { ph += 2 * Math.PI * ffn(t) / SR; return Math.sin(ph) * amp; }); };

function note(f, d, wave = 'square', vol = 0.2, duty = 0.5) { const s = gen(d, t => { const ph = (t * f) % 1; return wave === 'square' ? (ph < duty ? 1 : -1) : wave === 'tri' ? 4 * Math.abs(ph - 0.5) - 1 : wave === 'saw' ? 2 * ph - 1 : Math.sin(2 * Math.PI * f * t); });
  return scale(mul(s, env(s.length, 0.004, Math.min(0.04, d / 3))), vol); }
const kick = () => gen(0.12, t => Math.sin(2 * Math.PI * (120 * Math.exp(-t * 30) + 45) * t) * Math.exp(-t * 25) * 0.35);
const hat = () => { const n = N(0.03); return scale(mul(hp(noise(n), 6000), env(n, 0.001, 0.025)), 0.05); };

function seq(mix, mel, bas, bpm, a, b, { wave = 'square', vol = 0.11, bvol = 0.12, drums = true, g = 1 } = {}) {
  const beat = 60 / bpm / 2; let t = a, k = 0;
  while (t < b - 1e-6) { const n = mel[k % mel.length]; if (n != null) addInto(mix, note(hz(n), beat * 0.9, wave, vol, 0.25), t, g);
    if (bas) { const bn = bas[k % bas.length]; if (bn != null) addInto(mix, note(hz(bn), beat * 0.9, 'tri', bvol), t, g); }
    if (drums && k % 2 === 0) addInto(mix, hat(), t, g); if (drums && k % 4 === 0) addInto(mix, kick(), t, g); t += beat; k++; } }
function pad(mix, chords, bar, a, b, { vol = 0.12, arp = true, g = 1 } = {}) {
  let t0 = a, k = 0;
  while (t0 < b - 1e-6) { const ch = chords[k % chords.length]; const d = Math.min(bar, b - t0);
    const s = gen(d, t => ch.reduce((acc, n) => acc + Math.sin(2 * Math.PI * hz(n) * t + 0.3 * Math.sin(2 * Math.PI * 0.3 * t)), 0) / ch.length);
    addInto(mix, scale(mul(lp(s, 1200), env(s.length, Math.min(0.6, d / 3), Math.min(0.6, d / 3))), vol), t0, g);
    if (arp) for (let j = 0; j < 8; j++) { const at = t0 + j * bar / 8; if (at >= b) break; const n = ch[[0, 1, 2, 3, 2, 1, 2, 3][j] % ch.length] + 12; const f = hz(n);
      addInto(mix, gen(0.5, t => (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t)) * Math.exp(-t * 6) * 0.05), at, g); }
    t0 += bar; k++; } }
export const MUSIC = {
  chill: (m, a, b, g) => seq(m, [72, null, 76, 79, 76, null, 74, 72, 69, null, 72, 74, 76, 74, 72, null], [48, null, 48, null, 45, null, 45, null, 41, null, 41, null, 43, null, 43, null], 128, a, b, { g }),
  happy: (m, a, b, g) => seq(m, [79, 76, 79, 81, 79, 76, 72, 74, 76, 74, 72, 74, 76, null, 72, null], [48, 55, 48, 55, 53, 60, 53, 60, 55, 62, 55, 62, 48, 55, 48, 55], 140, a, b, { g }),
  chase: (m, a, b, g) => seq(m, [76, 76, 79, 76, 81, 79, 76, 74, 72, 72, 74, 76, 74, 72, 71, 74], [45, 57, 45, 57, 41, 53, 41, 53, 43, 55, 43, 55, 40, 52, 40, 52], 172, a, b, { bvol: 0.13, g }),
  space: (m, a, b, g) => pad(m, [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 66]], 2.4, a, b, { g }),
  lofi: (m, a, b, g) => pad(m, [[50, 57, 60, 65], [55, 59, 62, 65], [48, 55, 59, 64], [45, 52, 57, 60]], 2.8, a, b, { vol: 0.1, g }),
  sad: (m, a, b, g) => seq(m, [67, null, 64, null, 60, null, 62, null, 64, null, 60, null, 59, null, null, null], null, 70, a, b, { wave: 'tri', vol: 0.1, drums: false, g }),
  tension: (m, a, b, g) => { const d = b - a; const n = N(d); const s = new Float32Array(n); const z = noise(n); for (let i = 0; i < n; i++) s[i] = Math.sin(2 * Math.PI * 55 * i / SR) * 0.5 + z[i] * 0.3; addInto(m, scale(mul(lp(s, 200), env(n, 0.5, 0.5)), 0.35), a, g); },
};
const brass = (f, d, vol = 0.35) => { const s = gen(d, t => { const vib = 1 + 0.004 * Math.sin(2 * Math.PI * 5.5 * t); let v = 0; for (let h = 1; h < 8; h++) v += Math.sin(2 * Math.PI * f * h * t * vib) / h; return v; }); return scale(mul(lp(s, 1800), env(s.length, 0.02, 0.15)), vol); };
const sum = (d, parts) => { const out = new Float32Array(N(d)); for (const [o, s] of parts) addInto(out, s, o); return out; };
export const SFX = {
  whoosh: () => { const n = N(0.6); return mul(scale(hp(lp(noise(n), 3000), 300), 0.4), gen(0.6, (t, i, n) => Math.sin(Math.PI * i / n) ** 2)); },
  boom: () => { const s = chirp(1.0, t => 70 * Math.exp(-t * 1.6) + 38); for (let i = 0; i < s.length; i++) s[i] = Math.tanh(s[i] * 3) * Math.exp(-i / SR * 3.2) * 0.7; const c = hp(noise(N(0.02)), 1500); for (let i = 0; i < c.length; i++) s[i] += c[i] * (1 - i / c.length) * 0.42; return s; },
  scratch: () => { const s = chirp(0.35, t => 1800 * Math.exp(-t * 9) + 200, 0.5); const z = lp(noise(s.length), 2500); for (let i = 0; i < s.length; i++) s[i] += z[i] * 0.6; return scale(mul(s, env(s.length, 0.002, 0.1)), 0.55); },
  crickets: () => { const parts = []; for (let k = 0; k < 5; k++) for (let c = 0; c < 3; c++) parts.push([k * 0.18 + c * 0.04, gen(0.03, t => Math.sin(2 * Math.PI * 4600 * t) * Math.sin(Math.PI * t / 0.03) * 0.12)]); return sum(1.0, parts); },
  dundun: () => sum(2.2, [[0, brass(hz(50), 0.3)], [0.35, brass(hz(50), 0.3)], [0.7, brass(hz(46), 1.3)], [0.7, brass(hz(38), 1.3, 0.3)]]),
  chime: () => sum(0.9, [88, 92, 95].map((n, i) => [i * 0.07, gen(0.7, t => Math.sin(2 * Math.PI * hz(n) * t) * Math.exp(-t * 5) * 0.14)])),
  loading: () => sum(1.8, Array.from({ length: 7 }, (_, k) => [k * 0.24, note(hz(84 + (k % 2) * 2), 0.05, 'square', 0.05)])),
  bonk: () => { const z = lp(noise(N(0.35)), 3000); return gen(0.35, (t, i) => ((Math.sin(2 * Math.PI * 520 * t) + 0.6 * Math.sin(2 * Math.PI * 780 * t)) * Math.exp(-t * 18) + z[i] * Math.exp(-t * 60) * 0.7) * 0.7); },
  slide: () => { const s = chirp(0.7, t => 500 + 1400 * (t / 0.7) ** 1.5, 0.28); return mul(s, env(s.length, 0.02, 0.08)); },
  ding: () => gen(1.2, t => [1, 2.76, 5.4].reduce((a, k) => a + Math.sin(2 * Math.PI * 1760 * k * t) / k ** 1.5, 0) * Math.exp(-t * 4) * 0.25),
  trombone: () => sum(3.0, [[58, 0.45], [57, 0.45], [56, 0.45], [55, 1.4]].map(([n, d], i) => { let ph = 0; const s = gen(d, t => { const vib = 1 + (i === 3 ? 0.03 * Math.sin(2 * Math.PI * 6 * t) * (t / d) : 0.006 * Math.sin(2 * Math.PI * 5 * t)); ph += hz(n) * vib / SR; let v = 0; for (let h = 1; h < 10; h++) v += Math.sin(2 * Math.PI * h * ph) / h ** 0.9; return v; }); return [i * 0.5, scale(mul(lp(s, 1400), env(s.length, 0.03, 0.12)), 0.22)]; })),
  pop: () => gen(0.12, t => Math.sin(2 * Math.PI * (900 - 4000 * t) * t) * Math.exp(-t * 40) * 0.3),
  riser: () => { const s = chirp(1.5, t => 200 + 1600 * (t / 1.5) ** 2); const z = hp(noise(s.length), 2000); for (let i = 0; i < s.length; i++) { const u = i / s.length; s[i] = s[i] * u * 0.08 + z[i] * u * u * 0.08; } return s; },
  footsteps: () => sum(1.9, Array.from({ length: 6 }, (_, k) => { const z = lp(noise(N(0.12)), 400); return [k * 0.27, gen(0.12, (t, i) => Math.sin(2 * Math.PI * 70 * t) * Math.exp(-t * 35) * 0.5 + z[i] * Math.exp(-t * 40) * 0.3)]; })),
  run: () => sum(3.0, Array.from({ length: 22 }, (_, k) => { const z = lp(noise(N(0.05)), 1200); return [k * 0.13, gen(0.05, (t, i) => z[i] * Math.exp(-t * 80) * 0.25)]; })),
  heartbeat: () => sum(1.0, [0, 0.25].map(o => [o, gen(0.15, t => Math.sin(2 * Math.PI * 50 * t) * Math.exp(-t * 25) * 0.7)])),
  door: () => { const n = N(0.5); return mul(scale(lp(noise(n), 900), 0.5), gen(0.5, (t, i, n) => Math.sin(Math.PI * i / n))); },
  gulp: () => gen(0.25, t => Math.sin(2 * Math.PI * (300 - 500 * t) * t) * Math.exp(-t * 14) * 0.35),
  sparkle: () => sum(0.8, Array.from({ length: 6 }, (_, i) => [i * 0.06, gen(0.3, t => Math.sin(2 * Math.PI * hz(88 + i * 2) * t) * Math.exp(-t * 12) * 0.08)])),
  growl: () => { let ph = 0; const z = lp(noise(N(1.4)), 300); const s = gen(1.4, (t, i) => { ph += (60 + 25 * Math.sin(2 * Math.PI * 3.5 * t) + 15 * Math.sin(2 * Math.PI * 7.1 * t)) / SR; return Math.sin(2 * Math.PI * ph) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 9 * t)) + z[i] * 0.4; }); return scale(mul(lp(s, 500), env(s.length, 0.1, 0.4)), 0.8); },
  snore: () => { const z = lp(noise(N(1.6)), 250); return gen(1.6, (t, i) => z[i] * Math.sin(Math.PI * t / 1.6) ** 2 * (1 + 0.5 * Math.sin(2 * Math.PI * 28 * t)) * 0.5); },
  splash: () => { const n = N(0.5); const z = hp(lp(noise(n), 5000), 800); return gen(0.5, (t, i, n) => z[i] * Math.exp(-6 * i / n) * 0.35); },
};
SFX.boom = () => MUS.impact(); SFX.whoosh = () => MUS.whoosh();
export const MUSIC_STYLES = Object.keys(MUSIC), SFX_NAMES = Object.keys(SFX);

// resample 24 kHz voice -> 44.1 kHz (linear)
function resample(a, from) { const r = from / SR; const n = Math.floor(a.length / r); const o = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i * r, j = Math.floor(x), f = x - j; o[i] = (a[j] || 0) * (1 - f) + (a[j + 1] || 0) * f; } return o; }

const MAP = { chill: 'quirky', happy: 'happy', lofi: 'lofi', chase: 'chase', tension: 'tension', space: 'space', sad: 'sad', quirky: 'quirky' };
// background music level (was 0.85; the owner asked for quieter music so voices stand out). Sound effects are not affected.
const MUSIC_LEVEL = 0.32;
export function mixSoundtrack({ total, lines, music, sfx, drops = [], type = 'funny' }) {
  seed = 12345; const n = N(total + 0.05); const bed = new Float32Array(n), voice = new Float32Array(n);
  (music || []).forEach((m, k) => { let st = MAP[m.style] || 'quirky'; if (type === 'informative' && (st === 'quirky' || st === 'happy')) st = 'chill';
    const a = m.from, b = Math.min(total, m.to); const tr = MUS.render(st, b - a + 0.6, k + 3); const fo = N(0.4); for (let i = 0; i < tr.length; i++) { const j = Math.floor(a * SR) + i; if (j >= n) break; bed[j] += tr[i] * MUSIC_LEVEL * (i > tr.length - fo ? (tr.length - i) / fo : 1); }
    if (k > 0) { MUS.put(bed, MUS.whoosh(), a - 0.45, 0.9); MUS.put(bed, MUS.impact(), a, 0.6); } });
  MUS.put(bed, MUS.hook(), 0, 0.9);
  for (const d of drops) { const i = Math.floor(d.from * SR), j = Math.min(n, Math.floor(d.to * SR)), r = N(0.05); if (j - i > 2 * r) for (let x = i; x < j; x++) { const u = x - i, w = j - x; bed[x] *= u < r ? 1 - 0.88 * u / r : w < r ? 0.12 + 0.88 * (1 - w / r) : 0.12; } }
  for (const s of sfx || []) if (SFX[s.name]) addInto(bed, SFX[s.name](), s.at, s.vol || 1);
  for (const l of lines) if (l.audio) addInto(voice, resample(l.audio, l.sr || 24000), l.start);
  // duck the bed under the voice (150 ms moving average of |voice|)
  const win = N(0.15); let acc = 0; const out = new Float32Array(n);
  for (let i = 0; i < n; i++) { acc += Math.abs(voice[i]); if (i >= win) acc -= Math.abs(voice[i - win]); const a = acc / win; const duck = 1 - 0.8 * Math.min(1, a / 0.05); out[i] = Math.tanh((bed[i] * duck * 0.9 + voice[i]) * 1.05) * 0.92; }
  // gentle compressor + loudness normalise (~ -15 LUFS target approximated by RMS) + fade out
  let rms = 0; for (let i = 0; i < n; i++) rms += out[i] * out[i]; rms = Math.sqrt(rms / n) || 1; const g = Math.min(4, 0.16 / rms);
  let envv = 0; for (let i = 0; i < n; i++) { let x = out[i] * g; const ax = Math.abs(x); envv = ax > envv ? envv + (ax - envv) * 0.01 : envv * 0.9997; const over = Math.max(0, envv - 0.5); if (over > 0) x *= (0.5 + over * 0.5) / envv; out[i] = Math.max(-0.95, Math.min(0.95, x)); }
  const f = N(0.5); for (let i = 0; i < f && i < n; i++) out[n - 1 - i] *= i / f;
  return out;
}

// short preview of a single sfx / music style (for the editor buttons)
export function previewClip(kind, name) { seed = 99; if (kind === 'sfx') return SFX[name]?.() || new Float32Array(1); const m = new Float32Array(N(6)); (MUSIC[name] || MUSIC.lofi)(m, 0, 6, 1); return m; }

// per-line mouth envelope at 30 fps (what the lip-sync uses)
export function envelope(a, sr = 24000) { const hop = Math.floor(sr / 30); const e = []; for (let j = 0; j < a.length; j += hop) { let s = 0; const k = Math.min(a.length, j + hop); for (let i = j; i < k; i++) s += a[i] * a[i]; e.push(Math.sqrt(s / Math.max(1, k - j))); } const m = Math.max(...e, 1e-6); return e.map(x => +(x / m).toFixed(3)); }
