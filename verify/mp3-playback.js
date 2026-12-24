// Real MP3 (VBR, embedded cover) through electron/media.js and Web Audio in Chromium.
// This is not Electron: it does not exercise protocol.handle. Usage: node verify/mp3-playback.js
const path = require('path');
const { chromium } = require('playwright');
const { audio } = require('../electron/media');
const file = path.join(__dirname, 'fixtures', 'tone30.mp3');
(async () => {
  const browser = await chromium.launch({ args:['--autoplay-policy=no-user-gesture-required'] });
  let failed = 0;
  const check = (name, ok, info) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${JSON.stringify(info)}`); };
  try {
    const page = await browser.newPage();
    await page.route('http://sonora.test/**', async route => {
      if (!route.request().url().endsWith('/audio')) return route.fulfill({ contentType:'text/html', body:'<title>t</title>' });
      const r = await audio(file, route.request().headers().range);
      await route.fulfill({ status:r.status, headers:Object.fromEntries(r.headers), body:Buffer.from(await r.arrayBuffer()) });
    });
    await page.goto('http://sonora.test/');
    await page.evaluate(() => { window.a = new Audio('/audio'); const c = new AudioContext(), n = c.createAnalyser(); c.createMediaElementSource(a).connect(n); n.connect(c.destination); window.n = n; return a.play(); });
    const state = () => page.evaluate(() => { const d = new Uint8Array(n.frequencyBinCount); n.getByteFrequencyData(d); return { t:+a.currentTime.toFixed(1), duration:+a.duration.toFixed(1), paused:a.paused, ended:a.ended, signal:Math.max(...d), error:a.error?.code || 0 }; });
    await page.waitForTimeout(15000);
    let s = await state(); check('still playing at 15 s', s.t > 13 && !s.paused && !s.error && s.signal > 0, s);
    await page.evaluate(() => { a.currentTime = 24; }); await page.waitForTimeout(1500);
    s = await state(); check('seek to 24 s', s.t > 24 && s.t < 28, s);
    await page.waitForTimeout(7000);
    s = await state(); check('reaches the natural end', s.ended && s.t > 29, s);
  } finally { await browser.close(); }
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
