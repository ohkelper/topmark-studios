// Prompt -> narrated screenplay. A narrator tells a story or a fact; the cartoon cast acts it out (they only speak when
// it really matters). sanitize() turns any AI reply into a screenplay the engine can always render.
// Internally every spoken piece is a beat "line": narration is a line by "narrator" (no mouth moves on screen),
// a rare character line is a line by that character (lip sync).
export const WORLD = {
  sets: {
    livingRoom: { sit: ['couch_left', 'couch_right'], stand: ['door', 'center', 'tv', 'window', 'front_left', 'front_right'], surface: ['coffee_table'] },
    kitchen: { sit: ['table_back', 'table_front'], stand: ['fridge', 'fridge_side', 'counter', 'sink', 'stove', 'door', 'center', 'front_left', 'front_right'], surface: ['table'] },
    bedroom: { sit: ['bed_edge', 'desk_chair'], lie: ['bed'], stand: ['door', 'center', 'window', 'front_left', 'front_right'], surface: ['bed_top', 'desk'] },
    classroom: { sit: ['student1', 'student2'], stand: ['teacher', 'board', 'center', 'front_left', 'front_right'], surface: [] },
    park: { sit: ['bench_left', 'bench_right'], stand: ['cart', 'path', 'center', 'front_left', 'front_right', 'far'], surface: [] },
    town: { sit: ['bench'], stand: ['well', 'shop_door', 'house_door', 'stall', 'center', 'front_left', 'front_right', 'far'], surface: ['stall_top'] },
    forest: { sit: ['log', 'stump'], stand: ['tree', 'path', 'campfire', 'center', 'front_left', 'front_right', 'far'], surface: ['stump_top'] },
    castle: { sit: ['throne'], stand: ['throne_side', 'banner', 'door', 'center', 'front_left', 'front_right'], surface: ['table'] },
    beach: { sit: ['towel', 'rock'], stand: ['boat', 'shore', 'palm', 'center', 'front_left', 'front_right', 'far'], surface: [] },
    lab: { sit: ['stool'], stand: ['bench', 'machine', 'board', 'door', 'center', 'front_left', 'front_right'], surface: ['lab_bench'] },
    mosque: { sit: ['desk_left', 'desk_right'], stand: ['imam', 'front_row', 'door', 'center', 'front_left', 'front_right'], surface: ['book_left'] },
    courtyard: { sit: ['bench_left', 'bench_right'], stand: ['gate', 'fountain', 'center', 'front_left', 'front_right', 'far'], surface: [] },
    restaurant: { sit: ['table1_left', 'table1_right', 'table2_left', 'table2_right'], stand: ['counter', 'kitchen_door', 'host', 'door', 'center', 'front_left', 'front_right'], surface: ['table1', 'table2', 'counter'] },
    chefKitchen: { sit: ['stool'], stand: ['stove', 'prep', 'pass', 'island', 'door', 'center', 'front_left', 'front_right'], surface: ['island', 'counter', 'pass'] },
    shop: { sit: [], stand: ['behind_counter', 'customer', 'shelves', 'crates', 'door', 'center', 'front_left', 'front_right'], surface: ['counter'] },
    office: { sit: ['desk_left', 'desk_right'], stand: ['chart', 'window', 'cooler', 'door', 'center', 'front_left', 'front_right'], surface: ['desk_left', 'desk_right'] },
    hospital: { sit: ['visitor_chair'], lie: ['bed'], stand: ['bedside', 'doctor', 'window', 'door', 'center', 'front_left', 'front_right'], surface: [] },
    farm: { sit: ['hay'], stand: ['barn', 'field', 'trough', 'fence', 'far', 'center', 'front_left', 'front_right'], surface: [] },
    street: { sit: ['bus_bench'], stand: ['shop_door', 'shop_window', 'corner', 'far', 'center', 'front_left', 'front_right'], surface: [] },
    stage: { sit: [], stand: ['center', 'front_left', 'front_right'], surface: [] },
  },
  presets: ['man', 'woman', 'boy', 'girl', 'oldman', 'oldwoman', 'kid', 'student', 'sister', 'friend', 'mom', 'dad', 'imam', 'teacher', 'grandpa', 'grandma', 'boss'],
  roles: ['none', 'chef', 'baker', 'prisoner', 'soldier', 'king', 'queen', 'knight', 'scientist', 'doctor', 'pirate', 'farmer', 'painter', 'worker', 'police', 'explorer', 'sailor', 'judge', 'merchant', 'jester', 'student', 'viking', 'norsewoman', 'norsekid'],
  narrators: ['narrator', 'narrator_deep', 'narrator_uk', 'narrator_f'],
  voices: ['kid', 'sister', 'friend', 'mom', 'dad', 'teacher', 'grandpa', 'grandma', 'boss'],
  gestures: ['point', 'point_up', 'wave', 'arms_up', 'shrug', 'hands_hips', 'cross_arms', 'think', 'facepalm', 'hold_up', 'hold_both', 'fist_bump', 'clap', 'celebrate', 'scared', 'explain', 'present', 'nod', 'shake_head', 'look_down', 'look_up', 'eat', 'phone', 'stretch', 'work', 'sneeze'],
  emotions: ['neutral', 'happy', 'laugh', 'smug', 'curious', 'think', 'shock', 'scared', 'nervous', 'stare', 'angry', 'sad', 'cry', 'dizzy', 'wink', 'cool', 'love', 'sleepy', 'determined', 'disgust'],
  props: ['pizza', 'pizza_box', 'plate', 'phone', 'book', 'cup', 'ball', 'duck', 'trophy', 'cake', 'ice_cream', 'remote', 'gift', 'apple', 'note', 'laptop', 'backpack', 'popcorn', 'slipper', 'controller',
    'crown', 'coin_bag', 'scroll', 'map', 'lantern', 'bread', 'flask', 'flower', 'key', 'brush', 'fish', 'shovel', 'telescope', 'letter',
    'pan', 'pot', 'tray', 'menu', 'bowl', 'clipboard', 'shopping_bag'],
  music: ['quirky', 'happy', 'chill', 'lofi', 'chase', 'tension', 'space', 'sad'],
  sfx: ['whoosh', 'boom', 'scratch', 'crickets', 'dundun', 'chime', 'loading', 'bonk', 'slide', 'ding', 'trombone', 'pop', 'riser', 'footsteps', 'run', 'heartbeat', 'door', 'gulp', 'sparkle', 'growl', 'snore', 'splash'],
  shots: ['auto', 'wide', 'close:<who>', 'medium:<who>', 'low:<who>', 'meme:<who>', 'two:<a>:<b>', 'ots:<a>:<b>', 'follow:<who>', 'insert:<prop>', 'top'],
  actions: ['walk', 'run', 'tiptoe', 'sneak', 'enter', 'exit', 'sit', 'lie', 'stand', 'face', 'gesture', 'emote', 'pick_up', 'put_down', 'give', 'eat', 'jump', 'fall', 'open', 'close', 'effect'],
  effects: ['lights_on', 'lights_off', 'flash', 'shake', 'big_text'],
  visuals: ['compare', 'counter', 'travel', 'orbit', 'list', 'bars'],
};
export const LENGTH = { minSeconds: 60, maxSeconds: 180, words: [330, 430] }; // ~2-3 minutes of narration

