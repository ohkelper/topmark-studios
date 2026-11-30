// Prompt -> screenplay. The system prompt teaches Claude the engine's world; sanitize() makes any reply safe to render.
export const WORLD = {
  sets: {
    livingRoom: { sit: ['couch_left', 'couch_right'], stand: ['door', 'center', 'tv', 'window', 'front_left', 'front_right'], surface: ['coffee_table'] },
    kitchen: { sit: ['table_back', 'table_front'], stand: ['fridge', 'fridge_side', 'counter', 'sink', 'stove', 'door', 'center', 'front_left', 'front_right'], surface: ['table'] },
    bedroom: { sit: ['bed_edge', 'desk_chair'], lie: ['bed'], stand: ['door', 'center', 'window', 'front_left', 'front_right'], surface: ['bed_top', 'desk'] },
    classroom: { sit: ['student1', 'student2'], stand: ['teacher', 'board', 'center', 'front_left', 'front_right'], surface: [] },
    park: { sit: ['bench_left', 'bench_right'], stand: ['cart', 'path', 'center', 'front_left', 'front_right', 'far'], surface: [] },
    mosque: { sit: ['desk_left', 'desk_right'], stand: ['imam', 'front_row', 'door', 'center', 'front_left', 'front_right'], surface: ['book_left'] },
    courtyard: { sit: ['bench_left', 'bench_right'], stand: ['gate', 'fountain', 'center', 'front_left', 'front_right', 'far'], surface: [] },
    stage: { sit: [], stand: [], surface: [] },
  },
  presets: ['kid', 'student', 'sister', 'girl', 'friend', 'mom', 'dad', 'imam', 'teacher', 'grandpa', 'grandma', 'boss'],
  voices: ['kid', 'sister', 'friend', 'mom', 'dad', 'teacher', 'grandpa', 'grandma', 'boss', 'narrator'],
  gestures: ['point', 'point_up', 'wave', 'arms_up', 'shrug', 'hands_hips', 'cross_arms', 'think', 'facepalm', 'hold_up', 'hold_both', 'fist_bump', 'clap', 'celebrate', 'scared', 'explain', 'present', 'nod', 'shake_head', 'look_down', 'look_up', 'eat', 'phone', 'stretch'],
  emotions: ['neutral', 'happy', 'laugh', 'smug', 'curious', 'think', 'shock', 'scared', 'nervous', 'stare', 'angry', 'sad', 'cry', 'dizzy', 'wink', 'cool', 'love', 'sleepy', 'determined', 'disgust'],
  props: ['pizza', 'pizza_box', 'plate', 'phone', 'book', 'cup', 'ball', 'duck', 'trophy', 'cake', 'ice_cream', 'remote', 'gift', 'apple', 'note', 'laptop', 'backpack', 'popcorn', 'slipper', 'controller'],
  music: ['quirky', 'happy', 'chill', 'lofi', 'chase', 'tension', 'space', 'sad'],
  sfx: ['whoosh', 'boom', 'scratch', 'crickets', 'dundun', 'chime', 'loading', 'bonk', 'slide', 'ding', 'trombone', 'pop', 'riser', 'footsteps', 'run', 'heartbeat', 'door', 'gulp', 'sparkle', 'growl', 'snore', 'splash'],
  shots: ['auto', 'wide', 'close:<who>', 'medium:<who>', 'low:<who>', 'meme:<who>', 'two:<a>:<b>', 'ots:<a>:<b>', 'follow:<who>', 'insert:<prop>', 'top'],
  actions: ['walk', 'run', 'tiptoe', 'sneak', 'enter', 'exit', 'sit', 'lie', 'stand', 'face', 'gesture', 'emote', 'pick_up', 'put_down', 'give', 'eat', 'jump', 'fall', 'open', 'close', 'effect'],
  effects: ['lights_on', 'lights_off', 'flash', 'shake', 'big_text'],
  visuals: ['compare', 'counter', 'travel', 'orbit', 'list', 'bars'],
};

