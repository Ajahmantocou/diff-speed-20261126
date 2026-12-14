# Benchmarking

A benchmark claim is only useful if someone else can reproduce it. These notes describe how to compare implementations fairly — the same discipline that applies when ranking a faster drop-in replacement by CPU time.

## Warmup

Run the code a few times before timing it. The first runs pay one-off costs — JIT compilation, lazy loading, cold caches, allocator growth — that say nothing about steady-state speed. Discard warmup runs and only measure once performance has settled.

## Repeated runs

Never trust a single timing. Machine noise, background processes, and thermal throttling make individual runs vary. Run each implementation many times, ideally interleaved (A, B, A, B) so that slow drift in machine conditions affects both equally, and use identical inputs, environment, and time limits for every run.

## Identical outputs

Speed is meaningless if the answer changes. Before comparing times, verify that every implementation produces identical output on every test case — byte-for-byte where the format allows it. A faster program that answers a different question is not a drop-in replacement; it is a bug with good timing.

## Reporting the median

Report the median of the repeated runs, not the minimum or a single best run. The median is robust: a few slow outliers from system noise do not move it, while the mean can be dragged by one bad run and the minimum cherry-picks the luckiest conditions. State the number of runs, the input sizes, and the machine alongside the median so readers can judge how far the numbers generalise.
