// BlockReels (copied from FlatReels): rendering on GitHub's computers. The PC does the quick parts (script, voice, checks, soundtrack); GitHub draws the
// frames. The job (screenplay.json + voice.json + mix.m4a, ~3 MB) goes up as a new branch "job-..." made from main
// through the GitHub API (your local files are not touched). That branch starts .github/workflows/render.yml; when it
// finishes, the video is downloaded into your videos folder, and the branch is deleted again.
// Uses the GitHub CLI (gh), already logged in on this PC. Your API keys never go to GitHub.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { P, log } from './config.js';
import { unzipFile } from './unzip.js';

function gh(args, input) {
  const r = spawnSync('gh', args, { encoding: 'utf8', input, maxBuffer: 1 << 30, windowsHide: true });
  if (r.error) throw new Error('The GitHub program (gh) was not found. Install it from cli.github.com and run "gh auth login" once.');
  if (r.status !== 0) { const m = (r.stderr || r.stdout || '').trim(); if (/auth login|not logged/i.test(m)) throw new Error('GitHub is not logged in on this PC. Run "gh auth login" once.'); throw new Error('GitHub: ' + m.slice(0, 300)); }
  return r.stdout;
}
const api = (method, url, body) => JSON.parse(gh(['api', '-X', method, url, '--input', '-'], JSON.stringify(body)) || '{}');
const get = url => JSON.parse(gh(['api', url]) || '{}');
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function repoOf(cfg) {
  if (cfg.cloudRepo) return cfg.cloudRepo;
  let url = ''; try { url = execFileSync('git', ['-C', P(), 'remote', 'get-url', 'origin'], { encoding: 'utf8', windowsHide: true }).trim(); } catch {}
  const m = url.match(/github\.com[/:]([^/]+\/[^/]+?)(\.git)?$/); if (!m) throw new Error('No GitHub repo found for BlockReels. Set "cloudRepo" in config.json (e.g. "yourname/blockreels").'); return m[1];
}

// "auto" (the default) draws on GitHub only when this PC can: the program folder is a GitHub repo and the GitHub
// program (gh) is logged in. Everyone else (people who installed from the zip) draws on their own PC.
let ready = null;
export function cloudReady(cfg) {
  if (ready && Date.now() - ready.t < 120000) return ready.ok;
  let ok = false; try { repoOf(cfg); ok = spawnSync('gh', ['auth', 'status'], { windowsHide: true }).status === 0; } catch {}
  ready = { ok, t: Date.now() }; return ok;
}
export const useGitHub = cfg => (cfg.renderOn || 'auto') === 'github' || ((cfg.renderOn || 'auto') === 'auto' && cloudReady(cfg));

// upload the job, wait for GitHub to render it, download the MP4 to outFile
export async function cloudRender(cfg, dir, outFile, { estimate = 300 } = {}) {
  const repo = repoOf(cfg); const name = path.basename(dir); const state = `${dir}/cloud.json`;
  const files = ['screenplay.json', 'voice.json', 'mix.m4a']; for (const f of files) if (!fs.existsSync(`${dir}/${f}`)) throw new Error(`missing ${f} for the GitHub render`);
  const stamp = files.map(f => fs.statSync(`${dir}/${f}`).size + ':' + Math.round(fs.statSync(`${dir}/${f}`).mtimeMs)).join('|');
  let job = null; try { job = JSON.parse(fs.readFileSync(state, 'utf8')); if (job.stamp !== stamp || job.repo !== repo) job = null; } catch {}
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
