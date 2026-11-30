// Pronunciations for the Kokoro voice. Kokoro only speaks words it finds in its dictionary and silently SKIPS the rest,
// so before recording, every word of the script is checked: numbers become words, plurals/-ing/-ed are built from
// the base word, and anything still unknown (names, Islamic terms, slang) gets a pronunciation from the list below,
// from the AI (cached in models/kokoro/lexicon-extra.txt), or from simple spelling rules as a last resort.
import fs from 'node:fs';

// hand-written pronunciations (Kokoro phoneme symbols, space separated)
const SEED = {
  fajr: 'f ˈ ɑ ʤ ɚ', isha: 'ˈ i ʃ ə', maghrib: 'm ˈ ɑ ɡ ɹ ɪ b', asr: 'ˈ ɑ s ɚ', dhuhr: 'd ˈ u h ɚ', zuhr: 'z ˈ u h ɚ', wudu: 'w u d ˈ u', wudhu: 'w u d ˈ u',
  salah: 's ɑ l ˈ ɑ', salat: 's ɑ l ˈ ɑ t', namaz: 'n ə m ˈ ɑ z', quran: 'k ʊ ɹ ˈ ɑ n', "qur'an": 'k ʊ ɹ ˈ ɑ n', sunnah: 's ˈ ʊ n ə', sunna: 's ˈ ʊ n ə',
  alhamdulillah: 'ˌ ɑ l h ɑ m d ʊ l ɪ l ˈ ɑ', subhanallah: 's ˌ ʊ b h ɑ n ə l ˈ ɑ', mashallah: 'm ˌ ɑ ʃ ɑ l ˈ ɑ', mashaallah: 'm ˌ ɑ ʃ ɑ l ˈ ɑ',
  inshaallah: 'ɪ n ʃ ˈ ɑ l ə', assalamu: 'ɑ s ə l ˈ ɑ m u', alaikum: 'ɑ l ˈ A k u m', alaykum: 'ɑ l ˈ A k u m', walaikum: 'w ɑ l ˈ A k u m', salam: 's ə l ˈ ɑ m',
  salaam: 's ə l ˈ ɑ m', jazakallah: 'ʤ ə z ˌ ɑ k ə l ˈ ɑ', khair: 'k ˈ A ɹ', khairan: 'k ˈ A ɹ ɑ n', iftar: 'ɪ f t ˈ ɑ ɹ', suhoor: 's ʊ h ˈ ʊ ɹ', sehri: 's ˈ ɛ h ɹ i',
  taraweeh: 't ˌ ɑ ɹ ə w ˈ i', dua: 'd ˈ u ɑ', duas: 'd ˈ u ɑ z', jummah: 'ʤ ˈ ʊ m ə', jumuah: 'ʤ ˈ u m u ɑ', adhaan: 'ɑ ð ˈ ɑ n', azan: 'ɑ z ˈ ɑ n', hafiz: 'h ˈ ɑ f ɪ z',
  akhi: 'ˈ ɑ k i', habibi: 'h ə b ˈ i b i', ammi: 'ˈ ʌ m i', abbu: 'ˈ ʌ b u', nani: 'n ˈ ɑ n i', dadi: 'd ˈ ɑ d i', baba: 'b ˈ ɑ b ɑ', beta: 'b ˈ A t ɑ',
  zayd: 'z ˈ A d', zaid: 'z ˈ A d', yusuf: 'j ˈ u s ə f', yousuf: 'j ˈ u s ə f', omar: 'ˈ O m ɑ ɹ', umar: 'ˈ u m ɑ ɹ', aisha: 'ɑ ˈ i ʃ ə', ayesha: 'ɑ ˈ i ʃ ə',
  ahmed: 'ˈ ɑ m ɛ d', ahmad: 'ˈ ɑ m ə d', bilal: 'b ɪ l ˈ ɑ l', ibrahim: 'ˌ ɪ b ɹ ə h ˈ i m', hamza: 'h ˈ ɑ m z ə', hassan: 'h ə s ˈ ɑ n', hussain: 'h ʊ s ˈ A n',
  maryam: 'm ˈ ɑ ɹ j ə m', zainab: 'z ˈ A n ɑ b', ayaan: 'ɑ j ˈ ɑ n', rayan: 'ɹ ɑ j ˈ ɑ n', zara: 'z ˈ ɑ ɹ ə', sara: 's ˈ ɑ ɹ ə', musa: 'm ˈ u s ɑ', isa: 'ˈ i s ɑ',
  skibidi: 's k ˈ ɪ b ɪ d i', rizz: 'ɹ ˈ ɪ z', sus: 's ˈ ʌ s', noob: 'n ˈ u b', bruh: 'b ɹ ˈ ʌ', zzz: 'z ː ː', shh: 'ʃ ː', psst: 'p s ː t', ugh: 'ˈ ʌ ɡ', ew: 'ˈ i u',
  ay: 'ˈ A', em: 'ˈ ɛ m', pee: 'p ˈ i', yay: 'j ˈ A', woah: 'w ˈ O', whoa: 'w ˈ O', aww: 'ˈ ɔ', oof: 'ˈ u f', haha: 'h ɑ h ˈ ɑ', hahaha: 'h ɑ h ɑ h ˈ ɑ', lol: 'l ˈ ɑ l', omg: 'ˌ O ˌ ɛ m ʤ ˈ i',
};

