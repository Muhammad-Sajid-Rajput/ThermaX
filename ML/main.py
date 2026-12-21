"""ThermaX ML microservice — Phase 4.

- APScheduler (in FastAPI lifespan) runs the full pipeline tick every
  PIPELINE_INTERVAL_MINUTES: enrich pending → QC → DBSCAN per city →
  atomic hotspot replacement.
- Every endpoint except /health requires the shared service key
  (X-Service-Key header) whenever ML_SERVICE_KEY is configured.
- In-memory sliding-window rate limit: 100 req/min per IP → 429.
- JSON body guard: payloads over ML_MAX_BODY_BYTES → 413.
"""
import os
import importlib
import hmac
import time
from contextlib import asynccontextmanager
from typing import List, Optional

from config import (
    CITY_NAMES,
    ENV_NAME,
    ML_ALLOW_OPEN,
    ML_MAX_BODY_BYTES,
    ML_MIN_KEY_LENGTH,
    ML_RATE_LIMIT_PER_MINUTE,
    ML_SERVICE_KEY,
    PIPELINE_INTERVAL_MINUTES,
    PORT,
)
from services.gee_service import gee_service
from services.clustering_service import run_dbscan_clustering
from services.fusion_service import calculate_fusion_score
from worker import QueueFull, dispatch_enrichment, dispatch_clustering, dispatch_pipeline_tick

try:
    fastapi_mod = importlib.import_module("fastapi")
    pydantic_mod = importlib.import_module("pydantic")
    FastAPI = fastapi_mod.FastAPI
    BackgroundTasks = fastapi_mod.BackgroundTasks
    Depends = fastapi_mod.Depends
    Request = fastapi_mod.Request
    HTTPException = fastapi_mod.exceptions.HTTPException
    JSONResponse = fastapi_mod.responses.JSONResponse
    BaseModel = pydantic_mod.BaseModel
    Field = pydantic_mod.Field
except Exception:
    FastAPI = None

# ── in-memory sliding-window rate limiter (per client IP) ──
_rate_buckets: dict = {}


def _rate_limit_ok(client_ip: str) -> bool:
    now = time.monotonic()
    window_start = now - 60.0
    bucket = _rate_buckets.get(client_ip)
    if bucket is None:
        bucket = []
        _rate_buckets[client_ip] = bucket
    # Drop timestamps outside the window (in place, cheap for small buckets).
    while bucket and bucket[0] <= window_start:
        bucket.pop(0)
    if len(bucket) >= ML_RATE_LIMIT_PER_MINUTE:
        return False
    bucket.append(now)
    # Opportunistic cleanup so idle IPs don't accumulate forever.
    if len(_rate_buckets) > 10000:
        _rate_buckets.clear()
    return True


