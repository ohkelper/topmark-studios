// Settings live in config.json next to package.json (created by `flatreels setup`). Environment variables override.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const P = (...a) => path.join(ROOT, ...a);

const DEFAULTS = {
  provider: 'gemini',               // 'gemini' | 'anthropic' | 'openai'
  apiKey: '',                       // or set ANTHROPIC_API_KEY / OPENAI_API_KEY
  model: '',                        // empty = provider default
  threads: 0,                       // CPU threads for voices (0 = all cores)
  chromePath: '',                   // optional: use an installed Chrome instead of the bundled one
  outputDir: path.join(os.homedir(), 'Videos', 'FlatReels'), // finished videos (the owner's config.json puts them on D:)
  projectsDir: 'projects',          // working files for each video (inside the program folder)
  renderOn: 'auto',                 // 'auto' = GitHub when this PC is set up for it, 'github' = always GitHub, 'pc' = this computer
  cloudRepo: '',                    // empty = this folder's GitHub repo (git remote origin)
  minSeconds: 60,
  voiceEngine: 'kokoro',            // 'kokoro' (free, on your PC) | 'elevenlabs' (your ElevenLabs key) | 'pocket' (old)
  elevenKey: '',                    // or set ELEVENLABS_API_KEY
  minimaxKey: '',                   // or set MINIMAX_API_KEY
  elevenModel: 'eleven_multilingual_v2', // 'eleven_flash_v2_5' uses half the credits
  elevenVoices: {},                 // optional: { "kid": "<voice id>", ... } to pick your own voices
};
export function loadConfig() {
  let c = { ...DEFAULTS };
  const f = P('config.json');
  if (fs.existsSync(f)) { try { c = { ...c, ...JSON.parse(fs.readFileSync(f, 'utf8')) }; } catch (e) { throw new Error('config.json is not valid JSON: ' + e.message); } }
  if (process.env.BLOCKREELS_PROVIDER) c.provider = process.env.BLOCKREELS_PROVIDER;
  if (!c.apiKey) c.apiKey = ({ openai: process.env.OPENAI_API_KEY, gemini: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY, anthropic: process.env.ANTHROPIC_API_KEY })[c.provider] || '';
  if (!c.minimaxKey) c.minimaxKey = process.env.MINIMAX_API_KEY || '';
  if (!c.elevenKey) c.elevenKey = process.env.ELEVENLABS_API_KEY || process.env.ELEVEN_API_KEY || '';
  if (!c.model) c.model = ({ anthropic: 'claude-sonnet-5-5', gemini: 'gemini-flash-latest' })[c.provider] || '';
  return c;
}
// where finished videos and project folders live (absolute paths; relative ones are inside the program folder)
export const OUTDIR = (cfg, ...a) => path.join(path.resolve(ROOT, cfg.outputDir || 'output'), ...a);
let projRoot = null;
export const PROJ = (...a) => { if (!projRoot) projRoot = path.resolve(ROOT, loadConfig().projectsDir || 'projects'); return path.join(projRoot, ...a); };
export function saveConfig(c) { fs.writeFileSync(P('config.json'), JSON.stringify(c, null, 2)); }
export const log = (...a) => console.log(new Date().toTimeString().slice(0, 8), ...a);
