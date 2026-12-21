"""Honest background dispatcher: a bounded, de-duplicating thread pool.

There is no Celery here anymore (it was never wired up). Work is submitted
to a small local thread pool; the APScheduler tick in main.py is the real
periodic driver.

Bounds: at most MAX_PENDING jobs may be queued/running; beyond that,
dispatch raises QueueFull instead of growing memory without limit.
Single-flight: dispatching the same enrichment report, the same city
clustering, or a second pipeline tick while one is in flight returns the
existing future instead of queueing duplicate work.
"""
import concurrent.futures
import threading

from tasks import enrich_report_task, run_clustering_task, run_pipeline_tick

MAX_PENDING = 100
_thread_pool = concurrent.futures.ThreadPoolExecutor(max_workers=4)
_slots = threading.BoundedSemaphore(MAX_PENDING)
_lock = threading.Lock()
_in_flight = {}


class QueueFull(RuntimeError):
    """Raised when the bounded dispatch queue is saturated."""


def _dispatch(key, fn, *args):
    with _lock:
        existing = _in_flight.get(key)
        if existing is not None and not existing.done():
            return existing
        if not _slots.acquire(blocking=False):
            raise QueueFull("ML dispatch queue is full; try again later.")
        try:
            future = _thread_pool.submit(fn, *args)
        except BaseException:
            _slots.release()
            raise
        _in_flight[key] = future

    def _cleanup(_future, _key=key):
        with _lock:
            if _in_flight.get(_key) is _future:
                del _in_flight[_key]
        _slots.release()

    future.add_done_callback(_cleanup)
    return future


def dispatch_enrichment(report_id: str):
    """Queue report enrichment without blocking the caller (single-flight)."""
    return _dispatch(("enrich", str(report_id)), enrich_report_task, report_id)


def dispatch_clustering(city: str = "Karachi"):
    """Queue a single-city clustering run (single-flight per city)."""
    return _dispatch(("cluster", str(city).lower()), run_clustering_task, city)


def dispatch_pipeline_tick():
    """Queue a full scheduled tick (single-flight)."""
    return _dispatch(("pipeline",), run_pipeline_tick)


if __name__ == "__main__":
    print("[ThermaX Task Worker] ThreadPool dispatcher ready.")
    print("[ThermaX Task Worker] Periodic ticks run inside the ML service via APScheduler.")
