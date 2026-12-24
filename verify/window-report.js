// Explains a minimize or hide event using the samples written by watch-window.ps1.
function explain(event, samples) {
  const [time, name] = event.split(' '), at = Date.parse(time);
  const rows = samples.split(/\r?\n/).filter(Boolean).map(l => { const [t, idle, program] = l.split('\t'); return { at:Date.parse(t), idle:Number(idle), program }; });
  const near = rows.filter(r => r.at >= at - 1500 && r.at <= at + 1000);
  if (!near.length) return [`${name}: no samples near this event, cause unknown`];
  // Time of the last input as seen by each sample; only input up to the event counts.
  const inputs = near.map(r => r.at - r.idle).filter(t => t <= at + 100);
  const gap = inputs.length ? Math.max(0, at - Math.max(...inputs)) : Infinity;
  const programs = [...new Set(near.map(r => r.program || 'unknown'))].join(' -> ');
  return [`${name}: ${gap <= 1500 ? `keyboard or mouse input ${gap} ms before (a person, remote control or input tool)` : 'no keyboard or mouse input just before (points to a program or Windows itself)'}`,
    `${name}: foreground program around it: ${programs}`];
}
module.exports = { explain };
