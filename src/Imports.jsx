import { useEffect, useState } from 'react';
const label = { waiting:'Waiting', importing:'Importing', imported:'Imported', skipped:'Skipped', failed:'Failed' };
export default function Imports({p}) {
  const [view,setView] = useState({ total:0, done:0, items:[], history:[], counts:{} });
  const [offset,setOffset] = useState(0);
  useEffect(() => {
    let live = true, timer;
    // Polls one page at a time, so very large imports stay responsive.
    const poll = async () => { const v = await window.sonora.queue(offset); if (live) { setView(v); timer = setTimeout(poll, v.running ? 400 : 1500); } };
    poll();
    return () => { live = false; clearTimeout(timer); };
  }, [offset]);
  const c = view.counts, unfinished = (c.failed || 0) + (c.waiting || 0);
  return <section className="list"><h1>Imports</h1>
    {view.total ? <><progress aria-label="Import progress" max={view.total} value={view.done} style={{ width:'100%' }}/>
      <p role="status">{view.done} of {view.total} files checked. {c.imported} imported, {c.skipped} skipped, {c.failed} failed.</p></>
      : <p>{view.running ? 'Scanning folders…' : 'No import has run since SONORA started.'}</p>}
    {view.running ? <button className="cta" onClick={() => window.sonora.cancelImport()}>Cancel import</button>
      : unfinished > 0 && <button className="cta" disabled={p.importing} onClick={p.retry}>Retry unfinished ({unfinished})</button>}
    {view.items.map((i,n) => <div className="row" key={offset+n}><span>{i.name}<small>{i.error}</small></span><span>{label[i.status]}{i.status === 'importing' && <> <progress aria-label={`Progress of ${i.name}`} style={{ width:60 }}/></>}</span></div>)}
    {view.total > 100 && <p><button className="cta" disabled={!offset} onClick={() => setOffset(offset - 100)}>Previous files</button>
      <button className="cta" disabled={offset + 100 >= view.total} onClick={() => setOffset(offset + 100)}>Next files</button></p>}
    <h2>Import history</h2>
    {!view.history.length && <p>Finished imports appear here.</p>}
    {view.history.map(h => <details key={h.at}><summary className="row">{new Date(h.at).toLocaleString()}: {h.scanned} scanned, {h.imported} imported, {h.skipped} skipped, {h.failed} failed{h.cancelled ? ' (cancelled)' : ''}</summary>
      {h.problems.length ? h.problems.map((x,n) => <p key={n}>{x.name}: {x.reason}</p>) : <p>No failed files.</p>}</details>)}
  </section>;
}
