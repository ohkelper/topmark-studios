// BlockReels (copied from FlatReels): rendering on GitHub's computers. The PC does the quick parts (script, voice, checks, soundtrack); GitHub draws the
// frames. The job (screenplay.json + voice.json + mix.m4a, ~3 MB) goes up as a new branch "job-..." made from main
// through the GitHub API (your local files are not touched). That branch starts .github/workflows/render.yml; when it
// finishes, the video is downloaded into your videos folder, and the branch is deleted again.
// Uses the GitHub CLI (gh), already logged in on this PC. Your API keys never go to GitHub.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import { P, log } from './config.js';
import { unzipFile } from './unzip.js';

function gh(args, input) {
  const r = spawnSync(ghPath() || 'gh', args, { encoding: 'utf8', input, maxBuffer: 1 << 30, windowsHide: true });
  if (r.error) throw new Error('The GitHub program (gh) was not found. Install it from cli.github.com and run "gh auth login" once.');
  if (r.status !== 0) { const m = (r.stderr || r.stdout || '').trim(); if (/auth login|not logged/i.test(m)) throw new Error('GitHub is not logged in on this PC. Run "gh auth login" once.'); throw new Error('GitHub: ' + m.slice(0, 300)); }
  return r.stdout;
}
const api = (method, url, body) => JSON.parse(gh(['api', '-X', method, url, '--input', '-'], JSON.stringify(body)) || '{}');
const get = url => JSON.parse(gh(['api', url]) || '{}');
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function repoOf(cfg) {
  if (cfg.cloudRepo) return cfg.cloudRepo;
  let url = ''; try { url = execFileSync('git', ['-C', P(), 'remote', 'get-url', 'origin'], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch {}
  const m = url.match(/github\.com[/:]([^/]+\/[^/]+?)(\.git)?$/); if (!m) throw new Error('No GitHub repo found for BlockReels. Set "cloudRepo" in config.json (e.g. "yourname/blockreels").'); return m[1];
}

// "auto" (the default) draws on GitHub only when this PC can: the program folder is a GitHub repo and the GitHub
// program (gh) is logged in. Everyone else (people who installed from the zip) draws on their own PC.
let ready = null;
export function cloudReady(cfg) {
  if (ready && Date.now() - ready.t < 120000) return ready.ok;
  let ok = false; try { repoOf(cfg); const g = ghPath(); ok = !!g && spawnSync(g, ['auth', 'status'], { windowsHide: true }).status === 0; } catch {}
  ready = { ok, t: Date.now() }; return ok;
}
export const useGitHub = cfg => (cfg.renderOn || 'auto') === 'github' || ((cfg.renderOn || 'auto') === 'auto' && cloudReady(cfg));

// upload the job, wait for GitHub to render it, download the MP4 to outFile
export async function cloudRender(cfg, dir, outFile, { estimate = 300 } = {}) {
  const repo = repoOf(cfg); const name = path.basename(dir); const state = `${dir}/cloud.json`;
  const files = ['screenplay.json', 'voice.json', 'mix.m4a']; for (const f of files) if (!fs.existsSync(`${dir}/${f}`)) throw new Error(`missing ${f} for the GitHub render`);
  const stamp = files.map(f => fs.statSync(`${dir}/${f}`).size + ':' + Math.round(fs.statSync(`${dir}/${f}`).mtimeMs)).join('|');
  let job = null; try { job = JSON.parse(fs.readFileSync(state, 'utf8')); if (job.stamp !== stamp || job.repo !== repo) job = null; } catch {}
  if (!job && cfg.cloudRepo) { log('  updating the drawing engine on GitHub…'); const n = syncEngine(repo); if (n) log(`    ${n} file(s) updated`); }
  if (!job) { // a new branch = main + jobs/<name>/...
    log(`  sending the job to GitHub (${repo})…`);
    const branch = `job-${name.toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 50)}-${Date.now().toString(36)}`;
    const base = get(`repos/${repo}/git/ref/heads/main`).object.sha; const baseTree = get(`repos/${repo}/git/commits/${base}`).tree.sha;
    const tree = files.map(f => ({ path: `jobs/${name}/${f}`, mode: '100644', type: 'blob', sha: api('POST', `repos/${repo}/git/blobs`, { content: fs.readFileSync(`${dir}/${f}`).toString('base64'), encoding: 'base64' }).sha }));
    const t = api('POST', `repos/${repo}/git/trees`, { base_tree: baseTree, tree }).sha;
    const c = api('POST', `repos/${repo}/git/commits`, { message: `render ${name}`, tree: t, parents: [base] }).sha;
    api('POST', `repos/${repo}/git/refs`, { ref: `refs/heads/${branch}`, sha: c });
    job = { repo, branch, stamp, sent: Date.now() }; fs.writeFileSync(state, JSON.stringify(job, null, 2));
  } else log(`  this job is already on GitHub (${job.branch}), waiting for it…`);
  // wait for the run (progress lines use the same "NN% ~M min left" format as a PC render)
  let run = null; const t0 = job.sent; let last = 0;
  for (;;) {
    const runs = JSON.parse(gh(['run', 'list', '--repo', repo, '--branch', job.branch, '--json', 'databaseId,status,conclusion', '-L', '1']) || '[]'); run = runs[0] || null;
    const el = (Date.now() - t0) / 1000;
    if (run && run.status === 'completed') break;
    if (!run && el > 300) throw new Error('GitHub did not start the render. Check the Actions tab of your repo (Actions must be enabled).');
    if (el > 90 * 60) throw new Error('The GitHub render took more than 90 minutes; it was left running. Run "build" again later to pick it up.');
    if (Date.now() - last > 30000) { last = Date.now(); const pct = Math.min(97, Math.round(el / estimate * 100)); log(run?.status === 'in_progress' ? `  GitHub rendering: ${pct}%  ~${Math.max(1, Math.ceil((estimate - el) / 60))} min left` : '  GitHub: waiting for a free computer…'); }
    await sleep(15000);
  }
  if (run.conclusion !== 'success') { let tail = ''; try { tail = gh(['run', 'view', String(run.databaseId), '--repo', repo, '--log-failed']).split('\n').slice(-25).join('\n'); } catch {} fs.rmSync(state, { force: true });
    throw new Error(`the GitHub render failed (${run.conclusion}).\n${tail}`); }
  await download(repo, run.databaseId, outFile);
  try { gh(['api', '-X', 'DELETE', `repos/${repo}/git/refs/heads/${job.branch}`]); } catch {}
  fs.rmSync(state, { force: true }); return outFile;
}

// Download the finished video ourselves (gh run download could hang with no sign of life on a slow connection):
// ask GitHub where the artifact zip is, stream it to the videos folder with progress lines, then unpack the MP4.
async function download(repo, runId, outFile) {
  const art = (get(`repos/${repo}/actions/runs/${runId}/artifacts`).artifacts || []).find(a => a.name === 'video'); if (!art) throw new Error('GitHub finished but no video came back');
  const mb = art.size_in_bytes / 1e6; log(`  downloading the video from GitHub (${mb.toFixed(0)} MB)…`);
  const token = gh(['auth', 'token']).trim(); // used only for this request, never printed
  const r1 = await fetch(`https://api.github.com/repos/${repo}/actions/artifacts/${art.id}/zip`, { headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' }, redirect: 'manual' });
  const where = r1.headers.get('location'); if (!where) throw new Error(`GitHub did not give a download link (${r1.status})`);
  const zip = path.join(path.dirname(outFile), `.${path.basename(outFile)}.zip`); fs.mkdirSync(path.dirname(outFile), { recursive: true });
  for (let attempt = 1; ; attempt++) {
    try { const r = await fetch(where); if (!r.ok) throw new Error('download failed: ' + r.status);
      const f = fs.createWriteStream(zip); let got = 0, last = 0; const t0 = Date.now();
      for await (const chunk of r.body) { got += chunk.length; if (!f.write(chunk)) await new Promise(ok => f.once('drain', ok));
        if (Date.now() - last > 15000) { last = Date.now(); const rate = got / Math.max(1, (Date.now() - t0) / 1000); log(`  downloading: ${Math.round(got / art.size_in_bytes * 100)}%  ~${Math.max(1, Math.ceil((art.size_in_bytes - got) / rate / 60))} min left (${(rate / 1e3).toFixed(0)} KB/s)`); } }
      await new Promise((ok, bad) => f.end(e => (e ? bad(e) : ok()))); break;
    } catch (e) { if (attempt >= 4) throw new Error('could not download the video: ' + e.message); log(`  download interrupted (${e.message}), trying again…`); await sleep(5000); }
  }
  const mp4 = unzipFile(zip).find(f => f.name.endsWith('.mp4')); if (!mp4) throw new Error('the download had no video in it');
  fs.writeFileSync(outFile, mp4.data); fs.rmSync(zip, { force: true });
}

// ---- "Connect GitHub" (Settings): for people who installed from the zip and have no GitHub project of their own ----
// 1. the GitHub program (gh) is installed and signed in (with the "workflow" permission), in a window the user follows;
// 2. the app makes a private project "<login>/<app>-render" in their account and copies its own drawing engine there
//    (through the GitHub API, so git is not needed); 3. config.json gets "cloudRepo" and videos are drawn there.
// Before each GitHub render the engine copy is brought up to date (only changed files are sent).
const GH_PATHS = ['gh', 'C:\\Program Files\\GitHub CLI\\gh.exe', path.join(process.env.LOCALAPPDATA || '', 'Programs', 'GitHub CLI', 'gh.exe')];
let ghExe = null;
function ghPath() { if (ghExe) return ghExe; for (const p of GH_PATHS) { const r = spawnSync(p, ['--version'], { windowsHide: true }); if (!r.error && r.status === 0) return (ghExe = p); } return null; }
export const resetCloudReady = () => { ready = null; };

export function ghState(cfg) {
  const p = ghPath(); if (!p) return { installed: false, loggedIn: false };
  const st = spawnSync(p, ['auth', 'status', '-h', 'github.com'], { encoding: 'utf8', windowsHide: true }); const out = (st.stdout || '') + (st.stderr || '');
  if (st.status !== 0) return { installed: true, loggedIn: false };
  let login = ''; try { login = get('user').login; } catch {}
  let repo = '', own = false; try { repo = repoOf(cfg); own = !cfg.cloudRepo; } catch {}
  return { installed: true, loggedIn: true, login, workflow: /'workflow'/.test(out) || !/Token scopes/.test(out), repo, own };
}
// a visible console window the user follows (installing gh, signing in, or allowing the workflow permission)
export function ghWindow(kind) {
  const p = ghPath() || 'gh';
  const cmd = kind === 'install' ? 'winget install -e --id GitHub.cli'
    : kind === 'scope' ? `"${p}" auth refresh -h github.com -s workflow` : `"${p}" auth login --web -h github.com -p https -s workflow`;
  const title = kind === 'install' ? 'Install GitHub' : 'Sign in to GitHub';
  spawn('cmd.exe', ['/c', `start "${title}" cmd /k "${cmd} && echo. && echo Done. You can close this window and press Check again." `], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref();
}

const SKIP_DIR = /^(node_modules|models|projects|output|jobs|lessons|relay|release|tools|\.git)(\/|$)/;
const SKIP_FILE = /(^|\/)(config\.json|log\.json|CLAUDE\.md)$|\.(mp4|wav|zip|m4a)$/i;
function engineFiles(root) {
  const out = []; const walk = rel => { for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) { const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) { if (!SKIP_DIR.test(r)) walk(r); } else if (!SKIP_FILE.test(r)) out.push(r); } };
  walk(''); return out;
}
const gitSha = buf => crypto.createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');
// copy this program's drawing engine into the render project (only files that changed)
export function syncEngine(repo, root = P()) {
  const base = get(`repos/${repo}/git/ref/heads/main`).object.sha; const baseTree = get(`repos/${repo}/git/commits/${base}`).tree.sha;
  const have = new Map((get(`repos/${repo}/git/trees/${baseTree}?recursive=1`).tree || []).filter(t => t.type === 'blob').map(t => [t.path, t.sha]));
  const tree = []; for (const f of engineFiles(root)) { const buf = fs.readFileSync(path.join(root, f)); if (have.get(f) === gitSha(buf)) continue;
    tree.push({ path: f, mode: '100644', type: 'blob', sha: api('POST', `repos/${repo}/git/blobs`, { content: buf.toString('base64'), encoding: 'base64' }).sha }); }
  if (!tree.length) return 0;
  const t = api('POST', `repos/${repo}/git/trees`, { base_tree: baseTree, tree }).sha;
  const c = api('POST', `repos/${repo}/git/commits`, { message: 'update the drawing engine', tree: t, parents: [base] }).sha;
  api('PATCH', `repos/${repo}/git/refs/heads/main`, { sha: c }); return tree.length;
}
export function connectGitHub(cfg, app, appName) {
  const s = ghState(cfg); if (!s.loggedIn) throw new Error('Sign in to GitHub first.'); if (!s.workflow) throw new Error('Allow the GitHub "workflow" permission first.');
  if (!s.login) throw new Error('Could not read your GitHub account name. Try again.');
  const repo = `${s.login}/${app}-render`; let exists = true; try { get(`repos/${repo}`); } catch { exists = false; }
  if (!exists) gh(['repo', 'create', repo, '--private', '--add-readme', '--description', `${appName} (TopMark Studios) draws your videos here. Made by the app; you can leave it alone.`]);
  for (let i = 0; ; i++) { try { syncEngine(repo); break; } catch (e) { if (i >= 4) throw e; spawnSync(process.execPath, ['-e', 'setTimeout(()=>{},3000)']); } } // a brand-new project can take a moment to be ready
  ready = null; return repo;
}
