import { useMemo, useState } from 'react';
import Art from './Art.jsx';
import { clock } from './player.js';
import { SORTS, sortTracks } from './library.mjs';

export default function LibraryList({p}) {
  const [sort,setSort] = useState(() => localStorage.getItem('sort') || 'added');
  const [query,setQuery] = useState(''), [only,setOnly] = useState(false), [limit,setLimit] = useState(300);
  const [dupes,setDupes] = useState(null), [busy,setBusy] = useState(false), [error,setError] = useState('');
  const favorites = useMemo(() => new Set(p.saved.favorites), [p.saved.favorites]);
  const list = useMemo(() => sortTracks(p.tracks, sort, query).filter(t => !only || favorites.has(t.id)), [p.tracks, sort, query, only, favorites]);
  const plain = sort === 'added' && !query && !only;
  const favorite = id => p.store({ favorites:favorites.has(id) ? [...favorites].filter(x => x !== id) : [...favorites, id] });
  const scan = async () => {
    setBusy(true); setError('');
    try { setDupes(await window.sonora.duplicates()); } catch { setError('The duplicate check could not finish. Try again.'); }
    setBusy(false);
  };
  const row = (t, showFile) => <div className="row" key={t.id}><Art id={t.id}/>
    <button className={t.id===p.id?'song on-air':'song'} onClick={()=>p.play(t.id, showFile || plain ? null : list.map(x => x.id))}>{t.title}<small>{showFile ? t.file : t.artist}</small></button>
    <span>{clock(t.duration)} <button aria-label={`Favorite ${t.title}`} aria-pressed={favorites.has(t.id)} onClick={()=>favorite(t.id)}>{favorites.has(t.id) ? '♥' : '♡'}</button>
      <button aria-label={`Remove ${t.title} from library`} title="Remove from library (the file stays on disk)" onClick={()=>p.remove(t.id)}>✕</button></span></div>;
  const groups = (title, sets) => sets.map(ids => ids.map(id => p.tracks.find(t => t.id === id)).filter(Boolean)).filter(g => g.length > 1)
    .map(g => <div key={title + g[0].id}><h2>{title}</h2>{g.map(t => row(t, true))}</div>);

  if (dupes) {
    const shown = [...groups('Identical files', dupes.exact), ...groups('Possible duplicates', dupes.possible)];
    return <><button className="cta" onClick={()=>setDupes(null)}>Back to library</button>
      <p>Removing a song takes it out of the library only. The file stays on your disk.</p>
      {shown.length ? shown : <p>No duplicates to review.</p>}
      {dupes.unreadable > 0 && <p>{dupes.unreadable} files could not be read and were not checked.</p>}</>;
  }
  return <>
    <p><input type="search" aria-label="Filter library" placeholder="Filter by title, artist, album, genre or year" value={query} onChange={e=>setQuery(e.target.value)}/>{' '}
      <select aria-label="Sort by" value={sort} onChange={e=>{ setSort(e.target.value); localStorage.setItem('sort', e.target.value); }}>{Object.entries(SORTS).map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select>{' '}
      <label><input type="checkbox" checked={only} onChange={e=>setOnly(e.target.checked)}/> Favorites only</label>
      <button className="cta" disabled={busy} onClick={scan}>{busy ? 'Checking files…' : 'Find duplicates'}</button></p>
    {error && <p role="alert">{error}</p>}
    {list.slice(0,limit).map(t => row(t))}
    {!list.length && <p>{only ? 'No favorites match. Use the heart beside a song.' : 'No songs match your filter.'}</p>}
    {list.length > limit && <button className="cta" onClick={()=>setLimit(limit + 300)}>Show more</button>}
  </>;
}
