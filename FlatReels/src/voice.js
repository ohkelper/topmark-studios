// Voices: Kokoro-82M (Apache-2.0) through sherpa-onnx. Kokoro reads exactly the words it is given, so the speech
// always matches the subtitles. Unknown words get pronunciations first (see lexicon.js).
// The older Kyutai Pocket TTS voice-cloning engine is still available with "voiceEngine": "pocket" in config.json.
import fs from 'node:fs';
import os from 'node:os';
import { createRequire } from 'node:module';
import { P, log } from './config.js';
import { loadLexicon, unknownWords, resolveWords, speakable } from './lexicon.js';
import { pronounce } from './ai.js';
import { elevenLine, elevenInfo, QuotaError } from './eleven.js';
import { minimaxLine } from './minimax.js';
import { hasVoiceover, splitVoiceover, voiceoverFile } from './ownvoice.js';
const require = createRequire(import.meta.url);
const so = require('sherpa-onnx-node');

const SR = 24000;
const REF_TEXT = { kid: "Wait, wait, wait! Are you serious right now? That's the coolest thing I've ever seen!", sister: "Oh my gosh, guess what? I found it! I told you it was under the couch!",
  friend: "Bro, no way! Okay, okay, listen. I have the best idea ever, trust me.", teacher: "Alright, everyone, eyes up here. Today we're learning something really amazing.",
  mom: "Sweetie, come here for a second. Did you finish your homework? Don't make me ask twice!", dad: "Hey buddy! Who wants pancakes? Nobody? Okay, more for me then.",
  grandpa: "Back in my day, we walked to school. Uphill! Both ways! And we liked it.", grandma: "Oh, my dear, look at you! You've grown so tall. Come, have some cookies.",
  imam: "Assalamu alaikum, everyone. Please take your seats, and let's begin with patience.", boss: "Listen up, team. I need those reports on my desk by five. No excuses.",
  narrator: "Did you know? This is one of the most surprising facts in the whole world.", narrator_deep: '', narrator_uk: '', narrator_f: '' };
