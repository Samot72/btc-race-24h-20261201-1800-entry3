// PulseLadder — a breakout-and-dip bot for the cbBTC 24h race.
//
// Why this shape: on one-minute cbBTC bars a full round trip costs about
// 26 bps in fees, slippage and pool impact, so small wiggles are a tax, not
// an opportunity. The first version of this bot bought every shallow dip
// under its fast average and the local dev grade showed the flaw plainly:
// 22 trades and a negative net PnL — the dips it caught were mostly the
// start of slides, and its exits chopped the few winners early. This
// revision keeps the accumulation idea but moves it behind a strength
// gate, so the bot only spends money after the market has proved itself:
//
//   1. Breakout gate. No position is opened until a close prints at or
//      above the highest close of the previous 60 bars. Strength first.
//   2. First tranche. The breakout buys 65% of equity. Not everything:
//      the rest is the ladder's dry powder.
//   3. Dip-add. While holding, if the close sags at least 0.45% under the
//      best close since entry yet still holds above the entry close
//      (a pause inside the move, not a reversal), the bot adds once with
//      most of its remaining cash — accumulating the dip, but only a dip
//      inside a proven up-move.
//   4. Exits. A trailing exit 1.0% under the best close since entry, a
//      hard stop 1.2% under the entry close, and a nine-hour time stop
//      that only fires in profit. No indicator-cross exits: on this
//      replay they whipsawed the first version to death.
//
// Everything is computed from closes in float64 with plain arithmetic, so
// the same bars always produce the same orders.

import { BPS, runBars, type Bar, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

const LOOKBACK_BARS = 60; // closes a new entry must beat
const FIRST_SLICE_BPS = 6500n; // 65% of equity on the breakout
const ADD_DIP = 0.0045; // add after a 0.45% sag under the best close
const ADD_FLOOR = 0.996; // ...but only while price holds 99.6% of entry
const TRAIL_GAP = 0.010; // trailing exit: 1.0% under the best close
const STOP_UNDER_ENTRY = 0.012; // hard stop: 1.2% under the entry close
const TIME_STOP_BARS = 540; // nine hours
const SLIP_BPS = 90;

interface OpenLot {
  entryClose: number;
  bestClose: number;
  barsHeld: number;
  added: boolean;
}

/** Rolling window of the most recent closes, newest last. */
const window: number[] = [];
let lot: OpenLot | null = null;

function highestBeforeLatest(): number | null {
  if (window.length < LOOKBACK_BARS + 1) return null;
  let top = 0;
  for (let i = window.length - 1 - LOOKBACK_BARS; i < window.length - 1; i++) {
    if (window[i] > top) top = window[i];
  }
  return top;
}

await runBars({
  onBatch(state, batch) {
    let seen: { symbol: string; close: number } | null = null;
    for (const bar of batch.bars as Bar[]) {
      window.push(Number(bar.c));
      if (window.length > LOOKBACK_BARS + 1) window.shift();
      seen = { symbol: bar.symbol, close: Number(bar.c) };
    }
    if (state.warmingUp || seen === null) return [];

    const { caps, fees } = state.hello;
    const minSpend = BigInt(fees.min_notional_quote_units);
    const held = state.positions.get(seen.symbol);
    const orders: (BuyInput | SellInput)[] = [];

    if (held === undefined) {
      lot = null;
      // ---- breakout entry ---------------------------------------------
      const ceiling = highestBeforeLatest();
      if (ceiling === null || seen.close < ceiling) return orders;
      let spend = (state.equity * FIRST_SLICE_BPS) / BPS;
      const weightRoom = (BigInt(caps.max_weight_bps) * state.equity) / BPS;
      if (spend > weightRoom) spend = weightRoom;
      if (spend > state.cash) spend = state.cash;
      if (spend < minSpend) return orders;
      orders.push({ side: 'buy', symbol: seen.symbol, notional_quote_units: spend, max_slippage_bps: SLIP_BPS });
      lot = { entryClose: seen.close, bestClose: seen.close, barsHeld: 0, added: false };
      return orders;
    }

    // A position exists. If our lot record is missing (the fill of an entry
    // order lands a batch after the reply that sent it), rebuild it from
    // the account: the entry close is approximated by the latest close,
    // which only makes the trailing exit a touch more patient.
    if (lot === null) {
      lot = { entryClose: seen.close, bestClose: seen.close, barsHeld: 0, added: false };
    }
    lot.barsHeld += 1;
    if (seen.close > lot.bestClose) lot.bestClose = seen.close;

    const valueNow = Number(state.value(seen.symbol, held.qty));
    const gain = Number(held.cost) > 0 ? valueNow / Number(held.cost) - 1 : 0;

    // ---- exits ----------------------------------------------------------
    const trailed = seen.close <= lot.bestClose * (1 - TRAIL_GAP);
    const stopped = seen.close <= lot.entryClose * (1 - STOP_UNDER_ENTRY);
    const timedOut = lot.barsHeld >= TIME_STOP_BARS && gain > 0.002;
    if (trailed || stopped || timedOut) {
      orders.push({ side: 'sell', symbol: seen.symbol, qty: held.qty, max_slippage_bps: SLIP_BPS });
      lot = null;
      return orders;
    }

    // ---- dip-add ----------------------------------------------------------
    const sagged = seen.close <= lot.bestClose * (1 - ADD_DIP);
    const stillUpright = seen.close >= lot.entryClose * ADD_FLOOR;
    if (!lot.added && sagged && stillUpright) {
      let spend = (state.cash * 92n) / 100n;
      const weightRoom = (BigInt(caps.max_weight_bps) * state.equity) / BPS - BigInt(Math.round(valueNow));
      if (spend > weightRoom) spend = weightRoom;
      if (spend >= minSpend && orders.length < caps.max_orders_per_bar) {
        orders.push({ side: 'buy', symbol: seen.symbol, notional_quote_units: spend, max_slippage_bps: SLIP_BPS });
        lot.added = true;
      }
    }
    return orders;
  },
});
