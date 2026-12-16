# Cost of simulating QAOA on a classical computer

| Qubits | One QAOA layer (ms) | State vector (MB) |
|---|---|---|
| 8 | 0.1 | 0.00 |
| 10 | 0.1 | 0.02 |
| 12 | 0.3 | 0.07 |
| 14 | 1.4 | 0.26 |
| 16 | 8.6 | 1.05 |
| 18 | 49.9 | 4.19 |
| 20 | 218.4 | 16.78 |

Fit: time = a * 2^(1.01 n), R² = 0.973. Every extra qubit multiplies simulation time by about 2.02 and doubles the memory; at 30 qubits the state vector alone needs 16 GB.