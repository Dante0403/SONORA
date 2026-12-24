import { useState } from 'react';
// Album artwork, with a quiet placeholder when a file has none.
export default function Art({ id, className='' }) {
  const [missing,setMissing] = useState(null);
  return <span className={`cover ${className}`} aria-hidden="true">{id && missing !== id && <img src={`track://${id}/art`} alt="" loading="lazy" onError={() => setMissing(id)}/>}</span>;
}
