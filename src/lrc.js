const TIME = /(\d+):(\d+(?:\.\d+)?)/;
const sec = m => m[1]*60 + +m[2];
// Word timing exists only if the file has <mm:ss.xx> tags; it is never estimated.
export function parse(text = '') {
  const shift = -(+(/\[offset:\s*([+-]?\d+)\]/i.exec(text)?.[1] || 0)) / 1000;
  return text.split('\n').flatMap(raw => {
    let rest = raw.trim(); const at = []; let m;
    while ((m = /^\[(\d+):(\d+(?:\.\d+)?)\]/.exec(rest))) { at.push(sec(m) + shift); rest = rest.slice(m[0].length); }
    const words = [...rest.matchAll(/<(\d+:\d+(?:\.\d+)?)>([^<]*)/g)].map(w => ({ at:sec(TIME.exec(w[1])) + shift, text:w[2].trim() })).filter(w => w.text);
    const clean = rest.replace(/<[\d:.]+>/g,'').replace(/\s+/g,' ').trim() || '♪';
    return at.map(a => ({ at:a, text:clean, words:at.length === 1 && words.map(w => w.text).join(' ').replace(/\s+/g,' ') === clean ? words : [] }));
  }).sort((a,b) => a.at - b.at);
}
export const activeAt = (list, t) => list.findLastIndex(x => x.at <= t);
export const stamp = t => `[${String(Math.floor(t/60)).padStart(2,'0')}:${(t%60).toFixed(2).padStart(5,'0')}]`;
// Each tap stamps the next untagged word, from the cursor's line downward, with the real playback time.
export function tapWord(draft, from, time) {
  const rows = draft.split('\n'), tag = stamp(time).slice(1,-1);
  for (let i = from; i < rows.length; i++) {
    const [, head, body] = /^((?:\[\d+:[\d.]+\])*)(.*)$/.exec(rows[i].trim());
    if (/^\[[a-z]+:/i.test(body)) continue;
    const parts = body.match(/(<[\d:.]+>)?[^\s<]+/g) || [], n = parts.findIndex(w => w[0] !== '<');
    if (n < 0) continue;
    parts[n] = `<${tag}>${parts[n]}`;
    rows[i] = (head || `[${tag}]`) + parts.join(' ');
    return { text:rows.join('\n'), row:i };
  }
  return { text:draft, row:from };
}