const ALIAS = { student: 'kid', girl: 'sister', boy: 'kid', man: 'dad', woman: 'mom', oldman: 'grandpa', oldwoman: 'grandma' };
const EMO_SPEED = { shock: 1.08, angry: 1.06, scared: 1.08, nervous: 1.05, laugh: 1.04, happy: 1.02, determined: 1.02, sad: 0.9, cry: 0.88, sleepy: 0.86, think: 0.95, curious: 0.98, smug: 0.96, stare: 0.94 };
const PAUSE = { ',': 0.26, ';': 0.32, ':': 0.32, '.': 0.42, '!': 0.45, '?': 0.45, '…': 0.6, '—': 0.36 };
const NUMW = { zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12', hundred: '100', thousand: '1000', million: '1000000' };

// Kokoro speaker ids (v1.0): af_bella 2, af_heart 3, af_nicole 6, af_sky 10, am_fenrir 14, am_michael 16, am_onyx 17, am_puck 18, bf_emma 21, bm_george 26
const KVOICE = {
  kid: { mix: [[18, .55], [6, .45]], pitch: 1.07 }, sister: { mix: [[6, .6], [2, .4]], pitch: 1.06, speed: 1.02 }, friend: { mix: [[18, .7], [3, .3]], speed: 1.02 },
  teacher: { id: 3, speed: .98 }, mom: { id: 2 }, dad: { mix: [[14, .5], [16, .5]], speed: .98 }, grandpa: { mix: [[26, .7], [16, .3]], speed: .92, pitch: .96 },
  grandma: { id: 21, speed: .94 }, imam: { mix: [[16, .6], [26, .4]], speed: .95 }, boss: { id: 16, speed: .98 }, narrator: { id: 16, speed: 1.0 },
  // storytellers (FlatReels): blends are appended after the BlockReels ones
  narrator_deep: { mix: [[17, .6], [14, .4]], speed: .96, pitch: .97 }, narrator_uk: { id: 26, speed: .97 }, narrator_f: { mix: [[3, .7], [21, .3]], speed: 1.0 } };
const KDIR = () => P('models', 'kokoro');
// the full-precision model sounds cleaner; the older int8 build still works until setup upgrades it
const kokoroModel = () => ['model.onnx', 'model.int8.onnx'].map(f => P('models', 'kokoro', f)).find(f => fs.existsSync(f)) || null;
let tts = null, rec = null, kkey = '', ktokens = null;
// custom voices file: the blends go into slots 45+ (Chinese voices we never use)
function kokoroVoices() {
  const out = P('models', 'kokoro', 'voices-flatreels.bin'); /* own file: BlockReels rewrites voices-blockreels.bin with its own slots */ const src = P('models', 'kokoro', 'voices.bin');
  if (fs.existsSync(out) && fs.statSync(out).mtimeMs > fs.statSync(src).mtimeMs && fs.statSync(out).size === fs.statSync(src).size) return out;
  const b = fs.readFileSync(src); const v = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); const per = 510 * 256; let slot = 45;
  for (const k of Object.keys(KVOICE)) { const c = KVOICE[k]; if (!c.mix) continue; c.id = slot++; const dst = c.id * per;
    for (let i = 0; i < per; i++) { let x = 0; for (const [id, w] of c.mix) x += v[id * per + i] * w; v[dst + i] = x; } }
  fs.writeFileSync(out, Buffer.from(v.buffer)); return out;
}
function loadKokoro(cfg) {
  const M = KDIR(); const extra = `${M}/lexicon-extra.txt`; if (!fs.existsSync(extra)) fs.writeFileSync(extra, '');
  const key = fs.statSync(extra).mtimeMs + ':' + fs.statSync(extra).size; if (tts && kkey === key) return; kkey = key;
  const vfile = kokoroVoices(); let slot = 45; for (const k of Object.keys(KVOICE)) if (KVOICE[k].mix) KVOICE[k].id = slot++;
  const threads = cfg.threads || Math.max(1, Math.min(8, os.cpus().length));
  const lex = fs.readFileSync(extra, 'utf8').trim() ? `${extra},${M}/lexicon-us-en.txt` : `${M}/lexicon-us-en.txt`;
  if (kokoroModel().endsWith('int8.onnx')) log('  (using the smaller voice model; run setup or click "Download now" for the clearer full-quality voices)');
  tts = new so.OfflineTts({ model: { kokoro: { model: kokoroModel(), voices: vfile, tokens: `${M}/tokens.txt`, lexicon: lex }, numThreads: threads, debug: false }, maxNumSentences: 1 });
}
// find words Kokoro does not know and give them pronunciations before recording
async function prepareWords(cfg, texts) {
  const M = KDIR(); const lex = loadLexicon(`${M}/lexicon-us-en.txt`);
  if (!ktokens) ktokens = new Set(fs.readFileSync(`${M}/tokens.txt`, 'utf8').split('\n').map(l => l.split(' ')[0]).filter(Boolean));
  const extra = new Map(); try { for (const l of fs.readFileSync(`${M}/lexicon-extra.txt`, 'utf8').split('\n')) { const i = l.indexOf(' '); if (i > 0) extra.set(l.slice(0, i), 1); } } catch {}
  const words = unknownWords(texts, lex).filter(w => !extra.has(w)); if (!words.length) return;
  log(`  learning ${words.length} new word(s): ${words.slice(0, 12).join(', ')}${words.length > 12 ? '…' : ''}`);
  const r = await resolveWords(words, lex, ktokens, cfg.apiKey ? ws => pronounce(cfg, ws) : null, `${M}/lexicon-extra.txt`);
  if (r.byRules.length) log(`  guessed from spelling: ${r.byRules.join(', ')}`);
}
function kokoroPhrase(text, name, speed) {
  const c = KVOICE[name] || KVOICE.kid; const pitch = c.pitch || 1; const sp = speed * (c.speed || 1);
  const out = tts.generate({ text: speakable(text), sid: c.id, speed: sp / pitch });
  let a = out.samples; if (out.sampleRate !== SR) a = resample(a, out.sampleRate, SR);
  if (pitch !== 1) a = resample(a, SR * pitch, SR); // play faster = higher voice; the speed was lowered above to keep the timing
  const [i, j] = voicedSpan(a); return a.slice(Math.max(0, i - 300), Math.min(a.length, j + 900));
}

