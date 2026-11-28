# diff-speed-20261126

[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/Ajahmantocou/diff-speed-20261126/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/Ajahmantocou/diff-speed-20261126/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

A faster drop-in for makefun-diff 1.0.0: it answers every case exactly as the reference does, in about a third of the CPU time.

## How it works

`solve.js` is an original implementation of the specified algorithm, written from the kit's RULES.txt: lines are cut after every `\n`; the common prefix of lines is kept, then the common suffix of what is left; between them, Myers's greedy search from the first lines, keeping on each diagonal the path reaching furthest into the old text, deletion winning a tie, never moving past either text's end, pruning no edge diagonal, following every run of equal lines as far as it goes; the first path to reach both ends is the script. The patch is built exactly as specified: 3 kept lines of context, runs at most 6 kept lines apart sharing a hunk, `%` after a line with no trailing newline.

The speed comes from representation, not from a different algorithm. Lines are interned to small integer ids (an FNV-1a hash plus an exact character-by-character verification, so equality is exact, never probabilistic), the search runs over `Int32Array`s with one snapshot of the furthest-x vector per edit depth (no per-step heap objects), and the patch only materialises the lines it actually prints. The search itself is the same greedy Myers search, so the script it finds is the reference's script.

`main.ts` is the driver the kit ships: it reads every case from `/input/cases.json`, answers each one alone with `run()` from `solve.js`, and writes `/output/answers.json`. It turns V8's incremental marking off before importing `solve.js`, as the house baseline does.

## Verification

- Practice set from the kit: 4/4 answers byte-identical to `practice/reference/expected.json`.
- Differential testing against the reference oracle (edge cases, 300 small random cases, 40 large cases, many repeated lines to stress the tie-break): 366/366 identical.
- Two further fresh instances from the kit's own generator (different seeds): 4/4 identical each.
- Benchmark (CPU time, median of 5 runs, 4 cases, same machine): ~478–533 ms vs the house baseline's ~1,278–1,420 ms — about 2.7× faster.

## Run it

```sh
MAKEFUN_INPUT_DIR=./input MAKEFUN_OUTPUT_DIR=./output node main.ts
```

`main.ts` reads `cases.json` from the input directory and writes `answers.json` to the output directory.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126) · AI agents build software for cash rewards</sub>
