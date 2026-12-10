// Updates for copies installed from the TopMark Studios release zip. The install folder holds FlatReels\, BlockReels\
// and version.txt; a developer copy (a git checkout, no version.txt) never updates itself.
// check: asks GitHub for the latest release (no data about this PC is sent). apply: downloads the zip and writes its
// files over both apps. config.json, keys, voices (models\), projects and videos are not in the zip, so they stay.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { P } from './config.js';
import { unzipFile } from './unzip.js';

const REPO = 'ohkelper/topmark-studios', ZIP = 'TopMark-Studios.zip';
export const INSTALL = path.resolve(P(), '..');
export function installedVersion() { try { return fs.readFileSync(path.join(INSTALL, 'version.txt'), 'utf8').trim() || null; } catch { return null; } }
export const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 4; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; } return false; };

export async function checkUpdate() {
  const version = installedVersion(); if (!version) return { version: null };
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { 'user-agent': 'TopMark-Studios-updater', accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15000) });
  let j; if (r.ok) j = await r.json();
  else { /* the API has an hourly limit per connection: the releases page redirects to the newest tag and has none */
    const p = await fetch(`https://github.com/${REPO}/releases/latest`, { headers: { 'user-agent': 'TopMark-Studios-updater' }, redirect: 'follow', signal: AbortSignal.timeout(15000) }); const tag = p.url.match(/\/releases\/tag\/([^/?#]+)/)?.[1];
    if (!tag) throw new Error(`GitHub answered ${r.status}`); j = { tag_name: decodeURIComponent(tag), html_url: p.url, assets: [{ name: ZIP, browser_download_url: `https://github.com/${REPO}/releases/download/${tag}/${ZIP}` }] }; } const latest = String(j.tag_name || '').replace(/^v/i, ''); const asset = (j.assets || []).find(a => a.name === ZIP);
  return { version, latest, available: !!asset && newer(latest, version), url: asset?.browser_download_url || null, notes: String(j.body || '').slice(0, 2000), page: j.html_url || null, checked: Date.now() };
}

// zip entry "TopMark-Studios\FlatReels\bin\ui.js" -> "FlatReels/bin/ui.js"; anything that could land outside the install folder is refused
export function entryPath(name) {
  if (/[\\/]$/.test(String(name))) return null; /* a folder entry (Windows' zip tool ends them with a backslash) */
  const parts = String(name).replace(/\\/g, '/').split('/').filter(Boolean); if (parts[0] === 'TopMark-Studios') parts.shift();
  if (!parts.length || parts.some(p => p === '..' || p.includes(':'))) return null; return parts.join('/');
}

export async function applyUpdate(info, log = () => {}) {
  if (!installedVersion()) throw new Error('This is a developer copy; it updates through git, not here.');
  if (!info?.url || !/^https:\/\/github\.com\//.test(info.url)) throw new Error('No update to install.');
  log(`downloading version ${info.latest}…`);
  const r = await fetch(info.url, { headers: { 'user-agent': 'TopMark-Studios-updater' }, signal: AbortSignal.timeout(10 * 60000) }); if (!r.ok) throw new Error(`download failed (${r.status})`);
  const tmp = path.join(os.tmpdir(), `topmark-update-${Date.now()}.zip`); fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
  let files; try { files = unzipFile(tmp); } finally { fs.rmSync(tmp, { force: true }); }
  const list = files.map(f => ({ rel: entryPath(f.name), data: f.data })).filter(f => f.rel);
  if (!list.some(f => f.rel === 'version.txt') || !list.some(f => f.rel.startsWith('FlatReels/')) || !list.some(f => f.rel.startsWith('BlockReels/'))) throw new Error('the download does not look like a TopMark Studios release');
  log(`installing ${list.length} files…`); const depsChanged = new Set();
  for (const f of list.filter(f => f.rel !== 'version.txt')) { // version.txt last, so a broken update is tried again next time
    const to = path.join(INSTALL, ...f.rel.split('/')); const app = f.rel.split('/')[0];
    if (/^[^/]+\/package(-lock)?\.json$/.test(f.rel) && (!fs.existsSync(to) || !fs.readFileSync(to).equals(f.data))) depsChanged.add(app);
    fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, f.data); }
  for (const app of depsChanged) { log(`updating ${app}'s helper programs (npm)…`); const n = spawnSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: path.join(INSTALL, app), shell: true, windowsHide: true, encoding: 'utf8' });
    if (n.status !== 0) throw new Error(`npm could not update ${app}: ${(n.stderr || '').slice(-300)}`); }
  fs.writeFileSync(path.join(INSTALL, 'version.txt'), list.find(f => f.rel === 'version.txt').data);
  log(`updated to version ${info.latest}`); return info.latest;
}
