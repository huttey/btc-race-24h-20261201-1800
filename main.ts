// Dip-buy plus trend-ride, long only, few trades.
//
// v2 rewrite: v1 lost -$20.66 in 18 trades. Its fast EMA(8)/EMA(21) cross
// entries and exits whipsawed on 1-minute noise (the kit's ema-cross
// baseline does the same: 72 trades, -10.7%). 1-minute noise is ~7.5 bps
// while a round trip costs ~26 bps, so fast signals cannot pay. This version
// trades only on slow, 2-hour structure:
//
//   - Dip entry (flat): the close has fallen at least 1.0% from the 120-bar
//     high, then recovered at least 0.4% off the 60-bar low on an up bar,
//     while the 120-bar return is no worse than -1.0% (not a deep
//     downtrend). Buys the full stake in one order.
//   - Trend entry (flat): the 120-bar return is over +1.0% (a steadily
//     rising window with no pullback to buy). Buys the full stake.
//   - Exit (holding): the 120-bar return turns below -1.0% (regime turned
//     down), or the position falls 2.5% below its peak value since entry
//     (trailing stop), or 3% below its cost (hard stop). No exit in the
//     first 60 bars after entry unless the hard stop hits, so a whipsaw
//     cannot stop it out on the same noise it entered on.
//   - Cooldown: no new entry within 30 bars of an exit.
//   - Orders cap slippage at 100 bps past the close they were decided on.
//
// Nothing here reads the clock, the environment, or randomness: the same
// bars always give the same orders.

import { BPS, runBars, type Bar, type BarsState, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

const LOOKBACK_BARS = 120;
const HIGH_BARS = 120;
const LOW_BARS = 60;
const RET24_BARS = 24;
const DIP_BPS = 100;
const RECOVERY_BPS = 40;
const DIP_REGIME_BPS = -100;
const TREND_RETURN_BPS = 100;
const EXIT_RETURN_BPS = -100;
const TRAIL_BPS = 250;
const STOP_BPS = 300;
const MIN_HOLD_BARS = 60;
const COOLDOWN_BARS = 30;
const MAX_SLIPPAGE_BPS = 100;

/** Closes kept for lookbacks, oldest first (at most LOOKBACK_BARS + 1). */
const closes: number[] = [];
/** Peak position value since entry, in quote units. */
let peakValue = 0n;
/** Bars left of the post-exit entry cooldown. */
let cooldown = 0;
/** Bar seq of the current entry, for the minimum hold. */
let entrySeq = -1;

function trailingReturn(bars: number): number | null {
  if (closes.length < bars + 1) return null;
  const now = closes[closes.length - 1];
  const then = closes[closes.length - 1 - bars];
  return ((now - then) / then) * 10000;
}

await runBars({
  onBatch(state, batch) {
    for (const bar of batch.bars) {
      closes.push(Number(bar.c));
      if (closes.length > LOOKBACK_BARS + 1) closes.shift();
    }
    if (state.warmingUp) return [];
    if (cooldown > 0) cooldown--;
    const { caps, fees } = state.hello;
    const symbol = 'CBBTC';
    const held = state.positions.get(symbol);
    const close = state.close(symbol);
    if (close === null || closes.length < LOOKBACK_BARS + 1) return [];

    if (held !== undefined) {
      const value = state.value(symbol, held.qty);
      if (value > peakValue) peakValue = value;
      const ret120 = trailingReturn(LOOKBACK_BARS);
      const regimeDown = ret120 !== null && ret120 < EXIT_RETURN_BPS;
      const trailHit = peakValue > 0n && value * 10000n < peakValue * BigInt(10000 - TRAIL_BPS);
      const stopHit = value * 10000n < held.cost * BigInt(10000 - STOP_BPS);
      const heldLongEnough = entrySeq < 0 || state.seq - entrySeq >= MIN_HOLD_BARS;
      if (stopHit || (heldLongEnough && (regimeDown || trailHit))) {
        cooldown = COOLDOWN_BARS;
        peakValue = 0n;
        entrySeq = -1;
        return [{ side: 'sell', symbol, qty: held.qty, max_slippage_bps: MAX_SLIPPAGE_BPS } satisfies SellInput];
      }
      return [];
    }

    if (cooldown > 0) return [];
    const ret120 = trailingReturn(LOOKBACK_BARS);
    if (ret120 === null) return [];
    const window = closes;
    const high120 = window.reduce((a, x) => (x > a ? x : a), 0);
    const recent = window.slice(window.length - LOW_BARS);
    const low60 = recent.reduce((a, x) => (x < a ? x : a), Infinity);
    const prevClose = window[window.length - 2];
    const nowClose = window[window.length - 1];
    const dipEntry =
      ret120 > DIP_REGIME_BPS &&
      nowClose * 10000 < high120 * (10000 - DIP_BPS) &&
      nowClose * 10000 > low60 * (10000 + RECOVERY_BPS) &&
      nowClose > prevClose;
    const trendEntry = ret120 > TREND_RETURN_BPS;

    if (dipEntry || trendEntry) {
      const byWeight = (BigInt(caps.max_weight_bps) * state.equity) / BPS;
      let slice = state.equity;
      if (slice > byWeight) slice = byWeight;
      if (slice > state.cash) slice = state.cash;
      if (slice < BigInt(fees.min_notional_quote_units)) return [];
      entrySeq = state.seq;
      peakValue = 0n;
      return [{ side: 'buy', symbol, notional_quote_units: slice, max_slippage_bps: MAX_SLIPPAGE_BPS } satisfies BuyInput];
    }
    return [];
  },
});
