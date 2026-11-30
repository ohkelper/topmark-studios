// Unpack .tar.bz2 model archives in pure JavaScript (no tar/bzip2 programs needed, works on every Windows version).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Bunzip = require('./vendor/seek-bzip/index.js');

export function untarBz2(file, destDir) {
  const tar = Bunzip.decode(fs.readFileSync(file));
  let off = 0, count = 0, longName = null;
  const str = (o, n) => { const s = tar.toString('utf8', o, o + n); const z = s.indexOf('\0'); return z >= 0 ? s.slice(0, z) : s; };
  while (off + 512 <= tar.length) {
    const name0 = str(off, 100); if (!name0) break;
    const size = parseInt(str(off + 124, 12).trim() || '0', 8); const type = String.fromCharCode(tar[off + 156] || 48); const prefix = str(off + 345, 155);
    let name = longName || (prefix ? prefix + '/' + name0 : name0); longName = null;
    const data = off + 512; off = data + Math.ceil(size / 512) * 512;
    if (type === 'L') { longName = tar.toString('utf8', data, data + size).replace(/\0+$/, ''); continue; }   // GNU long file name
    if (type === 'x' || type === 'g') { const m = tar.toString('utf8', data, data + size).match(/\d+ path=([^\n]+)\n/); if (m) longName = m[1]; continue; } // pax header
    const out = path.join(destDir, name); if (!out.startsWith(path.resolve(destDir))) continue;
    if (type === '5') { fs.mkdirSync(out, { recursive: true }); continue; }
    if (type === '0' || type === '\0' || type === '7') { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, tar.subarray(data, data + size)); count++; }
  }
  return count;
}