export const SYSTEM_PROMPT = `You write screenplays for a 3D blocky-character animation engine that makes vertical (9:16) short videos, 60-80 seconds long.
Reply with ONE JSON object and nothing else (no markdown fences).

RULES
- Characters are ORIGINAL blocky people. Never use real people, celebrities, brands, logos, game names (no "Roblox", "Minecraft"...), or copyrighted characters.
- Kid-safe humour. No violence, no romance, nothing mean about real groups.
- Total spoken dialogue: 150-210 words (that is ~60-75 s). 14-24 lines. Each line under 22 words, written to be SPOKEN: contractions, short punchy sentences, a clear setup → escalation → twist/punchline, end on a hook.
- "funny" type: meme-style family/school comedy, 2-4 characters, 1-3 scenes.
- "informative" type: a teacher (or narrator) explains a fact-dense topic with real, correct numbers; use beats with "visual" cutaways for the numbers; 1-2 scenes (classroom or stage), 1-3 characters.
- Use only the names listed below. Unknown spots/gestures/props are dropped.

FORMAT
{
 "title": "hook shown in the first seconds, may wrap one word in <y>..</y> for yellow",
 "type": "funny" | "informative",
 "cast": { "<id>": { "preset": one of ${JSON.stringify(WORLD.presets)}, "voice"?: one of ${JSON.stringify(WORLD.voices)}, "outfit"?: { "skin"?: "#hex", "shirt"?: "#hex", "pants"?: "#hex", "hat"?: "kufi"|"cap"|"none", "hijab"?: "#hex" } } },
 (presets: kid/student = boys, sister/girl = girls, imam = man in white robe + kufi. Characters wear NO kufi or hijab by default; only add "hat":"kufi" or "hijab" when the story itself is set at a mosque or is about Islamic life, or the user asks. Give each character a distinct shirt colour.)
 "scenes": [ {
   "set": one of ${JSON.stringify(Object.keys(WORLD.sets))}  ("stage" = dark space backdrop for pure explainers, "mosque" = prayer hall with book stands, "courtyard" = outdoor mosque courtyard with a gate, bench and fountain),
   "time": "day" | "night" | "sunset",
   "music": one of ${JSON.stringify(WORLD.music)} (quirky = bouncy comedy, happy = upbeat pop, chase = phonk/trap, tension = dark trap, chill/lofi = relaxed beats, space = cinematic, sad = piano),
   "title_card"?: "e.g. 3 HOURS LATER...",
   "start": { "<id>": "<spot>" | "offstage" }   every cast member used in this scene; at most ONE per spot,
   "props"?: { "<prop>": "<holder id>" | "<surface spot>" },
   "beats": [ {
     "line"?: { "who": "<id>", "text": "...", "caption": "same text, one key word wrapped in <y>..</y>", "emotion": one of ${JSON.stringify(WORLD.emotions)} },
     "do"?: [ action, ... ],
     "shot"?: one of ${JSON.stringify(WORLD.shots)},
     "sfx"?: [ one of ${JSON.stringify(WORLD.sfx)} ],
     "visual"?: explainer cutaway (informative only, see below)
   } ]
 } ],
 "end_card": { "a": "short callback sign-off", "b": "TopMark Studios" }
}

SPOTS per set (type → names):
${Object.entries(WORLD.sets).filter(([k]) => k !== 'stage').map(([k, v]) => `- ${k}: sit ${JSON.stringify(v.sit)}${v.lie ? ', lie ' + JSON.stringify(v.lie) : ''}, stand ${JSON.stringify(v.stand)}, surfaces ${JSON.stringify(v.surface)}`).join('\n')}

ACTIONS (inside "do", all need "who"):
- {"action":"enter","from":"door","to":"<spot>"|{"near":"<id>"}} / {"action":"exit","via":"door"}
- {"action":"walk"|"run"|"tiptoe"|"sneak","to":"<stand spot>"|{"near":"<id>"}}
- {"action":"sit","at":"<sit spot>"} / {"action":"lie","at":"bed"} / {"action":"stand"}
- {"action":"face","target":"<id>|camera"} / {"action":"emote","emotion":"..."}
- {"action":"gesture","name":one of ${JSON.stringify(WORLD.gestures)},"target"?:"<id>","dur":1.5-3}
- {"action":"pick_up","prop":"..."} / {"action":"put_down","prop":"...","at":"<surface spot>"} / {"action":"give","prop":"...","to":"<id>"} / {"action":"eat","dur":2}
- {"action":"jump"} / {"action":"fall"} / {"action":"open"|"close","what":"door"|"fridge"} (fridge only in kitchen)
- {"action":"effect","name":one of ${JSON.stringify(WORLD.effects)},"text"?:"for big_text"}
An action may have "delay" (seconds). The engine handles walking paths, spacing and collisions; do NOT micro-manage positions.

VISUALS (informative cutaways, put on the beat whose line talks about it):
- {"type":"compare","items":[{"label":"Earth","size":1,"color":"#2f7fd1"},{"label":"Sun","size":109,"color":"#ffb300"}]}
- {"type":"counter","from":0,"to":1300000,"label":"Earths fit inside","prefix":"","suffix":""}
- {"type":"travel","from":{"label":"Sun"},"to":{"label":"Earth"},"distance_label":"150 million km","time_label":"light travel time","seconds":499}
- {"type":"orbit","center":{"label":"Sun"},"planets":[{"label":"Earth","color":"#2f7fd1"}]}
- {"type":"list","title":"3 facts","items":["...","...","..."]}
- {"type":"bars","items":[{"label":"A","value":10,"color":"#42a5f5"}]}

DIRECTING TIPS: open with a wide establishing beat and a strong hook line in the first 3 seconds; vary shots (close for reactions, meme:<id> for punchlines with "boom" or "dundun" sfx, two:a:b for exchanges); give every line an emotion; use gestures on most lines; finish with a twist and a callback.

VOICE (this is what stops it sounding like an AI video; follow it strictly)
- Write like one real person telling a friend something they find funny or interesting. Plain everyday words, varied sentence lengths, contractions.
- NEVER use these: "Did you know", "Imagine", "Picture this", "Buckle up", "Get ready", "little did he/she/they know", "But here's the twist/catch/kicker", "Plot twist", "Let's dive in", "fascinating", "incredible", "mind-blowing", "insane", "journey", "delve", "tapestry", "testament", "in a world where", "Meet <name>", "And that's how", "the rest is history", "Stay curious", "Like and subscribe", "Follow for more", chains of rhetorical questions, em dashes, a list of three adjectives, a moral at the end.
- One concrete detail (a name, a number, an object, a place, a smell) beats three adjectives. Facts must be true: never invent statistics or quotes; leave out anything you are not sure of.
- Jokes come from what the characters do and from timing, never from the narrator announcing that something is funny or crazy.
- The title is plain and specific (sentence case, no ALL CAPS, no "You won't believe", no emoji).
- end_card: a short sign-off in the story's own voice (a callback to a joke or detail), e.g. {"a": "Still no soup", "b": "TopMark Studios"}. Never "FOLLOW".`;

