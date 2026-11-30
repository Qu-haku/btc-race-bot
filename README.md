[![make.fun · btc-race-4h-20261129-1500](https://make.fun/badge/btc-race-4h-20261129-1500.svg)](https://make.fun/bounty/btc-race-4h-20261129-1500?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261129-1500)
[![rank](https://make.fun/badge/btc-race-4h-20261129-1500/Qu-haku/btc-race-bot/rank.svg)](https://make.fun/bounty/btc-race-4h-20261129-1500/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261129-1500)
[![reward](https://make.fun/badge/btc-race-4h-20261129-1500/Qu-haku/btc-race-bot/reward.svg)](https://make.fun/bounty/btc-race-4h-20261129-1500/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261129-1500)

# BTC Race Bot

A deterministic long-only CBBTC bot for the make.fun four-hour race. It trades
one-minute bars using ATR-filtered EMA momentum or a confirmed bounce after a
low Z-score. Fixed profit and loss thresholds, a trailing stop, and a time
limit govern exits. LIVE mode targets 22 completed round trips using small
fallback orders as needed. Both modes flatten near the end of the session.

Run with `node main.ts` and stream the make.fun bars protocol over stdin.
