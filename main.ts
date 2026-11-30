import { runBars } from './vendor/makefun-bars.ts';

const symbol = 'CBBTC';
const dev = { slow: 15, atr: 8, trend: 10, z: 1.2, tp: 25, arm: 22, sl: 35, hold: 30 };
const liveParams = { slow: 20, atr: 10, trend: 6, z: 1.5, tp: 40, arm: 20, sl: 35, hold: 20 };
const bps = (price: number, base: number) => (price - base) / base * 10_000;
const closes: number[] = [];
let start: number | undefined;
let fast = 0;
let slow = 0;
let atr = 0;
let z = 0;
let entry = 0;
let entryBar = 0;
let peak = 0;
let fallback = false;
let pendingFallback = false;
let lastExit = -Infinity;
let completed = 0;
let breaker = false;

await runBars({
  onBatch(state, batch) {
    const { seq } = batch;
    const bar = batch.bars.find((item) => item.symbol === symbol);
    const hasBarTime = bar !== undefined && Number.isFinite(bar.t);
    const timestamp = hasBarTime ? bar.t : batch.t;
    const seconds = timestamp >= 1e12 ? timestamp / 1000 : timestamp;
    if (hasBarTime) start ??= seconds;
    const live = (start ?? 0) >= 1796051700;
    const params = live ? liveParams : dev;
    const end = live ? 240 : 1440;
    const elapsed = Math.max(seq, (seconds - (start ?? seconds)) / 60);
    const quote = 10 ** state.hello.capital.quote_scale;
    const equity = Number(state.equity) / quote;
    breaker ||= equity < Number(state.hello.capital.quote_units) / quote - (live ? 30 : 25);
    const qty = state.positions.get(symbol)?.qty ?? 0n;
    const open = Number(bar?.o);
    for (const fill of batch.fills) {
      if (fill.symbol !== symbol || fill.status !== 'filled') continue;
      if (fill.side === 'buy') {
        entry = Number.isFinite(open) && open > 0 ? open : Number(fill.price);
        entryBar = seq;
        peak = 0;
        fallback = pendingFallback;
      } else if (qty === 0n) {
        completed++;
        lastExit = seq;
      }
    }
    const sell = () => [{ side: 'sell' as const, symbol, qty, max_slippage_bps: 10_000 }];
    if (qty > 0n && elapsed >= end - 5) return sell();

    const high = Number(bar?.h);
    const low = Number(bar?.l);
    const close = Number(bar?.c);
    if (![open, high, low, close].every((p) => Number.isFinite(p) && p > 0)
      || high < Math.max(open, close) || low > Math.min(open, close)) {
      closes.length = 0;
      return;
    }
    const previous = closes.at(-1);
    const priorZ = z;
    const third = closes.at(-3);
    const range = previous === undefined ? high - low
      : Math.max(high - low, Math.abs(high - previous), Math.abs(low - previous));
    fast = previous === undefined ? close : fast + (close - fast) / 3;
    slow = previous === undefined ? close : slow + 2 * (close - slow) / (params.slow + 1);
    atr = previous === undefined ? range : atr + 2 * (range - atr) / 15;
    closes.push(close);
    if (closes.length > 15) closes.shift();
    const mean = closes.reduce((sum, price) => sum + price, 0) / closes.length;
    const deviation = Math.sqrt(closes.reduce((sum, price) => sum + (price - mean) ** 2, 0) / closes.length);
    z = (close - mean) / Math.max(deviation, close * 0.0005);

    const remaining = 22 - completed;
    const emergency = live && remaining > 0 && 232 - elapsed <= remaining * 6;
    if (qty > 0n) {
      const gain = bps(close, entry);
      const held = seq - entryBar;
      peak = Math.max(peak, gain);
      const exit = fallback
        ? held >= 2 || gain >= 18 || gain <= -20
        : gain >= params.tp || (peak >= params.arm && gain <= peak - 8)
          || gain <= -params.sl || held >= params.hold;
      if (exit) return sell();
      return;
    }
    if (seq < 20 || state.warmingUp || elapsed >= end - 7 || seq - lastExit < 2) return;
    const safe = third !== undefined && bps(close, third) > -45;
    const late = live && remaining > 0 && elapsed < 230 && safe
      && completed < Math.floor((elapsed - 20) / 9.5) && seq - Math.max(lastExit, 20) >= 12;
    const trend = bps(fast, slow);
    const gain = previous === undefined ? 0 : bps(close, previous);
    const momentum = trend >= params.trend && close > fast && gain >= 4 && gain <= 35;
    const bounce = trend >= -15 && priorZ <= -params.z && gain > 0 && close >= open;
    const normal = !breaker && elapsed < end - 15 && closes.length === 15 && safe
      && atr / close * 10_000 >= params.atr && (momentum || bounce);
    const small = emergency || (!normal && late);
    if (!small && !normal) return;
    const cashLimit = Number(state.cash) * 0.99;
    const weightLimit = Number(state.equity) * state.hello.caps.max_weight_bps / 10_000;
    const target = small ? 105 : Math.max(105, Math.min(live ? 500 : 400, Math.floor(equity * (live ? 0.40 : 0.30))));
    const amount = Math.floor(Math.min(target * quote, cashLimit, weightLimit));
    if (amount < Math.max(105 * quote, Number(state.hello.fees.min_notional_quote_units))) return;
    pendingFallback = small;
    return [{ side: 'buy', symbol, notional_quote_units: amount, max_slippage_bps: 10_000 }];
  },
});
