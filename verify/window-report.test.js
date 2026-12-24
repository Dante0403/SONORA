const test = require('node:test'), assert = require('node:assert');
const { explain } = require('./window-report');
const event = '2026-12-23T10:00:10.000Z minimize';
const row = (seconds, idle, program) => `2026-12-23T10:00:${seconds}0000Z\t${idle}\t${program}`;

test('tells input apart from a program minimizing the window', () => {
  assert.match(explain(event, [row('09.900', 100, 'SONORA'), row('10.200', 400, 'explorer')].join('\r\n'))[0], /input 200 ms before/);
  const quiet = explain(event, [row('09.900', 60000, 'SONORA'), row('10.200', 60300, 'other')].join('\n'));
  assert.match(quiet[0], /no keyboard or mouse input/);
  assert.match(quiet[1], /SONORA -> other/);
  assert.match(explain(event, '')[0], /cause unknown/);
});