function load(cfg) {
  if ((cfg.voiceEngine || 'kokoro') !== 'pocket') {
    if (!kokoroModel()) throw new Error('The new voice model is missing. Run setup (in the FlatReels window: "Download now", or: node bin/flatreels.js setup)');
    return loadKokoro(cfg);
  }
  if (tts) return;
  const M = P('models');
  if (!fs.existsSync(`${M}/pocket/lm_main.onnx`)) throw new Error('Voice model missing. Run:  node bin/flatreels.js setup');
  const threads = cfg.threads || Math.max(1, Math.min(8, os.cpus().length));
  const f = n => `${M}/pocket/${n}`;
  tts = new so.OfflineTts({ model: { pocket: { lmFlow: f('lm_flow.onnx'), lmMain: f('lm_main.onnx'), encoder: f('encoder.onnx'), decoder: f('decoder.onnx'), textConditioner: f('text_conditioner.onnx'), vocabJson: f('vocab.json'), tokenScoresJson: f('token_scores.json') }, numThreads: threads } });
  if (fs.existsSync(`${M}/asr/base.en-tokens.txt`)) rec = new so.OfflineRecognizer({ modelConfig: { whisper: { encoder: `${M}/asr/base.en-encoder.int8.onnx`, decoder: `${M}/asr/base.en-decoder.int8.onnx` }, tokens: `${M}/asr/base.en-tokens.txt`, numThreads: threads } });
}
const refs = {};
function ref(name) { if (!refs[name]) { const w = so.readWave(P('assets', 'voices', `${name}.wav`)); refs[name] = { audio: w.samples, sr: w.sampleRate, text: REF_TEXT[name] }; } return refs[name]; }

function heard(a) { const b = resample(a, SR, 16000); const pad = new Float32Array(b.length + 16000); pad.set(b, 8000); const st = rec.createStream(); st.acceptWaveform({ samples: pad, sampleRate: 16000 }); rec.decode(st); return rec.getResult(st).text || ''; }
function sim(a, b) { // normalised similarity of two short strings
  if (a === b) return 1; const m = a.length, n = b.length; if (!m || !n) return 0; const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]); for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1])); return 1 - d[m][n] / Math.max(m, n); }
