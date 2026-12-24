import { Fragment } from 'react';
import { Play } from 'lucide-react';
import Art from './Art.jsx';
import { clock } from './player.js';
import { albums, artists, search, artistKey } from './library.mjs';

const count = n => `${n} ${n === 1 ? 'song' : 'songs'}`;
const Songs = ({ p, go, list, numbered }) => list.map((t,i) => <Fragment key={t.id}>
  {numbered && list.some(x => x.disc > 1) && (t.disc || 1) !== (list[i-1] ? list[i-1].disc || 1 : 0) && <h3>Disc {t.disc || 1}</h3>}
  <div className="row">{numbered ? <span className="num">{t.track || '–'}</span> : <Art id={t.id}/>}
  <button className={t.id === p.id ? 'song on-air' : 'song'} aria-label={`Play ${t.title}`} onClick={() => p.play(t.id, list.map(x => x.id))}>{t.title}<small>{t.artist}</small></button>
  {!numbered && t.album && <button className="link" onClick={() => go('album', '#' + t.id)}>{t.album}</button>}
  <span className="time">{clock(t.duration)}</span></div></Fragment>);
const Shelf = ({ title, children }) => children.length ? <><h2>{title}</h2><div className="shelf">{children}</div></> : null;
const Tile = ({ id, name, note, round, onOpen, onPlay }) => <div className={round ? 'tile round' : 'tile'}>
  <button className="open" onClick={onOpen}><Art id={id}/><span>{name}</span><small>{note}</small></button>
  {onPlay && <button className="quick" aria-label={`Play ${name} now`} onClick={onPlay}><Play size={18}/></button>}</div>;
const songTile = (p, go, t, list) => <Tile key={t.id} id={t.id} name={t.title} note={t.artist} onOpen={() => go('artist', artistKey(t))} onPlay={() => p.play(t.id, list.map(x => x.id))}/>;
const albumTile = (go, a) => <Tile key={a.key} id={a.tracks[0].id} name={a.name} note={a.artist} onOpen={() => go('album', a.key)}/>;
const artistTile = (go, a) => <Tile key={a.key} round id={a.tracks[0].id} name={a.name} note={count(a.tracks.length)} onOpen={() => go('artist', a.key)}/>;

export function Home({ p, go }) {
  if (!p.tracks.length) return <section className="centre"><h1>Your music starts here</h1><p>Import songs to fill your home screen.</p><button className="cta" onClick={() => go('library')}>Open library</button></section>;
  const recent = p.saved.recent.map(id => p.tracks.find(t => t.id === id)).filter(Boolean).slice(0,8);
  const added = p.tracks.slice(-8).reverse();
  const hour = new Date().getHours(), current = p.track || recent[0];
  return <section className="discover"><h1>{hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}</h1>
    {current && <div className="resume"><Art id={current.id}/><div><small>{p.playing ? 'Now playing' : 'Jump back in'}</small><h2>{current.title}</h2><p>{current.artist}</p>
      <button className="cta" onClick={() => { if (!p.playing) p.id === current.id ? p.toggle() : p.play(current.id, null); go('playing'); }}>{p.playing ? 'Open now playing' : 'Resume listening'}</button></div></div>}
    <Shelf title="Recently played">{recent.map(t => songTile(p, go, t, recent))}</Shelf>
    <Shelf title="Recently added">{added.map(t => songTile(p, go, t, added))}</Shelf>
    <Shelf title="Albums">{albums(p.tracks).slice(0,12).map(a => albumTile(go, a))}</Shelf>
    <Shelf title="Artists">{artists(p.tracks).slice(0,12).map(a => artistTile(go, a))}</Shelf></section>;
}
export function Search({ p, go, query, setQuery }) {
  const r = search(p.tracks, query), none = query.trim() && !r.songs.length && !r.artists.length && !r.albums.length;
  return <section className="discover"><h1>Search</h1>
    <input type="search" autoFocus aria-label="Search songs, artists and albums" placeholder="Songs, artists or albums" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => e.key === 'Escape' && setQuery('')}/>
    {none && <p role="status">No matches for “{query.trim()}” in your library.</p>}
    <Shelf title="Artists">{r.artists.slice(0,12).map(a => artistTile(go, a))}</Shelf>
    <Shelf title="Albums">{r.albums.slice(0,12).map(a => albumTile(go, a))}</Shelf>
    {r.songs.length > 0 && <><h2>Songs</h2><Songs p={p} go={go} list={r.songs.slice(0,100)}/></>}
    {!query.trim() && <Shelf title="Browse artists">{artists(p.tracks).map(a => artistTile(go, a))}</Shelf>}</section>;
}
function Detail({ p, go, back, item, kind }) {
  if (!item) return <section className="centre"><h1>This {kind} is no longer in your library</h1><button className="cta" onClick={back}>Go back</button></section>;
  const album = kind === 'album', ids = item.tracks.map(t => t.id);
  const length = Math.round(item.tracks.reduce((n,t) => n + t.duration, 0) / 60);
  return <section className="discover"><Art id={ids[0]} className="backdrop"/>
    <button className="link" onClick={back}>Back</button>
    <header className={album ? 'masthead' : 'masthead round'}><Art id={ids[0]}/><div><h1>{item.name}</h1>
      {album && <button className="link" onClick={() => go('artist', artistKey(item.tracks[0]))}>{item.artist}</button>}
      <p>{count(ids.length)}, {length} min{album && item.tracks[0].year ? `, ${item.tracks[0].year}` : ''}</p>
      <button className="cta" onClick={() => p.play(ids[0], ids)}>{album ? 'Play album' : 'Play artist'}</button></div></header>
    {!album && <Shelf title="Albums">{albums(item.tracks).map(a => albumTile(go, a))}</Shelf>}
    <h2>{album ? 'Tracks' : 'Songs'}</h2><Songs p={p} go={go} list={item.tracks} numbered={album}/></section>;
}
export const Artist = props => <Detail {...props} kind="artist" item={artists(props.p.tracks).find(a => a.key === props.arg)}/>;
export const Album = props => <Detail {...props} kind="album" item={albums(props.p.tracks).find(a => a.key === props.arg || a.tracks.some(t => '#' + t.id === props.arg))}/>;
