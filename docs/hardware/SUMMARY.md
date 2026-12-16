# Hardware and noise-model runs

## Real IBM quantum hardware

No runs yet.

## Noise-model simulations (NOT real hardware)

| Device | Qubits | p | Shots | Error suppression | Chip depth / 2-qubit gates | P(optimum): random / ideal / run | Fidelity | Optimum found |
|---|---|---|---|---|---|---|---|---|
| fake_sherbrooke | 5 | 1 | 4000 | none | 62 / 11 | 0.031 / 0.131 / 0.122 | 0.991 | yes |
| fake_sherbrooke | 5 | 2 | 4000 | none | 102 / 25 | 0.031 / 0.135 / 0.120 | 0.974 | yes |
| fake_sherbrooke | 5 | 3 | 4000 | none | 196 / 37 | 0.031 / 0.141 / 0.110 | 0.974 | yes |
| fake_sherbrooke | 7 | 2 | 4000 | none | 204 / 53 | 0.008 / 0.021 / 0.021 | 0.968 | yes |
| fake_sherbrooke | 5 | 2 | 8000 | none | 102 / 25 | 0.031 / 0.135 / 0.115 → 0.121 (mitigated) | 0.977 | yes |
