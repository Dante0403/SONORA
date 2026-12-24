import { useEffect, useRef, useState } from 'react';
export function usePlayer() {
  const audio = useRef();
  audio.current ||= Object.assign(new Audio(), { crossOrigin:'anonymous' });
  const graph = useRef();
  const listen = () => { if (!graph.current) { const ctx = new AudioContext(), node = ctx.createAnalyser(); node.fftSize = 2048; ctx.createMediaElementSource(audio.current).connect(node); node.connect(ctx.destination); graph.current = { ctx, node }; } graph.current.ctx.resume(); };
  const [tracks,setTracks] = useState([]);
  const [id,setId] = useState(null);
  const [s,set] = useState(() => { let kept = {}; try { kept = JSON.parse(localStorage.getItem('player')) || {}; } catch {} return { playing:false, time:0, duration:0, volume:.8, shuffle:false, repeat:'off', error:'', ...kept }; });
  const [queue,setQueue] = useState(null);
  const [saved,setSaved] = useState({ playlists:[], recent:[] });
  const store = x => { setSaved(v => ({ ...v, ...x })); window.sonora.setData(x); };
  useEffect(() => { localStorage.setItem('player', JSON.stringify({ volume:s.volume, shuffle:s.shuffle, repeat:s.repeat })); }, [s.volume, s.shuffle, s.repeat]);
  useEffect(() => { window.sonora.getData().then(setSaved); }, []);
  const patch = p => set(v => ({ ...v, ...p }));
  const [importing,setImporting] = useState(false), [notice,setNotice] = useState('');
  const busy = useRef(false);
  // Every outcome is shown, so Import can never fail silently.
  const importWith = async (call, waiting) => {
    if (busy.current) return;
    busy.current = true; setImporting(true); setNotice(waiting);
    try {
      const r = await call();
      setTracks(r.tracks);
      if (r.blocked) setNotice(r.blocked);
      else if (r.canceled) setNotice('Import cancelled.');
      else setNotice([r.cancelled && 'Import cancelled; files already read were kept.', `Imported ${r.added} ${r.added === 1 ? 'song' : 'songs'}.`, r.skipped && `${r.skipped} already in your library.`, r.failed.length && `Could not import: ${r.failed.map(f => `${f.name} (${f.reason})`).join(', ')}.`].filter(Boolean).join(' '));
    } catch (e) { setNotice(`Import failed: ${e.message}`); }
    finally { busy.current = false; setImporting(false); }
  };
  const add = () => importWith(() => window.sonora.add(), 'Choose your music in the file window…');
  const addFolder = () => importWith(() => window.sonora.addFolder(), 'Choose a folder. Large folders can take a while…');
  const drop = files => importWith(() => window.sonora.drop(files), 'Importing dropped items…');
  const retry = () => importWith(() => window.sonora.retryImports(), 'Retrying unfinished files…');
  const [storage,setStorage] = useState({ messages:[] }), [toast,setToast] = useState(null);
  useEffect(() => {
    window.sonora.storageStatus().then(x => { setStorage(x); if (x.messages.length) setToast({ text:x.messages.join(' '), sticky:true }); });
    return window.sonora.onNotice(setToast);
  }, []);
  useEffect(() => { if (!toast || toast.sticky) return; const timer = setTimeout(() => setToast(null), 4000); return () => clearTimeout(timer); }, [toast]);
  // After a restore or reset, show what is now on disk.
  const recover = async action => {
    const r = await action(); if (!r) return;
    if (r.tracks) {
      if (!r.tracks.some(t => t.id === id)) { audio.current.pause(); audio.current.removeAttribute('src'); setId(null); patch({ time:0, duration:0 }); }
      setTracks(r.tracks); setSaved(r.data); setQueue(null); setStorage(await window.sonora.storageStatus());
    }
    setToast({ text:r.message, sticky:true });
  };
  const track = tracks.find(t => t.id === id);
  const [refresh,setRefresh] = useState({ running:false });
  useEffect(() => window.sonora.onProgress(report => setRefresh(v => v.running ? { ...v, report } : v)), []);
  const startRefresh = async () => {
    setRefresh({ running:true, message:'Scanning your library…' });
    try {
      const r = await window.sonora.refreshLibrary();
      if (!r) return;
      setTracks(r.tracks); setRefresh({ running:false, report:r.report, message:r.message });
    } catch (e) { setRefresh({ running:false, message:`Refresh failed: ${e.message}` }); }
  };
  const play = (next, ids) => { if (ids !== undefined) setQueue(ids); if (next !== id) store({ recent:[next, ...saved.recent.filter(x => x !== next)].slice(0,20) }); const a = audio.current; if (next !== id) { a.src = `track://${next}/audio`; setId(next); } patch({ error:'' }); listen(); a.play().catch(() => patch({ error:'This file could not be played. Was it moved or deleted?' })); };
  const toggle = () => { const a = audio.current; if (!track) return tracks[0] && play(tracks[0].id); a.paused ? play(id) : a.pause(); };
  const step = (dir, ended) => {
    const inQueue = queue?.map(q => tracks.find(t => t.id === q)).filter(Boolean);
    const list = inQueue?.some(t => t.id === id) ? inQueue : tracks;
    if (!list.length) return;
    const i = list.findIndex(t => t.id === id);
    let n = i + dir;
    if (s.shuffle && list.length > 1) n = (i + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
    else if (ended && s.repeat === 'off' && n >= list.length) return;
    play(list[(n + list.length) % list.length].id);
  };
  const ended = useRef();
  ended.current = () => { if (s.repeat === 'one') { audio.current.currentTime = 0; play(id); } else step(1, true); };
  useEffect(() => {
    const a = audio.current;
    const on = { play:() => patch({ playing:true }), pause:() => patch({ playing:false }), timeupdate:() => patch({ time:a.currentTime }),
      durationchange:() => patch({ duration:a.duration || 0 }), ended:() => ended.current(), error:() => patch({ playing:false, error:'This file could not be played. It may be damaged, moved or unsupported.' }) };
    Object.entries(on).forEach(([e,f]) => a.addEventListener(e,f));
    window.sonora?.list().then(setTracks);
    return () => { Object.entries(on).forEach(([e,f]) => a.removeEventListener(e,f)); a.pause(); };
  }, []);
  useEffect(() => { audio.current.volume = s.volume; }, [s.volume]);
  return { ...s, saved, store, now:() => audio.current.currentTime, spectrum:d => graph.current ? graph.current.node.getByteFrequencyData(d) : d.fill(0), tracks, track, id, play, toggle, step,
    refresh, startRefresh, add, addFolder, drop, retry, importing, notice, storage, toast, dismiss:() => setToast(null),
    restore:name => recover(() => window.sonora.restore(name)), reset:name => recover(() => window.sonora.reset(name)),
    remove: async x => { if (x === id) { audio.current.pause(); audio.current.removeAttribute('src'); setId(null); patch({ time:0, duration:0 }); } setTracks(await window.sonora.remove(x)); },
    seek: t => { audio.current.currentTime = t; },
    setVolume: volume => patch({ volume }),
    toggleShuffle: () => set(v => ({ ...v, shuffle:!v.shuffle })),
    cycleRepeat: () => set(v => ({ ...v, repeat:{ off:'all', all:'one', one:'off' }[v.repeat] })) };
}
export const clock = t => `${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`;
