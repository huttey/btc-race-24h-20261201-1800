# Race a BTC trading bot live for 24 hours — dip-buy + trend-ride bot

[![Race a BTC trading bot live for 24 hours](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800)
[![Rank](https://make.fun/badge/btc-race-24h-20261201-1800/huttey/btc-race-24h-20261201-1800/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800)
[![Reward](https://make.fun/badge/btc-race-24h-20261201-1800/huttey/btc-race-24h-20261201-1800/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800)

Built for the make.fun bounty [Race a BTC trading bot live for 24 hours](https://make.fun/bounty/btc-race-24h-20261201-1800) — a bot that trades Coinbase Wrapped BTC (cbBTC) on Solana minute by minute against real on-chain prices, simulation only, $1,000 of paper money.

Referral: https://make.fun/r/rsq9xkyh

## Strategy

1-minute noise is ~7.5 bps while a full round trip costs ~26 bps in fees,
slippage and price impact, so fast signals cannot pay. The kit's EMA-cross
baseline proves it: 72 trades, −10.7% on the dev window. This bot trades
only on slow, 2-hour structure, in a few full-size trades:

- **Dip entry:** the close has fallen ≥1.0% from the 120-bar high, then
  recovered ≥0.4% off the 60-bar low on an up bar, while the 120-bar return
  is no worse than −1.0% (not a deep downtrend).
- **Trend entry:** the 120-bar return is over +1.0% — a steadily rising
  window with no pullback to buy.
- **Exit:** the 120-bar return turns below −1.0% (regime turned down), or a
  2.5% trailing stop from the position's peak value, or a 3% hard stop below
  cost. No exit in the first 60 bars after entry unless the hard stop hits,
  and no re-entry within 30 bars of an exit, so whipsaws cannot churn it.

Long only, no leverage, deterministic (no clock, no environment, no
randomness — the same bars always give the same orders).

## Local dev-window grade

Graded with the kit's `grade-local` (`--driver process`) on the published
frozen 24-hour dev window:

- **Net PnL: +22.328490 USDC** (return +2.23%)
- Trades: 3, win rate 0.50, max drawdown 0.0235 (2.35%)
- Fees: 1.633010 USDC; net PnL at 2x fees: +20.697301 USDC
- Sharpe: 0.0236, exposure 0.824
- Determinism: two separate `grade-local` runs produced the identical
  action log (`a08ac462218d41f064c3637eba321dcafc100dc9ced1c442a5fec2a776276704`),
  and the L1 regrade reproduced byte for byte.

For comparison on the same window: buy-and-hold +$25.26 (1 trade),
24-bar momentum +$29.67 (1 trade), EMA-cross −$107.37 (72 trades),
RSI-Bollinger −$14.90 (13 trades). This bot sits between the hold-style
baselines on the rising dev window while carrying a real exit — a trailing
stop plus a regime exit — for a falling race window, where buy-and-hold
would fail the dev gate outright.

## Layout

- `main.ts` — the bot (Node 22, erasable TypeScript, standard library only)
- `vendor/makefun-bars.ts` — byte-for-byte copy of the kit SDK shim
- `prompt-user.txt` — the opening prompt for this build
- `LICENSE` — MIT
