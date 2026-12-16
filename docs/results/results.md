# Benchmark results

30 random rush-hour instances per size, one ambulance each. Intervals are 95% (bootstrap for means, Wilson for proportions). Quality 1.00 = optimal. QAOA answers are the best of 1,024 simulated shots, so the fair quantum measures are P(measure optimum) and the enrichment over uniform guessing (geometric mean; enrichments below 0.05x are floored at 0.05x so a total miss counts as very bad instead of breaking the average).

## 1. Solution quality and cost

| Junctions | Method | Quality [95% CI] | Solved optimally [95% CI] | Ambulance served | Mean time (ms) |
|---|---|---|---|---|---|
| 4 | Brute force (exact) | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 0.1 |
| 4 | Fixed-time (keep current) | 0.592 [0.456, 0.724] | 7% [2, 21] | 63% | 0.0 |
| 4 | Greedy (independent junctions) | 0.941 [0.914, 0.966] | 40% [25, 58] | 100% | 0.0 |
| 4 | Greedy + local search | 0.993 [0.983, 1.000] | 90% [74, 97] | 100% | 0.0 |
| 4 | Simulated annealing | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 9.2 |
| 4 | Random sampling (same shots) | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 0.1 |
| 4 | QAOA p=1 | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 539.9 |
| 4 | QAOA p=2 | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 674.4 |
| 4 | QAOA p=3 | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 746.5 |
| 4 | QAOA-CVaR p=2 | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 497.7 |
| 4 | Warm-start QAOA p=2 | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 663.5 |
| 6 | Brute force (exact) | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 0.1 |
| 6 | Fixed-time (keep current) | 0.547 [0.400, 0.692] | 10% [3, 26] | 53% | 0.0 |
| 6 | Greedy (independent junctions) | 0.962 [0.939, 0.981] | 50% [33, 67] | 100% | 0.0 |
| 6 | Greedy + local search | 0.991 [0.983, 0.997] | 77% [59, 88] | 100% | 0.0 |
| 6 | Simulated annealing | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 13.0 |
| 6 | Random sampling (same shots) | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 0.1 |
| 6 | QAOA p=1 | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 186.8 |
| 6 | QAOA p=2 | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 702.0 |
| 6 | QAOA p=3 | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 793.5 |
| 6 | QAOA-CVaR p=2 | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 618.8 |
| 6 | Warm-start QAOA p=2 | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 764.6 |
| 8 | Brute force (exact) | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 0.1 |
| 8 | Fixed-time (keep current) | 0.572 [0.449, 0.691] | 0% [0, 11] | 60% | 0.0 |
| 8 | Greedy (independent junctions) | 0.934 [0.902, 0.963] | 37% [22, 54] | 100% | 0.0 |
| 8 | Greedy + local search | 0.981 [0.962, 0.995] | 67% [49, 81] | 100% | 0.0 |
| 8 | Simulated annealing | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 16.3 |
| 8 | Random sampling (same shots) | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 0.2 |
| 8 | QAOA p=1 | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 269.5 |
| 8 | QAOA p=2 | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 776.8 |
| 8 | QAOA p=3 | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 898.0 |
| 8 | QAOA-CVaR p=2 | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 659.0 |
| 8 | Warm-start QAOA p=2 | 0.999 [0.998, 1.000] | 87% [70, 95] | 100% | 805.7 |
| 10 | Brute force (exact) | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 0.2 |
| 10 | Fixed-time (keep current) | 0.503 [0.404, 0.606] | 0% [0, 11] | 47% | 0.0 |
| 10 | Greedy (independent junctions) | 0.901 [0.866, 0.931] | 27% [14, 44] | 100% | 0.0 |
| 10 | Greedy + local search | 0.959 [0.932, 0.982] | 57% [39, 73] | 100% | 0.0 |
| 10 | Simulated annealing | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 20.1 |
| 10 | Random sampling (same shots) | 0.990 [0.985, 0.994] | 43% [27, 61] | 100% | 0.2 |
| 10 | QAOA p=1 | 0.999 [0.998, 1.000] | 97% [83, 99] | 100% | 354.4 |
| 10 | QAOA p=2 | 0.999 [0.998, 1.000] | 97% [83, 99] | 100% | 935.3 |
| 10 | QAOA p=3 | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 1106.8 |
| 10 | QAOA-CVaR p=2 | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 788.7 |
| 10 | Warm-start QAOA p=2 | 0.990 [0.979, 0.997] | 70% [52, 83] | 100% | 973.5 |
| 12 | Brute force (exact) | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 0.4 |
| 12 | Fixed-time (keep current) | 0.589 [0.494, 0.680] | 0% [0, 11] | 60% | 0.0 |
| 12 | Greedy (independent junctions) | 0.914 [0.887, 0.940] | 13% [5, 30] | 100% | 0.0 |
| 12 | Greedy + local search | 0.964 [0.946, 0.980] | 37% [22, 54] | 100% | 0.0 |
| 12 | Simulated annealing | 1.000 [1.000, 1.000] | 100% [89, 100] | 100% | 24.1 |
| 12 | Random sampling (same shots) | 0.981 [0.973, 0.988] | 30% [17, 48] | 100% | 0.2 |
| 12 | QAOA p=1 | 0.997 [0.995, 0.999] | 77% [59, 88] | 100% | 558.8 |
| 12 | QAOA p=2 | 0.997 [0.995, 0.999] | 73% [56, 86] | 100% | 1361.0 |
| 12 | QAOA p=3 | 1.000 [0.999, 1.000] | 97% [83, 99] | 100% | 1734.2 |
| 12 | QAOA-CVaR p=2 | 0.999 [0.998, 1.000] | 90% [74, 97] | 100% | 1125.2 |
| 12 | Warm-start QAOA p=2 | 0.990 [0.983, 0.997] | 63% [46, 78] | 100% | 1331.5 |

