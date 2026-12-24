import { useEffect, useRef, useState } from 'react';
import { useLyrics, Words } from './Lyrics.jsx';
import Constellation from './Constellation.jsx';
import Art from './Art.jsx';
function draw(c, mode, data, level, t) {
  const g = c.getContext('2d'), w = c.width = c.clientWidth, h = c.height = c.clientHeight;
  const band = (a,b) => data.slice(a,b).reduce((s,v) => s+v, 0) / (b-a) / 255 * level;
  const bass = band(1,12), mid = band(12,90), high = band(90,300);
  g.globalCompositeOperation = 'lighter';
  if (mode === 'fluid') {
    [[bass,350],[mid,265],[high,200]].forEach(([v,hue],k) => {
      const x = w/2 + Math.sin(t*.3+k*2)*w*.25, y = h/2 + Math.cos(t*.4+k)*h*.2, r = Math.min(w,h)*(.2+v*.5), f = g.createRadialGradient(x,y,0,x,y,r);
      f.addColorStop(0,`hsla(${hue+v*40},90%,60%,${.1+v*.4})`); f.addColorStop(1,'transparent'); g.fillStyle = f; g.fillRect(0,0,w,h);
      g.beginPath(); for (let px = 0; px <= w; px += 8) g.lineTo(px, h*(.65+k*.08) + Math.sin(px*.008*(k+1)+t*(1+k))*(8+v*90));
      g.strokeStyle = `hsla(${hue},90%,70%,.5)`; g.stroke(); });
  }
  for (let i = 0; i < (mode === 'fluid' ? 90 : 35); i++) {
    const v = data[2+i*3]/255*level, x = ((i*137.5 + t*(mode==='fluid'?12:2)) % 1000)/1000*w, y = (i*61.8 % 100)/100*h;
    g.fillStyle = `rgba(255,179,193,${.12+v*.7})`; g.beginPath(); g.arc(x,y,1+v*3+high*2,0,7); g.fill();
  }
  c.parentElement.style.setProperty('--bass', bass.toFixed(3));
  c.parentElement.style.boxShadow = `inset 0 0 ${16+bass*70}px rgba(255,111,97,${.25+bass*.5})`;
}
export default function Visualizer({ p, pref }) {
  const canvas = useRef(), stage = useRef(), [show,setShow] = useState(true), l = useLyrics(p);
  useEffect(() => { let frame; const data = new Uint8Array(1024);
    const tick = ms => { p.spectrum(data); if (canvas.current) draw(canvas.current, pref.mode, data, pref.level, ms/1000); frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick); return () => cancelAnimationFrame(frame); }, [pref.mode, pref.level]);
  const line = l.lines[l.line];
  return <section className="stage" ref={stage}><Art id={p.id} className="backdrop" key={p.id}/><canvas ref={canvas}/>
    {pref.mode === 'constellation' && <Constellation lines={show ? l.lines : []} line={show ? l.line : -1} word={l.word}/>}
    {pref.mode === 'fluid' && show && line && <div className="caption" key={l.line}><Words line={line} word={l.word}/></div>}
    <div className="tools">{!p.track && <span>Play a song to drive the visuals.</span>}{p.track && !l.lines.length && <span>{l.loading ? 'Looking for lyrics…' : 'No synced lyrics. Import an LRC file on the Lyrics screen.'}</span>}
      <button onClick={() => pref.set({ mode:pref.mode === 'fluid' ? 'constellation' : 'fluid' })}>{pref.mode === 'fluid' ? 'Show constellation' : 'Show fluid'}</button>
      <button onClick={() => setShow(!show)}>{show ? 'Hide lyrics' : 'Show lyrics'}</button>
      <button onClick={() => document.fullscreenElement ? document.exitFullscreen() : stage.current.requestFullscreen()}>Full screen</button></div>
  </section>;
}
