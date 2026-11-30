// Rendering: a local web server + a headless browser draw the 2D comic frames; ffmpeg turns them into the MP4.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { P, log } from './config.js';
import { mixSoundtrack, SR as MIX_SR } from '../shared/audio.js';
import { readWav, writeWav, VOICE_SR } from './voice.js';
const require = createRequire(import.meta.url);

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.wav': 'audio/wav', '.png': 'image/png' };
function serve(projectsDir) {
  return new Promise(res => { const srv = http.createServer((req, rsp) => {
    let u = decodeURIComponent(req.url.split('?')[0]); let f = u.startsWith('/projects/') ? path.join(projectsDir, u.slice(10)) : path.join(P(), u);
    if (!f.startsWith(P()) && !f.startsWith(projectsDir)) { rsp.writeHead(403); return rsp.end(); }
    fs.readFile(f, (e, b) => { if (e) { rsp.writeHead(404); return rsp.end(); } rsp.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); rsp.end(b); });
  }); srv.listen(0, '127.0.0.1', () => res(srv)); });
}

// Use the configured browser, else puppeteer's own Chrome if it downloaded, else an installed Chrome or Edge.
function findBrowser(cfg, puppeteer) {
  if (cfg.chromePath) { if (!fs.existsSync(cfg.chromePath)) throw new Error('chromePath in config.json not found: ' + cfg.chromePath); return cfg.chromePath; }
  try { const p = puppeteer.executablePath(); if (p && fs.existsSync(p)) return null; } catch {}
  const L = process.env.LOCALAPPDATA || '', PF = process.env.ProgramFiles || 'C:\\Program Files', PF86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const c = process.platform === 'win32' ? [`${PF}\\Google\\Chrome\\Application\\chrome.exe`, `${PF86}\\Google\\Chrome\\Application\\chrome.exe`, `${L}\\Google\\Chrome\\Application\\chrome.exe`,
      `${PF86}\\Microsoft\\Edge\\Application\\msedge.exe`, `${PF}\\Microsoft\\Edge\\Application\\msedge.exe`, `${PF}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`, `${L}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe`]
    : process.platform === 'darwin' ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']
    : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'];
  const f = c.find(x => fs.existsSync(x)); if (!f) throw new Error('No browser found. Install Google Chrome or set "chromePath" in config.json.'); return f;
}
// 2D canvas drawing is fast on the CPU, so the graphics card is never needed (and old integrated GPUs stay out of it).
async function browser(cfg) {
  let puppeteer; try { puppeteer = (await import('puppeteer')).default; } catch { puppeteer = (await import('puppeteer-core')).default; }
  const args = ['--no-sandbox', '--disable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--force-color-profile=srgb'];
  const opts = { headless: true, args, protocolTimeout: 0 }; const exe = findBrowser(cfg, puppeteer); if (exe) opts.executablePath = exe;
  return puppeteer.launch(opts);
}

// Opens one project in the renderer page. Returns helpers bound to that page.
export async function openProject(cfg, dir, quality) {
  const projectsDir = path.dirname(path.resolve(dir)); const name = path.basename(dir);
  const srv = await serve(projectsDir); const b = await browser(cfg); const errors = [];
  const url = `http://127.0.0.1:${srv.address().port}/player/index.html?p=${encodeURIComponent(name)}&q=${quality}`;
  // one renderer tab; more can be opened for rendering in parallel (each tab is its own process)
  const open = async () => { const page = await b.newPage(); await page.setViewport({ width: 720, height: 1280 });
    page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(url); try { await page.waitForFunction('window.ready === true', { timeout: 180000 }); } catch (e) { throw new Error('Renderer failed to start: ' + (errors.join('\n') || e.message)); } return page; };
  const page = await open(); const total = await page.evaluate('window.TOTAL');
  return { page, total, errors, open, close: async () => { await b.close(); srv.close(); } };
}

export async function detectQuality() { return 'cpu'; }

export async function clipCheck(proj) {
  const res = await proj.page.evaluate('window.clipScan(0.1)');
  const map = new Map(); for (const [t, s] of res) { if (!map.has(s)) map.set(s, [t, t, 0]); const m = map.get(s); m[1] = t; m[2]++; }
  return [...map.entries()].map(([s, [a, b, n]]) => `${a.toFixed(1)}s–${b.toFixed(1)}s (${n}x) ${s}`);
}
export async function contactSheet(proj, file, n = 12) {
  const times = Array.from({ length: n }, (_, i) => +(0.8 + i * (proj.total - 1.6) / (n - 1)).toFixed(2));
  const b64 = await proj.page.evaluate(`window.sheet(${JSON.stringify(times)}, 4)`); fs.writeFileSync(file, Buffer.from(b64, 'base64')); return file;
}