export const SYSTEM_PROMPT = `You write NARRATED screenplays for a 2D cartoon animation engine that makes vertical (9:16) videos, 2-3 minutes long.
The cast are original egg-headed paper-cutout cartoon people. A NARRATOR tells the whole video (a story, or a fact explained like a story) while the cast ACTS IT OUT on screen.
Reply with ONE JSON object and nothing else (no markdown fences).

RULES
- Characters are ORIGINAL cartoon people. Never use real celebrities, brands, logos, game names, or copyrighted characters. Historical roles (a king, a baker, a sailor) are fine as generic characters.
- Family-friendly. History may include serious events, told calmly and without gore or cruelty on screen.
- The narrator carries the video: 330-430 spoken words in total (2-3 minutes). Write it to be SPOKEN: clear, vivid, curious, with a strong hook in the first sentence, short sentences, rising tension, a satisfying ending or twist, and a final line that makes people want more.
- Each beat's "narration" is 1-2 sentences (6-30 words). Use 28-50 beats across 3-7 scenes.
- Characters almost never speak. Only give a character a "say" line when it really matters (a punchline, a famous quote); at most 4 in the whole video, under 12 words each.
- A "say" line is heard ONCE, in the character's own voice. The narration must NEVER quote it, repeat it, paraphrase it or announce it ("the chef said...", "she shouted..."), not in that beat and not in the next one. Narrate what happens around it instead. GOOD: narration "The chef tasted the soup and froze." + say "Who put sugar in this?". BAD: narration "The chef shouted that someone put sugar in it." + say "Who put sugar in this?".
- The place must match the story: every scene uses the set where that part of the story really happens (see SETS). When the story moves to another place, start a new scene with that set.
- Because nobody talks, the cast must ACT every beat: put "do" actions (emote, gesture, walk, pick_up, give...) on nearly every beat so the picture shows what the narrator says.
- "fact" videos: real, correct facts and numbers; use "visual" cutaways for numbers and comparisons (about one beat in five).
- Use only the names listed below. Unknown spots, gestures or props are dropped.

FORMAT
{
 "title": "hook shown in the first seconds, may wrap one word in <y>..</y> for yellow",
 "type": "story" | "fact",
 "narrator": one of ${JSON.stringify(WORLD.narrators)} (narrator = warm male, narrator_deep = deep dramatic male, narrator_uk = British storyteller, narrator_f = warm female),
 "cast": { "<id>": { "preset": one of ${JSON.stringify(WORLD.presets)}, "role"?: one of ${JSON.stringify(WORLD.roles)}, "voice"?: one of ${JSON.stringify(WORLD.voices)} (only needed if they "say" something), "outfit"?: { "skin"?: "#hex", "shirt"?: "#hex", "pants"?: "#hex", "hair"?: "#hex", "hat"?: "kufi"|"cap"|"none", "hijab"?: "#hex" } } },
 (ids are short lowercase names like "baker", "tom", "king". 1-4 characters. Give each a distinct shirt colour. NO kufi or hijab unless the story is set at a mosque or is about Islamic life.)
 "scenes": [ {
   "set": one of ${JSON.stringify(Object.keys(WORLD.sets))},
   "time": "day" | "night" | "sunset",
   "music": one of ${JSON.stringify(WORLD.music)} (quirky = playful, happy = upbeat, chase = fast, tension = suspense, chill/lofi = relaxed, space = epic/wonder, sad = emotional),
   "title_card"?: "e.g. LONDON, 1666" or "3 DAYS LATER",
   "start": { "<id>": "<spot>" | "offstage" }   every cast member in this scene; at most ONE per spot,
   "props"?: { "<prop>": "<holder id>" | "<surface spot>" },
   "beats": [ {
     "narration": "what the narrator says during this beat; you may wrap ONE key word in <y>..</y>",
     "do"?: [ action, ... ],
     "say"?: { "who": "<id>", "text": "...", "emotion": one of ${JSON.stringify(WORLD.emotions)} },
     "shot"?: one of ${JSON.stringify(WORLD.shots)},
     "sfx"?: [ one of ${JSON.stringify(WORLD.sfx)} ],
     "visual"?: cutaway (see below)
   } ]
 } ],
 "end_card": { "a": "short callback sign-off", "b": "TopMark Studios" }
}

SETS: livingRoom, kitchen, bedroom = a family HOME (only for scenes at someone's house); classroom = school; park = city park; town = old town square with colourful houses, a well and a market stall; forest = woods with a campfire, log and stump;
castle = throne hall; beach = sea shore with a rowing boat and palm; lab = science lab; mosque = prayer hall; courtyard = outdoor mosque courtyard; stage = dark backdrop for pure explainers;
restaurant = restaurant / cafe / diner dining room with tables, a counter and a kitchen door; chefKitchen = the professional kitchen of a restaurant, hotel or bakery (big stove, steel counters, prep table);
shop = a store with shelves, fruit crates and a till; office = office with desks, computers and a city window; hospital = hospital room with a bed and heart monitor; farm = farm with a red barn, fence, crops and hay; street = modern city street with shop fronts and a bus stop.
A story at a restaurant MUST use restaurant (where customers sit) AND chefKitchen (where the food is cooked), switching between them as the story does. Never use a home set for a restaurant, shop, office or hospital.
SPOTS per set (type → names):
${Object.entries(WORLD.sets).map(([k, v]) => `- ${k}: sit ${JSON.stringify(v.sit)}${v.lie ? ', lie ' + JSON.stringify(v.lie) : ''}, stand ${JSON.stringify(v.stand)}, surfaces ${JSON.stringify(v.surface)}`).join('\n')}
PROPS: ${JSON.stringify(WORLD.props)}

ACTIONS (inside "do", all need "who"):
- {"action":"enter","to":"<spot>"|{"near":"<id>"},"style"?:"walk"|"run"} / {"action":"exit","via":"door"|"left"|"right"}
- {"action":"walk"|"run"|"tiptoe"|"sneak","to":"<stand spot>"|{"near":"<id>"}}
- {"action":"sit","at":"<sit spot>"} / {"action":"lie","at":"bed"} / {"action":"stand"}
- {"action":"face","target":"<id>|camera"} / {"action":"emote","emotion":"..."}
- {"action":"gesture","name":one of ${JSON.stringify(WORLD.gestures)},"target"?:"<id>","dur":1.5-3}  (work = busy hands: kneading, hammering, writing)
- {"action":"pick_up","prop":"..."} / {"action":"put_down","prop":"...","at":"<surface spot>"} / {"action":"give","prop":"...","to":"<id>"} / {"action":"eat","dur":2}
- {"action":"jump"} / {"action":"fall"} / {"action":"open"|"close","what":"door"|"fridge"}
- {"action":"effect","name":one of ${JSON.stringify(WORLD.effects)},"text"?:"for big_text"}
An action may have "delay" (seconds into the beat). The engine handles paths, spacing and collisions.

VISUALS (cutaways while the narrator keeps talking):
- {"type":"compare","items":[{"label":"Earth","size":1,"color":"#2f7fd1"},{"label":"Sun","size":109,"color":"#ffb300"}]}
- {"type":"counter","from":0,"to":1300000,"label":"Earths fit inside","prefix":"","suffix":""}
- {"type":"travel","from":{"label":"Sun"},"to":{"label":"Earth"},"distance_label":"150 million km","time_label":"light travel time","seconds":499}
- {"type":"orbit","center":{"label":"Sun"},"planets":[{"label":"Earth","color":"#2f7fd1"}]}
- {"type":"list","title":"3 facts","items":["...","...","..."]}
- {"type":"bars","items":[{"label":"A","value":10,"color":"#42a5f5"}]}

DIRECTING: open on a wide establishing beat with the hook; follow the character the narrator is talking about (medium:<id> or close:<id> for reactions, wide when people move); give characters emotions that match the story; use meme:<id> with "boom" or "dundun" only for big surprises.

VOICE (this is what stops it sounding like an AI video; follow it strictly)
- Write like one real person telling a friend something they find funny or interesting. Plain everyday words, varied sentence lengths, contractions.
- NEVER use these: "Did you know", "Imagine", "Picture this", "Buckle up", "Get ready", "little did he/she/they know", "But here's the twist/catch/kicker", "Plot twist", "Let's dive in", "fascinating", "incredible", "mind-blowing", "insane", "journey", "delve", "tapestry", "testament", "in a world where", "Meet <name>", "And that's how", "the rest is history", "Stay curious", "Like and subscribe", "Follow for more", chains of rhetorical questions, em dashes, a list of three adjectives, a moral at the end.
- One concrete detail (a name, a number, an object, a place, a smell) beats three adjectives. Facts must be true: never invent statistics or quotes; leave out anything you are not sure of.
- Jokes come from what the characters do and from timing, never from the narrator announcing that something is funny or crazy.
- The title is plain and specific (sentence case, no ALL CAPS, no "You won't believe", no emoji).
- end_card: a short sign-off in the story's own voice (a callback to a joke or detail), e.g. {"a": "Still no soup", "b": "TopMark Studios"}. Never "FOLLOW".`;

