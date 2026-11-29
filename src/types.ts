export type Group = 'liquidity' | 'americas' | 'europe' | 'asia' | 'commodities' | 'crypto';

export interface Instrument {
  id: string;
  name: string;
  short: string;
  group: Group;
  yahoo?: string;
  coingecko?: string;
  decimals: number;
  /** yield: change expressed in percentage points; level: plain index level; pct: a share in % */
  kind?: 'yield' | 'level' | 'pct' | 'index';
  tz: string;
  flag?: string;
  hint?: string;
}

export interface Quote {
  price: number;
  prevClose: number;
  change: number;
  /** % change vs previous close. For yields: change in percentage points. */
  changePct: number;
  change7d: number | null;
  change30d?: number | null;
  high52?: number | null;
  low52?: number | null;
  dayHigh?: number | null;
  dayLow?: number | null;
  spark: number[];
  marketTime: number;
  currency?: string;
  source: string;
  stale?: boolean;
  live?: boolean;
  totalMcapChangePct?: number;
  /** XAU only: spot / futures price ratio */
  basis?: number;
}

export interface YieldCurve {
  tenors: string[];
  today: number[];
  monthAgo: number[];
  date: number;
  monthAgoDate: number;
}

export interface CalendarEvent {
  t: number;
  title: string;
  country: string;
  impact: 'High' | 'Medium' | 'Low' | 'Holiday';
  forecast: string;
  previous: string;
  date: string;
}

export interface Snapshot {
  v: number;
  generatedAt: number;
  quotes: Record<string, Quote>;
  curve?: YieldCurve | null;
  calendar?: { fetchedAt: number; events: CalendarEvent[] };
  history?: Record<string, [number, number][]>;
  vn?: VnData;
  health?: { at: number; fresh: number; total: number; failing: Record<string, number>; keptPrevious?: boolean };
}

export interface VnData {
  vcb?: { buy: number; transfer: number; sell: number; at: number };
  usdvnd?: Quote;
  gold?: { sjc: { buy: number; sell: number }; ring?: { buy: number; sell: number } | null; at: number; source: string };
  premium?: { world: number; abs: number; pct: number };
  foreign?: { rows: { d: string; net: number; buy: number; sell: number }[]; at: number };
}

export type DataOrigin = 'live' | 'server' | 'cache' | 'bundled';

export interface MarketState {
  snapshot: Snapshot;
  origin: DataOrigin;
  /** Most recent price timestamp across quotes */
  freshestAt: number;
  liveSources: string[];
  errors: string[];
}

export type RegimeId = 'CASH_IS_KING' | 'RISK_OFF' | 'RISK_ON' | 'STAGFLATION' | 'ROTATION';

export interface SignalCheck {
  label: string;
  /** 0..1 how strongly the condition is satisfied */
  degree: number;
  value: string;
  weight: number;
}

export interface RegimeScore {
  id: RegimeId;
  score: number; // 0..100
  checks: SignalCheck[];
}

export type Horizon = '1d' | '7d';

export interface FlowBucket {
  id: 'USD' | 'UST' | 'GOLD' | 'EQ' | 'CRYPTO';
  label: string;
  sub: string;
  /** raw % move of the bucket proxy */
  move: number;
  /** volatility-normalised strength (z-score like) */
  z: number;
}

export interface Metrics {
  dxy: number;
  us10yBps: number;
  us02yBps: number;
  spread10y2y: number;
  vix: number;
  vixChg: number;
  usdjpy: number;
  equities: number;
  americas: number;
  europe: number;
  asia: number;
  nasdaq: number;
  gold: number;
  oil: number;
  btc: number;
  eth: number;
  usdtD: number;
}

export interface RegimeResult {
  regime: RegimeId;
  confidence: number;
  scores: RegimeScore[];
  metrics: Metrics;
  flows: FlowBucket[];
  magnet: FlowBucket;
  leader: { id: string; name: string; move: number };
  laggard: { id: string; name: string; move: number };
  horizon: Horizon;
}

export interface AiAnalysis {
  id: string;
  createdAt: number;
  regime: RegimeId;
  metrics: Metrics;
  hash: string;
  /** price levels at analysis time, for "shock since last AI run" detection */
  levels: Record<string, number>;
  model: string;
  text: string;
  trigger: string;
  tokens?: { prompt?: number; output?: number };
}

export interface ChatMsg {
  role: 'user' | 'model';
  text: string;
  at: number;
}
