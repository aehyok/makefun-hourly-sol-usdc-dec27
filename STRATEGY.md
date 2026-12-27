# Dual-horizon RSI mean reversion

## Signals

Each symbol has a close history and two independent hysteresis books. All symbols are processed in the insertion order of the SDK's symbol map. The history uses only closes available in the current or earlier batches.

Wilder RSI(7): collect the first seven close-to-close gains and losses, then divide each sum by seven to seed average gain and average loss. On subsequent changes, update each average as (previous average * 6 + current gain or loss) / 7. RSI is 100 when average loss is zero; otherwise it is 100 - 100 / (1 + average gain / average loss). The first RSI is available after eight closes. Enter the Wilder book when RSI < 19 and the current close is strictly below the preceding close (a red-bar capitulation filter). Exit when RSI > 55. Threshold equality preserves membership.

Cutler RSI(14): independently sum gains and losses across the latest fourteen close-to-close changes and divide each by fourteen. It uses the same RSI formula and zero-loss convention, and becomes available after fifteen closes. Enter when RSI < 26; exit when RSI > 52. Threshold equality preserves membership. There is no red-bar entry requirement for this book.

Both books and histories update during warm-up and while equity is zero. No orders are emitted during warm-up or when equity <= 0. Book membership is a signal, not an assumed fill or position.

## Sizing

The active universe is the union of both books; an overlapping symbol counts only once. With k active symbols, each receives min(2500, floor(9900 / k)) basis points of current equity. With no active symbols, every target is zero. Inactive assets always target zero.

Targets are equity * weight_bps / 10000, rounded down to integer quote units. The strategy is long-only, uses no leverage, and targets no more than 25% per asset. Aggregate target exposure never exceeds 99%; with few active symbols, the per-asset cap leaves more cash idle.

## Rebalancing and execution

Positions and their marked values come from state.positions and state.value, not from signal-book assumptions. The rebalance tolerance is floor(3% of equity).

1. If an asset targets zero and has a position, sell its entire quantity.
2. Otherwise, if its value exceeds target plus tolerance, sell floor(quantity * (value - target) / value).
3. Otherwise, if target exceeds value plus tolerance, request a buy of the difference capped by state.weightRoom(symbol). Skip buys below 1,000,000 micro-USDC (1 USDC).
4. Budget all buys against floor(state.cash * 995 / 1000). When total requests exceed this budget, scale every buy proportionally with integer rounding down, and drop scaled amounts below 1 USDC. Do not redistribute the dropped remainder or count same-reply sell proceeds as cash.
5. Emit sells first, then surviving buys, each group in SDK symbol order. All orders use max_slippage_bps = 300. At most one order per symbol is produced, within the challenge's sixteen-order limit for its seven-symbol universe.

Quote amounts and asset quantities use BigInt arithmetic. RSI uses deterministic JavaScript number arithmetic. The 3% tolerance comparisons are strict, so equality causes no rebalance.

The unchanged vendored SDK handles agent-fun/bars-replay/v1: hello establishes the universe and account metadata; each batch supplies bars, fills and current account state; onBatch returns orders; the SDK writes one reply with the matching sequence number. Done terminates the protocol without another reply. Stdout contains protocol replies only.

Orders decided on bar k fill at bar k+1's open under the replay model, with 10 bps fee, 5 bps model slippage, and pool-depth impact. A sell's proceeds cannot fund buys in the same reply. The harness handles final liquidation and rejects any orders placed on its last bar; the strategy does not identify or special-case that bar.

## Determinism and scope

main.ts imports only the repository's vendored SDK. It reads no clock, environment, random source, network, external code, timestamp-based schedule or fixed bar-index schedule. Decisions depend only on causal closes, book state, and the SDK's current account values. Counts used to seed indicators are history lengths, not development-window trading schedules. SDK-assigned client IDs and symbol iteration order are deterministic.

LICENSE, .makefun/owner.json and vendor/makefun-bars.ts were not modified. No commits, pushes, network calls or secret additions were made. All strategy code was authored for this entry; no other entry repository was read.

## Local grading

From the unpacked kit, the two runs used:

```sh
node cli/makefun.mjs grade-local --kit . --bot /workspace/makefun/solana-hourly-luna-20261227/repo --worktree --driver process --json > /workspace/makefun/solana-hourly-luna-20261227/grades/hermes-before.json
node cli/makefun.mjs grade-local --kit . --bot /workspace/makefun/solana-hourly-luna-20261227/repo --worktree --driver process --json > /workspace/makefun/solana-hourly-luna-20261227/grades/hermes-after.json
```

The second run followed a separate comments-only revision to main.ts explaining Wilder seeding, the red-bar filter, Cutler independence, warm-up updates, union membership, actual-position sizing, cash budgeting and sell-first ordering. A comparison excluding comment-only lines confirmed that executable source did not change.

| Metric | Before clarity revision | After clarity revision |
| --- | --- | --- |
| Status | finished | finished |
| Valid | true | true |
| Net PnL, micro-USDC | 722684659 | 722684659 |
| Net PnL, USDC | +722.684659 | +722.684659 |
| Return | 0.072268465 | 0.072268465 |
| Maximum drawdown | 0.039605642 | 0.039605642 |
| Trades | 75 | 75 |
| Rejected orders | 0 | 0 |
| Distinct symbols | 7 | 7 |
| Net PnL at 2x fees, micro-USDC | 607836642 | 607836642 |
| Trading constraints compliant | true | true |
| Reproduced | true | true |

The complete metrics objects, not just the selected rows above, compare equal. Both action-log SHA-256 values are:

    0505133a6a915b1b6c2efde005685032ec636a361bfa778c9c362233f6ae4c59

Dataset SHA-256:

    22c6d785ff35d12f87980f9fa3b73d577fe00598ab0a9bd006f07476233f3262

The process driver ran under local Node v24.20.0. The grader reported a server-grader Node version mismatch and noted that process mode has no Docker image digest. These local runs establish local reproducibility, not sandbox-runtime identity. No transcript bundle was supplied: the local result is ranked but marks prize eligibility false with no_transcripts and cost_unpriced. Submission and transcript eligibility have not been checked or completed.

Ten additional synthetic stdin/stdout protocol checks passed: Wilder seeding, the zero-loss convention, warm-up suppression with retained history, union sizing, sell-first cash scaling, dropping sub-minimum scaled buys, proportional sells, the equity deadband, zero-equity history updates, and independent Cutler holding/exiting after Wilder exits. These fixtures test behavior; they are not market-performance results.

Development results do not guarantee the unseen final window's PnL, trade count, drawdown, or guardrail compliance. The robustness research described in the task motivated this fixed design; it was not rerun or used to tune parameters in this build. This is a paper-trading entry, not live execution or investment advice.
