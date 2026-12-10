#!/usr/bin/env node
// BlockReels window: a small local web page (only on this computer, http://localhost:4747) to make videos without typing commands.
// It runs the same commands as blockreels.js in the background and shows their progress.
// FlatReels and BlockReels are sister apps by TopMark Studios: each has its own site, the header links to the other
// (starting it if needed), and the account details are shared in ~/.topmark/profile.json.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { spawn, exec } from 'node:child_process';
import { P, loadConfig, saveConfig } from '../src/config.js';
import { canWrite } from '../src/ai.js';
import { checkUpdate, applyUpdate, installedVersion } from '../src/update.js';
import { useGitHub, ghState, ghWindow, connectGitHub, resetCloudReady } from '../src/cloud.js';

const PORT = Number(process.env.BLOCKREELS_PORT) || 4747;
const CLI = P('bin', 'blockreels.js');
const APP = { id: 'blockreels', name: 'BlockReels', tagline: '3D blocky-character Shorts',
  kinds: [['funny', 'Funny'], ['informative', 'Informative']], landscape: false, ownVoice: false, daily: '1 funny + 1 informative' };
const SISTER = { name: 'FlatReels', port: 4848, dir: () => loadConfig().flatreelsDir || 'C:\\FlatReels', ui: 'bin/ui.js' };
const OUT = (...a) => P(loadConfig().outputDir || 'output', ...a);
let job = null;            // { kind, label, child, started }
let lines = [];            // log of the current/last job
const clients = new Set(); // open progress streams

// started as an app (desktop icon): quit a minute after the last window closes, but never while a video is being made
let idleTimer = null;
function checkIdle() { clearTimeout(idleTimer); if (!process.env.TOPMARK_APP || clients.size || job) return; idleTimer = setTimeout(() => { if (!clients.size && !job) process.exit(0); }, 60000); }
// a short one-line version of the idea for titles; the full text (with its line breaks) is sent separately
const short = t => { const s = String(t).replace(/\s+/g, ' ').trim(); return s.length > 80 ? s.slice(0, 80).trimEnd() + '…' : s; };
// updates: checked on launch and every 6 hours; installing restarts this window's program (and the sister app's)
let upd = { version: installedVersion() }, updating = false;
async function refreshUpdate() { if (!upd.version) return upd; try { upd = await checkUpdate(); } catch (e) { upd = { ...upd, error: e.message, checked: Date.now() }; } push({ status: status() }); return upd; }
function restart() { for (const c of clients) c.end(); server.closeAllConnections?.(); server.close(() => {
  const env = { ...process.env, FLATREELS_NO_BROWSER: '1', BLOCKREELS_NO_BROWSER: '1' }; /* the open window reconnects by itself */
  spawn(process.execPath, process.argv.slice(1), { cwd: P(), env, detached: true, stdio: 'ignore', windowsHide: true }).unref(); process.exit(0); }); }
function push(ev) { const s = `data: ${JSON.stringify(ev)}\n\n`; for (const c of clients) c.write(s); }
function addLine(t) { for (const l of String(t).split(/\r?\n/)) { if (!l.trim()) continue; lines.push(l); if (lines.length > 2000) lines.shift(); push({ line: l }); } }

function startJob(kind, label, args, idea = '') {
  if (job) throw new Error('Already working on something. Wait for it to finish or press Stop.');
  lines = []; const child = spawn(process.execPath, [CLI, ...args], { cwd: P(), env: process.env, windowsHide: true });
  job = { kind, label, child, started: Date.now(), idea }; push({ status: status() }); addLine(`▶ ${label}`);
  child.stdout.on('data', d => addLine(d)); child.stderr.on('data', d => addLine(d)); child.on('error', e => addLine('ERROR: ' + e.message));
  child.on('close', code => { addLine(code === 0 ? '✔ finished' : (job?.stopped ? '■ stopped' : '✖ stopped with an error (see above)')); job = null; push({ status: status(), done: true }); checkIdle(); });
}

// TopMark account, shared by FlatReels and BlockReels on this PC
const PROFILE = path.join(os.homedir(), '.topmark', 'profile.json');
const profile = () => { try { return { name: '', channel: '', handle: '', email: '', ...JSON.parse(fs.readFileSync(PROFILE, 'utf8')) }; } catch { return { name: '', channel: '', handle: '', email: '' }; } };
const str = (v, n) => String(v ?? '').trim().slice(0, n);

