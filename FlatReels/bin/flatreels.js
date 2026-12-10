#!/usr/bin/env node
// FlatReels: an idea -> a finished 1-3 minute vertical 2D cartoon video, told by a narrator (an AI voice or your own
// recording) while paper-cutout characters act it out. 24 fps, animated on twos. Everything runs on your computer;
// only the script writing calls an AI service with your own key. It never posts anything.
//
//   node bin/flatreels.js setup                           download voice models, create config.json
//   node bin/flatreels.js make "idea" [--fact] [--landscape]  write, voice, check and render one video (story by default; --landscape = 16:9)
//   node bin/flatreels.js daily                           1 story + 1 fact video on new topics
//   node bin/flatreels.js script "idea" [--fact]          only write the script (+ script.txt to read aloud)
//   node bin/flatreels.js voiceover <project> <file>      use your own recording (mp3/m4a/wav) for that project
//   node bin/flatreels.js voiceover <project> --remove    go back to the AI narrator
//   node bin/flatreels.js build <project>                 voices + check + render an existing (edited) project
//   node bin/flatreels.js preview <project>               contact sheet + clipping report (no full render)
//   node bin/flatreels.js render <project>                render only (voices already recorded)
//   add --pc to build/make/render to draw the frames on this PC instead of on GitHub
//   node bin/flatreels.js text <project>                  write the upload .txt for a finished video
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { untarBz2 } from '../src/untar.js';
import { P, loadConfig, saveConfig, log, OUTDIR, PROJ } from '../src/config.js';
import { canWrite, writeScreenplay, reviseForClipping, extendScreenplay, shortenScreenplay, pickTopics, writeUploadText } from '../src/ai.js';
import { readingScript, LENGTH } from '../shared/screenplay.js';
import { importVoiceover, removeVoiceover, hasVoiceover } from '../src/ownvoice.js';
import { recordVoices } from '../src/voice.js';
import os from 'node:os';
import { openProject, clipCheck, contactSheet, renderVideo, detectQuality, soundtrack } from '../src/render.js';
import { cloudRender, useGitHub } from '../src/cloud.js';
const FPS = 24; // film rate: characters draw on twos (12/s), fast action on ones (24/s)

const [cmd, ...rest] = process.argv.slice(2);
const flags = new Set(rest.filter(a => a.startsWith('--'))); const args = rest.filter(a => !a.startsWith('--'));
const type = flags.has('--fact') || flags.has('--informative') ? 'fact' : 'story';

