"""Phase 5 static population-density grid lookup (Pakistan-wide).

Looks up persons/km² at any (lat, lng) inside Pakistan:
  1. Per-city precomputed grid at ``Backend/data/pop_grids/<city-slug>.json`` when present.
  2. Country-wide 1 km WorldPop raster at ``Backend/data/pop_grids/pakistan_1km.npz``
     covering all cities, towns, and rural areas across Pakistan.

``null`` / ``NaN`` cells are outside landmass coverage (ocean / cross-border) and
return ``None`` so TVI cleanly renormalizes over the remaining components without
inventing a value.
"""
import json
import math
import os

import numpy as np

from config import POP_GRID_DIR, CITY_SLUGS, WORLDPOP_USE_GEE

_cache = {}
_PAKISTAN_KEY = "__pakistan_1km__"


def _load_city_grid(city_name):
    if not city_name:
        return {"error": "no city name"}
    cache_key = (POP_GRID_DIR, city_name)
    if cache_key in _cache:
        return _cache[cache_key]
    slug = CITY_SLUGS.get(city_name, city_name.lower())
    path = os.path.join(POP_GRID_DIR, f"{slug}.json")
    try:
        with open(path, encoding="utf-8") as f:
            grid = json.load(f)
    except (OSError, ValueError) as exc:
        grid = {"error": str(exc)}
    _cache[cache_key] = grid
    return grid


def _load_pakistan_grid():
    cache_key = (POP_GRID_DIR, _PAKISTAN_KEY)
    if cache_key in _cache:
        return _cache[cache_key]
    path = os.path.join(POP_GRID_DIR, "pakistan_1km.npz")
    try:
        with np.load(path, allow_pickle=False) as data:
            grid = {
                "density": data["density"],
                "bbox": tuple(float(x) for x in data["bbox"]),
                "rows": int(data["density"].shape[0]),
                "cols": int(data["density"].shape[1]),
            }
    except (OSError, ValueError, KeyError) as exc:
        grid = {"error": str(exc)}
    _cache[cache_key] = grid
    return grid


def _grid_indices(bbox, rows, cols, lat, lng):
    min_lng, min_lat, max_lng, max_lat = bbox
    if not (min_lng <= lng <= max_lng and min_lat <= lat <= max_lat):
        return None
    col = int((lng - min_lng) / (max_lng - min_lng) * cols)
    row = int((max_lat - lat) / (max_lat - min_lat) * rows)
    col = max(0, min(cols - 1, col))
    row = max(0, min(rows - 1, row))
    return row, col


def _clean_density(value):
    if value is None:
        return None
    try:
        v = float(value)
    except (TypeError, ValueError):
        return None
    return v if math.isfinite(v) and v >= 0 else None


def pop_density_at(city_name, lat, lng, allow_gee=None):
    """Persons/km² at (lat, lng) anywhere in Pakistan.

    Checks an optional live GEE WorldPop 100 m query (when ``WORLDPOP_USE_GEE``
    or ``allow_gee=True``), then the optional per-city JSON grid, then the
    Pakistan-wide 1 km WorldPop raster (``pakistan_1km.npz``). Returns ``None``
    when no grids are present or the coordinate lies outside Pakistan.
    """
    try:
        lat = float(lat)
        lng = float(lng)
    except (TypeError, ValueError):
        return None
    if not (math.isfinite(lat) and math.isfinite(lng)):
        return None

    use_gee = WORLDPOP_USE_GEE if allow_gee is None else bool(allow_gee)
    if use_gee:
        try:
            from services.gee_service import gee_service
            live_val = gee_service.get_population_density(lat, lng)
            if live_val is not None:
                return live_val
        except Exception:
            pass

    # 1. Optional per-city JSON grid
    city_grid = _load_city_grid(city_name)
    if not city_grid.get("error") and "values" in city_grid:
        idx = _grid_indices(city_grid["bbox"], city_grid["rows"], city_grid["cols"], lat, lng)
        if idx is not None:
            row, col = idx
            val = _clean_density(city_grid["values"][row * city_grid["cols"] + col])
            if val is not None:
                return val

    # 2. Country-wide Pakistan 1 km WorldPop raster
    pk_grid = _load_pakistan_grid()
    if pk_grid.get("error") or "density" not in pk_grid:
        return None
    idx = _grid_indices(pk_grid["bbox"], pk_grid["rows"], pk_grid["cols"], lat, lng)
    if idx is None:
        return None
    row, col = idx
    return _clean_density(pk_grid["density"][row, col])