export async function still(proj, t, file) { const b64 = await proj.page.evaluate(`window.still(${+t})`); fs.writeFileSync(file, Buffer.from(b64, 'base64')); return file; }

export async function mixAudio(proj, dir) {
  const cues = await proj.page.evaluate('window.cues()');
  const lines = cues.lines.map(l => ({ start: l.start, audio: readWav(`${dir}/lines/${String(l.idx).padStart(3, '0')}.wav`), sr: VOICE_SR }));
  const mix = mixSoundtrack({ ...cues, lines }); writeWav(`${dir}/mix.wav`, mix, MIX_SR); return `${dir}/mix.wav`;
}

// Frames are drawn by `workers` tabs at once, each into its own video piece; the pieces are joined and the
// soundtrack added at the end. `mix` = a soundtrack made earlier (cloud renders get it from the PC).
export async function renderVideo(proj, dir, outFile, { fps = 24, onProgress, mix = null, workers = 1, crf = 20, preset = 'medium' } = {}) {
  const wav = mix || await mixAudio(proj, dir); const ffmpeg = require('ffmpeg-static');
  const frames = Math.ceil(proj.total * fps), batch = 12, t0 = Date.now(); const K = Math.max(1, Math.min(8, workers | 0, Math.ceil(frames / 240)));
  const pages = [proj.page]; for (let k = 1; k < K; k++) pages.push(await proj.open());
  const parts = pages.map((_, k) => `${outFile}.part${k}.mp4`); const doneBy = new Array(K).fill(0);
  const piece = async (k) => { const a = Math.floor(frames * k / K), z = Math.floor(frames * (k + 1) / K);
    const ff = spawn(ffmpeg, ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', preset, '-tune', 'animation', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-g', String(fps * 2), parts[k]], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((res, rej) => ff.on('close', c => (c === 0 ? res() : rej(new Error('ffmpeg exited with ' + c)))));
    for (let i = a; i < z; i += batch) { const n = Math.min(batch, z - i); const jpgs = await pages[k].evaluate(`window.frames(${i / fps}, ${n}, ${fps})`);
      for (const j of jpgs) { if (!ff.stdin.write(Buffer.from(j, 'base64'))) await new Promise(r => ff.stdin.once('drain', r)); }
      doneBy[k] = i + n - a; if (onProgress) { const d = doneBy.reduce((x, y) => x + y, 0), el = (Date.now() - t0) / 1000; onProgress(d, frames, el / d * (frames - d)); } }
    ff.stdin.end(); await done; };
  await Promise.all(pages.map((_, k) => piece(k)));
  const list = `${outFile}.parts.txt`; fs.writeFileSync(list, parts.map(f => `file '${path.resolve(f).replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'));
  await new Promise((res, rej) => { const ff = spawn(ffmpeg, ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', outFile], { stdio: 'inherit' });
    ff.on('close', c => (c === 0 ? res() : rej(new Error('ffmpeg could not join the video (' + c + ')')))); });
  for (const f of [...parts, list]) fs.rmSync(f, { force: true });
  return outFile;
}
// the finished soundtrack as a small file (sent to GitHub instead of all the voice clips)
export async function soundtrack(proj, dir) {
  const wav = await mixAudio(proj, dir); const out = `${dir}/mix.m4a`; const ffmpeg = require('ffmpeg-static');
  // GitHub refuses one-piece uploads much over ~8 MB (it answers "Bad credentials"), so long videos get a lower bitrate (max ~4 MB)
  const kbps = Math.max(80, Math.min(192, Math.floor(4e6 * 8 / Math.max(1, proj.total) / 1000)));
  await new Promise((res, rej) => { const ff = spawn(ffmpeg, ['-y', '-v', 'error', '-i', wav, '-c:a', 'aac', '-b:a', kbps + 'k', out], { stdio: 'inherit' }); ff.on('close', c => (c === 0 ? res() : rej(new Error('could not make the soundtrack')))); });
  return out;
}
