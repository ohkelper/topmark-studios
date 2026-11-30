// 2D "clipping" check: nobody stands inside somebody else at the same depth, nobody walks through furniture,
// and the camera never loses the person who is talking.
import { W, H } from './core.js';
const inBox = (x, z, o) => x > o.x0 + 0.05 && x < o.x1 - 0.05 && z > o.z0 + 0.05 && z < o.z1 - 0.05;
export function checkFrame(s) {
  const out = []; const A = s.actors.filter(a => !a.falling);
  for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) { const a = A[i], b = A[j]; if (a.posture === 'lie' || b.posture === 'lie') continue;
    if (Math.abs(a.x - b.x) < 1.05 && Math.abs(a.z - b.z) < 0.45) out.push(`${a.id} and ${b.id} overlap (standing inside each other)`); }
  for (const a of A) if (a.posture === 'stand' && !a.seatMove) for (const o of s.set.obstacles) if (inBox(a.x, a.z, o)) out.push(`${a.id} goes through the ${o.label}`);
  const who = s.beat?.line?.who; const sp = who && s.actors.find(a => a.id === who);
  if (sp && sp.box && !s.beat.def.visual) { const c = s.cam; const x = (sp.box.X - c.cx) * c.zoom + W / 2, y = (sp.box.head - c.cy) * c.zoom + H / 2; if (x < -20 || x > W + 20 || y < 0 || y > H * 0.8) out.push(`camera loses ${who} while they talk`); }
  return out;
}
