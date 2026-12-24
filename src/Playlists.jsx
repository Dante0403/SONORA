import { useState } from 'react';
import Art from './Art.jsx';
export default function Playlists({ p }) {
  const [open,setOpen] = useState(null), [name,setName] = useState(''), [sure,setSure] = useState(false);
  const { playlists, recent } = p.saved;
  const list = playlists.find(l => l.id === open);
  const songs = ids => ids.map(id => p.tracks.find(t => t.id === id)).filter(Boolean);
  const change = x => p.store({ playlists:playlists.map(l => l.id === open ? { ...l, ...x } : l) });
  const row = (t, ids, extra) => <div className="row" key={t.id}><Art id={t.id}/><button className={t.id===p.id?'song on-air':'song'} onClick={() => p.play(t.id, ids)}>{t.title}<small>{t.artist}</small></button>{extra}</div>;
  const create = () => { const n = name.trim(); if (!n) return; const id = crypto.randomUUID(); p.store({ playlists:[...playlists, { id, name:n, ids:[] }] }); setName(''); setOpen(id); };
  if (list) {
    const ids = songs(list.ids).map(t => t.id), rest = p.tracks.filter(t => !list.ids.includes(t.id));
    return <section className="list"><div className="tools"><button onClick={() => { setOpen(null); setSure(false); }}>Back</button>
      <button disabled={!ids.length} onClick={() => p.play(ids[0], ids)}>Play all</button>
      <button onClick={() => { if (!sure) return setSure(true); p.store({ playlists:playlists.filter(l => l.id !== open) }); setOpen(null); setSure(false); }}>{sure ? 'Click again to delete' : 'Delete playlist'}</button></div>
      <input aria-label="Playlist name" value={list.name} onChange={e => change({ name:e.target.value })}/>
      {songs(list.ids).map(t => row(t, ids, <button aria-label={`Remove ${t.title} from playlist`} onClick={() => change({ ids:list.ids.filter(i => i !== t.id) })}>✕</button>))}
      {rest.length > 0 && <h2>Add songs</h2>}
      {rest.map(t => <div className="row" key={t.id}><span>{t.title}<small>{t.artist}</small></span><button aria-label={`Add ${t.title}`} onClick={() => change({ ids:[...list.ids, t.id] })}>＋</button></div>)}
    </section>;
  }
  const played = songs(recent);
  return <section className="list"><h1>Playlists</h1>
    <input aria-label="New playlist name" placeholder="New playlist name, then press Enter" value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && create()}/>
    {playlists.map(l => <button className="row song" key={l.id} onClick={() => setOpen(l.id)}>{l.name || 'Untitled'}<small>{songs(l.ids).length} songs</small></button>)}
    {played.length > 0 && <h2>Recently played</h2>}
    {played.map(t => row(t, null))}
  </section>;
}
