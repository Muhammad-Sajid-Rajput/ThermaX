"""Security regression tests: fail-closed boot and input bounds.

- Booting without ML_SERVICE_KEY raises in every environment unless
  ML_ALLOW_OPEN=true was set explicitly.
- A short service key refuses to boot.
- /cluster input is bounded and range-checked; unknown cities are refused;
  the worker queue de-duplicates in-flight work.
"""
import asyncio
import os
import subprocess
import sys
import threading

import pytest

LONG_KEY = "test-service-key-with-enough-length"


def _run_lifespan(app_module):
    async def _go():
        async with app_module.lifespan(app_module.app):
            pass

    return asyncio.run(_go())


def test_production_boot_without_key_raises(monkeypatch):
    import main as app_module

    monkeypatch.setattr(app_module, "ML_SERVICE_KEY", "")
    monkeypatch.setattr(app_module, "ML_ALLOW_OPEN", False)
    monkeypatch.setattr(app_module, "ENV_NAME", "production")
    with pytest.raises(RuntimeError, match="ML_SERVICE_KEY"):
        _run_lifespan(app_module)


def test_development_boot_without_key_raises_without_explicit_opt_in(monkeypatch):
    import main as app_module

    monkeypatch.setattr(app_module, "ML_SERVICE_KEY", "")
    monkeypatch.setattr(app_module, "ML_ALLOW_OPEN", False)
    monkeypatch.setattr(app_module, "ENV_NAME", "development")
    with pytest.raises(RuntimeError, match="ML_ALLOW_OPEN"):
        _run_lifespan(app_module)


def test_boot_without_key_allowed_only_with_ml_allow_open(monkeypatch):
    import main as app_module

    monkeypatch.setattr(app_module, "ML_SERVICE_KEY", "")
    monkeypatch.setattr(app_module, "ML_ALLOW_OPEN", True)
    monkeypatch.setattr(app_module, "ENV_NAME", "development")
    _run_lifespan(app_module)


def test_boot_with_short_key_raises(monkeypatch):
    import main as app_module

    monkeypatch.setattr(app_module, "ML_SERVICE_KEY", "short")
    monkeypatch.setattr(app_module, "ML_ALLOW_OPEN", False)
    monkeypatch.setattr(app_module, "ENV_NAME", "production")
    with pytest.raises(RuntimeError, match="shorter"):
        _run_lifespan(app_module)


def test_production_boot_with_key_is_allowed(monkeypatch):
    import main as app_module

    monkeypatch.setattr(app_module, "ML_SERVICE_KEY", LONG_KEY)
    monkeypatch.setattr(app_module, "ML_ALLOW_OPEN", False)
    monkeypatch.setattr(app_module, "ENV_NAME", "production")
    _run_lifespan(app_module)


def test_docs_disabled_in_production():
    env = {**os.environ, "ENV": "production", "ML_SERVICE_KEY": LONG_KEY}
    env.pop("ML_ALLOW_OPEN", None)
    out = subprocess.run(
        [sys.executable, "-c", "import main; print(main.app.docs_url, main.app.openapi_url)"],
        cwd=os.path.join(os.path.dirname(__file__), ".."),
        env=env,
        capture_output=True,
        text=True,
        timeout=60,
    )
    assert out.returncode == 0, out.stderr
    assert out.stdout.strip().endswith("None None")


def _client(monkeypatch):
    monkeypatch.setenv("ML_SERVICE_KEY", LONG_KEY)
    import importlib

    import config
    import main

    importlib.reload(config)
    importlib.reload(main)
    main._rate_buckets.clear()
    from fastapi.testclient import TestClient

    return main, TestClient(main.app), {"X-Service-Key": LONG_KEY}


def test_cluster_input_bounds(monkeypatch):
    _main, client, headers = _client(monkeypatch)
    too_many = {"reports": [{"id": str(i), "lat": 24.86, "lng": 67.0} for i in range(2001)]}
    assert client.post("/cluster", json=too_many, headers=headers).status_code == 422
    bad_lat = {"reports": [{"id": "a", "lat": 999, "lng": 67.0}]}
    assert client.post("/cluster", json=bad_lat, headers=headers).status_code == 422
    bad_temp = {"reports": [{"id": "a", "lat": 24.86, "lng": 67.0, "temp": 500}]}
    assert client.post("/cluster", json=bad_temp, headers=headers).status_code == 422
    long_id = {"reports": [{"id": "x" * 65, "lat": 24.86, "lng": 67.0}]}
    assert client.post("/cluster", json=long_id, headers=headers).status_code == 422
    ok = {"reports": [{"id": "a", "lat": 24.86, "lng": 67.0, "temp": 41.0}]}
    assert client.post("/cluster", json=ok, headers=headers).status_code == 200


def test_cluster_run_rejects_unknown_city(monkeypatch):
    _main, client, headers = _client(monkeypatch)
    assert client.post("/cluster/run?city=../../etc", headers=headers).status_code == 400
    assert client.post("/cluster/run?city=Atlantis", headers=headers).status_code == 400


def test_invalid_content_length_is_400(monkeypatch):
    _main, client, headers = _client(monkeypatch)
    res = client.post(
        "/fuse",
        content=b'{"severityLevel": 4}',
        headers={**headers, "Content-Type": "application/json", "Content-Length": "abc"},
    )
    assert res.status_code == 400


def test_worker_single_flight_dedup(monkeypatch):
    import worker

    started = threading.Event()
    release = threading.Event()
    calls = []

    def slow(report_id):
        calls.append(report_id)
        started.set()
        release.wait(timeout=10)
        return {"ok": True}

    monkeypatch.setattr(worker, "enrich_report_task", slow)
    first = worker.dispatch_enrichment("report-1")
    assert started.wait(timeout=5)
    second = worker.dispatch_enrichment("report-1")
    assert second is first
    release.set()
    assert first.result(timeout=5) == {"ok": True}
    assert calls == ["report-1"]


def test_pop_grid_unknown_city_never_becomes_a_path():
    from services import pop_grid

    assert pop_grid.pop_density_at("../../etc/passwd", 0.0, 0.0) is None
    grid = pop_grid._load_city_grid("../../etc/passwd")
    assert grid.get("error")
