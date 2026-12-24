// Import queue: one file at a time, one library write at the end. No Electron imports.
const path = require('path');
const key = f => process.platform === 'win32' ? path.resolve(f).toLowerCase() : path.resolve(f);

function createQueue({ library, read, commit, record = async () => {}, onChange = () => {} }) {
  let items = [], running = false, cancelled = false;
  const snapshot = () => {
    const counts = { waiting:0, importing:0, imported:0, skipped:0, failed:0 };
    let done = 0;
    for (const i of items) { counts[i.status]++; if (i.done) done++; }
    return { running, total:items.length, done, counts };
  };
  const page = (offset = 0) => items.slice(offset, offset + 100).map(({ name, status, error }) => ({ name, status, error }));

  async function run(getFiles) {
    if (running) return null;
    running = true; cancelled = false; items = []; onChange();
    const found = [...library()], fresh = [];
    let blocked;
    try {
      items = [...new Map((await getFiles()).map(f => [key(f), f])).values()].map(file => ({ file, name:path.basename(file), status:'waiting' }));
      onChange();
      for (const item of items) {
        // Lets cancel requests and window events in between files.
        await new Promise(r => setImmediate(r));
        if (cancelled) break;
        item.status = 'importing'; onChange();
        const r = await read(item.file, found);
        item.done = true;
        if (r.added) fresh.push([item, found[found.length - 1]]);
        else if (r.skipped) item.status = 'skipped';
        else { item.status = 'failed'; item.error = r.failed[0]?.reason || 'unknown error'; }
        onChange();
      }
      // Songs count as imported only once the library is safely written.
      if (fresh.length) {
        try { await commit(fresh.map(([, track]) => track)); fresh.forEach(([item]) => { item.status = 'imported'; }); }
        catch (e) { blocked = e; fresh.forEach(([item]) => { item.status = 'failed'; item.error = 'The library could not be saved.'; }); }
      }
      const { counts } = snapshot();
      const failed = items.filter(i => i.status === 'failed');
      const result = { added:counts.imported, skipped:counts.skipped, failed:failed.map(i => ({ name:i.name, reason:i.error })), cancelled, blocked };
      if (items.length) await record({ at:new Date().toISOString(), scanned:items.length, imported:result.added, skipped:result.skipped, failed:failed.length, cancelled, problems:result.failed.slice(0,200) }).catch(e => console.error(`import history not saved: ${e.code || e.message}`));
      return result;
    } finally { running = false; onChange(); }
  }
  return { run, snapshot, page, cancel:() => { if (running) cancelled = true; },
    unfinished:() => items.filter(i => i.status === 'failed' || i.status === 'waiting').map(i => i.file) };
}
module.exports = { createQueue };
