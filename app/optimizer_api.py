"""Quantum-assisted signal optimisation endpoints: run a QAOA-vs-classical comparison and keep the history."""
from __future__ import annotations

import json
import threading
import time

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from optimizer.model import build_instance
from optimizer.qaoa import MAX_QUBITS
from optimizer.runner import run_all

from . import config
from . import observability as obs
from .audit import audit
from .db import OptimizerRun, SensorObs, get_db
from .ratelimit import throttle
from .security import Principal, require_role

router = APIRouter(prefix="/api/optimizer", tags=["optimizer"])
_busy = threading.BoundedSemaphore(2)     # at most two CPU-heavy runs at once


class RunIn(BaseModel):
    junctions: int = Field(8, ge=3, le=100, description="junctions in the block; QAOA runs up to 14, classical solvers up to 100")
    ambulances: int = Field(1, ge=0, le=3)
    p: int = Field(3, ge=1, le=4, description="maximum QAOA depth (layers)")
    seed: int = Field(0, ge=0, le=1_000_000)
    variants: bool = Field(False, description="also run CVaR-QAOA and warm-start QAOA (adds a few seconds)")
    use_live_queues: bool = Field(False, description="replace the NS queue of junctions that have a camera reading")


@router.post("/run", dependencies=[Depends(throttle)])
def run(body: RunIn, request: Request, p: Principal = Depends(require_role("operator")), db: Session = Depends(get_db)):
    if body.p > config.OPT_MAX_P:
        raise HTTPException(422, f"this deployment limits QAOA depth to p <= {config.OPT_MAX_P}")
    if not _busy.acquire(blocking=False):
        raise HTTPException(503, "optimiser is busy, try again in a few seconds")
    try:
        live = {}
        if body.use_live_queues:
            for o in db.scalars(select(SensorObs).where(SensorObs.kind == "queue").order_by(SensorObs.id)):
                live[o.junction] = o.value                               # last reading per junction wins
        try:
            inst = build_instance(body.junctions, body.seed, body.ambulances, queue_obs=live)
        except ValueError as e:
            raise HTTPException(400, str(e)) from e
        t0 = time.perf_counter()
        result = run_all(inst, body.p, body.seed, qaoa=body.junctions <= min(config.OPT_MAX_QUBITS, MAX_QUBITS), variants=body.variants)
    finally:
        _busy.release()
    result["live_queues_used"] = sorted(c for c in live if c in inst.codes)
    result["params"] = body.model_dump()
    row = OptimizerRun(created_by=p.username, junctions=body.junctions, ambulances=body.ambulances, seed=body.seed,
                       result_json=json.dumps(result))
    db.add(row)
    db.flush()
    audit(db, request, "optimizer_run", target=f"run {row.id}", detail=f"n={body.junctions} ev={body.ambulances} p={body.p}")
    db.commit()
    obs.OPTIMIZER_RUNS.inc()
    result["id"] = row.id
    result["seconds"] = round(time.perf_counter() - t0, 2)
    return result


@router.get("/runs")
def runs(limit: int = 20, _: Principal = Depends(require_role("viewer")), db: Session = Depends(get_db)):
    out = []
    for r in db.scalars(select(OptimizerRun).order_by(OptimizerRun.id.desc()).limit(min(limit, 100))):
        res = json.loads(r.result_json)
        best = min(res["methods"], key=lambda m: m["cost"])
        out.append({"id": r.id, "created_at": r.created_at, "created_by": r.created_by, "junctions": r.junctions,
                    "ambulances": r.ambulances, "best_method": best["name"], "best_cost": best["cost"], "optimum": res["optimum"]})
    return out


@router.get("/runs/{rid}")
def run_detail(rid: int, _: Principal = Depends(require_role("viewer")), db: Session = Depends(get_db)):
    r = db.get(OptimizerRun, rid)
    if not r:
        raise HTTPException(404, "run not found")
    return {"id": r.id, **json.loads(r.result_json)}
