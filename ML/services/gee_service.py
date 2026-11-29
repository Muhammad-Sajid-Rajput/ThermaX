"""Google Earth Engine satellite metrics.

Data-integrity rule: this module NEVER invents LST/NDVI values. When Earth
Engine is unavailable (no credentials, no network, query failure), it returns
an explicit "unavailable" payload with null measurements, and downstream
fusion excludes the satellite term.
"""
import os
import json
import math
import datetime
import importlib
import threading
from config import GEE_PROJECT_ID, WORLDPOP_GEE_YEAR

# Credentials: set GOOGLE_APPLICATION_CREDENTIALS to the GEE service-account
# JSON key path (Secure Vault -> env). ee.Initialize() picks it up via
# google.auth.default(); without it, the service reports "unavailable".
UNAVAILABLE = {
    "status": "unavailable",
    "isSynthetic": False,
    "lst": None,
    "ndvi": None,
    "landCover": None,
    "uhiClassification": None,
    "geeTileId": None,
    "source": "MODIS Terra LST (Google Earth Engine)",
}

_TIMEOUT = object()


def _call_with_timeout(fn, timeout_s=8.0):
    box = {}

    def _target():
        try:
            box["value"] = fn()
        except Exception as exc:  # noqa: BLE001 - converted to UNAVAILABLE below
            box["error"] = exc

    t = threading.Thread(target=_target, daemon=True)
    t.start()
    t.join(timeout_s)
    if t.is_alive():
        return _TIMEOUT  # sentinel -> caller maps to honest UNAVAILABLE
    if "error" in box:
        raise box["error"]
    return box.get("value")


class GEEService:
    def __init__(self):
        self.ee = None
        self.gee_available = False
        self.project_id = GEE_PROJECT_ID
        self._pop_cache = {}
        try:
            ee_mod = importlib.import_module("ee")
            # 1) Default credentials (user OAuth via `earthengine authenticate`).
            try:
                ee_mod.Initialize(project=self.project_id)
            except Exception:
                # 2) Service-account key file from GOOGLE_APPLICATION_CREDENTIALS.
                key_path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS")
                if not key_path:
                    raise
                with open(key_path, "r", encoding="utf-8") as fh:
                    email = json.load(fh)["client_email"]
                creds = ee_mod.ServiceAccountCredentials(email, key_path)
                ee_mod.Initialize(creds, project=self.project_id)
            self.ee = ee_mod
            self.gee_available = True
            print(f"[GEE Service] Initialized Earth Engine API with project: '{self.project_id}'")
        except Exception as err:
            print(f"[GEE Service] Earth Engine unavailable ({err}); satellite metrics will report 'unavailable'.")

    def extract_satellite_metrics(self, lat: float, lng: float, timeout_s: float = 8.0) -> dict:
        if self.gee_available and self.ee:
            try:
                point = self.ee.Geometry.Point([lng, lat])
                # Most recent valid daytime LST. MODIS/061/MOD11A1 is daily:
                # look back 30 days and take the newest image. An unsorted
                # .first() would return a decades-old, often masked scene.
                end = datetime.datetime.now(datetime.timezone.utc)
                start = end - datetime.timedelta(days=30)
                dataset = (
                    self.ee.ImageCollection('MODIS/061/MOD11A1')
                    .filterBounds(point)
                    .filterDate(start.strftime('%Y-%m-%d'), end.strftime('%Y-%m-%d'))
                    .select('LST_Day_1km')
                    .sort('system:time_start', False)
                )
                image = dataset.first()

                def _fetch_from_gee():
                    v = image.reduceRegion(self.ee.Reducer.mean(), point, 1000).getInfo()
                    dt = image.date().format('YYYY-MM-dd').getInfo() if v else None
                    return v, dt

                # Enforce real timeout using daemon thread (avoids hung ThreadPoolExecutor shutdown)
                res = _call_with_timeout(_fetch_from_gee, timeout_s=timeout_s)
                if res is _TIMEOUT:
                    print(f"[GEE Service] Satellite query timed out (>{timeout_s}s) for ({lat}, {lng})")
                    return dict(UNAVAILABLE)

                val, observed_date = res if res else (None, None)

                if val and val.get('LST_Day_1km') is not None:
                    lst_c = round(val['LST_Day_1km'] * 0.02 - 273.15, 1)
                    return {
                        "status": "ok",
                        "isSynthetic": False,
                        "lst": lst_c,
                        "ndvi": None,
                        "landCover": None,
                        "uhiClassification": self._classify(lst_c),
                        "geeTileId": f"MOD11A1_{lat:.4f}_{lng:.4f}",
                        "observedAt": observed_date,
                        "source": "MODIS Terra LST (Google Earth Engine)",
                    }
            except Exception as e:
                print(f"[GEE Service] Satellite query failed: {e}")

        return dict(UNAVAILABLE)

    def get_population_density(
        self,
        lat: float,
        lng: float,
        year: int | None = None,
        timeout_s: float = 8.0,
    ) -> float | None:
        """Estimate persons/km² at (lat, lng) from GEE WorldPop/GP/100m/R2025A/v1/pop.

        Sums 100 m pixel counts within a 1 km² circular buffer (r = 564.19 m).
        Returns None when GEE is unavailable, times out, or returns non-positive/null.
        """
        if not (self.gee_available and self.ee):
            return None
        try:
            lat_f = float(lat)
            lng_f = float(lng)
        except (TypeError, ValueError):
            return None
        if not (math.isfinite(lat_f) and math.isfinite(lng_f)):
            return None

        target_year = min(2030, max(2015, int(year if year is not None else WORLDPOP_GEE_YEAR)))
        cache_key = (round(lat_f, 2), round(lng_f, 2), target_year)
        if cache_key in self._pop_cache:
            return self._pop_cache[cache_key]

        try:
            point = self.ee.Geometry.Point([lng_f, lat_f])
            region = point.buffer(564.19)  # pi * 0.56419^2 ≈ 1.0 km²
            image = (
                self.ee.ImageCollection("WorldPop/GP/100m/R2025A/v1/pop")
                .filter(self.ee.Filter.eq("country", "PAK"))
                .filter(self.ee.Filter.eq("year", target_year))
                .first()
            )

            def _fetch():
                return image.reduceRegion(self.ee.Reducer.sum(), region, 100).getInfo()

            res = _call_with_timeout(_fetch, timeout_s=timeout_s)
            if res is _TIMEOUT or not isinstance(res, dict):
                return None

            raw = res.get("population")
            if raw is None:
                return None
            val = float(raw)
            if not math.isfinite(val) or val <= 0:
                return None
            density = round(val, 1)
            self._pop_cache[cache_key] = density
            return density
        except Exception as e:
            print(f"[GEE Service] Population density query failed: {e}")
            return None

    @staticmethod
    def _classify(lst_c: float) -> str:
        if lst_c >= 44.0:
            return "Extreme UHI"
        if lst_c >= 41.0:
            return "Strong UHI"
        return "No significant UHI"


gee_service = GEEService()
