// Reads tags and serves complete byte ranges so seeking works. Never truncate a range:
// Chromium then stops early or cannot open files with large cover art.
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const TYPES = { mp3:'audio/mpeg', wav:'audio/wav', flac:'audio/flac', ogg:'audio/ogg', opus:'audio/ogg', m4a:'audio/mp4', aac:'audio/aac' };
// Some files have ID3 frames that the parser reads but leaves out of its common fields
// (seen with TPE2, TRCK and TPOS). Fill only what is missing, and only with valid values.
function commonTags({ common = {}, native = {} }) {
  const frames = Object.entries(native).filter(([type]) => /^ID3v2/.test(type)).flatMap(([, list]) => list);
  const first = (ids, read) => {
    for (const f of frames) {
      if (!ids.includes(f.id)) continue;
      const value = read(String([].concat(f.value)[0] ?? '').replace(/\0+$/, '').trim());
      if (value) return value;
    }
  };
  // "3" or "3/12". Anything else, and zero, counts as absent.
  const number = text => Number(/^(\d+)\s*(?:\/\s*\d*)?$/.exec(text)?.[1]) || undefined;
  return { ...common,
    albumartist: common.albumartist || first(['TPE2','TP2'], text => text || undefined),
    track: { ...common.track, no: common.track?.no || first(['TRCK','TRK'], number) },
    disk: { ...common.disk, no: common.disk?.no || first(['TPOS','TPA'], number) } };
}
async function describe(file) {
  const { parseFile } = await import('music-metadata');
  let m = { common:{}, format:{} };
  try { m = await parseFile(file, { duration:true }); } catch {}
  const c = commonTags(m);
  return { id:crypto.randomUUID(), file, title:c.title || path.parse(file).name, artist:c.artist || 'Unknown artist', album:c.album || '', albumArtist:c.albumartist || '', track:c.track?.no || 0, disc:c.disk?.no || 0, year:c.year || 0, genre:c.genre?.[0] || '', duration:m.format.duration || 0 };
}
// Raw tags with no filename or "Unknown" fallbacks. Throws when the file cannot be read.
async function readTags(file, parse) {
  const m = await (parse || (await import('music-metadata')).parseFile)(file, { duration:true, skipCovers:true });
  const c = commonTags(m), { format } = m;
  const tags = { title:c.title, artist:c.artist, album:c.album, albumArtist:c.albumartist, year:c.year, genre:c.genre?.[0], track:c.track?.no, disc:c.disk?.no, duration:format.duration };
  return Object.fromEntries(Object.entries(tags).filter(([, v]) => v != null));
}
// One unreadable file must not abort the rest of a multi-file import.
async function importFiles(files, tracks, read = describe) {
  const result = { added:0, skipped:0, failed:[] };
  for (const file of files) {
    if (tracks.some(t => t.file === file)) { result.skipped++; continue; }
    try {
      if (!TYPES[path.extname(file).slice(1).toLowerCase()]) throw new Error('unsupported file type');
      const handle = await fs.open(file);
      await handle.close();
      tracks.push(await read(file));
      result.added++;
    } catch (e) { result.failed.push({ name:path.basename(file), reason:e.code || e.message }); }
  }
  return result;
}
// Folders are searched for audio. Links are not followed, so a loop cannot trap the scan.
async function expand(paths, limit = 10000) {
  const files = [];
  const walk = async (p, picked) => {
    if (files.length >= limit) return;
    let info;
    try { info = await fs.lstat(p); } catch { if (picked) files.push(p); return; }
    if (info.isDirectory()) {
      let names = [];
      try { names = await fs.readdir(p); } catch {}
      for (const name of names.sort()) await walk(path.join(p, name), false);
    } else if (info.isFile() && (picked || TYPES[path.extname(p).slice(1).toLowerCase()])) files.push(p);
  };
  for (const p of paths) await walk(p, true);
  return files;
}
async function art(file) {
  const { parseFile } = await import('music-metadata');
  const pic = (await parseFile(file)).common.picture?.[0];
  return pic ? new Response(pic.data, { headers:{ 'Content-Type':pic.format } }) : new Response(null, { status:204 });
}
// Diagnostics for verify.js only: off unless SONORA_TRACE is set.
const trace = text => { if (process.env.SONORA_TRACE) console.error(`TRACE stream ${text}`); };
async function audio(file, range) {
  const { size } = await fs.stat(file);
  const headers = { 'Content-Type':TYPES[path.extname(file).slice(1).toLowerCase()], 'Accept-Ranges':'bytes', 'Access-Control-Allow-Origin':'*' };
  const m = /bytes=(\d+)-(\d*)/.exec(range || '');
  if (!m) trace(`${path.basename(file)} whole file, ${size} bytes`);
  if (!m) return new Response(await fs.readFile(file), { headers:{ ...headers, 'Content-Length':String(size) } });
  const start = Number(m[1]);
  if (start >= size) return new Response(null, { status:416, headers:{ 'Content-Range':`bytes */${size}` } });
  const end = Math.min(m[2] ? Number(m[2]) : size - 1, size - 1);
  const buf = Buffer.alloc(end - start + 1);
  const handle = await fs.open(file);
  try { const { bytesRead } = await handle.read(buf, 0, buf.length, start); trace(`${path.basename(file)} ${range}: read ${bytesRead} of ${buf.length}, size ${size}`); } finally { await handle.close(); }
  return new Response(buf, { status:206, headers:{ ...headers, 'Content-Length':String(buf.length), 'Content-Range':`bytes ${start}-${end}/${size}` } });
}
module.exports = { TYPES, describe, readTags, importFiles, expand, art, audio };
