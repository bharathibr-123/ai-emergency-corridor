"""Summarise every run saved in docs/hardware/ into one Markdown table (real hardware and noise-model runs kept apart).

    python -m optimizer.hardware_report            # writes docs/hardware/SUMMARY.md
"""
from __future__ import annotations

import json
from pathlib import Path

HW = Path(__file__).resolve().parent.parent / "docs" / "hardware"


def load(folder: Path = HW) -> list[dict]:
    runs = []
    for f in sorted(folder.glob("*.json")):
        r = json.loads(f.read_text())
        r["_file"] = f.name
        runs.append(r)
    return runs


def row(r: dict) -> str:
    m, meta = r["metrics"], r["meta"]
    es = meta.get("error_suppression", {})
    tags = [k for k, v in (("readout-mitigation", es.get("readout_mitigation")), ("DD", es.get("dynamical_decoupling")),
                           ("twirling", es.get("twirling"))) if v] or ["none"]
    mit = r.get("metrics_readout_mitigated")
    cell = f"{m['p_optimum']:.3f}" + (f" → {mit['p_optimum']:.3f} (mitigated)" if mit else "")
    hc = r.get("hardware_circuit") or {}
    return (f"| {meta['backend']} | {meta['junctions']} | {meta['p']} | {meta['shots']} | {', '.join(tags)} | "
            f"{hc.get('depth', '')} / {hc.get('two_qubit_gates', '')} | {m['p_optimum_random']:.3f} / {m['p_optimum_ideal']:.3f} / {cell} | "
            f"{m['hellinger_fidelity']:.3f} | {'yes' if m['found_optimum'] else 'no'} |")


def summary(runs: list[dict]) -> str:
    head = ["| Device | Qubits | p | Shots | Error suppression | Chip depth / 2-qubit gates | P(optimum): random / ideal / run | Fidelity | Optimum found |",
            "|---|---|---|---|---|---|---|---|---|"]
    out = ["# Hardware and noise-model runs\n"]
    for title, kind in (("Real IBM quantum hardware", "REAL"), ("Noise-model simulations (NOT real hardware)", "noise-model")):
        sel = [r for r in runs if r["meta"]["kind"].startswith(kind)]
        out.append(f"## {title}\n")
        out += head + [row(r) for r in sel] if sel else ["No runs yet."]
        out.append("")
    return "\n".join(out)


def main():
    text = summary(load())
    (HW / "SUMMARY.md").write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