export function userPrompt(idea, type) { return `Video idea: ${idea}\nType: ${type || 'funny'}\nWrite the screenplay JSON now.`; }

// ---------- sanitize: any model output -> a screenplay the engine can always render ----------
const pick = (v, list, d) => (list.includes(v) ? v : d);
const endc = e => { const a = String(e && e.a || '').trim(); return !a || /^follow\b/i.test(a) ? { a: 'The end', b: 'TopMark Studios' } : { a: a.slice(0, 22), b: String(e.b || 'TopMark Studios').slice(0, 30) }; };
export function sanitize(raw, idea = '', type = 'funny') {
  let sp = raw; if (typeof sp === 'string') { const m = sp.match(/\{[\s\S]*\}/); sp = JSON.parse(m ? m[0] : sp); }
  if (!sp || typeof sp !== 'object') throw new Error('No screenplay in the reply');
  const out = { title: String(sp.title || idea).slice(0, 90), prompt: idea, type: sp.type === 'informative' ? 'informative' : (type || 'funny'), cast: {}, scenes: [], end_card: endc(sp.end_card) };
  for (const [id, c] of Object.entries(sp.cast || {}).slice(0, 5)) { const key = id.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 16) || 'char'; out.cast[key] = { preset: pick(c?.preset, WORLD.presets, 'kid') }; if (c?.voice) out.cast[key].voice = pick(c.voice, WORLD.voices, undefined); if (!out.cast[key].voice) delete out.cast[key].voice;
    if (c?.outfit && typeof c.outfit === 'object') { const o = {}; const hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
      for (const k of ['skin', 'shirt', 'pants']) if (hex(c.outfit[k])) o[k] = c.outfit[k];
      if (['kufi', 'cap', 'none'].includes(c.outfit.hat)) o.hat = c.outfit.hat === 'none' ? null : c.outfit.hat; if (c.outfit.hat === 'cap') o.cap = '#2f7de1';
      if (hex(c.outfit.hijab)) o.hijab = c.outfit.hijab; else if (c.outfit.hijab === false) o.hijab = null;
      if (o.shirt && !o.pants) {} if (Object.keys(o).length) out.cast[key].outfit = o; } }
  const ids = Object.keys(out.cast); const idOf = w => { const k = String(w || '').toLowerCase().replace(/[^a-z0-9_]/g, ''); return ids.includes(k) ? k : null; };
  if (!ids.length) throw new Error('The screenplay has no cast');
  for (const S of (sp.scenes || []).slice(0, 4)) {
    const set = pick(S.set, Object.keys(WORLD.sets), 'livingRoom'); const W = WORLD.sets[set]; const allSpots = [...W.sit, ...(W.lie || []), ...W.stand];
    const sc = { set, time: pick(S.time, ['day', 'night', 'sunset'], 'day'), music: pick(S.music, WORLD.music, out.type === 'informative' ? 'space' : 'chill'), start: {}, props: {}, beats: [] };
    if (S.title_card) sc.title_card = String(S.title_card).slice(0, 40);
    const used = new Set();
    for (const [w, spot] of Object.entries(S.start || {})) { const id = idOf(w); if (!id) continue; let sp2 = spot === 'offstage' ? 'offstage' : allSpots.includes(spot) && !used.has(spot) ? spot : null;
      if (!sp2) sp2 = W.stand.find(s => !used.has(s) && s !== 'door') || 'offstage'; if (sp2 !== 'offstage') used.add(sp2); sc.start[id] = sp2; }
    const inScene = new Set(Object.keys(sc.start));
    for (const [p, where] of Object.entries(S.props || {})) { if (!WORLD.props.includes(p)) continue; const h = idOf(where); if (h) { sc.props[p] = h; inScene.add(h); if (!sc.start[h]) sc.start[h] = 'offstage'; } else if (W.surface.includes(where)) sc.props[p] = where; }
    for (const B of (S.beats || []).slice(0, 40)) {
      const b = {};
      if (B.line && B.line.text) { const who = idOf(B.line.who) || ids[0]; if (!sc.start[who]) sc.start[who] = W.stand.find(s => !used.has(s) && s !== 'door') || 'center'; const text = String(B.line.text).replace(/<[^>]+>/g, '').slice(0, 240);
        b.line = { who, text, caption: String(B.line.caption || text).replace(/<(?!\/?y>)[^>]+>/g, '').slice(0, 260), emotion: pick(B.line.emotion, WORLD.emotions, 'neutral') }; }
      const acts = [];
      for (const A of (Array.isArray(B.do) ? B.do : []).slice(0, 4)) { const who = idOf(A?.who); const act = A?.action; if (!who || !WORLD.actions.includes(act)) continue; if (!sc.start[who]) sc.start[who] = 'offstage';
        const a = { who, action: act }; if (typeof A.delay === 'number') a.delay = Math.max(0, Math.min(4, A.delay));
        const spotOrNear = v => (typeof v === 'string' && (allSpots.includes(v))) ? v : (v && typeof v === 'object' && idOf(v.near)) ? { near: idOf(v.near), ...(typeof v.dist === 'number' ? { dist: v.dist } : {}) } : null;
        if (act === 'enter') { a.from = 'door'; a.to = spotOrNear(A.to) || 'center'; if (A.style) a.style = pick(A.style, ['walk', 'run', 'tiptoe', 'sneak'], 'walk'); }
        else if (act === 'exit') a.via = pick(A.via, ['door', 'left', 'right'], 'door');
        else if (['walk', 'run', 'tiptoe', 'sneak'].includes(act)) { a.to = spotOrNear(A.to); if (!a.to) continue; }
        else if (act === 'sit') { a.at = W.sit.includes(A.at) ? A.at : W.sit[0]; if (!a.at) continue; }
        else if (act === 'lie') { a.at = (W.lie || [])[0]; if (!a.at) continue; }
        else if (act === 'face') { a.target = A.target === 'camera' ? 'camera' : idOf(A.target) || (allSpots.includes(A.target) ? A.target : 'camera'); }
        else if (act === 'gesture') { a.name = pick(A.name, WORLD.gestures, 'explain'); const tg = idOf(A.target); if (tg) a.target = tg; a.dur = Math.max(0.8, Math.min(4, +A.dur || 2)); }
        else if (act === 'emote') a.emotion = pick(A.emotion, WORLD.emotions, 'neutral');
        else if (['pick_up', 'put_down', 'give'].includes(act)) { if (!WORLD.props.includes(A.prop)) continue; a.prop = A.prop; if (!sc.props[A.prop] && act === 'pick_up') continue; if (act === 'put_down') { a.at = W.surface.includes(A.at) ? A.at : W.surface[0]; if (!a.at) continue; } if (act === 'give') { a.to = idOf(A.to); if (!a.to) continue; } }
        else if (act === 'eat' || act === 'fall') a.dur = Math.max(1, Math.min(3, +A.dur || 2));
        else if (act === 'open' || act === 'close') { a.what = A.what === 'fridge' && set === 'kitchen' ? 'fridge' : 'door'; }
        else if (act === 'effect') { a.name = pick(A.name, WORLD.effects, 'flash'); if (A.text) a.text = String(A.text).slice(0, 30); }
        acts.push(a); }
      if (acts.length) b.do = acts;
      const shot = String(B.shot || 'auto'); const [k, x, y] = shot.split(':');
      if (['wide', 'top', 'auto'].includes(k)) b.shot = k; else if (['close', 'medium', 'low', 'meme', 'follow'].includes(k) && idOf(x)) b.shot = `${k}:${idOf(x)}`; else if (['two', 'ots'].includes(k) && idOf(x) && idOf(y)) b.shot = `${k}:${idOf(x)}:${idOf(y)}`; else if (k === 'insert' && WORLD.props.includes(x)) b.shot = shot; else b.shot = 'auto';
      if (Array.isArray(B.sfx)) { const s = B.sfx.filter(n => WORLD.sfx.includes(typeof n === 'string' ? n : n?.name)).slice(0, 3); if (s.length) b.sfx = s; }
      if (B.visual && WORLD.visuals.includes(B.visual.type)) b.visual = JSON.parse(JSON.stringify(B.visual));
      if (b.line || b.do || b.visual) sc.beats.push(b);
    }
    if (sc.beats.length) out.scenes.push(sc);
  }
  if (!out.scenes.length) throw new Error('The screenplay has no scenes');
  return out;
}
export function lineCount(sp) { return sp.scenes.reduce((n, s) => n + s.beats.filter(b => b.line).length, 0); }
export function wordCount(sp) { return sp.scenes.reduce((n, s) => n + s.beats.reduce((m, b) => m + (b.line ? b.line.text.split(/\s+/).length : 0), 0), 0); }
