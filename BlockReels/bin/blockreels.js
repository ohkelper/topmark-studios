#!/usr/bin/env node
// BlockReels: prompt -> finished 60-80 s vertical 3D short. This PC writes the script (AI), records the voices and checks
// every scene; GitHub draws the frames (add --pc to draw them here instead). Nothing is ever posted.
//
//   node bin/blockreels.js setup                         download voice models, create config.json
//   node bin/blockreels.js make "idea" [--informative]   write, voice, check and render one video
//   node bin/blockreels.js daily                         1 funny + 1 informative video on new topics
//   node bin/blockreels.js script "idea" [--informative] only write the script (edit it, then `build`)
//   node bin/blockreels.js build <project>               voices + check + render an existing (edited) project
//   node bin/blockreels.js preview <project>             contact sheet + clipping report (no full render)
//   node bin/blockreels.js render <project>              render only (voices already recorded; no AI, no voice models)
//   node bin/blockreels.js text <project>                write the upload .txt for a video rendered elsewhere
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { untarBz2 } from '../src/untar.js';
import { P, loadConfig, saveConfig, log } from '../src/config.js';
import { canWrite, writeScreenplay, reviseForClipping, pickTopics, writeUploadText } from '../src/ai.js';
import { recordVoices } from '../src/voice.js';
import { openProject, clipCheck, contactSheet, renderVideo, detectQuality, soundtrack } from '../src/render.js';
import { cloudRender, useGitHub } from '../src/cloud.js';

const [cmd, ...rest] = process.argv.slice(2);
const flags = new Set(rest.filter(a => a.startsWith('--'))); const args = rest.filter(a => !a.startsWith('--'));
const type = flags.has('--informative') ? 'informative' : 'funny';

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
  saveConfig({ provider: 'gemini', apiKey: '', model: '', quality: 'auto', gpu: 'auto', threads: 0, chromePath: '', outputDir: 'output', minSeconds: 60, ...fileCfg });
  log('setup done. Try:  node bin/blockreels.js make "Dad tries to cook dinner without a recipe"');
}

const slug = t => String(t).replace(/<[^>]+>/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'video';
const history = () => { try { return JSON.parse(fs.readFileSync(P('log.json'), 'utf8')); } catch { return []; } };
function newProject(sp) { const n = String(history().length + fs.readdirSync(P('projects')).length + 1).padStart(3, '0'); const dir = P('projects', `${n}-${slug(sp.title || sp.prompt)}`); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'screenplay.json'), JSON.stringify(sp, null, 2)); return dir; }
const sameDialogue = (a, b) => JSON.stringify(a.scenes.flatMap(s => s.beats.filter(x => x.line).map(x => x.line.text + x.line.who))) === JSON.stringify(b.scenes.flatMap(s => s.beats.filter(x => x.line).map(x => x.line.text + x.line.who)));

async function build(cfg, dir, { revise = true } = {}) {
  const quality = await detectQuality(cfg);
  log('recording voices…'); const vt = await recordVoices(cfg, dir); log(`  ${vt.toFixed(1)}s of dialogue`);
  let proj = await openProject(cfg, dir, quality); log(`  video length ${proj.total.toFixed(1)}s`);
  if (proj.total < cfg.minSeconds) log(`  WARNING: shorter than ${cfg.minSeconds}s. Add a few lines to screenplay.json and run build again.`);
  for (let round = 0; ; round++) {
    log('checking for clipping…'); const issues = await clipCheck(proj);
    if (!issues.length) { log('  CLIPPING: none'); break; }
    log(`  ${issues.length} clipping problem(s):\n    ` + issues.slice(0, 8).join('\n    '));
    if (!revise || round >= 2 || !canWrite(cfg)) { log('  rendering anyway (see list above)'); break; }
    log('  asking the AI to restage those moments…'); const sp = JSON.parse(fs.readFileSync(`${dir}/screenplay.json`, 'utf8'));
    let sp2; try { sp2 = await reviseForClipping(cfg, sp, issues); } catch (e) { log('  revision failed: ' + e.message); break; }
    fs.writeFileSync(`${dir}/screenplay.json`, JSON.stringify(sp2, null, 2)); await proj.close();
    if (!sameDialogue(sp, sp2)) { log('  dialogue changed, re-recording voices…'); await recordVoices(cfg, dir); }
    proj = await openProject(cfg, dir, quality);
  }
  await contactSheet(proj, `${dir}/preview.jpg`);
  fs.mkdirSync(P(cfg.outputDir), { recursive: true }); const out = P(cfg.outputDir, path.basename(dir) + '.mp4');
  // draw the frames on GitHub (default): this PC only makes the script, voices, checks and soundtrack
  if (!flags.has('--pc') && useGitHub(cfg)) {
    log('making the soundtrack…'); await soundtrack(proj, dir); const est = Math.round(proj.total * 30 * 0.25 + 180); await proj.close();
    log(`rendering on GitHub (about ${Math.ceil(est / 60)} min)…`); await cloudRender(cfg, dir, out, { estimate: est }); log('done: ' + out); return out; }
  log(`rendering ${out} on this PC (quality "${quality}")…`); let last = 0;
  await renderVideo(proj, dir, out, { fps: [30, 60].includes(+cfg.fps) ? +cfg.fps : 30, onProgress: (d, n, eta) => { if (Date.now() - last > 15000 || d === n) { last = Date.now(); log(`  ${Math.round(d / n * 100)}%  ~${Math.ceil(eta / 60)} min left`); } } });
  await proj.close(); log('done: ' + out); return out;
}

