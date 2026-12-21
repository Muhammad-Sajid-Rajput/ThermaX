"""Phase 5 static population-density grid lookup (Pakistan-wide).

Looks up persons/km² at any (lat, lng) inside Pakistan:
  1. Per-city precomputed grid at ``Backend/data/pop_grids/<city-slug>.json`` when present.
  2. Country-wide 1 km WorldPop raster at ``Backend/data/pop_grids/pakistan_1km.npz``
     covering all cities, towns, and rural areas across Pakistan.

``null`` / ``NaN`` cells are outside landmass coverage (ocean / cross-border) and
return ``None`` so TVI cleanly renormalizes over the remaining components without
inventing a value.

Failure behaviour (deliberate): a missing, corrupt or unreadable grid file
never raises into the pipeline — the lookup returns ``None`` and TVI
renormalizes without the population component, honestly. The failure is
logged as a warning with the file path and the reason, so a broken grid is
visible in the logs instead of silently dropping the population component
for every hotspot. A missing per-city JSON is NOT logged: only three cities
ship one, so absence is the normal case.
"""
import json
import logging
import math
import os
import re

import numpy as np

from config import POP_GRID_DIR, CITY_SLUGS, WORLDPOP_USE_GEE

logger = logging.getLogger(__name__)

_cache = {}
_PAKISTAN_KEY = "__pakistan_1km__"


def _valid_bbox(bbox):
    """A bbox is valid when it is four finite numbers with min < max.

    Returns the bbox as a 4-tuple of floats, or None when it is missing,
    the wrong length, non-numeric, non-finite or inverted. A bad bbox
    must make the grid unusable, never crash the lookup that unpacks it.
    """
    try:
        values = [float(x) for x in bbox]
    except (TypeError, ValueError):
        return None
    if len(values) != 4:
        return None
    min_lng, min_lat, max_lng, max_lat = values
    if not all(math.isfinite(v) for v in values):
        return None
    if not (min_lng < max_lng and min_lat < max_lat):
        return None
    return (min_lng, min_lat, max_lng, max_lat)


def _load_city_grid(city_name):
    if not city_name:
        return {"error": "no city name"}
    cache_key = (POP_GRID_DIR, city_name)
    if cache_key in _cache:
        return _cache[cache_key]
    # Allowlist only: an unknown city never becomes a filesystem path.
    slug = CITY_SLUGS.get(city_name)
    if not slug or not re.fullmatch(r"[a-z0-9-]+", slug):
        grid = {"error": "city not in allowlist"}
        _cache[cache_key] = grid
        return grid
    path = os.path.join(POP_GRID_DIR, f"{slug}.json")
    # Containment: the resolved path must stay inside the grid directory.
    if os.path.commonpath([os.path.realpath(path), os.path.realpath(POP_GRID_DIR)]) != os.path.realpath(POP_GRID_DIR):
        grid = {"error": "grid path outside POP_GRID_DIR"}
        _cache[cache_key] = grid
        return grid
    try:
        with open(path, encoding="utf-8") as f:
            grid = json.load(f)
    except FileNotFoundError:
        # Only three cities ship a per-city grid; absence is normal.
        grid = {"error": "no per-city grid"}
    except (OSError, ValueError) as exc:
        logger.warning("pop_grid: per-city grid unreadable at %s: %s", path, exc)
        grid = {"error": str(exc)}
    else:
        # A present-but-malformed grid must degrade like a missing one,
        # not crash the lookup that indexes into it.
        bbox = _valid_bbox(grid.get("bbox")) if isinstance(grid, dict) else None
        rows = grid.get("rows") if isinstance(grid, dict) else None
        cols = grid.get("cols") if isinstance(grid, dict) else None
        values = grid.get("values") if isinstance(grid, dict) else None
        if (
            bbox is None
            or not isinstance(rows, int)
            or not isinstance(cols, int)
            or rows <= 0
            or cols <= 0
            or not isinstance(values, list)
            or len(values) != rows * cols
        ):
            logger.warning(
                "pop_grid: per-city grid at %s is malformed "
                "(bbox/rows/cols/values do not line up); ignoring it",
                path,
            )
            grid = {"error": "malformed per-city grid"}
        else:
            grid = dict(grid, bbox=bbox)
    _cache[cache_key] = grid
    return grid


def _load_pakistan_grid():
    cache_key = (POP_GRID_DIR, _PAKISTAN_KEY)
    if cache_key in _cache:
        return _cache[cache_key]
    path = os.path.join(POP_GRID_DIR, "pakistan_1km.npz")
    try:
        with np.load(path, allow_pickle=False) as data:
            density = data["density"]
            if not isinstance(density, np.ndarray) or density.ndim != 2:
                raise ValueError(
                    f"density is not a 2-D array (shape {getattr(density, 'shape', None)})"
                )
            bbox = _valid_bbox(data["bbox"])
            if bbox is None:
                raise ValueError("bbox is not four finite numbers with min < max")
            grid = {
                "density": density,
                "bbox": bbox,
                "rows": int(density.shape[0]),
                "cols": int(density.shape[1]),
            }
    except Exception as exc:  # noqa: BLE001 — any load failure degrades, never raises
        # Deliberately broad: a truncated/corrupt npz can raise BadZipFile,
        # IndexError (0-d array), TypeError or KeyError, none of which may
        # reach the pipeline. The population component is unavailable
        # until the file is fixed and the process restarts (load errors
        # are cached, as before).
        logger.warning("pop_grid: Pakistan grid unavailable at %s: %s", path, exc)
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
        try:
            idx = _grid_indices(city_grid["bbox"], city_grid["rows"], city_grid["cols"], lat, lng)
            if idx is not None:
                row, col = idx
                val = _clean_density(city_grid["values"][row * city_grid["cols"] + col])
                if val is not None:
                    return val
        except Exception as exc:  # noqa: BLE001 — a bad grid degrades, never raises
            logger.warning("pop_grid: per-city grid lookup failed for %s: %s", city_name, exc)

    # 2. Country-wide Pakistan 1 km WorldPop raster
    pk_grid = _load_pakistan_grid()
    if pk_grid.get("error") or "density" not in pk_grid:
        return None
    try:
        idx = _grid_indices(pk_grid["bbox"], pk_grid["rows"], pk_grid["cols"], lat, lng)
        if idx is None:
            return None
        row, col = idx
        return _clean_density(pk_grid["density"][row, col])
    except Exception as exc:  # noqa: BLE001 — a bad grid degrades, never raises
        logger.warning("pop_grid: Pakistan grid lookup failed: %s", exc)
        return None