if FastAPI:
    @asynccontextmanager
    async def lifespan(app):
        # Fail fast before doing any work: production must never boot with
        # open ML endpoints. Controlled test/development behavior (open
        # endpoints) is preserved.
        if ML_SERVICE_KEY and len(ML_SERVICE_KEY) < ML_MIN_KEY_LENGTH:
            raise RuntimeError(
                f"FATAL: ML_SERVICE_KEY is shorter than {ML_MIN_KEY_LENGTH} "
                "characters — refusing to boot with a weak service key."
            )
        if ML_SERVICE_KEY:
            print("[ML] Service-key auth enabled on /enrich, /cluster, /fuse.")
        elif ML_ALLOW_OPEN:
            print("[ML] WARNING: ML_ALLOW_OPEN=true and no ML_SERVICE_KEY — endpoints are open.")
        else:
            # Fail closed in every environment: open endpoints require the
            # explicit ML_ALLOW_OPEN=true opt-in (local development only).
            raise RuntimeError(
                "FATAL: ML_SERVICE_KEY is not set — refusing to boot with "
                "open ML endpoints. Set ML_SERVICE_KEY, or ML_ALLOW_OPEN=true "
                "for local development only."
            )
        # The real scheduler: a boring, working APScheduler tick.
        # First tick 60s after boot (lets the service settle), then every
        # PIPELINE_INTERVAL_MINUTES. Imported lazily like everything else.
        scheduler = None
        try:
            apsched = importlib.import_module("apscheduler.schedulers.background")
            scheduler = apsched.BackgroundScheduler()
            scheduler.add_job(
                _scheduled_tick,
                "interval",
                minutes=PIPELINE_INTERVAL_MINUTES,
                next_run_time=_next_run_time(60),
                id="thermax-pipeline-tick",
                max_instances=1,
                coalesce=True,
            )
            scheduler.start()
            print(
                f"[ML] APScheduler started: pipeline tick every "
                f"{PIPELINE_INTERVAL_MINUTES} min."
            )
        except Exception as exc:
            print(f"[ML] Scheduler failed to start ({exc}); /cluster/run still works.")
        yield
        if scheduler is not None:
            scheduler.shutdown(wait=False)

    _is_production = ENV_NAME == "production"
    app = FastAPI(
        title="ThermaX ML Microservice API",
        version="1.0.0",
        lifespan=lifespan,
        docs_url=None if _is_production else "/docs",
        redoc_url=None if _is_production else "/redoc",
        openapi_url=None if _is_production else "/openapi.json",
    )

    # ── body-size guard: 413 before the app ever parses a huge payload ──
    @app.middleware("http")
    async def body_size_guard(request: Request, call_next):
        if request.url.path != "/health":
            declared = request.headers.get("content-length")
            if declared is not None:
                try:
                    declared_length = int(declared)
                except ValueError:
                    return JSONResponse(
                        status_code=400,
                        content={"error": "Invalid Content-Length"},
                    )
                if declared_length < 0:
                    return JSONResponse(
                        status_code=400,
                        content={"error": "Invalid Content-Length"},
                    )
                if declared_length > ML_MAX_BODY_BYTES:
                    return JSONResponse(
                        status_code=413,
                        content={"error": "Payload too large"},
                    )
            else:
                # Chunked / unknown length: count while reading.
                total = 0
                original_receive = request._receive

                async def counting_receive():
                    nonlocal total
                    message = await original_receive()
                    chunk = message.get("body", b"")
                    total += len(chunk)
                    if total > ML_MAX_BODY_BYTES:
                        raise _BodyTooLarge()
                    return message

                request._receive = counting_receive
                try:
                    return await call_next(request)
                except _BodyTooLarge:
                    return JSONResponse(
                        status_code=413, content={"error": "Payload too large"}
                    )
        return await call_next(request)

    # ── rate limiting: 429 past ML_RATE_LIMIT_PER_MINUTE per IP ──
    @app.middleware("http")
    async def rate_limit_middleware(request: Request, call_next):
        if request.url.path not in ("/health", "/docs", "/openapi.json"):
            client_ip = request.client.host if request.client else "unknown"
            if not _rate_limit_ok(client_ip):
                return JSONResponse(
                    status_code=429,
                    content={"error": "Rate limit exceeded. Try again in a minute."},
                )
        return await call_next(request)

    def _require_service_key(request: Request):
        """Shared-secret auth for backend→ML calls.

        Boot refuses to start without a key unless ML_ALLOW_OPEN=true was
        set explicitly, so a missing key here means that opt-in. /health
        is public.
        """
        if not ML_SERVICE_KEY:
            return
        presented = request.headers.get("x-service-key", "")
        if not hmac.compare_digest(presented, ML_SERVICE_KEY):
            raise HTTPException(status_code=401, detail="Invalid service key")

    class ReportPoint(BaseModel):
        id: str = Field(min_length=1, max_length=64)
        lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
        lng: float = Field(ge=-180, le=180, allow_inf_nan=False)
        temp: Optional[float] = Field(default=None, ge=-50, le=70, allow_inf_nan=False)

    class ClusterRequest(BaseModel):
        reports: List[ReportPoint] = Field(max_length=2000)

    class FusionRequest(BaseModel):
        severityLevel: float = Field(allow_inf_nan=False)
        heatIndexC: Optional[float] = Field(default=None, allow_inf_nan=False)
        satelliteLSTC: Optional[float] = Field(default=None, allow_inf_nan=False)

    @app.get("/health")
    def health_check():
        return {"status": "OK", "service": "ThermaX ML Microservice", "version": "1.0.0", "geeAvailable": gee_service.gee_available}

    @app.post("/enrich/report/{report_id}", dependencies=[Depends(_require_service_key)])
    def enrich_report(report_id: str):
        if not report_id or len(report_id) > 64:
            raise HTTPException(status_code=400, detail="Invalid report id")
        try:
            dispatch_enrichment(report_id)
        except QueueFull:
            raise HTTPException(status_code=503, detail="ML queue is full; try again later")
        return {"message": f"Enrichment pipeline task queued for report {report_id}", "reportId": report_id, "status": "QUEUED"}

    @app.post("/cluster", dependencies=[Depends(_require_service_key)])
    def execute_clustering(req: ClusterRequest):
        points = [p.model_dump() if hasattr(p, "model_dump") else p.dict() for p in req.reports]
        clusters = run_dbscan_clustering(points)  # computed once, reused
        return {"totalPoints": len(points), "clusterCount": len(clusters), "clusters": clusters}

    @app.post("/cluster/run", dependencies=[Depends(_require_service_key)])
    def run_scheduled_clustering(city: Optional[str] = None):
        try:
            if city:
                canonical = next(
                    (name for name in CITY_NAMES if name.lower() == city.strip().lower()),
                    None,
                )
                if canonical is None:
                    raise HTTPException(status_code=400, detail="Unknown city")
                dispatch_clustering(canonical)
                return {"message": f"Clustering task queued for {canonical}", "status": "QUEUED"}
            dispatch_pipeline_tick()
        except QueueFull:
            raise HTTPException(status_code=503, detail="ML queue is full; try again later")
        return {"message": "Full pipeline tick queued (all cities)", "status": "QUEUED"}

    @app.post("/fuse", dependencies=[Depends(_require_service_key)])
    def execute_fusion(req: FusionRequest):
        try:
            return calculate_fusion_score(req.severityLevel, req.heatIndexC, req.satelliteLSTC)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))


class _BodyTooLarge(Exception):
    """Internal signal: chunked body exceeded ML_MAX_BODY_BYTES."""


def _next_run_time(delay_seconds: int):
    import datetime
    return datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(seconds=delay_seconds)


def _scheduled_tick():
    """APScheduler target: one full pipeline tick, never raising."""
    try:
        from tasks import run_pipeline_tick
        summary = run_pipeline_tick()
        failed_cities = [c for c, s in summary.get("cities", {}).items() if s.get("status") != "COMPLETED"]
        print(f"[ML] tick done: enrichment={summary.get('enrichment')}, failed_cities={failed_cities}")
    except Exception as exc:
        print(f"[ML] scheduled tick failed: {exc}")


if __name__ == "__main__":
    try:
        uvicorn = importlib.import_module("uvicorn")
        is_prod = os.getenv("ENV_NAME", "").lower() == "production" or os.getenv("NODE_ENV", "").lower() == "production"
        uvicorn.run("main:app", host="0.0.0.0", port=PORT, reload=not is_prod)
    except Exception as err:
        print(f"[ML Microservice] Error starting uvicorn server: {err}")
        print("[ML Microservice] Run 'pip install -r requirements.txt' to install dependencies.")
