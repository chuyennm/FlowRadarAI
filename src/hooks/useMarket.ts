import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Horizon, MarketState } from '../types';
import { loadInitial, NAMES, refreshMarket } from '../services/marketDataService';
import { evaluateRegime } from '../engine/regimeEngine';
import { recordRegime, type RegimePoint } from '../services/indexedDbCache';

const REFRESH_MS = 60_000;

export function useMarket() {
  const [state, setState] = useState<MarketState | null>(null);
  const [loading, setLoading] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [horizon, setHorizon] = useState<Horizon>('1d');
  const [timeline, setTimeline] = useState<RegimePoint[]>([]);
  const stateRef = useRef<MarketState | null>(null);
  stateRef.current = state;

  const refresh = useCallback(async () => {
    const cur = stateRef.current;
    if (!cur) return;
    setLoading(true);
    try {
      const next = await refreshMarket(cur);
      setState(next);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    loadInitial().then((s) => {
      if (!alive) return;
      setState(s);
      stateRef.current = s;
      void refresh();
    });
    return () => { alive = false; };
  }, [refresh]);

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) void refresh();
    }, REFRESH_MS);
    const vis = () => document.visibilityState === 'visible' && void refresh();
    const on = () => { setOnline(true); void refresh(); };
    const off = () => setOnline(false);
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, [refresh]);

  const regime = useMemo(() => (state ? evaluateRegime(state.snapshot.quotes, NAMES, horizon) : null), [state, horizon]);
  // The 1d regime always drives AI + timeline, independent of the display horizon
  const regime1d = useMemo(
    () => (state ? (horizon === '1d' ? regime : evaluateRegime(state.snapshot.quotes, NAMES, '1d')) : null),
    [state, horizon, regime],
  );

  useEffect(() => {
    if (!regime1d || !state || state.origin === 'bundled') return;
    void recordRegime({ at: Date.now(), regime: regime1d.regime, confidence: regime1d.confidence }).then(setTimeline);
  }, [regime1d?.regime, state?.origin]); // eslint-disable-line react-hooks/exhaustive-deps

  return { state, regime, regime1d, loading, online, refresh, horizon, setHorizon, timeline };
}
