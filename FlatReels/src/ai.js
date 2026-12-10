// Script writing with your own AI API key (Anthropic or OpenAI). No Claude Code / no Claude app involved.
import { SYSTEM_PROMPT, userPrompt, sanitize, wordCount, LENGTH } from '../shared/screenplay.js';
import { log } from './config.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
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
  if (!cfg.apiKey && relayOf(cfg)) return relayChat(cfg, 'flatreels', system, user, maxTokens, json);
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

// the owner's own rules (Settings) are added to every request that writes or rewrites a script
const sys = cfg => SYSTEM_PROMPT + (cfg.customRules ? `\n\nTHE OWNER'S OWN RULES (follow them; where they clash with the style rules above, these win):\n${cfg.customRules}` : '');
const SCRIPT_MODE = `\n\nThis is the owner's OWN script, not an idea. Follow it exactly: use every VOICE / narration line word for word and in order as the narrator's lines (split long ones into several beats, never reword, add or drop sentences). Use the style notes and the VISUAL / ON SCREEN notes to choose sets, characters, actions, emotions and the big on-screen text, staged with what this engine can draw. One scene per scene of the script. Ignore any length rule.

DRAWN SCENES. When a scene's VISUAL can't be shown with the sets and characters (a map, a landscape, nature, weather, a diagram, objects, any place not in the set list), give that scene "draw" instead of a set, and no cast, "do" or "say". Draw exactly what the VISUAL describes.
"draw": {"sky": "day|dusk|dawn|night|black|paper|space|#hex", "base": "previous" (optional: start from the previous scene's picture, e.g. to keep the same map), "view": [{"beat": 0, "zoom": 1}, {"beat": 1, "zoom": 2.5, "place": "Aswan"}, {"beat": 3, "zoom": 1, "x": 0.5, "y": 0.5}] (camera zooms and pans, each move starting on that beat; zoom in on what each sentence talks about, then pull back; if you leave it out the camera zooms to each new item by itself), "items": [... drawn back to front]}
Positions: "x", "y" are fractions of the frame (0..1, y goes down; a ground line is usually at y 0.6-0.8). With a map in the picture use real places instead: "place": "Cairo" together with "at": [lon, lat] (always give both for cities, mountains and passes); lines and areas use "lonlat": [[lon, lat], ...] with real coordinates, 8-30 points following the real course or shape.
Any item can have: "show" (the beat it appears on, default 0), "hide" (the beat it goes), "anim": "pop|fade|grow|draw|slide" ("draw" = a line drawing itself), "s" (size, 1 = normal), "color": "#hex", "id".
Kinds:
- bands across the frame ("y" = top edge, "h" = height): ground, sea, field, mountains ("snow": true/false, "n" peaks), hills, dunes, city (skyline), forest ("tree": pine|round|palm, "n").
- map: {"kind": "map", "countries": ["Egypt"], "colors": {"Egypt": "#f7e7b4"}, "labels": false}: real country outlines; neighbours are drawn faded; "focus": [...] picks what fills the frame (countries, or cities/places to zoom the map around them).
- zone (a filled region of the map: "area": "north|south|east|west|center|northwest|northeast|southwest|southeast|all" fills that part of the highlighted country edge to edge, cut to its real border - use this for landform or climate regions; or lonlat with 10-30 points for an exact shape; "label"), river ("name": "Nile" draws the real river course from map data, so prefer a name over lonlat for real rivers; "label", "w" width), road / line / arrow (lonlat or points, "label", "dashed", "w"), shape (a polygon), pin ("place" + "label"), label ("text", "size"), banner (a big on-screen text card: "text", "y"), circle ("r", "label"), rect ("w", "h", "label").
- things standing at x, y (y = where they touch the ground): tree ("type": pine|round|palm|bare), tent, house, hut, tower, building, rock, bush, cloud, sun, moon, campfire, boat, camel, sheep, goat, bird, birds ("n"), fish, flag, waterfall, drop (a water drop), person ("preset", "role", "pose": stand|wave|point|cheer|sit, "face": left|right, "emotion").
- weather: snow, rain.
- movement: "move": {"along": "<a river name like \"Nile\", or the id of a line>", "from": beat, "to": beat, "start": 0..1, "end": 0..1} (or "lonlat"/"points" for its own path), e.g. a drop that follows a river; "start"/"end" let it continue from where the last scene left it.
Show each ON SCREEN text as a banner. Keep any colours the script fixes the same in every scene. A drawn scene still has its narrator beats with the VOICE lines, and "beat" numbers count this scene's beats from 0.`;
export async function writeScreenplay(cfg, idea, type = 'story', avoid = [], { script = false } = {}) {
  const [lo, hi] = LENGTH.words;
  if (script) { // the owner's script: one attempt per try, no length targets, keep every scene
    for (let attempt = 1; attempt <= 4; attempt++) {
      try { const raw = parseLoose(await chat(cfg, sys(cfg), userPrompt(idea, type) + SCRIPT_MODE, 32000, { json: true })); raw.ownScript = true; return sanitize(raw, idea, type); }
      catch (e) { log('  script was not valid (' + e.message.slice(0, 100) + '), asking again'); } }
    throw new Error('The AI could not turn your script into scenes after 4 tries. Try again in a while.'); }
  let note = avoid.length ? `
Do NOT repeat these earlier videos: ${avoid.slice(-40).join('; ')}` : '';
  note += `
Length rule: the narration plus any "say" lines must total ${lo}-${hi} spoken words (2-3 minutes). Count them before you answer.`;
  let best = null, bestW = 0;
  for (let attempt = 1; attempt <= 6; attempt++) {
    // a short draft is not thrown away: send it back and ask for a longer version of the same story
    const ask = best ? `Here is a narrated screenplay that is too short: only ${bestW} spoken words. Keep the same story, characters and sets, but make it longer: add more beats (and scenes if it helps) so the spoken words total ${lo}-${hi}. Return the full JSON object.

${JSON.stringify(best)}`
                     : userPrompt(idea, type) + note;
    const text = await chat(cfg, sys(cfg), ask, 16000, { json: true });
    try {
      const sp = sanitize(parseLoose(text), idea, type); const w = wordCount(sp);
      if (w >= lo - 40) return sp;
      log(`  script too short (${w} words), asking for a longer version`);
      if (w > bestW) { best = sp; bestW = w; }
    } catch (e) { log('  script was not valid (' + e.message.slice(0, 100) + '), asking again'); }
  }
  if (best && bestW >= 170) { log(`  using the longest draft (${bestW} words)`); return best; }
  throw new Error('The AI did not return a usable script after 6 tries. Google may be very busy right now; try again in a while.');
}