function wer(ref, hyp) {
  const norm = t => t.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).map(w => NUMW[w] || w); const r = norm(ref), h = norm(hyp); if (!r.length) return 0;
  const same = (x, y) => x === y || (Math.min(x.length, y.length) > 4 && sim(x, y) >= 0.8);
  const D = Array.from({ length: r.length + 1 }, (_, i) => Array.from({ length: h.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= r.length; i++) for (let j = 1; j <= h.length; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (same(r[i - 1], h[j - 1]) ? 0 : 1));
  return D[r.length][h.length] / r.length + (h.length && !same(r[0], h[0]) ? 0.3 : 0); }
function voicedSpan(a, th = 0.008) { let i = 0, j = a.length - 1; while (i < j && Math.abs(a[i]) < th) i++; while (j > i && Math.abs(a[j]) < th) j--; return [i, j]; }

function phrase(text, name, speed) {
  const R = ref(name); const words = text.split(/\s+/).length, maxDur = 0.9 + 0.62 * words / speed; let best = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    const out = tts.generate({ text, generationConfig: { referenceAudio: R.audio, referenceSampleRate: R.sr, referenceText: R.text, speed } });
    let a = out.samples; if (out.sampleRate !== SR) a = resample(a, out.sampleRate, SR);
    const [i, j] = voicedSpan(a); const dur = (j - i) / SR;
    const e = rec ? wer(text, heard(a)) : 0; const score = e + (dur > maxDur || dur < 0.15 ? 2 : 0);
    if (!best || score < best.score) best = { score, a };
    if (score <= 0.12) break;
  }
  if (best.score >= 1) log(`    (kept best take for: "${text}")`);
  const [i, j] = voicedSpan(best.a); return best.a.slice(Math.max(0, i - 300), Math.min(best.a.length, j + 900));
}
function resample(a, from, to) { const r = from / to, n = Math.floor(a.length / r), o = new Float32Array(n); for (let k = 0; k < n; k++) { const x = k * r, i = Math.floor(x), f = x - i; o[k] = (a[i] || 0) * (1 - f) + (a[i + 1] || 0) * f; } return o; }
function phrases(text) {
  text = text.replace(/\.\.\./g, '…').replace(/ - /g, ' — ');
  const segs = (text.match(/[^,;:.!?…—]+[,;:.!?…—"')]*/g) || [text]).map(s => s.trim()).filter(s => s.replace(/[\s,;:.!?…—]/g, ''));
  const merged = []; for (const s of segs) { if (merged.length && (merged[merged.length - 1].split(/\s+/).length < 3 || s.split(/\s+/).length < 2)) merged[merged.length - 1] += ' ' + s; else merged.push(s); } return merged;
}
// Kokoro gets whole sentences, so the intonation flows across commas (cutting at every comma made each piece sound
// like its own flat little sentence). Very short sentences ("No." "Wait!") stay attached to their neighbour.
function sentences(text) {
  text = text.replace(/\.\.\./g, '…').replace(/ - /g, ' — ');
  const segs = (text.match(/[^.!?…]+[.!?…]+["')]*|[^.!?…]+$/g) || [text]).map(s => s.trim()).filter(s => s.replace(/[\s,;:.!?…—]/g, ''));
  const merged = []; for (const s of segs) { if (merged.length && s.split(/\s+/).length < 2) merged[merged.length - 1] += ' ' + s; else merged.push(s); } return merged;
}
// Studio polish for each recorded line: remove rumble (80 Hz high-pass), even out loud/quiet words with a gentle
// compressor, then bring every line to the same loudness with a soft peak ceiling, so no line is too quiet or too hot.
function polish(s) {
  const out = new Float32Array(s.length); const rc = 1 / (2 * Math.PI * 80), dt = 1 / SR, al = rc / (rc + dt); let px = 0, py = 0;
  for (let i = 0; i < s.length; i++) { py = al * (py + s[i] - px); px = s[i]; out[i] = py; }
  const att = Math.exp(-1 / (0.005 * SR)), rel = Math.exp(-1 / (0.12 * SR)), th = 0.18, ratio = 2.5; let env = 0;
  for (let i = 0; i < out.length; i++) { const x = Math.abs(out[i]); env = x > env ? att * env + (1 - att) * x : rel * env + (1 - rel) * x;
    if (env > th) out[i] *= Math.pow(env / th, 1 / ratio - 1); }
  const win = Math.round(0.03 * SR); let e2 = 0, cnt = 0; for (let i = 0; i + win <= out.length; i += win) { let w = 0; for (let k = i; k < i + win; k++) w += out[k] * out[k]; w /= win; if (w > 1e-5) { e2 += w; cnt++; } }
  const rms = cnt ? Math.sqrt(e2 / cnt) : 0; if (!rms) return out; const g = 0.12 / rms;
  for (let i = 0; i < out.length; i++) { const y = out[i] * g; out[i] = Math.abs(y) < 0.6 ? y : Math.sign(y) * (0.6 + 0.2 * Math.tanh((Math.abs(y) - 0.6) / 0.2)); }
  return out;
}
const pauseAfter = p => { for (let i = p.length - 1; i >= 0; i--) if (PAUSE[p[i]] !== undefined) return PAUSE[p[i]]; return 0.2; };

export function writeWav(file, a, sr) { const b = Buffer.alloc(44 + a.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + a.length * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(a.length * 2, 40);
  for (let i = 0; i < a.length; i++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(a[i] * 32767))), 44 + i * 2); fs.writeFileSync(file, b); }
export function readWav(file) { const w = so.readWave(file); return w.sampleRate === SR ? w.samples : resample(w.samples, w.sampleRate, SR); }

// Record every line of a screenplay -> <dir>/lines/NNN.wav + <dir>/voice.json (durations + 30 fps mouth envelopes)
export async function recordVoices(cfg, dir, { only = null } = {}) {
  if (hasVoiceover(dir)) return ownVoices(dir); // the user's own recording wins over any AI voice
  let engine = cfg.voiceEngine || 'kokoro';
  if (engine === 'elevenlabs') {
    if (!cfg.elevenKey) { log('  no ElevenLabs key set, using the free Kokoro voice'); engine = 'kokoro'; }
    else { const info = await elevenInfo(cfg); if (info) log(`  ElevenLabs: ${info.used.toLocaleString()} of ${info.limit.toLocaleString()} credits used this month`);
      try { return await recordAll(cfg, dir, only, 'elevenlabs'); }
      catch (e) { if (!(e instanceof QuotaError)) throw e; log(`  ${e.message}. Using the free Kokoro voice for this video instead.`); engine = 'kokoro'; } }
  }
  if (engine === 'minimax') {
    if (!cfg.minimaxKey) { log('  no MiniMax key set, using the free Kokoro voice'); engine = 'kokoro'; }
    else try { return await recordAll(cfg, dir, only, 'minimax'); }
    catch (e) { if (!(e instanceof QuotaError)) throw e; log(`  ${e.message}. Using the free Kokoro voice for this video instead.`); engine = 'kokoro'; }
  }
  return recordAll(cfg, dir, only, engine);
}

async function recordAll(cfg, dir, only, engine) {
  const sp = JSON.parse(fs.readFileSync(`${dir}/screenplay.json`, 'utf8')); const kokoro = engine === 'kokoro', eleven = engine === 'elevenlabs', mini = engine === 'minimax', cloud = eleven || mini;
  const c2 = { ...cfg, voiceEngine: cloud ? 'kokoro' : engine };
  if (kokoro) { if (!kokoroModel()) load(c2); await prepareWords(cfg, sp.scenes.flatMap(s => s.beats.filter(b => b.line).map(b => b.line.text))); }
  if (!cloud) load(c2);
  fs.mkdirSync(`${dir}/lines`, { recursive: true });
  const lines = sp.scenes.flatMap(s => s.beats.filter(b => b.line).map(b => b.line)); const out = [];
  // reuse lines that were already recorded with the same text and voice
  let prev = []; try { prev = JSON.parse(fs.readFileSync(`${dir}/voice.json`, 'utf8')).keys || []; } catch {}
  const voiceOf = ln => { if (ln.who === 'narrator') return sp.narrator || 'narrator'; const c = sp.cast[ln.who] || {}; let n = c.voice || c.preset || 'kid'; n = ALIAS[n] || n; return REF_TEXT[n] !== undefined || KVOICE[n] ? n : 'kid'; };
  const keyOf = ln => `${{ kokoro: 'k3', elevenlabs: 'e2', minimax: 'm1', pocket: 'p' }[engine]}|${voiceOf(ln)}|${ln.emotion}|${ln.text}`;
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    const file = `${dir}/lines/${String(i).padStart(3, '0')}.wav`; let s;
    if (fs.existsSync(file) && ((only && !only.includes(i)) || (!only && prev[i] === keyOf(ln)))) s = readWav(file);
    else {
      const name = voiceOf(ln);
      const speed = EMO_SPEED[ln.emotion] || 1; const parts = [];
      if (cloud) { const a = mini ? await minimaxLine(cfg, name, ln.text, ln.emotion, speed) : await elevenLine(cfg, name, ln.text, ln.emotion, speed, lines[i - 1]?.text || '', lines[i + 1]?.text || ''); const [x, y] = voicedSpan(a); parts.push(a.slice(Math.max(0, x - 300), Math.min(a.length, y + 900))); }
      else { const ps = kokoro ? sentences(ln.text) : phrases(ln.text);
        ps.forEach((p, k) => { parts.push(kokoro ? kokoroPhrase(p, name, speed) : phrase(p, name, speed)); if (k < ps.length - 1) parts.push(new Float32Array(Math.round(SR * pauseAfter(p)))); }); }
      const n = parts.reduce((a, p) => a + p.length, 0); s = new Float32Array(n); let o = 0; for (const p of parts) { s.set(p, o); o += p.length; }
      const f = Math.floor(0.01 * SR); for (let k = 0; k < f; k++) s[k] *= k / f; for (let k = 0; k < 4 * f; k++) s[s.length - 1 - k] *= k / (4 * f);
      if (cloud || kokoro) { s = polish(s); for (let k = 0; k < f; k++) s[k] *= k / f; }
      else { let m = 0; for (const x of s) m = Math.max(m, Math.abs(x)); if (m) for (let k = 0; k < s.length; k++) s[k] = s[k] / m * 0.8; }
      writeWav(file, s, SR); log(`  voice ${i + 1}/${lines.length} ${ln.who}: ${(s.length / SR).toFixed(1)}s  "${ln.text.slice(0, 50)}"`);
    }
    const hop = SR / 30, env = []; for (let j = 0; j < s.length; j += hop) { let e = 0, c = 0; for (let k = j; k < Math.min(s.length, j + hop); k++) { e += s[k] * s[k]; c++; } env.push(Math.sqrt(e / Math.max(1, c))); }
    const mx = Math.max(...env, 1e-6); out.push({ dur: +(s.length / SR).toFixed(3), env: env.map(e => +(e / mx).toFixed(3)) });
  }
  fs.writeFileSync(`${dir}/voice.json`, JSON.stringify({ lines: out, keys: lines.map(keyOf), engine }));
  return out.reduce((a, o) => a + o.dur, 0);
}
export const VOICE_SR = SR;
export { sentences, polish }; // exported for tests

// cut the user's own recording into per-line clips (see ownvoice.js) and write voice.json like the AI voices do
function ownVoices(dir) {
  const sp = JSON.parse(fs.readFileSync(`${dir}/screenplay.json`, 'utf8')); const lines = sp.scenes.flatMap(s => s.beats.filter(b => b.line).map(b => b.line));
  log(`  using your own recording (${lines.length} paragraphs)`); const clips = splitVoiceover(dir, lines.map(l => l.text));
  fs.mkdirSync(`${dir}/lines`, { recursive: true }); const out = []; const stamp = fs.statSync(voiceoverFile(dir)).mtimeMs;
  clips.forEach((c, i) => { let s = polish(c.samples); const f = Math.floor(0.01 * SR); for (let k = 0; k < f && k < s.length; k++) { s[k] *= k / f; s[s.length - 1 - k] *= k / f; }
    writeWav(`${dir}/lines/${String(i).padStart(3, '0')}.wav`, s, SR);
    const hop = SR / 30, env = []; for (let j = 0; j < s.length; j += hop) { let e = 0, n = 0; for (let k = j; k < Math.min(s.length, j + hop); k++) { e += s[k] * s[k]; n++; } env.push(Math.sqrt(e / Math.max(1, n))); }
    const mx = Math.max(...env, 1e-6); out.push({ dur: +(s.length / SR).toFixed(3), env: env.map(e => +(e / mx).toFixed(3)) });
    log(`  paragraph ${i + 1}/${lines.length}: ${(s.length / SR).toFixed(1)}s  "${lines[i].text.slice(0, 44)}"`); });
  fs.writeFileSync(`${dir}/voice.json`, JSON.stringify({ lines: out, keys: lines.map(l => `own|${stamp}|${l.text}`), engine: 'own' }));
  return out.reduce((a, o) => a + o.dur, 0);
}
