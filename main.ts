import { runBars } from './vendor/makefun-bars.ts';
import type { OrderInput } from './vendor/makefun-bars.ts';

interface SymbolHistory {
  closes: number[];
  avgGain: number;
  avgLoss: number;
}

const histories = new Map<string, SymbolHistory>();
const wHeld = new Set<string>();
const cHeld = new Set<string>();
const MIN_BUY = 1_000_000n;
const MAX_SLIPPAGE_BPS = 300;

function rsi(avgGain: number, avgLoss: number): number {
  return avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
}

await runBars({
  onBatch(state) {
    for (const symbol of state.symbols.keys()) {
      const rawClose = state.close(symbol);
      if (rawClose === null) continue;
      let history = histories.get(symbol);
      if (history === undefined) {
        history = { closes: [], avgGain: 0, avgLoss: 0 };
        histories.set(symbol, history);
      }
      const close = Number(rawClose);
      const previous = history.closes.at(-1);
      history.closes.push(close);
      if (previous === undefined) continue;

      const change = close - previous;
      const gain = Math.max(change, 0);
      const loss = Math.max(-change, 0);
      const changes = history.closes.length - 1;
      // Seed Wilder with seven change sums divided once; later bars use its 6/7 memory.
      if (changes <= 7) {
        history.avgGain += gain;
        history.avgLoss += loss;
        if (changes === 7) {
          history.avgGain /= 7;
          history.avgLoss /= 7;
        }
      } else {
        history.avgGain = (history.avgGain * 6 + gain) / 7;
        history.avgLoss = (history.avgLoss * 6 + loss) / 7;
      }
      if (changes >= 7) {
        const wRsi = rsi(history.avgGain, history.avgLoss);
        // Capitulation entries require a strictly red bar; equality never flips either book.
        if (wRsi < 19 && close < previous) wHeld.add(symbol);
        else if (wRsi > 55) wHeld.delete(symbol);
      }

      // Cutler uses only the latest fourteen changes, independent of Wilder's state.
      if (changes >= 14) {
        let gains = 0;
        let losses = 0;
        for (let i = history.closes.length - 14; i < history.closes.length; i++) {
          const delta = history.closes[i] - history.closes[i - 1];
          gains += Math.max(delta, 0);
          losses += Math.max(-delta, 0);
        }
        const cRsi = rsi(gains / 14, losses / 14);
        if (cRsi < 26) cHeld.add(symbol);
        else if (cRsi > 52) cHeld.delete(symbol);
      }
    }

    // Warm-up and zero-equity batches still update all signal history above.
    if (state.warmingUp || state.equity <= 0n) return [];

    // Union membership counts an asset once, even when both books want to hold it.
    const active = new Set([...wHeld, ...cHeld]);
    // Reduce lone-token exposure; retain the broader-flush cap when multiple symbols are active.
    const perSymbolCapBps = active.size === 1 ? 1500 : 2500;
    const weightBps = active.size === 0 ? 0 : Math.min(perSymbolCapBps, Math.floor(9900 / active.size));
    const tolerance = state.equity * 3n / 100n;
    const sells: OrderInput[] = [];
    const requestedBuys: { symbol: string; amount: bigint }[] = [];

    // Use actual SDK positions, not book membership, to size each rebalance in symbol order.
    for (const symbol of state.symbols.keys()) {
      const target = active.has(symbol) ? state.equity * BigInt(weightBps) / 10_000n : 0n;
      const qty = state.positions.get(symbol)?.qty ?? 0n;
      const value = state.value(symbol, qty);
      if (target === 0n && qty > 0n) {
        sells.push({ side: 'sell', symbol, qty, max_slippage_bps: MAX_SLIPPAGE_BPS });
      } else if (value > target + tolerance) {
        const sellQty = qty * (value - target) / value;
        if (sellQty > 0n) {
          sells.push({ side: 'sell', symbol, qty: sellQty, max_slippage_bps: MAX_SLIPPAGE_BPS });
        }
      } else if (target > value + tolerance) {
        const difference = target - value;
        const room = state.weightRoom(symbol);
        const amount = difference < room ? difference : room;
        if (amount >= MIN_BUY) requestedBuys.push({ symbol, amount });
      }
    }

    // Only existing cash funds buys: same-reply sells cannot replenish this budget.
    // Scale all requests together, floor each amount, and leave 0.5% of cash unused.
    const cashBudget = state.cash * 995n / 1000n;
    const totalRequested = requestedBuys.reduce((sum, buy) => sum + buy.amount, 0n);
    // Keep sells first, followed by surviving buys in the SDK's symbol order.
    const orders: OrderInput[] = [...sells];
    for (const buy of requestedBuys) {
      const amount = totalRequested > cashBudget
        ? buy.amount * cashBudget / totalRequested
        : buy.amount;
      if (amount >= MIN_BUY) {
        orders.push({
          side: 'buy', symbol: buy.symbol, notional_quote_units: amount,
          max_slippage_bps: MAX_SLIPPAGE_BPS,
        });
      }
    }
    return orders;
  },
});
