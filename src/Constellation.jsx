import { motion } from 'framer-motion';
const SPOTS = [[16,52],[30,38],[44,58],[58,34],[72,54],[84,38],[24,70],[37,47],[52,73],[66,64],[81,70],[13,30],[47,24],[72,23]];
// Lines share one sky until it is full, then it clears, as in the reference reel.
export function skyFor(lines, active) {
  let sky = [], start = 0;
  for (let i = 0; i <= active; i++) {
    const words = lines[i].words.length ? lines[i].words.map(w => w.text) : lines[i].text.split(' ').filter(w => w !== '♪');
    if (sky.length + words.length > SPOTS.length) { sky = []; start = i; }
    sky.push(...words.map((text,word) => ({ text, line:i, word })));
  }
  return { start, stars:sky.slice(0, SPOTS.length) };
}
export default function Constellation({ lines, line, word }) {
  const { start, stars } = lines[line] ? skyFor(lines, line) : { start:-1, stars:[] }, timed = lines[line]?.words.length > 0;
  let shown = stars.filter(s => s.line < line || !timed || s.word <= word);
  // With no words to show (stopped, loading, intro, no lyrics) the bare stars stay up.
  if (!shown.length) shown = SPOTS.slice(0,7).map(() => ({ text:'', line:-2 }));
  return <div className="sky" key={start}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none">{shown.flatMap((s,i) => [i - 1, i % 4 === 3 ? i - 3 : -1].filter(j => j >= 0).map(j =>
      <motion.line key={`${i}-${j}`} vectorEffect="non-scaling-stroke" x1={SPOTS[j][0]} y1={SPOTS[j][1]}
        initial={{ x2:SPOTS[j][0], y2:SPOTS[j][1] }} animate={{ x2:SPOTS[i][0], y2:SPOTS[i][1] }} transition={{ duration:.45 }}/>))}</svg>
    {shown.map((s,i) => {
      const state = s.line !== line ? 'old' : !timed ? 'together' : s.word === word ? 'on' : 'old';
      return <span key={i} className={`word ${state}`} style={{ left:SPOTS[i][0]+'%', top:SPOTS[i][1]+'%' }}><i>✦</i><b>{s.text}</b></span>; })}
  </div>;
}
