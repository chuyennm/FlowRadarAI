import { useEffect, useState } from 'react';
import { loadStatic, type StaticMap, type StaticName } from '../services/staticData';

/** Loads a static dataset once, then refreshes every 30 min */
export function useStatic<K extends StaticName>(name: K) {
  const [data, setData] = useState<StaticMap[K] | null>(null);
  useEffect(() => {
    let alive = true;
    const run = () => loadStatic(name).then((d) => { if (alive && d) setData(d); });
    void run();
    const id = setInterval(run, 30 * 60_000);
    return () => { alive = false; clearInterval(id); };
  }, [name]);
  return data;
}
