import { useEffect, useRef, useState } from 'react';
import { parse, activeAt, stamp, tapWord } from './lrc.js';
export function useLyrics(p) {
  const [state,setState] = useState({}), [pos,setPos] = useState({ line:-1, word:-1 });
  const current = useRef(p.id); current.current = p.id;
  const take = id => r => { if (r && current.current === id) setState({ id, ...r }); };
  useEffect(() => { setState({}); if (p.id) window.sonora.lyrics(p.id).then(take(p.id)); }, [p.id]);
  const rec = state.id === p.id ? state : {};
  const source = rec.useManual && rec.manual ? { synced:rec.manual } : rec.auto;
  const lines = parse(source?.synced || '');
  const ref = useRef(); ref.current = { lines, offset:rec.offset || 0 };
  useEffect(() => { let frame; const tick = () => {
      const { lines, offset } = ref.current, t = p.now() + offset, line = activeAt(lines,t), word = activeAt(lines[line]?.words || [], t);
      const id = current.current;
      setPos(v => v.id === id && v.line === line && v.word === word ? v : { id, line, word });
      frame = requestAnimationFrame(tick); };
    tick(); return () => cancelAnimationFrame(frame); }, []);
  const id = p.id;
  // A position belongs to one song. Never apply it to another song's (or an empty) lyric list.
  const valid = pos.id === p.id && pos.line < lines.length;
  return { rec, lines, plain:source?.plain, line:valid ? pos.line : -1, word:valid ? pos.word : -1, loading:!!id && state.id !== id,
    retry:() => { setState({}); window.sonora.lyrics(id,true).then(take(id)); },
    load:() => window.sonora.importLrc(id).then(take(id)),
    save:text => window.sonora.saveLrc(id,text).then(take(id)),
    prefs:x => window.sonora.lyricPrefs(id,x).then(take(id)) };
}
export const Words = ({ line, word }) => line.words.length ? line.words.map((w,i) => <span key={i} className={i<=word?'sung':''}>{w.text} </span>) : line.text;
export function LyricView({ p, l, size }) {
  const on = useRef();
  useEffect(() => { on.current?.scrollIntoView({ block:'center', behavior:'smooth' }); }, [l.line]);
  if (!p.track) return <p>Pick a song in your library to see its lyrics.</p>;
  if (l.loading) return <p>Looking for lyrics…</p>;
  if (!l.lines.length) return <div><p role="status">{l.rec.error ? 'Couldn’t reach LRCLIB. Check your connection, then retry, or import an LRC file.' : l.plain ? 'Only untimed lyrics are available.' : 'No lyrics found for this song. You can import an LRC file.'}</p>{l.plain && <pre>{l.plain}</pre>}</div>;
  return <div className="lines" style={{ fontSize:size }}>{l.lines.map((x,i) =>
    <button key={i} ref={i===l.line?on:null} className={`line ${i===l.line?'on-line':i<l.line?'past':''}`} onClick={() => p.seek(Math.max(0, x.at - (l.rec.offset||0)))}>{i===l.line ? <Words line={x} word={l.word}/> : x.text}</button>)}</div>;
}
export default function Lyrics({ p, pref }) {
  const l = useLyrics(p), [draft,setDraft] = useState(null), box = useRef();
  useEffect(() => setDraft(null), [p.id]);
  const offset = l.rec.offset || 0;
  const mark = () => {
    const el = box.current, lines = draft.split('\n'), n = draft.slice(0, el.selectionStart).split('\n').length - 1;
    lines[n] = stamp(p.now()) + lines[n].replace(/^(\[\d+:[\d.]+\])+/,'');
    const next = lines.slice(0,n+1).join('\n').length + 1;
    setDraft(lines.join('\n')); requestAnimationFrame(() => { el.focus(); el.setSelectionRange(next,next); });
  };
  const tap = () => {
    const el = box.current, n = draft.slice(0, el.selectionStart).split('\n').length - 1, r = tapWord(draft, n, p.now());
    const pos = r.text.split('\n').slice(0,r.row).join('\n').length + (r.row ? 1 : 0);
    setDraft(r.text); requestAnimationFrame(() => el.setSelectionRange(pos,pos));
  };
  return <section className="lyrics"><p>{p.track?.title}</p>
    {p.track && <div className="tools">
      <button onClick={l.load}>Import LRC</button>
      <button onClick={() => setDraft(draft === null ? l.rec.manual || l.rec.auto?.synced || l.plain || '' : null)}>{draft === null ? 'Edit timing' : 'Close editor'}</button>
      <button onClick={l.retry}>Search again</button>
      {l.rec.manual && <button onClick={() => l.prefs({ useManual:!l.rec.useManual })}>{l.rec.useManual ? 'Use LRCLIB lyrics' : 'Use my lyrics'}</button>}
      <button onClick={() => l.prefs({ offset:offset - .25 })}>Later</button><span>{offset.toFixed(2)} s</span><button onClick={() => l.prefs({ offset:offset + .25 })}>Earlier</button>
      <label>Size <input type="range" min="16" max="40" value={pref.size} onChange={e => pref.set({ size:+e.target.value })}/></label></div>}
    {draft === null ? <LyricView p={p} l={l} size={pref.size}/> : <div className="editor">
      <p>Play the song. Put the cursor on a line and press Stamp line when it starts. For word animation, press Tap word as each word is sung.</p>
      <textarea ref={box} aria-label="LRC text" value={draft} onChange={e => setDraft(e.target.value)}/>
      <button className="cta" onClick={mark}>Stamp line</button><button className="cta" onClick={tap}>Tap word</button><button className="cta" disabled={!parse(draft).length} onClick={() => { l.save(draft); setDraft(null); }}>Save my lyrics</button></div>}
  </section>;
}
