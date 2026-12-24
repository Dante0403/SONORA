// Checks backup recovery in the INSTALLED app with a temporary profile. Usage: node verify/storage-check.js <exe>
const fs = require('fs'), os = require('os'), path = require('path');
const { _electron } = require('playwright-core');
const exe = process.argv[2];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-storage-'));
const file = path.join(dir, 'library.json'), backup = path.join(dir, 'backups', 'library.000001.json');
const good = JSON.stringify([{ id:'a', file:'missing.mp3', title:'Recovered song', artist:'Test', album:'', duration:1 }]);
let failed = 0;
const check = (name, ok) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); };
async function open(test) {
  const app = await _electron.launch({ executablePath:exe, args:[`--user-data-dir=${dir}`] });
  try { const w = await app.firstWindow(); await w.getByRole('button', { name:'Open library' }).click(); await w.waitForTimeout(1500); await test(await w.locator('body').innerText()); }
  finally { await app.close(); }
}
(async () => {
  fs.mkdirSync(path.dirname(backup)); fs.writeFileSync(backup, good); fs.writeFileSync(file, 'broken');
  await open(text => {
    check('recovers the song from backup', text.includes('Recovered song') && fs.readFileSync(file, 'utf8') === good);
    check('shows a recovery message', text.includes('restored the backup'));
  });
  fs.rmSync(path.dirname(backup), { recursive:true }); fs.writeFileSync(file, 'broken');
  await open(text => {
    check('shows an error when recovery fails', text.includes('could not be loaded'));
    check('leaves the damaged file untouched', fs.readFileSync(file, 'utf8') === 'broken');
  });
})().catch(e => check(`script completed: ${e.message.split('\n')[0]}`, false))
  .finally(() => { console.log(failed ? 'STORAGE RESULT: FAILED' : 'STORAGE RESULT: passed'); process.exit(failed ? 1 : 0); });
