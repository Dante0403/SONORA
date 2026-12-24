// Crash-safe JSON storage: validated loading, atomic writes, rotating backups and recovery.
// No Electron imports, so it can be tested with plain Node.
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

const isObject = x => !!x && typeof x === 'object' && !Array.isArray(x);
const SCHEMAS = {
  history: {
    empty: () => [],
    valid: v => Array.isArray(v) && v.every(h => isObject(h) && typeof h.at === 'string' && Array.isArray(h.problems)),
    count: v => v.length,
    essence: v => JSON.stringify(v),
  },
  library: {
    empty: () => [],
    valid: v => Array.isArray(v) && v.every(t => isObject(t) && typeof t.id === 'string' && typeof t.file === 'string') && new Set(v.map(t => t.id)).size === v.length,
    count: v => v.length,
    // Cached online data is not a library change.
    essence: v => JSON.stringify(v.map(({ auto, album, ...rest }) => rest)),
  },
  playlists: {
    empty: () => ({ playlists:[], recent:[] }),
    valid: v => isObject(v) && (v.playlists === undefined || (Array.isArray(v.playlists) && v.playlists.every(l => isObject(l) && typeof l.id === 'string' && Array.isArray(l.ids)))) && (v.recent === undefined || Array.isArray(v.recent)),
    count: v => v.playlists?.length || 0,
    // Listening history changes on every song and must not rotate the playlist backups away.
    essence: v => JSON.stringify([v.playlists || [], v.favorites || []]),
  },
};

async function atomicWrite(file, text) {
  const tmp = `${file}.tmp`;
  const handle = await fs.open(tmp, 'w');
  try { await handle.writeFile(text); await handle.sync(); } finally { await handle.close(); }
  // Antivirus and indexers can briefly lock files on Windows. The old file is never deleted first.
  for (let i = 0; ; i++) {
    try { return await fs.rename(tmp, file); }
    catch (e) {
      if (i >= 5 || !['EPERM','EACCES','EBUSY'].includes(e.code)) throw e;
      await new Promise(r => setTimeout(r, 50 * (i + 1)));
    }
  }
}

function createStore(dir, name, { keep = 5 } = {}) {
  const schema = SCHEMAS[name], file = path.join(dir, `${name}.json`), backupDir = path.join(dir, 'backups');
  const backupName = new RegExp(`^${name}\\.(\\d+)\\.json$`);
  let locked = true, queue = Promise.resolve();
  const inTurn = job => { const next = queue.then(job); queue = next.catch(() => {}); return next; };

  const parse = text => {
    try { const v = JSON.parse(text.replace(/^\uFEFF/, '')); return schema.valid(v) ? v : undefined; } catch { return undefined; }
  };
  // null means the file does not exist. Any other read error is thrown, never treated as empty.
  const read = async f => { try { return await fs.readFile(f, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
  const numbers = async () => {
    try { return (await fs.readdir(backupDir)).map(f => backupName.exec(f)?.[1]).filter(Boolean).map(Number).sort((a,b) => b - a); }
    catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  };
  const backupFile = n => path.join(backupDir, `${name}.${String(n).padStart(6,'0')}.json`);
  // Valid backups only, newest first.
  const backups = async () => {
    const list = [];
    for (const n of await numbers()) {
      try {
        const value = parse(await fs.readFile(backupFile(n), 'utf8'));
        if (value !== undefined) list.push({ n, value, count:schema.count(value), date:(await fs.stat(backupFile(n))).mtime });
      } catch {}
    }
    return list;
  };
  const backUp = async text => {
    await fs.mkdir(backupDir, { recursive:true });
    await atomicWrite(backupFile(((await numbers())[0] || 0) + 1), text);
    for (const old of (await backups()).slice(keep)) await fs.rm(backupFile(old.n), { force:true });
  };
  // Keeps an untouched copy of a damaged file. Named by content, so restarts do not pile up copies.
  const preserve = async () => {
    const hash = crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex').slice(0,8);
    try { await fs.copyFile(file, path.join(dir, `${name}.damaged-${hash}.json`), require('fs').constants.COPYFILE_EXCL); }
    catch (e) { if (e.code !== 'EEXIST') throw e; }
  };

  async function load() {
    locked = true;
    try {
      await fs.mkdir(dir, { recursive:true });
      const text = await read(file), value = text === null ? undefined : parse(text);
      if (value !== undefined) { locked = false; return { status:'ok', value }; }
      const [latest] = await backups();
      if (text === null && !latest && !(await numbers()).length) { locked = false; return { status:'new', value:schema.empty() }; }
      if (text !== null) await preserve();
      if (!latest) return { status:'failed', reason:'damaged', value:schema.empty() };
      await atomicWrite(file, JSON.stringify(latest.value));
      locked = false;
      return { status:'recovered', value:latest.value, date:latest.date };
    } catch (e) { return { status:'failed', reason:e.code || 'error', value:schema.empty() }; }
  }

  const fail = code => Object.assign(new Error(code), { code });
  // Resolves to true when a backup was made.
  // force: back up even when only cached fields such as the album name change.
  const save = (value, force) => {
    if (!schema.valid(value)) return Promise.reject(fail('INVALID_DATA'));
    const text = JSON.stringify(value), next = JSON.parse(text);
    return inTurn(async () => {
      if (locked) throw fail('LOCKED');
      const old = await read(file);
      if (old === text) return false;
      let backedUp = false;
      if (old !== null) {
        const previous = parse(old);
        if (previous === undefined) throw fail('DAMAGED_ON_DISK');
        // The interface removes one item at a time, so a bigger loss is a bug.
        if (schema.count(previous) - schema.count(next) > 1) throw fail('REFUSED_DATA_LOSS');
        if (force || schema.essence(previous) !== schema.essence(next)) { await backUp(old); backedUp = true; }
      }
      await atomicWrite(file, text);
      return backedUp;
    });
  };
  // Explicit user action. The current file is backed up first, so a restore can be undone.
  const restore = n => inTurn(async () => {
    const chosen = (await backups()).find(b => b.n === n);
    if (!chosen) throw fail('NO_BACKUP');
    const old = await read(file);
    if (old !== null) { if (parse(old) === undefined) await preserve(); else await backUp(old); }
    await atomicWrite(file, JSON.stringify(chosen.value));
    locked = false;
    return chosen.value;
  });
  // Explicit user action after a failed recovery.
  const startFresh = () => inTurn(async () => {
    if (await read(file) !== null) await preserve();
    await atomicWrite(file, JSON.stringify(schema.empty()));
    locked = false;
    return schema.empty();
  });

  return { file, load, save, backups, restore, startFresh };
}
module.exports = { createStore, atomicWrite };
