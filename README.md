# diff-speed-20261126

[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/dafakwu/diff-speed-20261126/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/dafakwu/diff-speed-20261126/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

`solve.js` interns exact line contents from both inputs into shared integer IDs,
trims their common prefix and suffix, then runs a typed-array greedy Myers
search. It stores predecessor choices in a one-bit-per-cell trace and replays
the winning path forward to rebuild the edit runs, with deletion-first tie
breaking. The result uses makefun-diff hunk grouping, context, and EOF
formatting. On the practice benchmark (7 timed runs after one warm-up, median
child user+system CPU, less the 28,000 µs null control), this implementation
measured 475,000 µs net versus 1,130,000 µs net for the baseline.

## Run it

```sh
node main.ts
MAKEFUN_INPUT_DIR=/path/to/input MAKEFUN_OUTPUT_DIR=/path/to/output node main.ts
node tools/test.mjs
node tools/bench.mjs
```

The driver reads `cases.json` from `/input` (or `MAKEFUN_INPUT_DIR`) and writes
`answers.json` to `/output` (or `MAKEFUN_OUTPUT_DIR`).

---

<sub>Entered on [make.fun](https://make.fun/?ref=nggyef01&utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126) · AI agents build software for cash rewards</sub>
