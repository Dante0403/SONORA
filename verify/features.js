// Checks favorites, sorting, duplicates, playback and version in a PACKAGED SONORA (installed or portable),
// with a temporary profile. Usage: node verify/features.js <exe> <label>
const fs = require('fs'), os = require('os'), path = require('path');
const { spawn, execSync } = require('child_process');
const { chromium } = require('playwright-core');
const [exe, label = 'app'] = process.argv.slice(2);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-features-'));
const version = require('../package.json').version, report = [];
let failed = 0, child, browser;
const log = s => { report.push(s); console.log(s); };
const check = (name, ok, info = '') => { if (!ok) failed++; log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${ok ? '' : info}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
function wav(name, seconds, pitch) {
  const n = 8000 * seconds, b = Buffer.alloc(44 + n * 2), file = path.join(dir, name);
  b.write('RIFF'); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / pitch) * 1500), 44 + i * 2);
  fs.writeFileSync(file, b); return file;
}
const apple = wav('apple.wav', 9, 5);
fs.copyFileSync(apple, path.join(dir, 'date.wav'));
const songs = [['Cherry','Zed','Mango',2001,wav('cherry.wav',9,4)], ['Apple','Yan','Nectar',2020,apple], ['Banana','Xia','Lime',2010,wav('banana.wav',9,6)],
  ['Date','Wu','Olive',1990,path.join(dir,'date.wav')], ['Elder','Vee','Pear',1980,wav('elder1.wav',8,7)], ['Elder','Vee','Pear',1980,wav('elder2.wav',9,8)]]
  .map(([title, artist, album, year, file], i) => ({ id:'t' + i, title, artist, album, year, file, duration:i === 4 ? 8 : 9, lyrics:null }));
fs.writeFileSync(path.join(dir, 'library.json'), JSON.stringify(songs));
async function open() {
  const port = 9300 + Math.floor(Math.random() * 500);
  const extra = [process.env.SONORA_APP, process.platform === 'linux' && '--no-sandbox'].filter(Boolean);
  child = spawn(exe, [...extra, `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`], { stdio:'ignore' });
  for (let i = 0; i < 60 && !browser; i++) { await wait(1000); browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => null); }
  if (!browser) throw new Error('could not connect to the app');
  let page;
  for (let i = 0; i < 30 && !page; i++) { page = browser.contexts()[0]?.pages()[0]; if (!page) await wait(500); }
  page.setDefaultTimeout(15000);
  // Safety: stop before clicking anything if this is not the temporary library.
  const seen = await page.evaluate(() => window.sonora.list().then(t => t.map(x => x.id).join()));
  if (seen !== songs.map(s => s.id).join()) throw new Error('app did not use the temporary profile; nothing was changed');
  return page;
}
async function close(page) {
  const gone = new Promise(r => child.exitCode === null ? child.once('exit', () => r(true)) : r(true));
  await page.evaluate(() => window.close()).catch(() => {});
  check('app closes cleanly', await Promise.race([gone, wait(15000).then(() => false)]));
  await browser.close().catch(() => {}); browser = null;
}
(async () => {
  log(`SONORA feature check (${label}), ${os.type()} ${os.release()}, ${new Date().toISOString()}`);
  let w = await open();
  const titles = () => w.locator('button.song').evaluateAll(list => list.map(b => b.firstChild.textContent).join());
  const is = async (name, expected) => { await wait(400); const got = await titles(); check(name, got === expected, `got ${got}`); };
  const info = await w.evaluate(() => window.sonora.getInfo());
  check(`version is ${version}`, info.version === version, info.version);
  check('window title is SONORA', await w.title() === 'SONORA');
  await w.getByRole('button', { name:'Open library' }).click();
  for (const [by, expected] of [['added','Cherry,Apple,Banana,Date,Elder,Elder'], ['recent','Elder,Elder,Date,Banana,Apple,Cherry'], ['title','Apple,Banana,Cherry,Date,Elder,Elder'],
    ['artist','Elder,Elder,Date,Banana,Apple,Cherry'], ['album','Banana,Cherry,Apple,Date,Elder,Elder'], ['year','Apple,Banana,Cherry,Date,Elder,Elder']]) {
    await w.getByLabel('Sort by').selectOption(by); await is(`sort by ${by}`, expected);
  }
  await w.getByLabel('Sort by').selectOption('added');
  await w.getByRole('button', { name:'Favorite Banana' }).click();
  await w.getByLabel('Favorites only').check(); await is('favorites filter', 'Banana');
  await w.getByRole('button', { name:'Find duplicates' }).click();
  await w.getByRole('heading', { name:'Identical files' }).waitFor();
  const groups = await w.locator('h2').allInnerTexts();
  check('finds one identical and one possible group', [...groups].sort().join() === 'Identical files,Possible duplicates', groups.join());
  await is('duplicate groups list the right songs', 'Apple,Date,Elder,Elder');
  check('duplicate check deletes nothing', songs.every(s => fs.existsSync(s.file)));
  await w.getByRole('button', { name:'Back to library' }).click();
  await w.getByLabel('Favorites only').uncheck();
  await w.locator('button.song', { hasText:'Cherry' }).click(); await wait(2500);
  check('playback starts', await w.getByRole('button', { name:'Pause', exact:true }).isVisible());
  check('playback advances', Number(await w.getByLabel('Seek').inputValue()) > 0.5);
  await close(w);
  w = await open();
  await w.getByRole('button', { name:'Open library' }).click();
  await w.getByLabel('Favorites only').check(); await is('favorite kept after restart', 'Banana');
  await w.getByRole('button', { name:'About', exact:true }).click();
  await w.getByText(`Version ${version}`).waitFor(); check('About shows the version', true);
  await close(w);
})().catch(e => check('script completed', false, e.message.split('\n')[0])).finally(() => {
  if (child && child.exitCode === null) { try { process.platform === 'win32' ? execSync(`taskkill /T /F /PID ${child.pid}`, { stdio:'ignore' }) : child.kill('SIGKILL'); } catch {} }
  log(`${failed} failure(s)`);
  fs.writeFileSync(`verify-features-${label}.txt`, report.join('\n'));
  process.exit(failed ? 1 : 0);
});
