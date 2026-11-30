// ElevenLabs voices (optional, needs your own ElevenLabs API key). Each line is one request; the commas get small
// <break> pauses. Characters are matched to ElevenLabs' stock voices by name, then by gender/age labels.
import { log } from './config.js';

const BASE = process.env.ELEVEN_BASE || 'https://api.elevenlabs.io';
// preferred stock voices per character (first one found in your account wins), then a label fallback
const PREF = {
  kid: { names: ['Liam', 'Will', 'Charlie', 'Chris'], gender: 'male', age: 'young' },
  sister: { names: ['Jessica', 'Lily', 'Laura', 'Sarah'], gender: 'female', age: 'young' },
  friend: { names: ['Will', 'Charlie', 'Liam', 'Chris'], gender: 'male', age: 'young' },
  teacher: { names: ['Matilda', 'Alice', 'Sarah', 'River'], gender: 'female', age: 'middle' },
  mom: { names: ['Sarah', 'Laura', 'Matilda', 'Alice'], gender: 'female', age: 'middle' },
  dad: { names: ['Eric', 'Chris', 'Brian', 'Roger'], gender: 'male', age: 'middle' },
  grandpa: { names: ['Bill', 'George', 'Brian'], gender: 'male', age: 'old' },
  grandma: { names: ['Alice', 'Matilda', 'Charlotte'], gender: 'female', age: 'old' },
  imam: { names: ['Daniel', 'George', 'Brian', 'Bill'], gender: 'male', age: 'middle' },
  boss: { names: ['Roger', 'Brian', 'Eric'], gender: 'male', age: 'middle' },
  narrator: { names: ['Brian', 'Daniel', 'George', 'Eric'], gender: 'male', age: 'middle' },
  narrator_deep: { names: ['Brian', 'Bill', 'Adam'], gender: 'male', age: 'middle' }, narrator_uk: { names: ['George', 'Daniel', 'Lily'], gender: 'male', age: 'middle' }, narrator_f: { names: ['Matilda', 'Alice', 'Sarah'], gender: 'female', age: 'middle' },
};
const EMO = { // stability lower = more expressive
  shock: { stability: .3, style: .55 }, angry: { stability: .3, style: .6 }, scared: { stability: .3, style: .5 }, laugh: { stability: .3, style: .6 }, happy: { stability: .4, style: .45 },
  sad: { stability: .5, style: .4 }, cry: { stability: .35, style: .55 }, sleepy: { stability: .6, style: .2 }, nervous: { stability: .35, style: .45 } };

export class QuotaError extends Error {}
let voices = null;
async function req(cfg, path, opts = {}) {
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(BASE + path, { ...opts, headers: { 'xi-api-key': cfg.elevenKey, ...(opts.headers || {}) }, signal: AbortSignal.timeout(120000) }).catch(e => ({ ok: false, status: 0, _e: e }));
    if (r.ok) return r;
    let body = ''; try { body = await r.text(); } catch {}
    if (/quota_exceeded|insufficient|credits/i.test(body) || r.status === 402) throw new QuotaError('ElevenLabs credits used up for this month');
    if (r.status === 401 || r.status === 403) throw new QuotaError('ElevenLabs rejected the key (' + (body.match(/"message"\s*:\s*"([^"]+)/)?.[1] || r.status) + ')');
    if (attempt >= 4) throw new Error(`ElevenLabs error ${r.status || ''} ${(body || r._e?.message || '').slice(0, 160)}`);
    await new Promise(res => setTimeout(res, 3000 * attempt));
  }
}
export async function elevenInfo(cfg) {
  try { const s = await (await req(cfg, '/v1/user/subscription')).json(); return { used: s.character_count, limit: s.character_limit, tier: s.tier }; } catch { return null; }
}
export async function pickVoice(cfg, who) {
  if (cfg.elevenVoices?.[who]) return cfg.elevenVoices[who];
  if (!voices) voices = (await (await req(cfg, '/v1/voices')).json()).voices || [];
  const p = PREF[who] || PREF.kid; const first = n => n.split(/\s|-/)[0].toLowerCase();
  for (const n of p.names) { const v = voices.find(v => first(v.name) === n.toLowerCase()); if (v) return v.voice_id; }
  const lab = v => v.labels || {};
  const v = voices.find(v => lab(v).gender === p.gender && String(lab(v).age || '').startsWith(p.age)) || voices.find(v => lab(v).gender === p.gender) || voices[0];
  if (!v) throw new Error('No voices found in your ElevenLabs account'); return v.voice_id;
}
const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// one line -> Float32Array at 24 kHz
export async function elevenLine(cfg, who, text, emotion, speed = 1, prevText = '', nextText = '') {
  const id = await pickVoice(cfg, who); const e = EMO[emotion] || { stability: .45, style: .35 };
  const withBreaks = esc(text).replace(/([,;:])\s+/g, '$1 <break time="0.25s" /> ').replace(/([.!?…])\s+(?=\S)/g, '$1 <break time="0.4s" /> ').replace(/—\s*/g, '— <break time="0.3s" /> ');
  const body = { text: withBreaks, model_id: cfg.elevenModel || 'eleven_multilingual_v2', voice_settings: { stability: e.stability, similarity_boost: .8, style: e.style, use_speaker_boost: true, speed: Math.max(.7, Math.min(1.2, speed)) } };
  if (prevText) body.previous_text = prevText; if (nextText) body.next_text = nextText;
  const r = await req(cfg, `/v1/text-to-speech/${id}?output_format=pcm_24000`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'audio/pcm' }, body: JSON.stringify(body) });
  const b = Buffer.from(await r.arrayBuffer()); const n = b.length >> 1; const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = b.readInt16LE(i * 2) / 32768; return a;
}
export const ELEVEN_NAMES = Object.keys(PREF);
