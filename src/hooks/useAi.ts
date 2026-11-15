import { useCallback, useEffect, useRef, useState } from 'react';
import type { AiAnalysis, MarketState, RegimeResult } from '../types';
import { decideAiRun, type TriggerDecision } from '../engine/aiTrigger';
import { latestAnalysis, listAnalyses } from '../services/indexedDbCache';
import { runBrief, settings } from '../services/geminiService';

export function useAi(state: MarketState | null, regime: RegimeResult | null) {
  const [analysis, setAnalysis] = useState<AiAnalysis | null>(null);
  const [history, setHistory] = useState<AiAnalysis[]>([]);
  const [streaming, setStreaming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [decision, setDecision] = useState<TriggerDecision | null>(null);
  const [hasKey, setHasKey] = useState(() => !!settings.getKey());
  const [loaded, setLoaded] = useState(false);
  const busy = useRef(false);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    latestAnalysis().then((a) => { setAnalysis(a); setLoaded(true); });
    listAnalyses(10).then(setHistory);
  }, []);

  const run = useCallback(
    async (reason: string) => {
      if (!state || !regime || busy.current) return;
      busy.current = true;
      setError(null);
      setStreaming('');
      abort.current = new AbortController();
      try {
        const a = await runBrief(state, regime, reason, (t) => setStreaming(t), abort.current.signal);
        setAnalysis(a);
        setHistory((h) => [a, ...h].slice(0, 10));
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setError((e as Error).message);
      } finally {
        busy.current = false;
        setStreaming(null);
      }
    },
    [state, regime],
  );

  // Event-driven auto trigger — only when the real (non-bundled) data says something changed
  useEffect(() => {
    if (!loaded || !state || !regime || state.origin === 'bundled' || state.origin === 'cache') return;
    const d = decideAiRun({ hasKey, last: analysis, regime: regime.regime, quotes: state.snapshot.quotes });
    setDecision(d);
    if (d.run && settings.getAuto() && navigator.onLine) void run(d.reason);
  }, [loaded, hasKey, state?.freshestAt, regime?.regime]); // eslint-disable-line react-hooks/exhaustive-deps

  const forceRefresh = useCallback(() => run('Phân tích lại thủ công'), [run]);
  const onKeyChanged = useCallback(() => setHasKey(!!settings.getKey()), []);

  return { analysis, history, streaming, error, decision, hasKey, forceRefresh, onKeyChanged, setAnalysis };
}
