// Your own voiceover: you read the script (one numbered paragraph per spoken beat, with a short pause between
// paragraphs). FlatReels converts the recording, finds the pauses, matches them to the paragraphs, and cuts it into
// the same per-line clips the AI voice would make, so everything after that (timing, captions, mixing) just works.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { log } from './config.js';
const require = createRequire(import.meta.url);
const SR = 24000;

export const voiceoverFile = dir => `${dir}/voiceover.wav`;
export const hasVoiceover = dir => fs.existsSync(voiceoverFile(dir));

// any audio file (mp3, m4a, wav, ogg...) -> 24 kHz mono wav in the project
export function importVoiceover(dir, file) {
  if (!fs.existsSync(file)) throw new Error('recording not found: ' + file);
  const ff = require('ffmpeg-static');
  const r = spawnSync(ff, ['-y', '-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-af', 'highpass=f=70', '-c:a', 'pcm_s16le', voiceoverFile(dir)], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('could not read that recording: ' + (r.stderr || '').trim().slice(0, 200));
  const n = (fs.statSync(voiceoverFile(dir)).size - 44) / 2; log(`  recording imported: ${(n / SR).toFixed(1)}s`); return n / SR;
}
export function removeVoiceover(dir) { if (hasVoiceover(dir)) fs.rmSync(voiceoverFile(dir)); }

function readPcm(file) { const b = fs.readFileSync(file); let o = 12; while (o < b.length - 8 && b.toString('ascii', o, o + 4) !== 'data') o += 8 + b.readUInt32LE(o + 4); o += 8; const n = (b.length - o) >> 1; const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = b.readInt16LE(o + i * 2) / 32768; return a; }

// split the recording into one clip per line; returns [{ samples }]
export function splitVoiceover(dir, texts) {
  const a = readPcm(voiceoverFile(dir)); const hop = SR / 100; const n = Math.floor(a.length / hop); const rms = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = i * hop; k < (i + 1) * hop; k++) s += a[k] * a[k]; rms[i] = Math.sqrt(s / hop); }
  const sorted = [...rms].sort((x, y) => x - y); const noise = sorted[Math.floor(n * 0.1)] || 0, loud = sorted[Math.floor(n * 0.9)] || 0.1;
  const th = noise + (loud - noise) * 0.12; const quiet = i => rms[i] < th;
  let s0 = 0; while (s0 < n && quiet(s0)) s0++; let s1 = n - 1; while (s1 > s0 && quiet(s1)) s1--; // speech start/end
  // pauses: runs of quiet frames of at least 0.2 s
  const gaps = []; for (let i = s0; i <= s1; i++) { if (!quiet(i)) continue; let j = i; while (j <= s1 && quiet(j)) j++; if (j - i >= 20) gaps.push({ c: (i + j) / 2, len: j - i }); i = j; }
  const N = texts.length; if (N === 1) return [{ samples: a.slice(Math.max(0, s0 * hop - 2400), Math.min(a.length, s1 * hop + 4800)) }];
  // where each boundary should roughly be, from the number of letters in each paragraph
  const w = texts.map(t => t.replace(/[^a-z0-9]/gi, '').length + 8); const tot = w.reduce((x, y) => x + y, 0); const span = s1 - s0;
  const want = []; let acc = 0; for (let i = 0; i < N - 1; i++) { acc += w[i]; want.push(s0 + span * acc / tot); }
  let cuts;
  if (gaps.length >= N - 1) { // pick N-1 pauses in order: close to where they should be, longer pauses preferred
    const G = gaps.length, K = N - 1, INF = 1e18; const cost = (k, g) => ((gaps[g].c - want[k]) / span) ** 2 * 400 - Math.min(gaps[g].len, 120) / 60;
    const D = Array.from({ length: K }, () => new Float64Array(G).fill(INF)), from = Array.from({ length: K }, () => new Int32Array(G).fill(-1));
    for (let g = 0; g < G; g++) D[0][g] = cost(0, g);
    for (let k = 1; k < K; k++) { let best = INF, bi = -1; for (let g = k; g < G; g++) { if (D[k - 1][g - 1] < best) { best = D[k - 1][g - 1]; bi = g - 1; } if (bi >= 0) { D[k][g] = best + cost(k, g); from[k][g] = bi; } } }
    let g = -1, bv = INF; for (let q = K - 1; q < G; q++) if (D[K - 1][q] < bv) { bv = D[K - 1][q]; g = q; }
    cuts = new Array(K); for (let k = K - 1; k >= 0; k--) { cuts[k] = gaps[g].c; g = from[k][g]; }
  } else { // not enough pauses: cut at the quietest moment near each expected spot
    log(`  only found ${gaps.length} pauses for ${N} paragraphs: cutting by length (pause a little longer between paragraphs next time)`);
    cuts = want.map(x => { let best = Math.round(x), bv = 1e9; for (let i = Math.round(x - 60); i <= Math.round(x + 60); i++) if (i > s0 && i < s1 && rms[i] < bv) { bv = rms[i]; best = i; } return best; });
  }
  const bounds = [s0, ...cuts, s1]; const out = [];
  for (let i = 0; i < N; i++) { let p = Math.floor(bounds[i]), q = Math.ceil(bounds[i + 1]); while (p < q && quiet(p)) p++; while (q > p && quiet(q)) q--;
    out.push({ samples: a.slice(Math.max(0, (p - 8) * hop), Math.min(a.length, (q + 14) * hop)) }); }
  return out;
}