## 2. Quantum measurements: probability of measuring an optimum

| Junctions | Method | P(optimum), geometric mean [95% CI] | Enrichment over guessing [95% CI] |
|---|---|---|---|
| 4 | QAOA p=1 | 0.1758 [0.1618, 0.1923] | 2.7 [2.5, 2.9]x |
| 4 | QAOA p=2 | 0.1946 [0.1770, 0.2149] | 3.0 [2.8, 3.2]x |
| 4 | QAOA p=3 | 0.2313 [0.2040, 0.2641] | 3.5 [3.2, 4.0]x |
| 4 | QAOA-CVaR p=2 | 0.2150 [0.2011, 0.2279] | 3.3 [3.1, 3.5]x |
| 4 | Warm-start QAOA p=2 | 0.3996 [0.2914, 0.5108] | 6.1 [4.4, 7.7]x |
| 6 | QAOA p=1 | 0.0453 [0.0416, 0.0497] | 2.8 [2.6, 3.1]x |
| 6 | QAOA p=2 | 0.0533 [0.0479, 0.0600] | 3.3 [3.0, 3.7]x |
| 6 | QAOA p=3 | 0.0699 [0.0600, 0.0837] | 4.4 [3.8, 5.2]x |
| 6 | QAOA-CVaR p=2 | 0.0716 [0.0624, 0.0830] | 4.5 [3.9, 5.2]x |
| 6 | Warm-start QAOA p=2 | 0.1427 [0.0801, 0.2338] | 9.0 [5.1, 14.5]x |
| 8 | QAOA p=1 | 0.0147 [0.0129, 0.0169] | 3.5 [3.1, 4.0]x |
| 8 | QAOA p=2 | 0.0185 [0.0159, 0.0216] | 4.4 [3.8, 5.2]x |
| 8 | QAOA p=3 | 0.0282 [0.0226, 0.0352] | 6.7 [5.4, 8.4]x |
| 8 | QAOA-CVaR p=2 | 0.0296 [0.0238, 0.0367] | 7.1 [5.7, 8.8]x |
| 8 | Warm-start QAOA p=2 | 0.0328 [0.0114, 0.0871] | 8.6 [3.1, 21.7]x |
| 10 | QAOA p=1 | 0.0043 [0.0037, 0.0051] | 4.4 [3.8, 5.2]x |
| 10 | QAOA p=2 | 0.0063 [0.0052, 0.0077] | 6.4 [5.3, 7.9]x |
| 10 | QAOA p=3 | 0.0113 [0.0083, 0.0159] | 11.6 [8.5, 16.3]x |
| 10 | QAOA-CVaR p=2 | 0.0092 [0.0077, 0.0110] | 9.4 [7.9, 11.3]x |
| 10 | Warm-start QAOA p=2 | 0.0091 [0.0026, 0.0306] | 10.9 [3.5, 33.4]x |
| 12 | QAOA p=1 | 0.0015 [0.0012, 0.0019] | 5.8 [4.6, 7.5]x |
| 12 | QAOA p=2 | 0.0023 [0.0017, 0.0031] | 9.0 [6.7, 12.5]x |
| 12 | QAOA p=3 | 0.0037 [0.0025, 0.0057] | 14.7 [10.0, 22.7]x |
| 12 | QAOA-CVaR p=2 | 0.0032 [0.0025, 0.0042] | 13.0 [10.1, 17.0]x |
| 12 | Warm-start QAOA p=2 | 0.0032 [0.0010, 0.0097] | 13.3 [4.3, 38.6]x |

## 3. Paired comparisons (same instances)