const MODELS = [
  // full-precision Kokoro (334 MB): clearer, less buzzy voices than the int8 build. An old int8 install is upgraded.
  { dir: 'kokoro', check: 'model.onnx', keep: ['lexicon-extra.txt'], url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2', inner: 'kokoro-multi-lang-v1_0' },
  { dir: 'pocket', optional: true, check: 'lm_main.onnx', url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-pocket-tts-2026-01-26.tar.bz2', inner: 'sherpa-onnx-pocket-tts-2026-01-26' },
  { dir: 'asr', optional: true, check: 'base.en-tokens.txt', url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-base.en.tar.bz2', inner: 'sherpa-onnx-whisper-base.en' },
];

async function setup() {
  fs.mkdirSync(P('models'), { recursive: true });
  const engine = loadConfig().voiceEngine || 'kokoro';
  for (const m of MODELS) {
    if (m.optional && engine !== 'pocket') continue;
    if (fs.existsSync(P('models', m.dir, m.check))) { log(`model "${m.dir}" ok`); continue; }
    const tmp = P('models', m.dir + '.tar.bz2');
    if (fs.existsSync(tmp) && fs.statSync(tmp).size > 1e6) log(`using the already downloaded ${m.dir} model`);
    else { log(`downloading ${m.dir} model… (large file, this can take a while)`); const r = await fetch(m.url); if (!r.ok) throw new Error(`download failed (${r.status}): ${m.url}`);
      fs.writeFileSync(tmp + '.part', Buffer.from(await r.arrayBuffer())); fs.renameSync(tmp + '.part', tmp); }
    log(`  unpacking ${m.dir}… (about a minute)`); untarBz2(tmp, P('models')); fs.rmSync(tmp);
    const kept = (m.keep || []).map(f => [f, P('models', m.dir, f)]).filter(([, p]) => fs.existsSync(p)).map(([f, p]) => [f, fs.readFileSync(p)]); // learned words survive the upgrade
    fs.rmSync(P('models', m.dir), { recursive: true, force: true }); fs.renameSync(P('models', m.inner), P('models', m.dir));
    for (const [f, b] of kept) fs.writeFileSync(P('models', m.dir, f), b); log(`  ${m.dir} ready`);
  }
  const cfg = loadConfig(); const fileCfg = fs.existsSync(P('config.json')) ? JSON.parse(fs.readFileSync(P('config.json'), 'utf8')) : {};
  if (!canWrite(cfg) && process.stdin.isTTY) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const prov = (await rl.question('AI provider for scripts [gemini/anthropic/openai] (gemini): ')).trim() || 'gemini';
    const key = (await rl.question(`${prov} API key (or press Enter to skip; you can add one later in Settings): `)).trim(); rl.close(); if (key) { fileCfg.provider = prov; fileCfg.apiKey = key; }
  }
  saveConfig({ provider: 'gemini', apiKey: '', model: '', threads: 0, chromePath: '', minSeconds: 60, ...fileCfg });
  log('setup done. Try:  node bin/flatreels.js make "Dad tries to cook dinner without a recipe"');
}

const slug = t => String(t).replace(/<[^>]+>/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'video';
const history = () => { try { return JSON.parse(fs.readFileSync(P('log.json'), 'utf8')); } catch { return []; } };
function newProject(sp) { const n = String(history().length + fs.readdirSync(PROJ()).length + 1).padStart(3, '0'); const dir = PROJ(`${n}-${slug(sp.title || sp.prompt)}`); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'screenplay.json'), JSON.stringify(sp, null, 2)); writeReading(dir, sp); return dir; }
const writeReading = (dir, sp) => fs.writeFileSync(path.join(dir, 'script.txt'), readingScript(sp));
const sameDialogue = (a, b) => JSON.stringify(a.scenes.flatMap(s => s.beats.filter(x => x.line).map(x => x.line.text + x.line.who))) === JSON.stringify(b.scenes.flatMap(s => s.beats.filter(x => x.line).map(x => x.line.text + x.line.who)));

async function build(cfg, dir, { revise = true } = {}) {
  const quality = await detectQuality(cfg);
  log(hasVoiceover(dir) ? 'cutting your recording into paragraphs…' : 'recording the narrator…'); const vt = await recordVoices(cfg, dir); log(`  ${vt.toFixed(1)}s of voice`);
  let proj = await openProject(cfg, dir, quality); log(`  video length ${proj.total.toFixed(1)}s`);
  // length rules: never under 60 s or over 3 min; with the AI voice, aim for 2-3 minutes (too short -> the AI adds
  // beats, too long -> it trims), and the changed lines get voiced again. Your own recording is used as it is.
  const MIN = Math.max(cfg.minSeconds || 60, LENGTH.minSeconds), MAX = LENGTH.maxSeconds, AIM = Math.max(MIN, cfg.targetSeconds || 110);
  // a hand-written map explainer (format "map") is a long lesson: the owner allows up to 10 minutes and its script is never rewritten by the AI
  const sp0 = JSON.parse(fs.readFileSync(`${dir}/screenplay.json`, 'utf8')); const MAPV = sp0.format === 'map' || !!sp0.ownScript; // the owner's own script is never rewritten either
  if (MAPV && (proj.total < MIN || proj.total > 600)) { await proj.close(); throw new Error(`this map video is ${proj.total.toFixed(0)}s; it must be between ${MIN}s and 600s`); }
  if (MAPV) { /* length checked above */ }
  else if (hasVoiceover(dir)) { if (proj.total < MIN || proj.total > MAX + 2) { await proj.close(); throw new Error(`your recording makes a ${proj.total.toFixed(0)}s video, but it must be between ${MIN}s and ${MAX}s. Record it again (or edit screenplay.json and script.txt).`); } }
  else for (let round = 0; proj.total < AIM || proj.total > MAX; round++) {
    const short = proj.total < AIM;
    if (!canWrite(cfg) || round >= 3) { if (proj.total >= MIN && proj.total <= MAX) break; await proj.close(); throw new Error(`the video is ${proj.total.toFixed(1)}s (it must be ${MIN}-${MAX}s). Edit screenplay.json and run build again.`); }
    log(`  ${proj.total.toFixed(1)}s: asking the AI to make the story ${short ? 'longer' : 'shorter'}…`); const sp = JSON.parse(fs.readFileSync(`${dir}/screenplay.json`, 'utf8'));
    let sp2; try { sp2 = short ? await extendScreenplay(cfg, sp, proj.total, AIM) : await shortenScreenplay(cfg, sp, proj.total, MAX - 10); } catch (e) { log('  that did not work: ' + e.message); continue; }
    if (sp.aspect) sp2.aspect = sp.aspect; fs.writeFileSync(`${dir}/screenplay.json`, JSON.stringify(sp2, null, 2)); writeReading(dir, sp2); await proj.close();
    log('  recording the new lines…'); await recordVoices(cfg, dir); proj = await openProject(cfg, dir, quality); log(`  video length ${proj.total.toFixed(1)}s`);
  }
  for (let round = 0; ; round++) {
    log('checking for clipping…'); const issues = await clipCheck(proj);
    if (!issues.length) { log('  CLIPPING: none'); break; }
    log(`  ${issues.length} clipping problem(s):\n    ` + issues.slice(0, 8).join('\n    '));
    if (!revise || round >= 2 || !canWrite(cfg)) { log('  rendering anyway (see list above)'); break; }
    log('  asking the AI to restage those moments…'); const sp = JSON.parse(fs.readFileSync(`${dir}/screenplay.json`, 'utf8'));
    let sp2; try { sp2 = await reviseForClipping(cfg, sp, issues); } catch (e) { log('  revision failed: ' + e.message); break; }
    if (sp.aspect) sp2.aspect = sp.aspect; fs.writeFileSync(`${dir}/screenplay.json`, JSON.stringify(sp2, null, 2)); await proj.close();
    if (!sameDialogue(sp, sp2)) { if (hasVoiceover(dir) || sp.ownScript) { log('  (the AI wanted to change the words, but your recording is kept: rendering as it is)'); fs.writeFileSync(`${dir}/screenplay.json`, JSON.stringify(sp, null, 2)); proj = await openProject(cfg, dir, quality); break; } log('  narration changed, re-recording voices…'); await recordVoices(cfg, dir); }
    proj = await openProject(cfg, dir, quality);
  }
  await contactSheet(proj, `${dir}/preview.jpg`);
  return renderOut(cfg, dir, proj);
}
// draw the frames: on GitHub (default) or on this PC. The finished video always lands in the videos folder on D:.
async function renderOut(cfg, dir, proj) {
  fs.mkdirSync(OUTDIR(cfg), { recursive: true }); const out = OUTDIR(cfg, path.basename(dir) + '.mp4');
  if (!flags.has('--pc') && useGitHub(cfg)) {
    log('making the soundtrack…'); await soundtrack(proj, dir); const est = Math.round(proj.total * FPS * 0.045 + 150); await proj.close();
    log(`rendering on GitHub (about ${Math.ceil(est / 60)} min)…`); await cloudRender(cfg, dir, out, { estimate: est }); log('done: ' + out); return out; }
  log(`rendering ${out} on this PC (24 fps, on twos)…`); let last = 0;
  await renderVideo(proj, dir, out, { fps: FPS, onProgress: (d, n, eta) => { if (Date.now() - last > 15000 || d === n) { last = Date.now(); log(`  ${Math.round(d / n * 100)}%  ~${Math.ceil(eta / 60)} min left`); } } });
  await proj.close(); log('done: ' + out); return out;
}

async function finish(cfg, dir, out) {
  const sp = JSON.parse(fs.readFileSync(`${dir}/screenplay.json`, 'utf8'));
  try { const meta = await writeUploadText(cfg, sp); let eng = ''; try { eng = JSON.parse(fs.readFileSync(`${dir}/voice.json`, 'utf8')).engine; } catch {}
    const txt = `TITLE:\n${meta.title}\n\nDESCRIPTION:\n${meta.description}${eng === 'elevenlabs' ? '\n\nVoice: ElevenLabs' : ''}\n\nTAGS:\n${(meta.tags || []).join(', ')}\n`;
    fs.writeFileSync(out.replace(/\.mp4$/, '.txt'), txt); log('upload text: ' + out.replace(/\.mp4$/, '.txt')); } catch (e) { log('could not write upload text: ' + e.message); }
  const h = history(); h.push({ file: path.basename(out), type: sp.type, title: String(sp.title).replace(/<[^>]+>/g, ''), idea: sp.prompt, date: new Date().toISOString().slice(0, 10) });
  fs.writeFileSync(P('log.json'), JSON.stringify(h, null, 2));
}

async function make(cfg, idea, t) {
  log(`writing a ${t} script: ${idea.replace(/\s+/g, ' ').slice(0, 80)}`); const sp = await writeScreenplay(cfg, idea, t, history().map(x => x.title + ' — ' + x.idea), { script: flags.has('--script') });
  if (flags.has('--landscape')) sp.aspect = 'landscape';
  const dir = newProject(sp); log('  project: ' + dir); const out = await build(cfg, dir); await finish(cfg, dir, out); return out;
}

async function main() {
  if (cmd !== 'cloudrender') fs.mkdirSync(PROJ(), { recursive: true });
  if (cmd === 'setup') return setup();
  const cfg = loadConfig();
  if (cmd === 'make') { if (!args[0]) throw new Error('usage: make "your idea" [--fact]'); return make(cfg, args.join(' '), type); }
  if (cmd === 'daily') { const t = await pickTopics(cfg, history().map(x => `${x.type}: ${x.title} — ${x.idea}`)); log('today: ', t);
    const outs = []; for (const [ty, idea] of [['story', t.story], ['fact', t.fact]]) { try { outs.push(await make(cfg, idea, ty)); } catch (e) { log(`${ty} video failed: ${e.message}`); } } log('finished:', outs); return; }
  if (cmd === 'script') { const sp = await writeScreenplay(cfg, args.join(' '), type, history().map(x => x.title + ' — ' + x.idea)); if (flags.has('--landscape')) sp.aspect = 'landscape'; const dir = newProject(sp); log(`script written: ${dir}\\screenplay.json\n  to read it yourself: ${dir}\\script.txt, then: node bin\\flatreels.js voiceover ${path.basename(dir)} <your recording>\n  then: node bin\\flatreels.js build ${path.basename(dir)}`); return; }
  if (cmd === 'lesson') { const file = args[0] && path.resolve(args[0]); if (!file || !fs.existsSync(file)) throw new Error('usage: lesson <script.txt> [--own]');
    const { writeMapLesson } = await import('../src/maplesson.js'); /* the owner's own tool, not in the public release */ const sp = await writeMapLesson(cfg, fs.readFileSync(file, 'utf8')); const dir = newProject(sp); log(`lesson written: ${dir}`);
    if (flags.has('--own')) { log('script written: ' + path.join(dir, 'screenplay.json')); log('  read script.txt aloud, then upload your recording in the FlatReels window (or: node bin/flatreels.js voiceover ' + path.basename(dir) + ' <file> --build)'); return; }
    const out = await build(cfg, dir); return finish(cfg, dir, out); }
  const dirOf = a => { if (!a) throw new Error('give a project folder name (see the projects folder)'); return fs.existsSync(a) ? path.resolve(a) : PROJ(a); };
  if (cmd === 'voiceover') { const dir = dirOf(args[0]); if (flags.has('--remove')) { removeVoiceover(dir); log('your recording was removed; the AI narrator will be used'); return; }
    if (!args[1]) throw new Error('usage: voiceover <project> <your recording file>'); importVoiceover(dir, path.resolve(args[1])); if (flags.has('--build')) { const out = await build(cfg, dir); return finish(cfg, dir, out); } log(`now run: node bin\\flatreels.js build ${path.basename(dir)}`); return; }
  if (cmd === 'build') { const dir = dirOf(args[0]); const out = await build(cfg, dir, { revise: !flags.has('--no-revise') }); return finish(cfg, dir, out); }
  if (cmd === 'preview') { const dir = dirOf(args[0]); await recordVoices(cfg, dir); /* records only new or changed lines */ const proj = await openProject(cfg, dir, await detectQuality(cfg));
    const issues = await clipCheck(proj); await contactSheet(proj, `${dir}/preview.jpg`); await proj.close(); log(`length ${proj.total.toFixed(1)}s, ${issues.length ? issues.length + ' clipping problems:\n  ' + issues.join('\n  ') : 'CLIPPING: none'}\npreview: ${dir}/preview.jpg`); return; }
  // render only: for a project whose voices are already recorded (e.g. on a cloud machine with no voice models and no AI key)
  if (cmd === 'render') { const dir = dirOf(args[0]); if (!fs.existsSync(`${dir}/voice.json`)) throw new Error('record the voices first (preview or build on your PC)');
    const quality = await detectQuality(cfg); const proj = await openProject(cfg, dir, quality); log(`  video length ${proj.total.toFixed(1)}s`);
    const issues = await clipCheck(proj); log(issues.length ? `  ${issues.length} clipping problem(s):\n    ${issues.join('\n    ')}` : '  CLIPPING: none');
    if (issues.length && !flags.has('--force')) { await proj.close(); throw new Error('clipping found: fix the screenplay on your PC (or add --force)'); }
    await renderOut(cfg, dir, proj); return; }
  // upload text + history for a video that was rendered elsewhere
  // runs on GitHub's computer (see .github/workflows/render.yml): voices and soundtrack come from the PC
  if (cmd === 'cloudrender') { const dir = path.resolve(args[0]); const proj = await openProject(cfg, dir, 'cpu'); const workers = Math.max(1, os.cpus().length);
    log(`video length ${proj.total.toFixed(1)}s, drawing with ${workers} tabs`); let last = 0;
    await renderVideo(proj, dir, `${dir}/out.mp4`, { fps: FPS, mix: `${dir}/mix.m4a`, workers, crf: 24, preset: 'slow', /* flat cartoon compresses well: a much smaller download, no visible loss */ onProgress: (d, n, eta) => { if (Date.now() - last > 20000 || d === n) { last = Date.now(); log(`  ${Math.round(d / n * 100)}%  ~${Math.ceil(eta / 60)} min left`); } } });
    await proj.close(); log('done'); return; }
  if (cmd === 'text') { const dir = dirOf(args[0]); const out = OUTDIR(cfg, path.basename(dir) + '.mp4'); if (!fs.existsSync(out)) throw new Error('video not found: ' + out); return finish(cfg, dir, out); }
  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 16).join('\n').replace(/^\/\/ ?/gm, ''));
}
main().catch(e => { console.error('\nERROR: ' + e.message); process.exit(1); });