export function userPrompt(idea, type) { return `Video idea: ${idea}\nType: ${type === 'fact' ? 'fact' : 'story'}\nWrite the narrated screenplay JSON now.`; }

// ---------- sanitize: any model output -> a screenplay the engine can always render ----------
const pick = (v, list, d) => (list.includes(v) ? v : d);
const SET_ALIAS = { diningroom: 'restaurant', dining: 'restaurant', cafe: 'restaurant', diner: 'restaurant', bistro: 'restaurant', canteen: 'restaurant', restaurantkitchen: 'chefKitchen', chefkitchen: 'chefKitchen', commercialkitchen: 'chefKitchen', kitchenrestaurant: 'chefKitchen',
  store: 'shop', grocery: 'shop', supermarket: 'shop', hospital: 'hospital', clinic: 'hospital', farm: 'farm', barn: 'farm', city: 'street', citystreet: 'street', road: 'street',
  home: 'livingRoom', house: 'livingRoom', school: 'classroom', palace: 'castle', laboratory: 'lab', woods: 'forest', jungle: 'forest', sea: 'beach' };
function setOf(v) { if (WORLD.sets[v]) return v; const k = String(v || '').toLowerCase().replace(/[^a-z]/g, ''); return SET_ALIAS[k] || Object.keys(WORLD.sets).find(s => s.toLowerCase() === k) || null; }
// A scene the AI put in a home set although its narration clearly happens somewhere else (a restaurant, a shop...) is moved there.
const HOME = ['livingRoom', 'kitchen', 'bedroom'];
function placeOf(set, text) { if (!HOME.includes(set) || /\b(home|house|bedroom|living room|sofa|couch)\b/i.test(text)) return set;
  if (/\b(restaurant|caf[eé]|diner|bistro|customers?|waiters?|waitress|diners)\b/i.test(text)) return set === 'kitchen' ? 'chefKitchen' : 'restaurant';
  if (/\b(shop|store|shopkeeper|grocer)\b/i.test(text)) return 'shop';
  if (/\b(hospital|nurse|patient|ward)\b/i.test(text)) return 'hospital';
  if (/\b(office|coworkers?|meeting room)\b/i.test(text)) return 'office';
  return set; }
