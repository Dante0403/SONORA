const { app, BrowserWindow, ipcMain, dialog, protocol, shell } = require('electron');
const fs = require('fs/promises');
const media = require('./media');
const lyrics = require('./lyrics');
const refresh = require('./refresh');
const { createStore } = require('./store');
const { createQueue } = require('./queue');
const { findDuplicates } = require('./duplicates');
protocol.registerSchemesAsPrivileged([{ scheme:'track', privileges:{ standard:true, secure:true, stream:true, supportFetchAPI:true, corsEnabled:true } }]);
let tracks = [];
const NAMES = { library:'library', playlists:'playlists and listening history' };
// Messages never include file paths.
const problem = (name, e) => e.code === 'LOCKED' ? `Your ${NAMES[name]} could not be loaded, so nothing was changed.`
  : e.code === 'DAMAGED_ON_DISK' ? `The saved ${NAMES[name]} file is damaged and was left untouched. Restart SONORA to recover it.`
  : `Your ${NAMES[name]} could not be saved (${e.code || 'error'}). The previous file is unchanged.`;
const notify = (text, sticky) => BrowserWindow.getAllWindows()[0]?.webContents.send('storage:notice', { text, sticky });
const path = require('path');
function createWindow() {
  const win = new BrowserWindow({ width:1200, height:760, minWidth:860, minHeight:560, icon:path.join(__dirname,'icon.ico'), backgroundColor:'#05060d', autoHideMenuBar:true,
    webPreferences:{ preload:path.join(__dirname,'preload.js'), contextIsolation:true, nodeIntegration:false, sandbox:true } });
  win.webContents.setWindowOpenHandler(() => ({ action:'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  if (process.env.DEV_URL) win.loadURL(process.env.DEV_URL);
  else win.loadFile(path.join(__dirname,'../dist/index.html'));
}
// Matches the installer's appId, so Windows groups the taskbar button under the SONORA shortcut and icon.
app.setAppUserModelId?.('com.rajatbhandare.sonora');
if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(async () => {
  fs.rm(path.join(app.getPath('userData'),'spotify.bin'), { force:true }).catch(() => {});
  const dir = app.getPath('userData');
  const stores = { library:createStore(dir,'library'), playlists:createStore(dir,'playlists') };
  const state = {}, startup = [];
  const report = (name, r) => {
    state[name] = r.status;
    if (r.status === 'recovered') startup.push(`Your ${NAMES[name]} file was damaged or missing. SONORA restored the backup from ${r.date.toLocaleString()}. Changes made after it may be missing.`);
    if (r.status === 'failed') startup.push(r.reason === 'damaged' ? `Your ${NAMES[name]} file is damaged and no usable backup was found. The original has been kept and will not be overwritten.` : `Your ${NAMES[name]} file could not be read (${r.reason}). It has not been changed. Close other programs using it and restart SONORA.`);
  };
  const persist = async (name, value, force) => {
    try {
      if (await stores[name].save(value, force)) notify(`Backup of your previous ${name === 'library' ? 'library' : 'playlists'} saved.`);
    } catch (e) { console.error(`save failed (${name}): ${e.code || e.message}`); notify(problem(name, e), true); throw e; }
  };
  const library = await stores.library.load();
  tracks = library.value; report('library', library);
  // Library changes run one at a time, and memory only changes once the file is safely written.
  let turn = Promise.resolve();
  const change = make => { const run = turn.then(async () => { const next = make(tracks); await persist('library', next); return (tracks = next); }); turn = run.catch(() => {}); return run; };
  const save = () => change(t => t);
  // The renderer only ever names a track id, never a file path.
  protocol.handle('track', async req => {
    const url = new URL(req.url), t = tracks.find(x => x.id === url.hostname);
    if (!t) return new Response(null, { status:404 });
    try { return await (url.pathname === '/art' ? media.art(t.file) : media.audio(t.file, req.headers.get('range'))); }
    catch (e) { console.error(`track request failed (${url.pathname}) ${t.file}: ${e.message}`); return new Response(null, { status:404 }); }
  });
  const find = id => tracks.find(x => x.id === id);
  const record = (t, error) => ({ auto:t.auto ?? t.lyrics, manual:t.manual, useManual:t.useManual, offset:t.offset, error });
  ipcMain.handle('lyrics:get', async (_e,id,force) => {
    const t = find(id); if (!t) return null;
    if (t.auto === undefined && t.lyrics) t.auto = t.lyrics;
    try {
      if (t.album === undefined) t.album = (await media.describe(t.file)).album;
      await lyrics.resolve(t, force === true); await save();
    } catch (e) { return record(t, e.message); }
    return record(t);
  });
  const keep = async (id, text) => { const t = find(id); if (!t || typeof text !== 'string' || text.length > 200000) return null; t.manual = text; t.useManual = true; await save(); return record(t); };
  ipcMain.handle('lyrics:save', (_e,id,text) => keep(id,text));
  ipcMain.handle('lyrics:import', async (_e,id) => {
    const r = await dialog.showOpenDialog({ properties:['openFile'], filters:[{ name:'Lyrics', extensions:['lrc'] }] });
    return r.canceled ? null : keep(id, await fs.readFile(r.filePaths[0],'utf8'));
  });
  ipcMain.handle('lyrics:prefs', async (_e,id,x) => {
    const t = find(id); if (!t) return null;
    if (Number.isFinite(x?.offset)) t.offset = x.offset;
    if (typeof x?.useManual === 'boolean') t.useManual = x.useManual;
    await save(); return record(t);
  });
  const lists = await stores.playlists.load();
  let data = { playlists:[], recent:[], ...lists.value }, writing = Promise.resolve();
  report('playlists', lists);
  ipcMain.handle('data:get', () => data);
  ipcMain.handle('data:set', (_e,x) => {
    writing = writing.then(async () => {
      const next = { ...data };
      if (Array.isArray(x?.playlists)) next.playlists = x.playlists;
      if (Array.isArray(x?.favorites)) next.favorites = x.favorites.filter(id => typeof id === 'string');
      if (Array.isArray(x?.recent)) next.recent = x.recent.slice(0,20);
      await persist('playlists', next);
      data = next;
    }).catch(() => {});
    return writing;
  });
  ipcMain.handle('storage:status', () => ({ library:state.library, playlists:state.playlists, messages:startup }));
  ipcMain.handle('storage:folder', () => { shell.openPath(dir); });
  // Restoring and starting over always need a click in a native confirmation box.
  const ask = async (e, message, detail, buttons) => (await dialog.showMessageBox(BrowserWindow.fromWebContents(e.sender), { type:'question', message, detail, buttons:[...buttons,'Cancel'], cancelId:buttons.length, defaultId:buttons.length, noLink:true })).response;
  const apply = (name, value) => { if (name === 'library') tracks = value; else data = { playlists:[], recent:[], ...value }; state[name] = 'ok'; };
  ipcMain.handle('storage:restore', async (e, name) => {
    if (!stores[name]) return null;
    const list = await stores[name].backups(), unit = name === 'library' ? 'songs' : 'playlists';
    if (!list.length) return { message:'There are no backups yet. One is made before each change.' };
    const i = await ask(e, `Restore your ${name}`, 'Your current version is backed up first.', list.map(b => `${b.date.toLocaleString()} (${b.count} ${unit})`));
    if (i < 0 || i >= list.length) return null;
    try { apply(name, await stores[name].restore(list[i].n)); }
    catch (err) { return { message:problem(name, err) }; }
    return { message:`Your ${name} ${name === 'library' ? 'was' : 'were'} restored.`, tracks, data };
  });
  ipcMain.handle('storage:reset', async (e, name) => {
    if (!stores[name] || state[name] !== 'failed') return null;
    if (await ask(e, `Start new, empty ${name}?`, 'The damaged file is kept as a separate copy.', ['Start new']) !== 0) return null;
    try { apply(name, await stores[name].startFresh()); }
    catch (err) { return { message:problem(name, err) }; }
    return { message:'Started new. The damaged file was kept.', tracks, data };
  });
  ipcMain.handle('library:list', () => tracks);
  const locked = () => ({ tracks, blocked:problem('library', { code:'LOCKED' }) });
  const imports = createStore(app.getPath('userData'), 'history');
  let history = (await imports.load()).value, fatal;
  const queue = createQueue({
    library:() => tracks,
    read:(file, found) => media.importFiles([file], found),
    commit:async fresh => { try { await change(t => [...t, ...fresh.filter(f => !t.some(x => x.file === f.file))]); } catch (e) { fatal = e; throw e; } },
    record:async entry => { const next = [entry, ...history].slice(0,50); await imports.save(next); history = next; }
  });
  const ingest = async getFiles => {
    if (state.library === 'failed') return locked();
    fatal = null;
    const result = await queue.run(getFiles);
    if (!result) return { tracks, blocked:'An import is already running.' };
    result.failed.forEach(f => console.error(`import failed: ${f.name}: ${f.reason}`));
    return fatal ? { tracks, blocked:problem('library', fatal) } : { tracks, ...result, blocked:undefined };
  };
  ipcMain.handle('import:queue', (_e,offset) => ({ ...queue.snapshot(), items:queue.page(Number.isInteger(offset) && offset > 0 ? offset : 0), history }));
  ipcMain.handle('import:cancel', () => queue.cancel());
  // Retries only files this queue already holds; the renderer supplies no paths.
  ipcMain.handle('import:retry', () => { const files = queue.unfinished(); return ingest(async () => files); });
  // Paths come only from a native picker, or from files the user dropped (resolved in preload).
  const pick = async (e, options) => {
    if (state.library === 'failed') return locked();
    // Parented to the window, so on Windows the picker is modal and cannot open behind the app.
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), options);
    return r.canceled ? { tracks, canceled:true } : ingest(() => media.expand(r.filePaths));
  };
  ipcMain.handle('library:add', e => pick(e, { title:'Import music', properties:['openFile','multiSelections'], filters:[{ name:'Audio', extensions:Object.keys(media.TYPES) }] }));
  ipcMain.handle('library:add-folder', e => pick(e, { title:'Import folder', properties:['openDirectory','multiSelections'] }));
  ipcMain.handle('library:drop', (_e,paths) => ingest(() => media.expand(Array.isArray(paths) ? paths.filter(p => typeof p === 'string' && path.isAbsolute(p)) : [])));
  ipcMain.handle('library:remove', (_e,id) => change(t => t.filter(x => x.id !== id)).catch(() => tracks));
  ipcMain.handle('library:duplicates', () => findDuplicates(tracks));
  let refreshing = null;
  ipcMain.handle('library:refresh', async e => {
    if (refreshing) return null;
    if (state.library === 'failed') return { tracks, message:problem('library', { code:'LOCKED' }) };
    refreshing = new AbortController();
    try {
      let sent = 0;
      const onProgress = r => { if (Date.now() - sent > 100 || r.scanned === r.total) { sent = Date.now(); e.sender.send('library:progress', r); } };
      const { patches, report, cancelled } = await refresh.scan(tracks, media.readTags, { signal:refreshing.signal, onProgress });
      if (cancelled) return { tracks, report, message:'Refresh cancelled. Nothing was changed.' };
      if (patches.size) {
        // Songs are updated in place only after the file is safely written, so lyric edits made meanwhile survive.
        const run = turn.then(async () => {
          await persist('library', tracks.map(t => ({ ...t, ...patches.get(t.id) })), true);
          tracks.forEach(t => Object.assign(t, patches.get(t.id)));
        });
        turn = run.catch(() => {});
        await run;
      }
      return { tracks, report, message:`Refresh complete. ${report.updated} of ${report.total} songs updated.` };
    } catch (err) { return { tracks, message:`Refresh failed. ${problem('library', err)}` }; }
    finally { refreshing = null; }
  });
  ipcMain.handle('library:refresh-cancel', () => refreshing?.abort());
  ipcMain.handle('app:info', () => ({ version:app.getVersion() }));
  createWindow();
  app.on('activate', () => BrowserWindow.getAllWindows().length || createWindow());
  app.on('second-instance', () => BrowserWindow.getAllWindows()[0]?.focus());
});
app.on('window-all-closed', () => process.platform !== 'darwin' && app.quit());
