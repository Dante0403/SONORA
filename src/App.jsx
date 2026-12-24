import { useEffect, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { House, Download, Search, Library, Disc3, MicVocal, Sparkles, ListMusic, Settings, Info, Play, SkipBack, SkipForward, Shuffle, Repeat, Repeat1, Pause } from 'lucide-react';
import Art from './Art.jsx';
import logo from './assets/logo.png';
import { artistKey } from './library.mjs';
import { screens } from './screens.jsx';
import { usePlayer, clock } from './player.js';
const nav = [['home','Home',House],['search','Search',Search],['library','Library',Library],['playing','Now playing',Disc3],['lyrics','Lyrics',MicVocal],['visualizer','Visualizer',Sparkles],['playlists','Playlists',ListMusic],['imports','Imports',Download],['settings','Settings',Settings],['about','About',Info]];
export default function App() {
  const [stack,setStack] = useState([{ screen:'welcome' }]);
  const { screen, arg } = stack[stack.length - 1];
  const go = (screen,arg) => setStack(v => { const top = v[v.length - 1]; return top.screen === screen && top.arg === arg ? v : [...v.slice(-30), { screen, arg }]; });
  const back = () => setStack(v => v.length > 1 ? v.slice(0,-1) : v);
  const [query,setQuery] = useState('');
  useEffect(() => {
    const key = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); go('search'); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const p = usePlayer();
  const [prefs,setPrefs] = useState(() => { const d = { mode:'constellation', level:1, size:24 }; try { return { ...d, ...JSON.parse(localStorage.getItem('prefs')) }; } catch { return d; } });
  useEffect(() => { if (screen !== 'welcome' && nav.some(n => n[0] === screen)) pref.set({ last:screen }); }, [screen]);
  useEffect(() => { if (prefs.restore && screens[prefs.last]) go(prefs.last); }, []);
  const pref = { ...prefs, set:x => setPrefs(v => { const n = { ...v, ...x }; localStorage.setItem('prefs', JSON.stringify(n)); return n; }) };
  const Screen = screens[screen];
  const bare = screen === 'welcome';
  return <MotionConfig reducedMotion="user"><div className={bare ? 'app bare' : 'app'}
    onDragOver={e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
    onDrop={e => { if (!e.dataTransfer.files.length) return; e.preventDefault(); go('library'); p.drop(e.dataTransfer.files); }}>
    {!bare && <nav aria-label="Main"><strong className="brand"><img src={logo} alt="" width="32" height="32"/><span>SONORA</span></strong>{nav.map(([id,label,Icon]) =>
      <button key={id} title={label} aria-label={label} aria-current={screen===id?'page':undefined} onClick={()=>go(id)}><Icon size={19}/><span>{label}</span></button>)}</nav>}
    <AnimatePresence mode="wait"><motion.main key={screen + (arg || '')} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} exit={{opacity:0}} transition={{duration:.2}}>
      <Screen go={go} back={back} arg={arg} query={query} setQuery={setQuery} p={p} pref={pref}/></motion.main></AnimatePresence>
    {p.toast && <div className="toast" role="alert">{p.toast.text}<button aria-label="Dismiss message" onClick={p.dismiss}>✕</button></div>}
    {!bare && <footer><div className="playing"><Art id={p.id}/><div className="now" role="status">{p.error || (p.track ? p.track.title : 'No track loaded')}<small>{p.track && <button className="link" onClick={()=>go('artist', artistKey(p.track))}>{p.track.artist}</button>}</small></div></div>
      <div className="transport"><div>{[[Shuffle,'Shuffle',p.toggleShuffle,p.shuffle],[SkipBack,'Previous',()=>p.step(-1)],[p.playing?Pause:Play,p.playing?'Pause':'Play',p.toggle],[SkipForward,'Next',()=>p.step(1)],[p.repeat==='one'?Repeat1:Repeat,`Repeat: ${p.repeat}`,p.cycleRepeat,p.repeat!=='off']].map(([I,l,f,on],k) =>
        <button key={k} disabled={!p.tracks.length} aria-label={l} title={l} aria-pressed={on} onClick={f}><I size={18}/></button>)}</div>
        <div>{clock(p.time)}<input type="range" aria-label="Seek" min="0" max={p.duration||1} step="0.1" value={p.time} disabled={!p.track} onChange={e=>p.seek(+e.target.value)}/>{clock(p.duration)}</div></div>
      <input type="range" aria-label="Volume" min="0" max="1" step="0.01" value={p.volume} onChange={e=>p.setVolume(+e.target.value)}/></footer>}
  </div></MotionConfig>;
}