Positive = the first method is better. Quality differences are in quality units; enrichment differences are log2 ratios (+1 = twice as likely to measure an optimum). p = two-sided Wilcoxon signed-rank test (blank when fewer than 5 pairs differ).

| Junctions | Comparison | Mean difference [95% CI] | p | Wins / losses |
|---|---|---|---|---|
| 4 | QAOA p=3 vs random sampling (quality) | 0.000 [0.000, 0.000] |  | 0 / 0 |
| 6 | QAOA p=3 vs random sampling (quality) | 0.000 [0.000, 0.000] |  | 0 / 0 |
| 8 | QAOA p=3 vs random sampling (quality) | 0.000 [0.000, 0.000] |  | 0 / 0 |
| 10 | QAOA p=3 vs random sampling (quality) | 0.010 [0.006, 0.015] | 1.53e-05 | 17 / 0 |
| 12 | QAOA p=3 vs random sampling (quality) | 0.019 [0.012, 0.027] | 9.54e-07 | 21 / 0 |
| 4 | QAOA p=3 vs simulated annealing (quality) | 0.000 [0.000, 0.000] |  | 0 / 0 |
| 6 | QAOA p=3 vs simulated annealing (quality) | 0.000 [0.000, 0.000] |  | 0 / 0 |
| 8 | QAOA p=3 vs simulated annealing (quality) | 0.000 [0.000, 0.000] |  | 0 / 0 |
| 10 | QAOA p=3 vs simulated annealing (quality) | 0.000 [0.000, 0.000] |  | 0 / 0 |
| 12 | QAOA p=3 vs simulated annealing (quality) | -0.000 [-0.001, 0.000] |  | 0 / 1 |
| 4 | QAOA p=3 vs p=1 (log2 enrichment) | 0.394 [0.295, 0.502] | 1.73e-06 | 30 / 0 |
| 6 | QAOA p=3 vs p=1 (log2 enrichment) | 0.623 [0.480, 0.795] | 1.73e-06 | 30 / 0 |
| 8 | QAOA p=3 vs p=1 (log2 enrichment) | 0.937 [0.750, 1.133] | 1.73e-06 | 30 / 0 |
| 10 | QAOA p=3 vs p=1 (log2 enrichment) | 1.382 [1.128, 1.656] | 1.73e-06 | 30 / 0 |
| 12 | QAOA p=3 vs p=1 (log2 enrichment) | 1.332 [1.055, 1.636] | 1.86e-09 | 30 / 0 |
| 4 | CVaR-QAOA vs plain, p=2 (log2 enrichment) | 0.137 [0.034, 0.225] | 0.00237 | 24 / 5 |
| 6 | CVaR-QAOA vs plain, p=2 (log2 enrichment) | 0.427 [0.336, 0.529] | 3.79e-06 | 28 / 0 |
| 8 | CVaR-QAOA vs plain, p=2 (log2 enrichment) | 0.675 [0.496, 0.889] | 2.61e-08 | 29 / 1 |
| 10 | CVaR-QAOA vs plain, p=2 (log2 enrichment) | 0.547 [0.414, 0.687] | 3.73e-09 | 29 / 1 |
| 12 | CVaR-QAOA vs plain, p=2 (log2 enrichment) | 0.526 [0.330, 0.706] | 2.11e-05 | 24 / 5 |
| 4 | Warm-start vs plain, p=2 (log2 enrichment) | 1.027 [0.585, 1.383] | 0.00276 | 27 / 3 |
| 6 | Warm-start vs plain, p=2 (log2 enrichment) | 1.433 [0.667, 2.086] | 0.00171 | 23 / 7 |
| 8 | Warm-start vs plain, p=2 (log2 enrichment) | 0.962 [-0.470, 2.242] | 0.529 | 21 / 9 |
| 10 | Warm-start vs plain, p=2 (log2 enrichment) | 0.765 [-0.845, 2.359] | 0.67 | 18 / 12 |
| 12 | Warm-start vs plain, p=2 (log2 enrichment) | 0.553 [-1.074, 2.147] | 0.598 | 17 / 13 |

## 4. Scaling with problem size

Fit of mean runtime to `time = a * 2^(k * junctions)`:

| Method | k | growth per extra junction | R² |
|---|---|---|---|
| Brute force (exact) | 0.33 | x1.26 | 0.96 |
| Simulated annealing | 0.17 | x1.13 | 0.98 |
| QAOA p=1 | 0.05 | x1.04 | 0.06 |
| QAOA p=3 | 0.15 | x1.11 | 0.88 |
| QAOA-CVaR p=2 | 0.14 | x1.10 | 0.94 |
| Warm-start QAOA p=2 | 0.12 | x1.09 | 0.92 |

Annealing time grows roughly linearly with the number of junctions, while state-vector simulation of QAOA (and brute force) grows exponentially: that is the simulation cost, not a property of real quantum hardware.