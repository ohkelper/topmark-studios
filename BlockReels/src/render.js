// Rendering: a local web server + a headless browser draw the 3D frames; ffmpeg turns them into the MP4.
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
// "auto": use the graphics card only when detectQuality() found a real one. Otherwise force pure CPU (SwiftShader):
// leaving Chrome to choose made it try old integrated graphics (e.g. Intel HD 2000), which lost the WebGL context
// mid-way, so previews came out black and renders broke off.
let hwFound = null;
async function browser(cfg, { probe = false } = {}) {
  let puppeteer; try { puppeteer = (await import('puppeteer')).default; } catch { puppeteer = (await import('puppeteer-core')).default; }
  const gpu = cfg.gpu === 'on' || cfg.gpu === true;
  const soft = cfg.gpu === 'off' || (!gpu && !probe && !(hwFound ?? cfg.quality === 'gpu'));
  const args = ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-gpu-watchdog',
    ...(soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : gpu ? ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--enable-unsafe-swiftshader'] : ['--enable-unsafe-swiftshader'])];
  if (gpu && process.platform === 'win32') args.push('--use-angle=d3d11');
  const opts = { headless: true, args, protocolTimeout: 0 }; const exe = findBrowser(cfg, puppeteer); if (exe) opts.executablePath = exe;
  return puppeteer.launch(opts);
}

// Opens one project in the renderer page. Returns helpers bound to that page.
export async function openProject(cfg, dir, quality) {
  const projectsDir = path.dirname(path.resolve(dir)); const name = path.basename(dir);
  const srv = await serve(projectsDir); const b = await browser(cfg); const page = await b.newPage();
  await page.setViewport({ width: 720, height: 1280 });
  const errors = []; page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const gpuInfo = async () => page.evaluate(() => { const c = document.createElement('canvas').getContext('webgl2'); const d = c && c.getExtension('WEBGL_debug_renderer_info'); return d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'unknown'; });
  await page.goto(`http://127.0.0.1:${srv.address().port}/player/index.html?p=${encodeURIComponent(name)}&q=${quality}`);
  try { await page.waitForFunction('window.ready === true', { timeout: 180000 }); } catch (e) { throw new Error('Renderer failed to start: ' + (errors.join('\n') || e.message)); }
  const total = await page.evaluate('window.TOTAL');
  return { page, total, gpuInfo, errors, close: async () => { await b.close(); srv.close(); } };
}

export async function detectQuality(cfg) {
  if (cfg.quality && cfg.quality !== 'auto') return cfg.quality;
  const b = await browser(cfg, { probe: true }); const p = await b.newPage(); await p.goto('about:blank');
  const r = await p.evaluate(() => { const c = document.createElement('canvas').getContext('webgl2'); const d = c && c.getExtension('WEBGL_debug_renderer_info'); return d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : ''; });
  // integrated graphics older than ~2015 (Intel HD 2000-4600 era) can't hold a WebGL2 context for a full render
  await b.close(); const soft = !r || /swiftshader|llvmpipe|software|microsoft basic|intel\(r\) hd graphics( [23]\d{3}|\s*\(|$)/i.test(r); hwFound = !soft;
  log(`  graphics: ${r || 'unknown'} -> ${soft ? 'CPU rendering (quality "medium")' : 'graphics card (quality "gpu")'}`);
  return soft ? 'medium' : 'gpu';
}

export async function clipCheck(proj) {
  const res = await proj.page.evaluate('window.clipScan(0.1)');
  const map = new Map(); for (const [t, s] of res) { if (!map.has(s)) map.set(s, [t, t, 0]); const m = map.get(s); m[1] = t; m[2]++; }
  return [...map.entries()].map(([s, [a, b, n]]) => `${a.toFixed(1)}s–${b.toFixed(1)}s (${n}x) ${s}`);
}
export async function contactSheet(proj, file, n = 12) {
  const times = Array.from({ length: n }, (_, i) => +(0.8 + i * (proj.total - 1.6) / (n - 1)).toFixed(2));
  const b64 = await proj.page.evaluate(`window.sheet(${JSON.stringify(times)}, 4)`); fs.writeFileSync(file, Buffer.from(b64, 'base64')); return file;
}

export async function mixAudio(proj, dir) {
  const cues = await proj.page.evaluate('window.cues()');
  const lines = cues.lines.map(l => ({ start: l.start, audio: readWav(`${dir}/lines/${String(l.idx).padStart(3, '0')}.wav`), sr: VOICE_SR }));
  const mix = mixSoundtrack({ ...cues, lines }); writeWav(`${dir}/mix.wav`, mix, MIX_SR); return `${dir}/mix.wav`;
}

// the soundtrack as a small m4a for a GitHub render (GitHub refuses one-piece uploads much over ~8 MB)
export async function soundtrack(proj, dir) {
  const wav = await mixAudio(proj, dir); const out = `${dir}/mix.m4a`; const ffmpeg = require('ffmpeg-static');
  const kbps = Math.max(80, Math.min(192, Math.floor(4e6 * 8 / Math.max(1, proj.total) / 1000)));
  await new Promise((res, rej) => { const ff = spawn(ffmpeg, ['-y', '-v', 'error', '-i', wav, '-c:a', 'aac', '-b:a', kbps + 'k', out], { stdio: 'inherit' }); ff.on('close', c => (c === 0 ? res() : rej(new Error('could not make the soundtrack')))); });
  return out;
}

export async function renderVideo(proj, dir, outFile, { fps = 30, onProgress, mix = null } = {}) {
  const wav = mix || await mixAudio(proj, dir); const ffmpeg = require('ffmpeg-static');
  const ff = spawn(ffmpeg, ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-i', wav, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', outFile], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('close', c => (c === 0 ? res() : rej(new Error('ffmpeg exited with ' + c)))));
  const frames = Math.ceil(proj.total * fps), batch = 10, t0 = Date.now();
  for (let i = 0; i < frames; i += batch) {
    const n = Math.min(batch, frames - i); const jpgs = await proj.page.evaluate(`window.frames(${i / fps}, ${n}, ${fps})`);
    for (const j of jpgs) { if (!ff.stdin.write(Buffer.from(j, 'base64'))) await new Promise(r => ff.stdin.once('drain', r)); }
    if (onProgress) { const done_ = i + n, el = (Date.now() - t0) / 1000; onProgress(done_, frames, el / done_ * (frames - done_)); }
  }
  ff.stdin.end(); await done; return outFile;
}
