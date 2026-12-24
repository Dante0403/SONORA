export default function Metadata({ p }) {
  const { running, report, message } = p.refresh;
  return <><h2>Metadata</h2>
    <p>Re-reads tags from your audio files. Your library is backed up first, and your audio files are never changed.</p>
    <button className="cta" disabled={running || !p.tracks.length} onClick={p.startRefresh}>Refresh all metadata</button>
    {running && <button className="cta" onClick={() => window.sonora.cancelRefresh()}>Cancel</button>}
    {report && <><progress aria-label="Refresh progress" value={report.scanned} max={report.total || 1}/>
      <dl className="stats">{[['Scanned', `${report.scanned} of ${report.total}`], ['Updated', report.updated], ['Skipped (nothing new)', report.skipped], ['Errors', report.errors]].map(([k,v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></>}
    {message && <p role="status">{message}</p>}
    {!running && report?.failed.length > 0 && <p>Could not read: {report.failed.join(', ')}{report.errors > report.failed.length && ', and others'}.</p>}</>;
}