const fileCfg = () => { try { return JSON.parse(fs.readFileSync(P('config.json'), 'utf8')); } catch { return {}; } };
const PREF_DEFAULTS = { type: APP.kinds[0][0], voice: 'ai', aspect: 'portrait', ideas: true, confirmDelete: true, notify: true, sound: false };
function status() {
  const cfg = loadConfig(); const f = fileCfg();
  return { app: APP, sister: { name: SISTER.name, url: `http://localhost:${SISTER.port}`, installed: fs.existsSync(path.join(SISTER.dir(), SISTER.ui)) },
    busy: !!job, job: job && { kind: job.kind, label: job.label, started: job.started, idea: job.idea },
    models: (cfg.voiceEngine || 'kokoro') === 'pocket' ? fs.existsSync(P('models', 'pocket', 'lm_main.onnx')) : fs.existsSync(P('models', 'kokoro', 'model.onnx')),
    // the key itself never leaves this program; the page only learns whether one is set
    settings: { provider: cfg.provider, model: f.model || '', hasKey: !!cfg.apiKey, canWrite: canWrite(cfg), relay: !cfg.apiKey && canWrite(cfg), relayReady: canWrite({ ...cfg, apiKey: '' }), quality: cfg.quality, voiceEngine: cfg.voiceEngine || 'kokoro',
      hasElevenKey: !!cfg.elevenKey, elevenModel: cfg.elevenModel, customRules: cfg.customRules || '', renderOn: cfg.renderOn || 'auto', drawsOnGitHub: useGitHub(cfg), outputDir: OUT() },
    update: upd, updating,
    profile: profile(), prefs: { ...PREF_DEFAULTS, ...(f.prefs || {}) } };
}

function videos() {
  const dir = OUT(); if (!fs.existsSync(dir)) return [];
  let hist = []; try { hist = JSON.parse(fs.readFileSync(P('log.json'), 'utf8')); } catch {}
  return fs.readdirSync(dir).filter(f => f.endsWith('.mp4')).map(f => {
    const st = fs.statSync(path.join(dir, f)); const h = hist.find(x => x.file === f) || {}; const txt = path.join(dir, f.replace(/\.mp4$/, '.txt')); const name = f.replace(/\.mp4$/, '');
    return { file: f, name, title: h.title || name, type: h.type === 'informative' ? 'informative' : 'funny', date: h.date || st.mtime.toISOString().slice(0, 10), mtime: st.mtimeMs,
      size: st.size, upload: fs.existsSync(txt) ? fs.readFileSync(txt, 'utf8') : '', preview: fs.existsSync(P('projects', name, 'preview.jpg')), landscape: false };
  }).sort((a, b) => b.mtime - a.mtime);
}

// open the sister site: start its window program (hidden) if it is not running yet
const portOpen = port => new Promise(ok => { const s = net.connect(port, '127.0.0.1'); s.on('connect', () => { s.end(); ok(true); }); s.on('error', () => ok(false)); });
async function openSister() {
  if (await portOpen(SISTER.port)) return; const dir = SISTER.dir(); if (!fs.existsSync(path.join(dir, SISTER.ui))) throw new Error(`${SISTER.name} is not installed on this PC.`);
  const env = { ...process.env, BLOCKREELS_NO_BROWSER: '1', FLATREELS_NO_BROWSER: '1', TOPMARK_APP: '1' };
  spawn(process.execPath, [SISTER.ui], { cwd: dir, env, detached: true, stdio: 'ignore', windowsHide: true }).unref();
  for (let i = 0; i < 40 && !(await portOpen(SISTER.port)); i++) await new Promise(r => setTimeout(r, 250));
}

