import Playlists from './Playlists.jsx';
import Lyrics, { useLyrics, LyricView } from './Lyrics.jsx';
import Art from './Art.jsx';
import Visualizer from './Visualizer.jsx';
import { useEffect, useState } from 'react';
import { clock } from './player.js';
import Metadata from './Metadata.jsx';
import Imports from './Imports.jsx';
import LibraryList from './LibraryList.jsx';
import { Home, Search, Artist, Album } from './Discover.jsx';
import { artistKey } from './library.mjs';

const Empty = ({title,text,children}) => <section className="centre"><h1>{title}</h1><p>{text}</p>{children}</section>;
const Row = ({label,children,phase}) => <label className="row"><span>{label}<small>{phase}</small></span>{children}</label>;
const ImportMusic = ({p}) => <><button className="cta" disabled={p.importing} onClick={p.add}>{p.importing ? 'Importing…' : 'Import music'}</button><button className="cta" disabled={p.importing} onClick={p.addFolder}>Import folder</button>{p.notice && <p role="status">{p.notice}</p>}</>;
function About() {
  const [v,setV] = useState('');
  useEffect(() => { window.sonora?.getInfo().then(i => setV(i.version)); }, []);
  return <Empty title="SONORA" text="Your music. Your moment."><p>Developed by Rajat Bhandare</p><small>{v && `Version ${v}`}</small></Empty>;
}
function NowPlaying({p,pref,go}) {
  const l = useLyrics(p);
  if (!p.track) return <Empty title="Nothing playing" text="Pick a song in your library."><button className="cta" onClick={()=>go('library')}>Open library</button></Empty>;
  return <section className="nowplaying"><Art id={p.id} className="backdrop"/>
    <div className="hero" key={p.id}><Art id={p.id}/><h1>{p.track.title}</h1><button className="link" onClick={()=>go('artist', artistKey(p.track))}>{p.track.artist}</button>{p.track.album && <button className="link" onClick={()=>go('album', '#' + p.track.id)}>{p.track.album}</button>}
      <button className="cta" onClick={()=>go('visualizer')}>Open Constellation</button></div>
    <div className="lyricpane"><LyricView p={p} l={l} size={pref.size}/></div></section>;
}
export const screens = {
  welcome: ({go}) => <Empty title="SONORA" text="Your music. Your moment."><button className="cta" onClick={()=>go('library')}>Open library</button><small>Developed by Rajat Bhandare</small></Empty>,
  library: ({p}) => p.storage.library === 'failed' ? <Empty title="Your library could not be loaded" text={p.storage.messages.join(' ')}>
    <button className="cta" onClick={() => window.sonora.openDataFolder()}>Open data folder</button>
    <button className="cta" onClick={() => p.restore('library')}>Restore a backup</button>
    <button className="cta" onClick={() => p.reset('library')}>Start a new library</button></Empty>
    : p.tracks.length ? <section className="list"><h1>Library</h1><ImportMusic p={p}/>
    <LibraryList p={p}/></section>
    : <Empty title="Your library is empty" text="Add MP3, WAV, FLAC, M4A or OGG files from your computer."><ImportMusic p={p}/></Empty>,
  imports: Imports,
  home: Home,
  search: Search,
  artist: Artist,
  album: Album,
  playing: NowPlaying,
  lyrics: Lyrics,
  visualizer: Visualizer,
  playlists: Playlists,
  settings: ({p,pref}) => <section className="list"><h1>Settings</h1>
    <Row label="Visualizer"><select value={pref.mode} onChange={e => pref.set({ mode:e.target.value })}><option value="constellation">Constellation</option><option value="fluid">Fluid</option></select></Row>
    <Row label="Visualizer sensitivity"><input type="range" min="0.5" max="2" step="0.1" value={pref.level} onChange={e => pref.set({ level:+e.target.value })}/></Row>
    <Row label="Lyrics size"><input type="range" min="16" max="40" value={pref.size} onChange={e => pref.set({ size:+e.target.value })}/></Row>
    <Row label="Open last screen on startup"><input type="checkbox" checked={!!pref.restore} onChange={e => pref.set({ restore:e.target.checked })}/></Row>
    <Row label="Library backups"><button className="cta" onClick={() => p.restore('library')}>Restore library</button></Row>
    <Row label="Playlist backups"><button className="cta" onClick={() => p.restore('playlists')}>Restore playlists</button></Row>
    {p.storage.playlists === 'failed' && <Row label="Playlists could not be loaded"><button className="cta" onClick={() => p.reset('playlists')}>Start new playlists</button></Row>}
    <Metadata p={p}/></section>,
  about: About,
};