// The voiced video is too short or too long: ask for the same story at the right length.
export async function extendScreenplay(cfg, sp, seconds, targetSeconds) {
  const need = Math.ceil((targetSeconds + 8 - seconds) * 2.7) + 10; // ~2.7 spoken words per second
  const text = await chat(cfg, sys(cfg), `This narrated screenplay is only ${seconds.toFixed(0)} seconds long once voiced, but it should be about ${targetSeconds + 10} seconds. Keep the same story, characters, sets and every existing beat, but ADD about ${need} more spoken words: add new beats (and a scene if it helps) that deepen the story and build to a stronger ending. Return the full JSON object.

${JSON.stringify(sp)}`, 16000, { json: true });
  const out = sanitize(parseLoose(text), sp.prompt, sp.type); if (wordCount(out) <= wordCount(sp)) throw new Error('the longer version was not longer'); return out;
}
export async function shortenScreenplay(cfg, sp, seconds, maxSeconds) {
  const cut = Math.ceil((seconds - maxSeconds + 12) * 2.7);
  const text = await chat(cfg, sys(cfg), `This narrated screenplay is ${seconds.toFixed(0)} seconds long once voiced, but the maximum is ${maxSeconds} seconds. Keep the same story, characters and sets, but REMOVE about ${cut} spoken words: tighten sentences and drop the weakest beats, keeping the hook and the ending. Return the full JSON object.

${JSON.stringify(sp)}`, 16000, { json: true });
  const out = sanitize(parseLoose(text), sp.prompt, sp.type); if (wordCount(out) >= wordCount(sp)) throw new Error('the shorter version was not shorter'); return out;
}

// The renderer found collisions: ask the AI to restage the problem beats (different spots / gestures / shots).
export async function reviseForClipping(cfg, sp, issues) {
  const text = await chat(cfg, sys(cfg), `This screenplay renders with collisions (body parts or props passing through things):\n${issues.slice(0, 25).join('\n')}\n\nReturn the SAME story and dialogue as one JSON object, but restage the affected moments: use other spots, walk to {"near": id} instead of fixed spots, change or drop gestures near furniture, and avoid giving props to sitting characters.\n\n${JSON.stringify(sp)}`, 8000, { json: true });
  return sanitize(parseLoose(text), sp.prompt, sp.type);
}

export async function pickTopics(cfg, history) {
  const text = await chat(cfg, 'You plan narrated YouTube Shorts (2-3 minutes) for a family-friendly channel of 2D cartoon animated stories. Reply with JSON only.',
    `Pick today's two videos: one "story" (a gripping true historical story, legend, or clever tale, told by a narrator) and one "fact" (a surprising, well-established fact or how-something-works topic, explained like a story with real numbers).\nThey must be different from all of these earlier videos:\n${history.slice(-60).map(h => '- ' + h).join('\n') || '(none yet)'}\nReply exactly as {"story": "one-sentence idea", "fact": "one-sentence topic"}`, 600, { json: true });
  const j = parseLoose(text); return { story: String(j.story || j.funny), fact: String(j.fact || j.informative) };
}

export async function writeUploadText(cfg, sp) {
  const text = await chat(cfg, 'You write YouTube Shorts metadata. Reply with JSON only.', `Keep it plain, specific and honest: no clickbait, no ALL CAPS, at most one emoji, and none of the words incredible, insane, mind-blowing, fascinating or journey. Write a title (max 70 chars) for this narrated animated video, a 2-3 sentence description ending with "#shorts" and 2 relevant hashtags, and 12 tags for this video script:\n${JSON.stringify({ title: sp.title, type: sp.type, lines: sp.scenes.flatMap(s => s.beats.filter(b => b.line).map(b => b.line.text)).join(' ').slice(0, 3000) })}\nReply as {"title": "...", "description": "...", "tags": ["..."]}`, 800, { json: true });
  const m = parseLoose(text); m.description = String(m.description || '').trim() + '\n\nA TopMark Studios production.'; return m;
}

// Pronunciations for words the voice dictionary does not know (names, Islamic terms, slang)
export async function pronounce(cfg, words) {
  const text = await chat(cfg, 'You are a pronunciation dictionary for an American-English text-to-speech voice.',
    `Give the American English IPA pronunciation of each word, as it is normally said (names and Arabic/Urdu terms the way English-speaking Muslims say them). Mark the main stress with ˈ.\nWords: ${words.slice(0, 80).join(', ')}\nReply as one JSON object: {"word": "ipa", ...}`, 2000, { json: true });
  return parseLoose(text);
}
export { chat, parseLoose }; // used by src/maplesson.js