function sendFile(req, res, file, type) {
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end('not found'); }
  const size = fs.statSync(file).size; const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (m) { const a = m[1] ? +m[1] : 0, b = m[2] ? +m[2] : size - 1;
    res.writeHead(206, { 'content-type': type, 'content-range': `bytes ${a}-${b}/${size}`, 'accept-ranges': 'bytes', 'content-length': b - a + 1 }); return fs.createReadStream(file, { start: a, end: b }).pipe(res); }
  res.writeHead(200, { 'content-type': type, 'content-length': size, 'accept-ranges': 'bytes' }); fs.createReadStream(file).pipe(res);
}
const body = req => new Promise((ok, bad) => { let s = ''; req.on('data', d => { s += d; if (s.length > 1e5) req.destroy(); }); req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch (e) { bad(e); } }); });
const json = (res, o, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
const safeName = n => path.basename(String(n || ''));

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  // only accept requests made by this page (blocks other websites from driving it)
  if (req.method === 'POST' && req.headers.origin && req.headers.origin !== `http://localhost:${PORT}` && req.headers.origin !== `http://127.0.0.1:${PORT}`) return json(res, { error: 'forbidden' }, 403);
  try {
    if (u.pathname === '/') return sendFile(req, res, P('ui', 'index.html'), 'text/html; charset=utf-8');
    if (u.pathname === '/logo.png' || u.pathname === '/favicon.png') return sendFile(req, res, P('ui', u.pathname.slice(1)), 'image/png');
    if (u.pathname === '/sister.png') return sendFile(req, res, path.join(SISTER.dir(), 'ui', 'favicon.png'), 'image/png');
    if (u.pathname === '/font') return sendFile(req, res, P('assets', 'fonts', 'montserrat-latin-800-normal.woff2'), 'font/woff2');
    if (u.pathname === '/font900') return sendFile(req, res, P('assets', 'fonts', 'montserrat-latin-900-normal.woff2'), 'font/woff2');
    if (u.pathname === '/license') return sendFile(req, res, P('LICENSE'), 'text/plain; charset=utf-8');
    if (u.pathname === '/api/status') return json(res, status());
    if (u.pathname === '/api/update' && req.method === 'GET') return json(res, await refreshUpdate());
    if (u.pathname === '/api/update' && req.method === 'POST') {
      if (job) throw new Error('Wait until the video that is being made has finished.'); if (updating) throw new Error('The update is already being installed.');
      if (!upd.available) await refreshUpdate(); if (!upd.available) throw new Error(upd.version ? 'You already have the newest version.' : 'This copy updates through git, not here.');
      updating = true; push({ updating: true });
      try { const v = await applyUpdate(upd, t => { addLine('update: ' + t); push({ updating: t }); }); json(res, { ok: true, version: v });
        fetch(`http://127.0.0.1:${SISTER.port}/api/restart`, { method: 'POST' }).catch(() => {}); /* the sister app was updated too */
        setTimeout(restart, 600); return; }
      catch (e) { updating = false; push({ updating: false }); throw e; } }
    if (u.pathname === '/api/restart' && req.method === 'POST') { if (job) return json(res, { ok: false, busy: true }); json(res, { ok: true }); setTimeout(restart, 300); return; }
    if (u.pathname === '/api/windows') return json(res, { open: clients.size });
    if (u.pathname === '/api/videos') return json(res, videos());
    if (u.pathname === '/api/scripts') return json(res, []);
    if (u.pathname === '/api/events') { res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
      res.write(`data: ${JSON.stringify({ status: status(), history: lines })}\n\n`); clients.add(res); checkIdle(); req.on('close', () => { clients.delete(res); checkIdle(); }); return; }
    if (u.pathname.startsWith('/video/')) return sendFile(req, res, OUT(safeName(decodeURIComponent(u.pathname.slice(7)))), 'video/mp4');
    if (u.pathname.startsWith('/preview/')) return sendFile(req, res, P('projects', safeName(decodeURIComponent(u.pathname.slice(9))), 'preview.jpg'), 'image/jpeg');
    if (u.pathname === '/api/github' && req.method === 'GET') return json(res, ghState(loadConfig()));
    if (req.method !== 'POST') { res.writeHead(404); return res.end(); }
    const b = await body(req);
    // GitHub drawing: install/sign in (a window the user follows), connect (makes their private render project), disconnect
    if (u.pathname === '/api/github') { const a = b.action;
      if (['install', 'login', 'scope'].includes(a)) { ghWindow(a); return json(res, { ok: true }); }
      if (a === 'connect') { const repo = connectGitHub(loadConfig(), APP.id, APP.name); const c = fileCfg(); c.cloudRepo = repo; saveConfig(c); resetCloudReady(); push({ status: status() }); return json(res, ghState(loadConfig())); }
      if (a === 'disconnect') { const c = fileCfg(); delete c.cloudRepo; saveConfig(c); resetCloudReady(); push({ status: status() }); return json(res, ghState(loadConfig())); }
      throw new Error('unknown action'); }
    if (u.pathname === '/api/sister') { await openSister(); const url = `http://localhost:${SISTER.port}`;
      if (process.platform === 'win32') { // bring its window to the front if it has one, otherwise open one
        const open = await fetch(`${url}/api/windows`).then(r => r.json()).then(j => j.open).catch(() => 0);
        if (open) exec(`powershell -NoProfile -Command "(New-Object -ComObject WScript.Shell).AppActivate('${SISTER.name}')"`, { windowsHide: true }); else openBrowser(url); }
      return json(res, { ok: true, url, opened: process.platform === 'win32' }); }
    if (u.pathname === '/api/make') { const idea = str(b.idea, 1e5); if (!idea) throw new Error('Type an idea first.'); if (idea.length > 20000) throw new Error('That idea is too long (over 20,000 characters). Please shorten it.'); /* Windows caps a command at ~32k characters */ const inf = b.type === 'informative';
      startJob('make', `Making ${inf ? 'an informative' : 'a funny'} video: ${short(idea)}`, ['make', idea, ...(inf ? ['--informative'] : [])], idea); return json(res, { ok: true }); }
    if (u.pathname === '/api/daily') { startJob('daily', "Making today's 2 videos (1 funny + 1 informative)", ['daily']); return json(res, { ok: true }); }
    if (u.pathname === '/api/setup') { startJob('setup', 'Downloading voice models (one time)', ['setup']); return json(res, { ok: true }); }
    if (u.pathname === '/api/stop') { if (job) { job.stopped = true; if (process.platform === 'win32') exec(`taskkill /pid ${job.child.pid} /T /F`); else job.child.kill('SIGTERM'); } return json(res, { ok: true }); }
    if (u.pathname === '/api/settings') { const c = fileCfg();
      if (['gemini', 'anthropic', 'openai'].includes(b.provider)) { if (b.provider !== c.provider) c.model = ''; c.provider = b.provider; }
      if (typeof b.model === 'string') c.model = b.model.trim();
      if (typeof b.apiKey === 'string' && b.apiKey.trim()) c.apiKey = b.apiKey.trim();
      if (b.removeKey === true) c.apiKey = '';
      if (['auto', 'gpu', 'medium', 'fast'].includes(b.quality)) c.quality = b.quality;
      if (['kokoro', 'elevenlabs'].includes(b.voiceEngine)) c.voiceEngine = b.voiceEngine;
      if (typeof b.elevenKey === 'string' && b.elevenKey.trim()) c.elevenKey = b.elevenKey.trim();
      if (['eleven_multilingual_v2', 'eleven_flash_v2_5'].includes(b.elevenModel)) c.elevenModel = b.elevenModel;
      if (typeof b.customRules === 'string') c.customRules = b.customRules.trim().slice(0, 4000);
      if (['auto', 'github', 'pc'].includes(b.renderOn)) c.renderOn = b.renderOn;
      if (b.prefs && typeof b.prefs === 'object') { const p = b.prefs, d = PREF_DEFAULTS; c.prefs = {
        type: APP.kinds.some(k => k[0] === p.type) ? p.type : d.type, voice: 'ai', aspect: 'portrait',
        ideas: p.ideas !== false, confirmDelete: p.confirmDelete !== false, notify: p.notify !== false, sound: !!p.sound }; }
      if (b.profile && typeof b.profile === 'object') { fs.mkdirSync(path.dirname(PROFILE), { recursive: true });
        fs.writeFileSync(PROFILE, JSON.stringify({ name: str(b.profile.name, 60), channel: str(b.profile.channel, 80), handle: str(b.profile.handle, 40), email: str(b.profile.email, 120) }, null, 2)); }
      saveConfig({ provider: 'gemini', apiKey: '', model: '', quality: 'auto', gpu: 'auto', threads: 0, chromePath: '', outputDir: 'output', minSeconds: 60, ...c });
      push({ status: status() }); return json(res, status()); }
    if (u.pathname === '/api/open') { const target = b.file ? OUT(safeName(b.file)) : OUT(); fs.mkdirSync(OUT(), { recursive: true });
      if (process.platform === 'win32') exec(b.file ? `explorer /select,"${target}"` : `explorer "${target}"`); else exec(`xdg-open "${path.dirname(target)}"`); return json(res, { ok: true }); }
    if (u.pathname === '/api/delete') { const f = safeName(b.file); const d = OUT();
      for (const x of [f, f.replace(/\.mp4$/, '.txt')]) fs.rmSync(path.join(d, x), { force: true }); return json(res, { ok: true }); }
    res.writeHead(404); res.end();
  } catch (e) { json(res, { error: e.message }, 400); }
});

server.on('error', e => {
  if (e.code === 'EADDRINUSE') { console.log(`BlockReels is already open. Go to http://localhost:${PORT}`); openBrowser(); setTimeout(() => process.exit(0), 1500); }
  else { console.error(e); process.exit(1); }
});
function openBrowser(url) { if (!url) { url = `http://localhost:${PORT}`; if (process.env.BLOCKREELS_NO_BROWSER) return; }
  // an Edge app window (no tabs or address bar) feels like a normal program; fall back to the default browser
  if (process.platform === 'win32') exec(`start "" msedge --app=${url}`, e => { if (e) exec(`start "" "${url}"`); }); else if (process.platform === 'darwin') exec(`open ${url}`); else exec(`xdg-open ${url}`); }
server.listen(PORT, '127.0.0.1', () => { setTimeout(refreshUpdate, 4000); setInterval(refreshUpdate, 6 * 3600e3).unref(); console.log(`BlockReels (TopMark Studios) is open at http://localhost:${PORT}\nKeep this window open while you use it. Close it to quit.`); openBrowser(); });
