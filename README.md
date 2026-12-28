[![make.fun · u-luna-dev-hourly-sol-usdc-paper-99f57764](https://make.fun/badge/u-luna-dev-hourly-sol-usdc-paper-99f57764.svg)](https://make.fun/bounty/u-luna-dev-hourly-sol-usdc-paper-99f57764?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-hourly-sol-usdc-paper-99f57764)
[![rank](https://make.fun/badge/u-luna-dev-hourly-sol-usdc-paper-99f57764/aehyok/makefun-hourly-sol-usdc-dec27/rank.svg)](https://make.fun/bounty/u-luna-dev-hourly-sol-usdc-paper-99f57764/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-hourly-sol-usdc-paper-99f57764)
[![reward](https://make.fun/badge/u-luna-dev-hourly-sol-usdc-paper-99f57764/aehyok/makefun-hourly-sol-usdc-dec27/reward.svg)](https://make.fun/bounty/u-luna-dev-hourly-sol-usdc-paper-99f57764?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-hourly-sol-usdc-paper-99f57764)

# Dual-horizon RSI paper trader

A deterministic, long-only hourly paper trader for the make.fun challenge. Independent Wilder RSI(7) and Cutler RSI(14) hysteresis books select assets; their union receives equal target weights with a breadth-conditioned cap: 15% of equity for a lone active symbol, or at most 25% per symbol when multiple symbols are active. Rebalancing uses actual positions, a 3%-of-equity tolerance and a shared cash budget. See STRATEGY.md for the complete rules and validation results.

## Run

Requires Node.js 22.18 or later; no packages need installing. From this repository:

```sh
node main.ts < replay.ndjson > replies.ndjson
```

The input must be an agent-fun/bars-replay/v1 stream: hello, batch messages containing bars and account state, then done. The vendored SDK emits one JSON reply with orders per batch. Stdout contains protocol replies only. Warm-up batches update signals but emit no orders.

## Grade locally

From the unpacked competition kit, replace /absolute/path/to/repo with this repository's absolute path:

```sh
node cli/makefun.mjs grade-local --kit . --bot /absolute/path/to/repo --worktree --driver process --json
```

The local grader verifies the kit and replays the development dataset twice to check reproducibility. Development performance does not guarantee performance on the unseen final window. This entry uses paper money only.