async function finish(cfg, dir, out) {
  const sp = JSON.parse(fs.readFileSync(`${dir}/screenplay.json`, 'utf8'));
  try { const meta = await writeUploadText(cfg, sp); let eng = ''; try { eng = JSON.parse(fs.readFileSync(`${dir}/voice.json`, 'utf8')).engine; } catch {}
    const txt = `TITLE:\n${meta.title}\n\nDESCRIPTION:\n${meta.description}${eng === 'elevenlabs' ? '\n\nVoices: ElevenLabs' : ''}\n\nTAGS:\n${(meta.tags || []).join(', ')}\n`;
    fs.writeFileSync(out.replace(/\.mp4$/, '.txt'), txt); log('upload text: ' + out.replace(/\.mp4$/, '.txt')); } catch (e) { log('could not write upload text: ' + e.message); }
  const h = history(); h.push({ file: path.basename(out), type: sp.type, title: String(sp.title).replace(/<[^>]+>/g, ''), idea: sp.prompt, date: new Date().toISOString().slice(0, 10) });
  fs.writeFileSync(P('log.json'), JSON.stringify(h, null, 2));
}

async function make(cfg, idea, t) {
  log(`writing a ${t} script: ${idea}`); const sp = await writeScreenplay(cfg, idea, t, history().map(x => x.title + ' — ' + x.idea));
  const dir = newProject(sp); log('  project: ' + dir); const out = await build(cfg, dir); await finish(cfg, dir, out); return out;
}

async function main() {
  if (cmd !== 'cloudrender') fs.mkdirSync(P('projects'), { recursive: true });
  if (cmd === 'setup') return setup();
  const cfg = loadConfig();
  if (cmd === 'make') { if (!args[0]) throw new Error('usage: make "your idea" [--informative]'); return make(cfg, args.join(' '), type); }
  if (cmd === 'daily') { const t = await pickTopics(cfg, history().map(x => `${x.type}: ${x.title} — ${x.idea}`)); log('today: ', t);
    const outs = []; for (const [ty, idea] of [['funny', t.funny], ['informative', t.informative]]) { try { outs.push(await make(cfg, idea, ty)); } catch (e) { log(`${ty} video failed: ${e.message}`); } } log('finished:', outs); return; }
  if (cmd === 'script') { const sp = await writeScreenplay(cfg, args.join(' '), type); const dir = newProject(sp); log('script written: ' + dir + '/screenplay.json  (edit it, then run: build ' + path.basename(dir) + ')'); return; }
  const dirOf = a => { if (!a) throw new Error('give a project folder name (see the projects folder)'); return fs.existsSync(a) ? path.resolve(a) : P('projects', a); };
  if (cmd === 'build') { const dir = dirOf(args[0]); const out = await build(cfg, dir, { revise: !flags.has('--no-revise') }); return finish(cfg, dir, out); }
  if (cmd === 'preview') { const dir = dirOf(args[0]); await recordVoices(cfg, dir); /* records only new or changed lines */ const proj = await openProject(cfg, dir, await detectQuality(cfg));
    const issues = await clipCheck(proj); await contactSheet(proj, `${dir}/preview.jpg`); await proj.close(); log(`length ${proj.total.toFixed(1)}s, ${issues.length ? issues.length + ' clipping problems:\n  ' + issues.join('\n  ') : 'CLIPPING: none'}\npreview: ${dir}/preview.jpg`); return; }
  // render only: for a project whose voices are already recorded (e.g. on a cloud machine with no voice models and no AI key)
  if (cmd === 'render') { const dir = dirOf(args[0]); if (!fs.existsSync(`${dir}/voice.json`)) throw new Error('record the voices first (preview or build on your PC)');
    const quality = await detectQuality(cfg); const proj = await openProject(cfg, dir, quality); log(`  video length ${proj.total.toFixed(1)}s`);
    const issues = await clipCheck(proj); log(issues.length ? `  ${issues.length} clipping problem(s):\n    ${issues.join('\n    ')}` : '  CLIPPING: none');
    if (issues.length && !flags.has('--force')) { await proj.close(); throw new Error('clipping found: fix the screenplay on your PC (or add --force)'); }
    fs.mkdirSync(P(cfg.outputDir), { recursive: true }); const out = P(cfg.outputDir, path.basename(dir) + '.mp4'); log(`rendering ${out} (quality "${quality}")…`); let last = 0;
    await renderVideo(proj, dir, out, { fps: [30, 60].includes(+cfg.fps) ? +cfg.fps : 30, onProgress: (d, n, eta) => { if (Date.now() - last > 15000 || d === n) { last = Date.now(); log(`  ${Math.round(d / n * 100)}%  ~${Math.ceil(eta / 60)} min left`); } } });
    await proj.close(); log('done: ' + out); return; }
  // on GitHub's computer: draw a job folder (screenplay.json + voice.json + mix.m4a) into out.mp4
  if (cmd === 'cloudrender') { const dir = path.resolve(args[0]); const proj = await openProject(cfg, dir, await detectQuality(cfg)); log(`video length ${proj.total.toFixed(1)}s`); let last = 0;
    await renderVideo(proj, dir, `${dir}/out.mp4`, { fps: 30, mix: `${dir}/mix.m4a`, onProgress: (d, n, eta) => { if (Date.now() - last > 20000 || d === n) { last = Date.now(); log(`  ${Math.round(d / n * 100)}%  ~${Math.ceil(eta / 60)} min left`); } } });
    await proj.close(); log('done'); return; }
  // upload text + history for a video that was rendered elsewhere
  if (cmd === 'text') { const dir = dirOf(args[0]); const out = P(cfg.outputDir, path.basename(dir) + '.mp4'); if (!fs.existsSync(out)) throw new Error('video not found: ' + out); return finish(cfg, dir, out); }
  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 12).join('\n').replace(/^\/\/ ?/gm, ''));
}
main().catch(e => { console.error('\nERROR: ' + e.message); process.exit(1); });
