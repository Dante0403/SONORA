// Checks an INSTALLED SONORA with a temporary profile. Usage: node verify/verify.js <exe> [your songs...]
const fs = require('fs'), os = require('os'), path = require('path');
const { _electron } = require('playwright-core');
const { spawn } = require('child_process');
const { explain } = require('./window-report');
const [exe, ...mine] = process.argv.slice(2);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-check-'));
let failed = 0, watcher; const report = [];
const samples = path.join(dir, 'window-samples.tsv');
const log = s => { const line = `${new Date().toISOString().slice(11,23)}Z ${s}`; report.push(line); console.log(line); };
const check = (name, ok, info = '') => { if (!ok) failed++; log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`); };
function wav(file, seconds) { // quiet stereo tone; 60 s is about 10 MB
  const n = 44100 * seconds, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF'); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(44100, 24); b.writeUInt32LE(176400, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n * 2; i++) b.writeInt16LE(Math.round(Math.sin(i / 80) * 2000), 44 + i * 2);
  fs.writeFileSync(file, b); return file;
}
(async () => {
  log(`SONORA check, ${os.type()} ${os.release()}, ${new Date().toISOString()}`);
  const own = mine.map(f => path.resolve(f));
  for (const f of own) {
    let size = 0, why = '';
    try { const h = fs.openSync(f, 'r'); size = fs.readSync(h, Buffer.alloc(16), 0, 16, 0); fs.closeSync(h); } catch (e) { why = e.code; }
    check('song file can be opened', size > 0, `${f} ${why}`);
  }
  // The two short songs are imported last, so the second one is the end of the queue.
  const songs = [wav(path.join(dir, 'long-tone.wav'), 60), ...own, wav(path.join(dir, 'short-a.wav'), 8), wav(path.join(dir, 'short-b.wav'), 8)];
  if (process.platform === 'win32') {
    watcher = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'watch-window.ps1'), samples, String(process.pid)], { stdio:['ignore', 'ignore', 'pipe'] });
    watcher.on('error', e => log(`INFO  window watcher unavailable: ${e.message}`));
    watcher.stderr.on('data', d => log(`INFO  window watcher: ${String(d).trim()}`));
  }
  const app = await _electron.launch({ executablePath:exe, env:{ ...process.env, SONORA_TRACE:'1' }, args:[`--user-data-dir=${dir}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])] });
  const errors = [], seen = e => errors.push(e);
  app.process().stderr.on('data', d => String(d).split('\n').filter(l => /error|exception|fatal|failed|TRACE/i.test(l)).forEach(l => log(`INFO  main stderr: ${l.trim()}`)));
  app.process().on('exit', code => log(`INFO  app exited with code ${code}`));
  await app.evaluate(({ app, BrowserWindow }) => {
    const bad = global.bad = [];
    process.on('uncaughtExceptionMonitor', e => bad.push('main exception: ' + e.message));
    process.on('unhandledRejection', e => bad.push('main rejection: ' + (e?.message || e)));
    app.on('render-process-gone', (_e,_w,d) => bad.push('renderer gone: ' + d.reason));
    app.on('child-process-gone', (_e,d) => bad.push(`${d.type} process gone: ${d.reason}`));
    BrowserWindow.getAllWindows()[0]?.on('unresponsive', () => bad.push('window unresponsive'));
    global.windowLog = [];
    for (const name of ['minimize','restore','hide','show']) BrowserWindow.getAllWindows()[0]?.on(name, () => windowLog.push(`${new Date().toISOString()} ${name}`));
  });
  check('runs as a packaged app', await app.evaluate(({ app }) => app.isPackaged));
  const w = await app.firstWindow();
  w.on('pageerror', e => seen('renderer exception: ' + e.message));
  w.on('crash', () => seen('renderer crashed'));
  w.on('console', m => { if (m.type() !== 'error') return; /Failed to load resource/.test(m.text()) ? log(`INFO  console: ${m.text()} ${m.location().url}`) : seen('console: ' + m.text()); });
  await app.evaluate(({ dialog }, files) => { dialog.showOpenDialog = async () => ({ canceled:false, filePaths:files }); }, songs);
  // Records every click, key press and audio event, to show what changed the song.
  await w.evaluate(() => {
    window.trace = [];
    window.note = text => trace.push(`${(performance.now() / 1000).toFixed(1)}s ${text}`);
    document.addEventListener('click', e => { const b = e.target.closest('button'); note(`click ${b ? b.getAttribute('aria-label') || b.innerText.split('\n')[0] : e.target.tagName}`); }, true);
    document.addEventListener('keydown', e => note(`key ${e.key}`), true);
    document.addEventListener('visibilitychange', () => note(`page ${document.visibilityState}`));
  });
  await w.evaluate(() => { window.ends = 0; const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () {
    if (!window.a) { window.a = this; this.addEventListener('ended', () => ends++);
      for (const n of ['loadstart','play','pause','seeking','seeked','ended','error','stalled','waiting']) this.addEventListener(n, () => note(`${n} t=${this.currentTime.toFixed(1)} d=${this.duration} song=${this.src.split('/')[2]?.slice(0,8)}`)); } return play.call(this); }; });
  const click = name => w.getByRole('button', { name, exact:true }).click(), wait = ms => w.waitForTimeout(ms);
  const state = () => w.evaluate(() => ({ t:a.currentTime, d:a.duration, paused:a.paused, ended:a.ended, ends, error:a.error?.message }));
  const title = async () => (await w.locator('.now').innerText()).split('\n')[0];
  const rows = w.locator('.song');
  // Waits until THIS song's audio metadata is loaded and compares it with the duration read from the file at import.
  async function start(name) {
    await click('Library'); await rows.nth(names.indexOf(name)).click(); // by position: text matching also hits the artist line
    const song = JSON.parse(fs.readFileSync(path.join(dir, 'library.json'), 'utf8')).find(t => t.title === name);
    try { await w.waitForFunction(id => window.a && a.src.includes(id) && (a.error || (a.readyState >= 1 && Number.isFinite(a.duration) && a.duration > 0)), song.id, { timeout:30000 }); } catch {}
    const m = await w.evaluate(() => ({ d:a.duration, ready:a.readyState, network:a.networkState, code:a.error?.code, message:a.error?.message }));
    const loaded = Number.isFinite(m.d) && m.d > 0 && !m.code && await w.evaluate(id => a.src.includes(id), song.id) && await title() === name;
    check(`${name}: audio loads with a real duration`, loaded && (!song.duration || Math.abs(m.d - song.duration) < 2),
      `player ${m.d} s, file ${song.duration} s${loaded ? '' : `, readyState ${m.ready}, networkState ${m.network}, error ${m.code} ${m.message || ''}, ${song.file}`}`);
    await wait(1500);
    return loaded;
  }
  // Waits for a real 'ended' event, without seeking. Arriving much too early is a failure.
  async function finish(label) {
    const before = await state(), from = Date.now(), left = (before.d - before.t) * 1000;
    if (!Number.isFinite(left)) return check(`${label}: reaches its natural end`, false, `no duration (error: ${before.error || 'none'})`);
    let ok = true;
    try { await w.waitForFunction(n => ends > n, before.ends, { timeout:left + 15000, polling:200 }); } catch { ok = false; }
    const took = Date.now() - from;
    check(`${label}: reaches its natural end`, ok && took > left - 2000, `${(took/1000).toFixed(1)} s, expected ${(left/1000).toFixed(1)} s`);
    await wait(1500);
  }
  const dump = async () => (await w.evaluate(() => trace.splice(0))).forEach(line => log(`TRACE ${line}`));
  async function healthy(label) {
    await dump();
    const win = await app.evaluate(async ({ BrowserWindow }) => {
      const b = BrowserWindow.getAllWindows()[0];
      if (!b || b.isDestroyed()) return { visible:false };
      const px = (await b.webContents.capturePage()).toBitmap(); let lit = 0;
      for (let i = 0; i < px.length; i += 4) if (Math.max(px[i], px[i+1], px[i+2]) > 120) lit++;
      return { visible:b.isVisible() && !b.isMinimized(), minimized:b.isMinimized(), shown:b.isVisible(), crashed:b.webContents.isCrashed(), lit };
    });
    check(`${label}: window visible`, win.visible, win.visible ? '' : `minimized=${win.minimized} shown=${win.shown}. Screen changes pause while the window is hidden.`);
    check(`${label}: renderer alive, not black`, !win.crashed && win.lit > 200 && await w.locator('nav').isVisible(), `${win.lit || 0} lit pixels`);
  }
  async function still(label, name) {
    const s = await state();
    check(`${label}: song information visible`, await title() === name && await w.locator('.now').isVisible(), await title());
    return s;
  }

  await click('Open library'); await click('Import music'); await wait(3000);
  const count = await rows.count();
  check('import', count === songs.length, `${count}/${songs.length}`);
  const names = (await rows.allInnerTexts()).map(x => x.split('\n')[0]);
  const [first, a, b] = [names[0], names[names.length - 2], names[names.length - 1]];

  await click('Settings'); await click('Refresh all metadata');
  await w.getByText('Refresh complete').waitFor({ timeout:30000 }).catch(() => {});
  check('metadata refresh completes', await w.getByText('Refresh complete').isVisible());
  await click('Home'); await wait(800);
  check('home: recently added shown', await w.getByRole('heading', { name:'Recently added' }).isVisible());
  await click('Search'); await w.getByRole('searchbox').fill(first); await wait(500);
  check('search finds an imported song', await w.getByRole('button', { name:`Play ${first}`, exact:true }).isVisible());

  // Pause and seek on the long tone.
  await start(first); await wait(15000);
  let s = await state(); check('long tone is still the current song after 15 s', await title() === first && s.d > 59, `current "${await title()}", ${s.d} s`);
  check('plays past 15 s', !s.paused && !s.error && s.t > 13, `at ${s.t.toFixed(1)} s, paused ${s.paused}, ${s.error || 'no error'}`);
  await click('Pause'); await wait(500); const held = (await state()).t; await wait(1000);
  check('pause holds', (await state()).t === held); await click('Play');
  await w.getByRole('slider', { name:'Seek' }).evaluate((el) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '40'); el.dispatchEvent(new Event('input', { bubbles:true })); });
  await wait(1500); s = await state(); check('seek', s.t > 40 && s.t < 45, `at ${s.t.toFixed(1)} s of ${s.d} s, "${await title()}"`);
  await dump();

  // Your songs, each played from start to finish.
  for (const name of names.slice(1, 1 + own.length)) {
    if (!await start(name)) continue;
    await click('Visualizer');
    await finish(name); await healthy(name);
    await click('Lyrics'); await wait(3000);
    log(`INFO  ${name}: ${await w.locator('.lines .line').count() ? 'synced lyrics shown' : 'no synced lyrics shown'}`);
  }

  // Counts every frame in which the constellation screen has no stars, across all the transitions below.
  await w.evaluate(() => { window.blank = 0; window.frames_ = 0; const tick = () => {
    const onScreen = document.querySelector('nav [aria-label=Visualizer]')?.getAttribute('aria-current');
    if (!document.querySelector('nav') || (onScreen && document.querySelector('main section.stage') === null && !document.querySelector('main section'))) blank++;
    const stage = document.querySelector('.stage'); if (stage) { frames_++; if (!stage.querySelector('.sky i')) blank++; }
    requestAnimationFrame(tick); }; tick(); });
  async function constellation(label) {
    await wait(700);
    const r = await w.evaluate(() => ({ blank, frames:frames_, bass:+(document.querySelector('.stage')?.style.getPropertyValue('--bass') || 0), playing:!a.paused }));
    check(`${label}: constellation never blank`, r.frames > 0 && r.blank === 0, `${r.blank} blank of ${r.frames} frames`);
    if (r.playing) check(`${label}: audio data reaches visualizer`, r.bass > 0, `bass ${r.bass}`);
  }
  // Give the first short song lyrics and the second none: the case that used to crash.
  const lrc = path.join(dir, 'a.lrc'); fs.writeFileSync(lrc, '[00:01.00]one two\n[00:04.00]three four');
  await start(a); await click('Lyrics');
  await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled:false, filePaths:[f] }); }, lrc);
  await click('Import LRC'); await wait(800);
  await start(a); await click('Visualizer'); await finish('short song'); await constellation('auto-next');
  s = await state(); check('next song starts automatically', await title() === b && !s.paused && s.t > 0, await title());
  await healthy('after auto-next');
  await finish('final song'); await wait(4000);
  s = await still('final song', b);
  check('final song: playback stops', s.paused && s.ended && s.d - s.t < 0.5);
  await healthy('final song'); await constellation('final song ended');
  await click('Now playing'); await wait(800);
  const headings = await w.locator('h1').allInnerTexts(), minimized = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMinimized());
  check('final song: shown on Now playing', await w.getByRole('heading', { name:b }).isVisible(), `headings ${JSON.stringify(headings)}, minimized=${minimized}`);
  await dump();

  await click('Repeat: off'); // all
  await start(b); await click('Visualizer'); await finish('repeat-all'); await constellation('repeat-all');
  s = await state(); check('repeat-all: wraps to first song', await title() === first && !s.paused, await title());
  await healthy('repeat-all');
  await click('Repeat: all'); // one
  await start(a); await click('Visualizer');
  for (const round of [1, 2]) {
    await finish(`repeat-one round ${round}`);
    s = await still(`repeat-one round ${round}`, a);
    check(`repeat-one round ${round}: restarts`, !s.paused && s.t < 4, `at ${s.t.toFixed(1)} s`);
  }
  await healthy('repeat-one'); await constellation('repeat-one');
  for (const step of ['Next', 'Next', 'Previous']) { await click(step); await constellation(`manual ${step}`); }

  errors.push(...await app.evaluate(() => global.bad));
  const seenSamples = fs.existsSync(samples) ? fs.readFileSync(samples, 'utf8') : '';
  for (const e of await app.evaluate(() => global.windowLog)) {
    log(`INFO  window event: ${e}`);
    if (/ (minimize|hide)$/.test(e)) explain(e, seenSamples).forEach(line => log(`INFO  ${line}`));
  }
  await dump();
  errors.forEach(e => log(`ERROR ${e}`));
  check('no renderer or main-process errors', !errors.length, `${errors.length} captured`);
  await app.close();
})().catch(e => check('script completed', false, e.message.split('\n')[0]))
  .finally(() => {
    watcher?.kill();
    log(`${failed} failure(s)`);
    log(failed ? 'RESULT: NOT VERIFIED' : process.platform !== 'win32' ? 'RESULT: NOT VERIFIED (not run on Windows)' : !mine.length ? 'RESULT: NOT VERIFIED (none of your own songs tested)' : 'RESULT: automated Windows checks passed; manual checks still needed');
    fs.writeFileSync('verify-report.txt', report.join('\n')); process.exit(failed ? 1 : 0);
  });
