// Tiny zip reader for GitHub artifacts (one or a few files, stored or deflated). Returns [{ name, data }].
import fs from 'node:fs';
import zlib from 'node:zlib';
export function unzipFile(file) {
  const b = fs.readFileSync(file); let e = b.length - 22; while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--; if (e < 0) throw new Error('not a zip file');
  const n = b.readUInt16LE(e + 10); let p = b.readUInt32LE(e + 16); const out = [];
  for (let i = 0; i < n; i++) { // central directory entry -> local header -> data
    const method = b.readUInt16LE(p + 10), size = b.readUInt32LE(p + 20), nl = b.readUInt16LE(p + 28), xl = b.readUInt16LE(p + 30), cl = b.readUInt16LE(p + 32), off = b.readUInt32LE(p + 42);
    const name = b.toString('utf8', p + 46, p + 46 + nl); p += 46 + nl + xl + cl;
    const start = off + 30 + b.readUInt16LE(off + 26) + b.readUInt16LE(off + 28); const raw = b.subarray(start, start + size);
    if (!name.endsWith('/')) out.push({ name, data: method === 0 ? raw : zlib.inflateRawSync(raw) });
  }
  return out;
}
