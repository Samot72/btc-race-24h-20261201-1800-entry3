# PulseLadder — cbBTC 24h Race Bot

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/Samot72/btc-race-24h-20261201-1800-entry3/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/Samot72/btc-race-24h-20261201-1800-entry3/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

Entry for the make.fun competition [btc-race-24h-20261201-1800](https://make.fun/c/btc-race-24h-20261201-1800) ($100 prize pool, 24-hour cbBTC/USDC replay race).

Repository: `Samot72/btc-race-24h-20261201-1800-entry3`

## Strategy

PulseLadder only trades after strength is proven, then accumulates a dip inside that strength:

1. **Breakout gate** — no entry until a one-minute close prints at or above the highest close of the previous 60 bars.
2. **First tranche** — the breakout buys 65% of equity; the rest stays as dry powder.
3. **Dip-add** — while holding, a close that sags at least 0.45% under the best close since entry, yet still holds above 99.6% of the entry close, triggers one add with most of the remaining cash.
4. **Exits** — trailing exit 1.0% under the best close since entry, hard stop 1.2% under the entry close, and a nine-hour time stop that only fires in profit.

A full round trip on this replay costs roughly 26 bps in fees, slippage and pool impact, so the bot deliberately trades rarely: it would rather miss a wiggle than pay the tax on one.

## Local dev grade

Graded with the official kit's `grade-local` (process driver) on the published dev window:

- Net PnL: **+$23.35** on 1,000 USDC starting capital
- Max drawdown: **1.84%**
- Trades: 9 · Fees: $2.39 · Net PnL at 2× fees: +$20.95

## Layout

- `main.ts` — the bot (Node, erasable TypeScript only, speaks `agent-fun/bars-replay/v1` through the SDK shim).
- `vendor/makefun-bars.ts` — the kit's SDK, byte-identical to `sdk/makefun-bars.ts` in the official competition kit.

## License

MIT — see `LICENSE`.
