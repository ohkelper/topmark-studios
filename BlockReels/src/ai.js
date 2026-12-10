// Script writing with your own AI API key (Anthropic or OpenAI). No Claude Code / no Claude app involved.
import { SYSTEM_PROMPT, userPrompt, sanitize, wordCount } from '../shared/screenplay.js';
import { log } from './config.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
// the owner's own rules (Settings) are added to every request that writes or rewrites a script
const sys = cfg => SYSTEM_PROMPT + (cfg.customRules ? `\n\nTHE OWNER'S OWN RULES (follow them; where they clash with the style rules above, these win):\n${cfg.customRules}` : '');
// No key of your own? Scripts are written through the TopMark AI relay (relayUrl in config.json): a small server run by
// TopMark Studios that holds the studio's key and gives every PC a daily allowance. Only the prompts are sent, never files.
import os from 'node:os';
import crypto from 'node:crypto';
const installId = () => crypto.createHash('sha256').update(`${os.hostname()}|${os.userInfo().username}|topmark`).digest('hex').slice(0, 20);
export const RELAY_DEFAULT = 'https://topmark-ai.topmark-studios.workers.dev';
const relayOf = cfg => (cfg.relayUrl ?? RELAY_DEFAULT) || '';
export const canWrite = cfg => !!cfg.apiKey || !!relayOf(cfg);
async function relayChat(cfg, app, system, user, maxTokens, json) {
  let lastErr = null;
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const r = await fetch(relayOf(cfg), { method: 'POST', signal: AbortSignal.timeout(240000), headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app, install: installId(), system, user, maxTokens, json }) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 429 || r.status === 413) throw Object.assign(new Error(j.error || "Today's free AI allowance is used up. Try again tomorrow, or add your own key in Settings."), { fatal: true });
      if (!r.ok || typeof j.text !== 'string') throw new Error(j.error || `TopMark AI error ${r.status}`); return j.text;
    } catch (e) { if (e.fatal) throw e; lastErr = e; const wait = Math.min(90, 10 * 2 ** (attempt - 1)); log(`  AI request failed on TopMark AI (${e.message.slice(0, 120)}); trying again in ${wait}s…`); await sleep(wait * 1000); }
  }
  throw new Error('The TopMark AI service kept failing (' + (lastErr?.message || 'unknown') + '). Try again later.');
}
// Busy/overloaded servers are common: retry patiently, and on Gemini also try lighter fallback models.
const GEMINI_FALLBACK = ['gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3-flash-preview', 'gemini-flash-latest', 'gemini-flash-lite-latest'];
async function chat(cfg, system, user, maxTokens = 8000, { json = false } = {}) {
  if (!cfg.apiKey && relayOf(cfg)) return relayChat(cfg, 'blockreels', system, user, maxTokens, json);
  if (!cfg.apiKey) throw new Error('No AI key. Add your key in Settings (or turn on TopMark AI). In config.json ("apiKey") or set GEMINI_API_KEY / ANTHROPIC_API_KEY / OPENAI_API_KEY.');
  if (!cfg.model) throw new Error('Set "model" in config.json to the model you want to use.');
  /* Google's newest models are often overloaded while slightly older ones answer at once; the lite model goes last (its long JSON breaks more often) */
  const models = cfg.provider === 'gemini' ? [...new Set([cfg.model, ...(cfg.fallbackModels || GEMINI_FALLBACK)])] : [cfg.model];
  let lastErr = null;
  for (let attempt = 1; attempt <= 12; attempt++) {
    const model = models[(attempt - 1) % models.length]; if (!model) break;
    try {
      const signal = AbortSignal.timeout(240000);
      if (cfg.provider === 'gemini') {
        const gc = { maxOutputTokens: Math.max(16000, maxTokens * 2), temperature: 0.9 }; if (json) gc.responseMimeType = 'application/json';
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', signal, headers: { 'x-goog-api-key': cfg.apiKey, 'content-type': 'application/json' },
          body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: gc }) });
        const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error?.message || `Gemini error ${r.status}`); e.status = r.status; throw e; }
        const t = (j.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join(''); if (!t) throw new Error('Gemini returned no text (' + (j.candidates?.[0]?.finishReason || 'unknown') + ')'); return t;
      }
      if (cfg.provider === 'openai') {
        const r = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', signal, headers: { authorization: `Bearer ${cfg.apiKey}`, 'content-type': 'application/json' },
          body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_completion_tokens: maxTokens, ...(json ? { response_format: { type: 'json_object' } } : {}) }) });
        const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error?.message || `OpenAI error ${r.status}`); e.status = r.status; throw e; } return j.choices[0].message.content;
      }
      const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal, headers: { 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }) });
      const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error?.message || `Anthropic error ${r.status}`); e.status = r.status; throw e; }
      return (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
    } catch (e) {
      lastErr = e;
      if (e.status === 400 && /api key|API_KEY/i.test(e.message)) throw new Error('The API key was rejected: ' + e.message);
      if (e.status === 401 || e.status === 403) throw new Error('The API key was rejected: ' + e.message);
      if (e.status === 404 && models.length > 1) { models.splice(models.indexOf(model), 1); attempt--; continue; } /* model retired by Google: drop it */
      const round = Math.ceil(attempt / models.length), wait = attempt % models.length ? 1 : Math.min(120, 10 * 2 ** (round - 1)); /* busy: try the next model at once, back off after a full round */
      log(`  AI request failed on ${model} (${e.name === 'TimeoutError' ? 'no answer in 4 minutes' : e.message.slice(0, 120)}); trying again in ${wait}s…`); await sleep(wait * 1000);
    }
  }
  throw new Error('The AI service kept failing (' + (lastErr?.message || 'unknown') + '). Try again later.');
}
// models sometimes return almost-JSON: strip code fences, smart quotes and trailing commas before parsing
function parseLoose(text) {
  let t = String(text).replace(/```(?:json)?/g, '').trim(); const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a >= 0 && b > a) t = t.slice(a, b + 1);
  try { return JSON.parse(t); } catch {}
  t = t.replace(/[\u201c\u201d]/g, '"').replace(/[\u2018\u2019]/g, "'").replace(/,\s*([}\]])/g, '$1').replace(/}\s*{/g, '},{').replace(/]\s*\[/g, '],[').replace(/"\s*\n\s*"/g, '",\n"');
  return JSON.parse(t);
}

export async function writeScreenplay(cfg, idea, type = 'funny', avoid = []) {
  let note = avoid.length ? `\nDo NOT repeat these earlier videos: ${avoid.slice(-40).join('; ')}` : '';
  note += '\nLength rule: the spoken lines together must total 170-220 words (about 70 seconds). Count them before you answer. Use 8-14 beats with dialogue across 3-5 scenes.';
  let best = null, bestW = 0;
  for (let attempt = 1; attempt <= 6; attempt++) {
    // a short draft is not thrown away: send it back and ask for a longer version of the same story
    const ask = best ? `Here is a screenplay that is too short: only ${bestW} spoken words. Keep the same story, characters and sets, but make it longer: add 1-2 more scenes or beats and extend the lines so the spoken words total 170-220. Return the full JSON object.\n\n${JSON.stringify(best)}`
                     : userPrompt(idea, type) + note;
    const text = await chat(cfg, sys(cfg), ask, 12000, { json: true });
    try {
      const sp = sanitize(parseLoose(text), idea, type); const w = wordCount(sp);
      if (w >= 140) return sp;
      log(`  script too short (${w} words), asking for a longer version`);
      if (w > bestW) { best = sp; bestW = w; }
    } catch (e) { log('  script was not valid (' + e.message.slice(0, 100) + '), asking again'); }
  }
  if (best && bestW >= 110) { log(`  using the longest draft (${bestW} words)`); return best; }
  throw new Error('The AI did not return a usable script after 6 tries. Google may be very busy right now; try again in a while.');
}

// The renderer found collisions: ask the AI to restage the problem beats (different spots / gestures / shots).
export async function reviseForClipping(cfg, sp, issues) {
  const text = await chat(cfg, sys(cfg), `This screenplay renders with collisions (body parts or props passing through things):\n${issues.slice(0, 25).join('\n')}\n\nReturn the SAME story and dialogue as one JSON object, but restage the affected moments: use other spots, walk to {"near": id} instead of fixed spots, change or drop gestures near furniture, and avoid giving props to sitting characters.\n\n${JSON.stringify(sp)}`, 8000, { json: true });
  return sanitize(parseLoose(text), sp.prompt, sp.type);
}

export async function pickTopics(cfg, history) {
  const text = await chat(cfg, 'You plan YouTube Shorts for a family-friendly channel of animated blocky-character stories. Reply with JSON only.',
    `Pick today's two videos: one "funny" (relatable kid/family/school comedy) and one "informative" (a surprising, well-established fact explained by a teacher, with real numbers).\nThey must be different from all of these earlier videos:\n${history.slice(-60).map(h => '- ' + h).join('\n') || '(none yet)'}\nReply exactly as {"funny": "one-sentence idea", "informative": "one-sentence topic"}`, 600, { json: true });
  const j = parseLoose(text); return { funny: String(j.funny), informative: String(j.informative) };
}

export async function writeUploadText(cfg, sp) {
  const text = await chat(cfg, 'You write YouTube Shorts metadata. Reply with JSON only.', `Keep it plain, specific and honest: no clickbait, no ALL CAPS, at most one emoji, and none of the words incredible, insane, mind-blowing, fascinating or journey. Write a title (max 70 chars), a 2-3 sentence description ending with "#shorts" and 2 relevant hashtags, and 12 tags for this video script:\n${JSON.stringify({ title: sp.title, type: sp.type, lines: sp.scenes.flatMap(s => s.beats.filter(b => b.line).map(b => b.line.text)) })}\nReply as {"title": "...", "description": "...", "tags": ["..."]}`, 800, { json: true });
  const m = parseLoose(text); m.description = String(m.description || '').trim() + '\n\nA TopMark Studios production.'; return m;
}

// Pronunciations for words the voice dictionary does not know (names, Islamic terms, slang)
export async function pronounce(cfg, words) {
  const text = await chat(cfg, 'You are a pronunciation dictionary for an American-English text-to-speech voice.',
    `Give the American English IPA pronunciation of each word, as it is normally said (names and Arabic/Urdu terms the way English-speaking Muslims say them). Mark the main stress with ˈ.\nWords: ${words.slice(0, 80).join(', ')}\nReply as one JSON object: {"word": "ipa", ...}`, 2000, { json: true });
  return parseLoose(text);
}
