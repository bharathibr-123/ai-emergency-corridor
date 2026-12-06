Mean over 10 random rush-hour instances per size (ratio 1.00 = optimal; 'opt%' = share of instances solved exactly).

| Junctions | Method | Mean ratio | Optimal found | Ambulance served | Mean time (ms) | P(measure optimum) | x better than guessing |
|---|---|---|---|---|---|---|---|
| 4 | Brute force (exact) | 1.000 | 100% | 100% | 0.1 |  |  |
| 4 | Fixed-time (keep current) | 0.584 | 10% | 60% | 0.0 |  |  |
| 4 | Greedy (independent junctions) | 0.939 | 50% | 100% | 0.0 |  |  |
| 4 | Greedy + local search | 1.000 | 100% | 100% | 0.0 |  |  |
| 4 | Simulated annealing | 1.000 | 100% | 100% | 11.8 |  |  |
| 4 | Random sampling (same shots) | 1.000 | 100% | 100% | 0.1 |  |  |
| 4 | QAOA p=1 | 1.000 | 100% | 100% | 269.8 | 0.1962 | 2.8x |
| 4 | QAOA p=2 | 1.000 | 100% | 100% | 897.8 | 0.2233 | 3.2x |
| 4 | QAOA p=3 | 1.000 | 100% | 100% | 1032.8 | 0.2837 | 4.2x |
| 6 | Brute force (exact) | 1.000 | 100% | 100% | 0.1 |  |  |
| 6 | Fixed-time (keep current) | 0.594 | 10% | 60% | 0.0 |  |  |
| 6 | Greedy (independent junctions) | 0.944 | 50% | 100% | 0.0 |  |  |
| 6 | Greedy + local search | 0.986 | 70% | 100% | 0.0 |  |  |
| 6 | Simulated annealing | 1.000 | 100% | 100% | 20.8 |  |  |
| 6 | Random sampling (same shots) | 1.000 | 100% | 100% | 0.2 |  |  |
| 6 | QAOA p=1 | 1.000 | 100% | 100% | 282.3 | 0.0458 | 2.9x |
| 6 | QAOA p=2 | 1.000 | 100% | 100% | 1003.8 | 0.0556 | 3.6x |
| 6 | QAOA p=3 | 1.000 | 100% | 100% | 1148.7 | 0.0811 | 5.2x |
| 8 | Brute force (exact) | 1.000 | 100% | 100% | 0.2 |  |  |
| 8 | Fixed-time (keep current) | 0.647 | 0% | 70% | 0.0 |  |  |
| 8 | Greedy (independent junctions) | 0.936 | 50% | 100% | 0.0 |  |  |
| 8 | Greedy + local search | 0.983 | 70% | 100% | 0.0 |  |  |
| 8 | Simulated annealing | 1.000 | 100% | 100% | 26.1 |  |  |
| 8 | Random sampling (same shots) | 1.000 | 100% | 100% | 0.2 |  |  |
| 8 | QAOA p=1 | 1.000 | 100% | 100% | 354.5 | 0.0131 | 3.4x |
| 8 | QAOA p=2 | 1.000 | 100% | 100% | 1146.4 | 0.0167 | 4.3x |
| 8 | QAOA p=3 | 1.000 | 100% | 100% | 1309.1 | 0.0315 | 8.1x |
| 10 | Brute force (exact) | 1.000 | 100% | 100% | 0.2 |  |  |
| 10 | Fixed-time (keep current) | 0.431 | 0% | 30% | 0.0 |  |  |
| 10 | Greedy (independent junctions) | 0.926 | 50% | 100% | 0.0 |  |  |
| 10 | Greedy + local search | 0.991 | 80% | 100% | 0.0 |  |  |
| 10 | Simulated annealing | 1.000 | 100% | 100% | 27.2 |  |  |
| 10 | Random sampling (same shots) | 0.992 | 60% | 100% | 0.3 |  |  |
| 10 | QAOA p=1 | 1.000 | 100% | 100% | 511.5 | 0.0048 | 4.9x |
| 10 | QAOA p=2 | 0.998 | 90% | 100% | 1371.9 | 0.0071 | 7.3x |
| 10 | QAOA p=3 | 1.000 | 100% | 100% | 1499.3 | 0.0160 | 16.3x |
| 12 | Brute force (exact) | 1.000 | 100% | 100% | 0.5 |  |  |
| 12 | Fixed-time (keep current) | 0.726 | 0% | 80% | 0.0 |  |  |
| 12 | Greedy (independent junctions) | 0.946 | 10% | 100% | 0.0 |  |  |
| 12 | Greedy + local search | 0.970 | 30% | 100% | 0.1 |  |  |
| 12 | Simulated annealing | 1.000 | 100% | 100% | 34.9 |  |  |
| 12 | Random sampling (same shots) | 0.978 | 40% | 100% | 0.3 |  |  |
| 12 | QAOA p=1 | 0.998 | 80% | 100% | 711.1 | 0.0014 | 5.8x |
| 12 | QAOA p=2 | 0.996 | 60% | 100% | 1810.8 | 0.0022 | 9.0x |
| 12 | QAOA p=3 | 1.000 | 100% | 100% | 2345.1 | 0.0043 | 17.6x |