// The narrator must not announce or repeat a character's line ("The chef said 'too salty!'" and then the chef says it).
const STOP = new Set('the and you are was were this that for with but not have has had his her she him they them its our your what just all can will out now then who did into from there their when here very'.split(' '));
const sig = t => String(t).toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w));
const SPEECH = /\b(said|says|say|saying|shouted|shouts|yelled|yells|cried|asked|asks|whispered|exclaimed|announced|replied|screamed|muttered|told|declared|grumbled|gasped|added)\b/i;
const splitS = t => String(t).match(/[^.!?]+[.!?]+["”’']*\s*|[^.!?]+$/g) || [String(t)];
function trimRepeat(line, say, after) {
  const sw = new Set(sig(say.text)); if (!sw.size) return line; const ts = splitS(line.text), cs = splitS(line.caption || line.text); const keep = [];
  ts.forEach((s, i) => { const w = sig(s); const hit = w.filter(x => sw.has(x)).length / sw.size; const quote = /["“”]/.test(s);
    const intro = !after && SPEECH.test(s) && /[,:]\s*["“”]?\s*$/.test(s.trim()); // "...and then he shouted:" introducing the line
    if (!(hit >= 0.6 || (hit >= 0.34 && (quote || SPEECH.test(s))) || intro)) keep.push(i); });
  if (keep.length === ts.length) return line; if (!keep.length) return null;
  const text = keep.map(i => ts[i]).join('').trim(); const caption = cs.length === ts.length ? keep.map(i => cs[i]).join('').trim() : text;
  return { ...line, text, caption }; }
export function dedupeSay(beats) {
  for (let i = 0; i < beats.length; i++) { const say = beats[i].line; if (!say || say.who === 'narrator') continue;
    for (const j of [i + 1, i - 1]) { const b = beats[j]; if (!b?.line || b.line.who !== 'narrator') continue; const nl = trimRepeat(b.line, say, j > i);
      if (nl) { b.line = nl; continue; } delete b.line;
      if (j < i && !b.visual) { const d = [...(b.do || []), ...(beats[i].do || [])]; if (d.length) beats[i].do = d; beats.splice(j, 1); i--; break; } } }
  return beats.filter(b => b.line || b.do || b.visual); }
const hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const endc = e => { const a = String(e && e.a || '').trim(); return !a || /^follow\b/i.test(a) ? { a: 'The end', b: 'TopMark Studios' } : { a: a.slice(0, 22), b: String(e.b || 'TopMark Studios').slice(0, 30) }; };
// drawn scenes (engine/drawn.js): the AI's picture description, checked part by part
export const DRAW_KINDS = ['map', 'zone', 'pin', 'label', 'banner', 'river', 'road', 'line', 'arrow', 'shape', 'circle', 'rect', 'ground', 'sea', 'mountains', 'hills', 'dunes', 'field', 'city', 'forest',
  'tree', 'tent', 'house', 'hut', 'tower', 'building', 'rock', 'bush', 'cloud', 'sun', 'moon', 'campfire', 'boat', 'camel', 'sheep', 'goat', 'bird', 'birds', 'fish', 'flag', 'drop', 'person', 'waterfall', 'snow', 'rain'];
const DNUM = { x: [-2, 3], y: [-2, 3], s: [0.1, 8], h: [0, 3], w: [0, 6], r: [0, 2], n: [1, 30], seed: [0, 999], opacity: [0, 1], size: [0.3, 4], fit: [0.2, 1.5], speed: [-5, 5], dur: [0.1, 20], show: [0, 60], hide: [0, 60] };
const DSTR = { name: 40, id: 24, text: 80, label: 50, place: 40, pose: 10, face: 6, type: 8, tree: 8, anim: 6, emotion: 12 };
const DCOL = ['color', 'roof', 'land', 'sea', 'textColor'], DBOOL = ['snow', 'dashed', 'labels', 'neighbours', 'walk'];
const fin = v => typeof v === 'number' && isFinite(v);
const dxy = a => Array.isArray(a) ? a.slice(0, 600).filter(p => Array.isArray(p) && p.length >= 2 && fin(p[0]) && fin(p[1])).map(p => [Math.max(-400, Math.min(400, p[0])), Math.max(-400, Math.min(400, p[1]))]) : undefined;
const dnames = a => Array.isArray(a) ? a.filter(n => typeof n === 'string').slice(0, 40).map(n => n.slice(0, 40)) : undefined;
function cleanMove(m) { if (!m || typeof m !== 'object') return null; const o = {}; if (typeof m.along === 'string') o.along = m.along.slice(0, 24); for (const k of ['from', 'to']) if (fin(m[k])) o[k] = Math.max(0, Math.min(60, m[k] | 0));
  for (const k of ['start', 'end']) if (fin(m[k])) o[k] = Math.max(0, Math.min(1, m[k])); for (const k of ['points', 'lonlat']) if (Array.isArray(m[k])) o[k] = dxy(m[k]); return o.along || o.points || o.lonlat ? o : null; }
export function cleanDraw(d) {
  const out = { items: [] }; if (typeof d.sky === 'string') out.sky = d.sky.slice(0, 10); if (d.base === 'previous') out.base = 'previous';
  if (Array.isArray(d.view)) out.view = d.view.slice(0, 20).filter(v => v && typeof v === 'object').map(v => { const o = { beat: fin(v.beat) ? Math.max(0, Math.min(60, v.beat | 0)) : 0 };
    for (const k of ['x', 'y']) if (fin(v[k])) o[k] = Math.max(-1, Math.min(2, v[k])); if (fin(v.zoom)) o.zoom = Math.max(0.3, Math.min(12, v.zoom)); if (fin(v.dur)) o.dur = Math.max(0.2, Math.min(10, v.dur)); if (typeof v.place === 'string') o.place = v.place.slice(0, 40); return o; });
  for (const it of (Array.isArray(d.items) ? d.items : []).slice(0, 80)) { if (!it || !DRAW_KINDS.includes(it.kind)) continue; const o = { kind: it.kind };
    for (const [k, [a, b]] of Object.entries(DNUM)) if (fin(it[k])) o[k] = Math.max(a, Math.min(b, it[k]));
    for (const [k, n] of Object.entries(DSTR)) if (typeof it[k] === 'string') o[k] = it[k].replace(/\s+/g, ' ').trim().slice(0, n);
    for (const k of DCOL) if (hex(it[k])) o[k] = it[k]; for (const k of DBOOL) if (typeof it[k] === 'boolean') o[k] = it[k];
    for (const k of ['points', 'lonlat']) if (Array.isArray(it[k])) o[k] = dxy(it[k]);
    for (const k of ['countries', 'focus', 'places']) if (Array.isArray(it[k])) o[k] = dnames(it[k]);
    if (!o.countries && typeof it.country === 'string') o.countries = [it.country.slice(0, 40)];
    if (typeof it.area === 'string') o.area = it.area.slice(0, 12); else if (Array.isArray(it.area) && it.area.length === 4 && it.area.every(fin)) o.area = it.area.map(v => Math.max(0, Math.min(1, v))); else if (Array.isArray(it.area)) o.area = it.area.filter(a => typeof a === 'string').slice(0, 4).map(a => a.slice(0, 12));
    if (Array.isArray(it.at) && fin(it.at[0]) && fin(it.at[1])) o.at = [it.at[0], it.at[1]];
    if (Array.isArray(it.box) && it.box.length === 4 && it.box.every(fin)) o.box = it.box.slice();
    if (it.colors && typeof it.colors === 'object') { o.colors = {}; for (const [k, v] of Object.entries(it.colors).slice(0, 40)) if (hex(v)) o.colors[k.slice(0, 40)] = v; }
    if (it.kind === 'person') { o.preset = pick(it.preset, WORLD.presets, 'man'); if (WORLD.roles.includes(it.role)) o.role = it.role; if (WORLD.emotions.includes(it.emotion)) o.emotion = it.emotion; else delete o.emotion; }
    const mv = [].concat(it.move || []).map(cleanMove).filter(Boolean).slice(0, 6); if (mv.length) o.move = mv;
    out.items.push(o); }
  return out;
}
export function sanitize(raw, idea = '', type = 'story') {
  let sp = raw; if (typeof sp === 'string') { const m = sp.match(/\{[\s\S]*\}/); sp = JSON.parse(m ? m[0] : sp); }
  if (!sp || typeof sp !== 'object') throw new Error('No screenplay in the reply');
  const ty = ['fact', 'informative'].includes(sp.type) ? 'fact' : ['fact', 'informative'].includes(type) ? 'fact' : 'story';
  const out = { title: String(sp.title || idea).slice(0, 90), prompt: idea, type: ty, narrator: pick(sp.narrator, WORLD.narrators, 'narrator'), cast: {}, scenes: [],
    ...(sp.aspect === 'landscape' ? { aspect: 'landscape' } : {}), ...(sp.ownScript ? { ownScript: true } : {}),
    end_card: endc(sp.end_card) };
  for (const [id, c] of Object.entries(sp.cast || {}).slice(0, 5)) { let key = id.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 16) || 'char'; if (key === 'narrator') key = 'narr8r';
    out.cast[key] = { preset: pick(c?.preset, WORLD.presets, 'man') }; if (c?.role && c.role !== 'none' && WORLD.roles.includes(c.role)) out.cast[key].role = c.role;
    if (c?.voice && WORLD.voices.includes(c.voice)) out.cast[key].voice = c.voice;
    if (c?.outfit && typeof c.outfit === 'object') { const o = {};
      for (const k of ['skin', 'shirt', 'pants', 'hair']) if (hex(c.outfit[k])) o[k] = c.outfit[k];
      if (['kufi', 'cap', 'none'].includes(c.outfit.hat)) o.hat = c.outfit.hat === 'none' ? null : c.outfit.hat; if (c.outfit.hat === 'cap') o.cap = '#2f7de1';
      if (hex(c.outfit.hijab)) o.hijab = c.outfit.hijab; else if (c.outfit.hijab === false) o.hijab = null;
      if (Object.keys(o).length) out.cast[key].outfit = o; } }
  const ids = Object.keys(out.cast); const idOf = w => { const k = String(w || '').toLowerCase().replace(/[^a-z0-9_]/g, ''); if (k === 'narrator') return null; return ids.includes(k) ? k : null; };
  const clean = t => String(t || '').replace(/<(?!\/?y>)[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  for (const S of (sp.scenes || []).slice(0, sp.ownScript ? 30 : 9)) { /* the owner's own script keeps every scene */
    const sceneText = (S.beats || []).map(B => (typeof B?.narration === 'string' ? B.narration : B?.narration?.text || B?.line?.text || '')).join(' ');
    const set = placeOf(setOf(S.set) || 'livingRoom', sceneText); const W = WORLD.sets[set]; const allSpots = [...W.sit, ...(W.lie || []), ...W.stand];
    const sc = { set, time: pick(S.time, ['day', 'night', 'sunset'], 'day'), music: pick(S.music, WORLD.music, ty === 'fact' ? 'space' : 'chill'), start: {}, props: {}, beats: [] };
    if (S.draw && typeof S.draw === 'object') { const d = cleanDraw(S.draw); if (d.items.length || d.base) sc.draw = d; } const drawn = !!sc.draw; /* a drawn picture: no acting cast */
    if (S.title_card) sc.title_card = String(S.title_card).slice(0, 40);
    const used = new Set(); const free = () => W.stand.find(s => !used.has(s) && s !== 'door') || 'center';
    for (const [w, spot] of Object.entries(drawn ? {} : S.start || {})) { const id = idOf(w); if (!id) continue; let s2 = spot === 'offstage' ? 'offstage' : allSpots.includes(spot) && !used.has(spot) ? spot : null;
      if (!s2) s2 = W.stand.find(s => !used.has(s) && s !== 'door') || 'offstage'; if (s2 !== 'offstage') used.add(s2); sc.start[id] = s2; }
    for (const [p, where] of Object.entries(drawn ? {} : S.props || {})) { if (!WORLD.props.includes(p)) continue; const h = idOf(where); if (h) { sc.props[p] = h; if (!sc.start[h]) sc.start[h] = 'offstage'; } else if (W.surface.includes(where)) sc.props[p] = where; }
    for (const B of (S.beats || []).slice(0, 60)) {
      const b = {};
      const narr = typeof B.narration === 'string' ? B.narration : B.narration?.text; const oldLine = B.line && B.line.text ? B.line : null;
      if (narr && clean(narr)) { const cap = clean(narr); b.line = { who: 'narrator', text: cap.replace(/<\/?y>/g, '').slice(0, 300), caption: cap.slice(0, 320), emotion: 'neutral' }; }
      else if (oldLine && String(oldLine.who).toLowerCase() === 'narrator') { const cap = clean(oldLine.caption || oldLine.text); b.line = { who: 'narrator', text: clean(oldLine.text).replace(/<\/?y>/g, '').slice(0, 300), caption: cap.slice(0, 320), emotion: 'neutral' }; } // our own saved format, sent back to the AI for revisions
      else if (oldLine) { const who = idOf(oldLine.who) || ids[0]; if (!sc.start[who]) sc.start[who] = free(); const text = clean(oldLine.text).replace(/<\/?y>/g, '').slice(0, 240);
        b.line = { who, text, caption: clean(oldLine.caption || text).slice(0, 260), emotion: pick(oldLine.emotion, WORLD.emotions, 'neutral') }; }
      const acts = [];
      for (const A of (!drawn && Array.isArray(B.do) ? B.do : []).slice(0, 5)) { const who = idOf(A?.who); const act = A?.action; if (!who || !WORLD.actions.includes(act)) continue; if (!sc.start[who]) sc.start[who] = act === 'enter' ? 'offstage' : free();
        const a = { who, action: act }; if (typeof A.delay === 'number') a.delay = Math.max(0, Math.min(6, A.delay));
        const spotOrNear = v => (typeof v === 'string' && allSpots.includes(v)) ? v : (v && typeof v === 'object' && idOf(v.near)) ? { near: idOf(v.near), ...(typeof v.dist === 'number' ? { dist: v.dist } : {}) } : null;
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
      // a character's rare spoken line becomes its own short beat right after, framed on them
      const say = drawn ? null : B.say; const sw = say && idOf(say.who);
      if (sw && clean(say.text)) { if (!sc.start[sw]) sc.start[sw] = free(); const t2 = clean(say.text).replace(/<\/?y>/g, '').slice(0, 160);
        sc.beats.push({ line: { who: sw, text: t2, caption: t2, emotion: pick(say.emotion, WORLD.emotions, 'neutral') }, shot: `close:${sw}` }); }
    }
    sc.beats = dedupeSay(sc.beats);
    if (sc.beats.length) out.scenes.push(sc);
  }
  if (!out.scenes.length) throw new Error('The screenplay has no scenes');
  if (!ids.length && out.scenes.some(s => !s.draw)) throw new Error('The screenplay has no cast');
  return out;
}
export function lineCount(sp) { return sp.scenes.reduce((n, s) => n + s.beats.filter(b => b.line).length, 0); }
export function wordCount(sp) { return sp.scenes.reduce((n, s) => n + s.beats.reduce((m, b) => m + (b.line ? b.line.text.split(/\s+/).length : 0), 0), 0); }
// the words a person reads aloud for their own voiceover: one numbered paragraph per spoken beat
export function readingScript(sp) {
  const out = [`${String(sp.title).replace(/<[^>]+>/g, '')}`, 'Read each numbered paragraph, then pause for about one second before the next one.', ''];
  let n = 0; for (const [i, s] of sp.scenes.entries()) { out.push(`--- Scene ${i + 1}${s.title_card ? ': ' + s.title_card : ''} ---`);
    for (const b of s.beats) if (b.line) { n++; out.push(`${n}. ${b.line.who === 'narrator' ? '' : `(${b.line.who.toUpperCase()}, in a character voice) `}${b.line.text}`); } out.push(''); }
  return out.join('\n');
}