// ---------- numbers -> words ----------
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function int(n) {
  n = Math.floor(n); if (n < 0) return 'minus ' + int(-n); if (n < 20) return ONES[n]; if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
  if (n < 1000) return ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' and ' + int(n % 100) : '');
  for (const [v, w] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']]) if (n >= v) return int(n / v) + ' ' + w + (n % v ? (n % v < 100 ? ' and ' : ' ') + int(n % v) : '');
}
const year = n => (n >= 2000 && n < 2010) ? int(n) : (n % 100 === 0 ? int(n / 100) + ' hundred' : int(Math.floor(n / 100)) + ' ' + (n % 100 < 10 ? 'oh ' + ONES[n % 100] : int(n % 100)));
const ORD = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
const ordinal = n => { const w = int(n).split(' '); const l = w.pop(); w.push(ORD[l] || (l.endsWith('y') ? l.slice(0, -1) + 'ieth' : l + 'th')); return w.join(' '); };

// turn the script text into plain speakable words (the subtitles keep the original text)
export function speakable(text) {
  let t = String(text).replace(/<[^>]+>/g, '').replace(/[‘’`´]/g, "'").replace(/[“”]/g, '"').replace(/&/g, ' and ');
  t = t.replace(/\b(\d{1,2}):(\d{2})\s*([ap])\.?\s*m\b\.?/gi, (_, h, m, ap) => `${int(+h)} ${+m === 0 ? '' : (+m < 10 ? 'oh ' + ONES[+m] : int(+m))} ${ap.toLowerCase() === 'a' ? 'ay em' : 'pee em'}`);
  t = t.replace(/\b(\d{1,2}):(\d{2})\b/g, (_, h, m) => `${int(+h)} ${+m === 0 ? "o'clock" : (+m < 10 ? 'oh ' + ONES[+m] : int(+m))}`);
  t = t.replace(/\b(\d{1,2})\s*([ap])\.?m\b\.?/gi, (_, h, ap) => `${int(+h)} ${ap.toLowerCase() === 'a' ? 'ay em' : 'pee em'}`);
  t = t.replace(/\$(\d[\d,]*)(\.\d+)?/g, (_, a, b) => `${int(+a.replace(/,/g, ''))} dollars${b ? ' and ' + int(Math.round(+b * 100)) + ' cents' : ''}`);
  t = t.replace(/(\d[\d,]*(?:\.\d+)?)\s*%/g, (_, a) => a + ' percent');
  t = t.replace(/\b(\d+)(st|nd|rd|th)\b/gi, (_, n) => ordinal(+n));
  t = t.replace(/\b(1[1-9]\d\d|20\d\d)s\b/g, (_, n) => year(+n).replace(/y$/, 'ie') + 's');
  t = t.replace(/\b(\d[\d,]*)\.(\d+)\b/g, (_, a, b) => `${int(+a.replace(/,/g, ''))} point ${b.split('').map(d => ONES[+d]).join(' ')}`);
  t = t.replace(/\b\d{1,3}(,\d{3})+\b/g, m => int(+m.replace(/,/g, '')));
  t = t.replace(/\b(1[1-9]\d\d|20\d\d)\b/g, (m, n, off, s) => (/\b(in|since|by|of|from|year|until|before|after)\s+$/i.test(s.slice(Math.max(0, off - 7), off)) ? year(+n) : int(+n)));
  t = t.replace(/\b\d+\b/g, m => int(+m));
  t = t.replace(/\b([A-Z]{2,5})\b/g, (m) => m); // all-caps words stay (read as words)
  t = t.replace(/(\w)-(\w)/g, '$1 $2').replace(/\s+/g, ' ').trim();
  return t;
}

// ---------- dictionary ----------
let LEX = null, LEXFILE = '';
export function loadLexicon(file) {
  if (LEX && LEXFILE === file) return LEX; LEX = new Map(); LEXFILE = file;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) { const i = line.indexOf(' '); if (i > 0) { const w = line.slice(0, i); if (!LEX.has(w)) LEX.set(w, line.slice(i + 1).trim()); } }
  return LEX;
}
const VOWEL = /[aeiouyæɑɐɒɔəɚɛɜɪʊʌAIOWYQᵊᵻ]/;
const lastPh = p => p.trim().split(' ').filter(x => !/[ˈˌː]/.test(x)).pop() || '';
const sEnd = p => { const l = lastPh(p); return /[szʃʒʧʤ]/.test(l) ? p + ' ᵻ z' : /[ptkfθ]/.test(l) ? p + ' s' : p + ' z'; };
const edEnd = p => { const l = lastPh(p); return /[td]/.test(l) ? p + ' ᵻ d' : /[pkfθsʃʧ]/.test(l) ? p + ' t' : p + ' d'; };

// build a pronunciation from words the dictionary does know
function derive(w, lex, depth = 0) {
  if (lex.has(w)) return lex.get(w); if (SEED[w]) return SEED[w]; if (depth > 2 || w.length < 2) return null;
  const tryW = x => derive(x, lex, depth + 1);
  const st = w.replace(/(.)\1{2,}/g, '$1'); if (st !== w) { const p = tryW(st) || tryW(w.replace(/(.)\1{2,}/g, '$1$1')); if (p) return p; } // noooo, brooo
  let m;
  if ((m = w.match(/^(.+)'s$/)) || (m = w.match(/^(.+s)'$/))) { const p = tryW(m[1]); if (p) return w.endsWith("'") ? p : sEnd(p); }
  if ((m = w.match(/^(.+)ies$/))) { const p = tryW(m[1] + 'y'); if (p) return sEnd(p); }
  if ((m = w.match(/^(.+)es$/)) && /(s|x|z|ch|sh)$/.test(m[1])) { const p = tryW(m[1]); if (p) return sEnd(p); }
  if ((m = w.match(/^(.+)s$/)) && !w.endsWith('ss')) { const p = tryW(m[1]); if (p) return sEnd(p); }
  if ((m = w.match(/^(.+)ied$/))) { const p = tryW(m[1] + 'y'); if (p) return p + ' d'; }
  if ((m = w.match(/^(.+)ed$/))) { for (const b of [m[1], m[1] + 'e', m[1].replace(/(.)\1$/, '$1')]) { const p = tryW(b); if (p) return edEnd(p); } }
  if ((m = w.match(/^(.+)in[g']?$/))) { for (const b of [m[1], m[1] + 'e', m[1].replace(/(.)\1$/, '$1')]) { const p = tryW(b); if (p) return p + ' ɪ ŋ'; } }
  if ((m = w.match(/^(.+)ers?$/))) { for (const b of [m[1], m[1] + 'e', m[1].replace(/(.)\1$/, '$1')]) { const p = tryW(b); if (p) return p + ' ɚ' + (w.endsWith('s') ? ' z' : ''); } }
  if ((m = w.match(/^(.+)ly$/))) { const p = tryW(m[1]); if (p) return p + ' l i'; }
  if ((m = w.match(/^(.+)ness$/))) { const p = tryW(m[1]); if (p) return p + ' n ə s'; }
  if ((m = w.match(/^(.{3,})y$/))) { const p = tryW(m[1]); if (p) return p + ' i'; }
  if ((m = w.match(/^(un|re|super|mega|ultra)(.+)$/))) { const p = tryW(m[2]); if (p) return (lex.get(m[1]) || { un: 'ʌ n', re: 'ɹ i', super: 's ˈ u p ɚ', mega: 'm ˈ ɛ ɡ ə', ultra: 'ˈ ʌ l t ɹ ə' }[m[1]]) + ' ' + p.replace(/ˈ/g, 'ˌ'); }
  for (let i = 3; i <= w.length - 3; i++) { const a = lex.get(w.slice(0, i)), b = lex.get(w.slice(i)); if (a && b) return a + ' ' + b.replace(/ˈ/g, 'ˌ'); } // compound words
  return null;
}

// last resort: simple spelling rules
function spellRules(w) {
  const R = [['tch', 'ʧ'], ['sh', 'ʃ'], ['ch', 'ʧ'], ['th', 'θ'], ['ph', 'f'], ['kh', 'k'], ['gh', 'ɡ'], ['dh', 'd'], ['ck', 'k'], ['ng', 'ŋ'], ['qu', 'k w'], ['ee', 'i'], ['oo', 'u'], ['ou', 'W'], ['ow', 'W'],
    ['ai', 'A'], ['ay', 'A'], ['ei', 'A'], ['ey', 'A'], ['ie', 'i'], ['ea', 'i'], ['oa', 'O'], ['oi', 'Y'], ['oy', 'Y'], ['aa', 'ɑ'], ['a', 'ɑ'], ['e', 'ɛ'], ['i', 'ɪ'], ['o', 'O'], ['u', 'u'], ['y', 'i'],
    ['b', 'b'], ['c', 'k'], ['d', 'd'], ['f', 'f'], ['g', 'ɡ'], ['h', 'h'], ['j', 'ʤ'], ['k', 'k'], ['l', 'l'], ['m', 'm'], ['n', 'n'], ['p', 'p'], ['q', 'k'], ['r', 'ɹ'], ['s', 's'], ['t', 't'], ['v', 'v'], ['w', 'w'], ['x', 'k s'], ['z', 'z']];
  const out = []; let s = w.toLowerCase().replace(/[^a-z]/g, ''); if (s.length > 2 && s.endsWith('e') && !/[aeiou]e$/.test(s)) s = s.slice(0, -1);
  while (s) { const r = R.find(([k]) => s.startsWith(k)); if (!r) { s = s.slice(1); continue; } out.push(...r[1].split(' ')); s = s.slice(r[0].length); }
  const v = out.findIndex(x => VOWEL.test(x)); if (v >= 0) out.splice(v, 0, 'ˈ'); return out.join(' ') || null;
}

// IPA from the AI -> Kokoro symbols
export function ipaToTokens(ipa, tokens) {
  let s = String(ipa).replace(/[\/\[\]\.]/g, '').replace(/ˑ/g, '').replace(/'/g, 'ˈ').replace(/ /g, '');
  for (const [a, b] of [['eɪ', 'A'], ['aɪ', 'I'], ['oʊ', 'O'], ['əʊ', 'O'], ['aʊ', 'W'], ['ɔɪ', 'Y'], ['dʒ', 'ʤ'], ['tʃ', 'ʧ'], ['ɝ', 'ɜɹ'], ['ɡ', 'ɡ'], ['g', 'ɡ'], ['r', 'ɹ'], ['ɫ', 'l'], ['ɐ', 'ə'], ['x', 'k'], ['ħ', 'h'], ['ʕ', ''], ['q', 'k'], ['ɣ', 'ɡ']]) s = s.split(a).join(b);
  const out = []; for (const ch of s) if (tokens.has(ch)) out.push(ch);
  return out.some(x => VOWEL.test(x)) ? out.join(' ') : null;
}

// every word of the given lines that Kokoro would skip
export function unknownWords(texts, lex) {
  const out = new Set();
  for (const t of texts) for (let w of speakable(t).toLowerCase().split(/[^a-z']+/)) { w = w.replace(/^'+|'+$/g, ''); if (w && /[a-z]/.test(w) && !lex.has(w)) out.add(w); }
  return [...out];
}

// make sure every word has a pronunciation; returns lines for the extra dictionary file
export async function resolveWords(words, lex, tokens, askAI, extraFile) {
  const known = new Map(); if (fs.existsSync(extraFile)) for (const l of fs.readFileSync(extraFile, 'utf8').split('\n')) { const i = l.indexOf(' '); if (i > 0) known.set(l.slice(0, i), l.slice(i + 1)); }
  const need = [];
  for (const w of words) { if (known.has(w)) continue; const p = derive(w, lex); if (p) known.set(w, p); else need.push(w); }
  if (need.length && askAI) { try { const got = await askAI(need); for (const w of need) { const p = got[w] && ipaToTokens(got[w], tokens); if (p) known.set(w, p); } } catch {} }
  const rules = []; for (const w of need) if (!known.has(w)) { const p = spellRules(w); if (p) { known.set(w, p); rules.push(w); } }
  fs.writeFileSync(extraFile, [...known].map(([w, p]) => `${w} ${p}`).join('\n') + '\n');
  return { fromAI: need.filter(w => !rules.includes(w)), byRules: rules };
}
