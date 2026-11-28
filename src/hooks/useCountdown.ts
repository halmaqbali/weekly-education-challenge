import { useEffect, useState } from 'react';
import { countdownParts, type CountdownParts } from '../lib/time';

/** Live countdown to `targetIso`, corrected by the server clock skew. */
export function useCountdown(targetIso: string | null | undefined, skewMs = 0): CountdownParts | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!targetIso) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [targetIso]);
  if (!targetIso) return null;
  return countdownParts(new Date(targetIso).getTime(), now + skewMs);
}
