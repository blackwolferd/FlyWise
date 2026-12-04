"""Airport weather.

Live: Open-Meteo forecast API (free, no API key) for all airports in one request.
Fallback: deterministic sample weather when there is no internet.
"""
import datetime as dt
import time

from .data import AIRPORTS, AP
from .util import TTLCache, http_json, seeded

_cache = TTLCache()
_last_error = {"t": 0}

CODES = {0: "Clear", 1: "Mostly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Freezing fog",
         51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle", 56: "Freezing drizzle", 57: "Freezing drizzle",
         61: "Light rain", 63: "Rain", 65: "Heavy rain", 66: "Freezing rain", 67: "Freezing rain",
         71: "Light snow", 73: "Snow", 75: "Heavy snow", 77: "Snow grains", 80: "Rain showers", 81: "Rain showers",
         82: "Violent rain showers", 85: "Snow showers", 86: "Heavy snow showers", 95: "Thunderstorm",
         96: "Thunderstorm with hail", 99: "Thunderstorm with heavy hail"}


def severity(code, gust_kmh=None, vis_m=None, precip_mm=None):
    """0 = no weather impact, about 1.5 = severe (thunderstorm with strong gusts and poor visibility)."""
    code = int(code or 0)
    s = 0.0
    if code in (95, 96, 99): s = 1.2
    elif code in (65, 82, 75, 86, 66, 67): s = .8
    elif code in (61, 63, 80, 81, 71, 73, 77, 85): s = .5
    elif code in (45, 48): s = .7
    elif code in (51, 53, 55, 56, 57): s = .25
    elif code == 3: s = .05
    if gust_kmh: s += max(0.0, (gust_kmh - 35) / 45)
    if vis_m is not None:
        if vis_m < 1500: s += .5
        elif vis_m < 4000: s += .2
    if precip_mm and precip_mm > 4: s += .25
    return round(min(s, 1.7), 2)


def describe(code, gust_kmh=None, vis_m=None):
    parts = [CODES.get(int(code or 0), "Cloudy")]
    if gust_kmh and gust_kmh >= 35: parts.append(f"gusts {round(gust_kmh)} km/h")
    if vis_m is not None and vis_m < 5000: parts.append(f"visibility {vis_m/1000:.1f} km")
    return ", ".join(parts)


def _fetch_all():
    lats = ",".join(f"{a['lat']:.4f}" for a in AIRPORTS)
    lons = ",".join(f"{a['lon']:.4f}" for a in AIRPORTS)
    url = ("https://api.open-meteo.com/v1/forecast?latitude=" + lats + "&longitude=" + lons +
           "&current=temperature_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,visibility"
           "&hourly=temperature_2m,precipitation,weather_code,wind_gusts_10m,visibility"
           "&timezone=GMT&forecast_days=7")
    j = http_json(url, timeout=12)
    if isinstance(j, dict):
        j = [j]
    out = {}
    for a, loc in zip(AIRPORTS, j):
        hourly = loc.get("hourly", {})
        times = hourly.get("time", [])
        hours = {}
        for i, t in enumerate(times):
            def g(k):
                arr = hourly.get(k) or []
                return arr[i] if i < len(arr) else None
            hours[t[:13]] = dict(code=g("weather_code"), gust=g("wind_gusts_10m"), vis=g("visibility"),
                                 precip=g("precipitation"), temp=g("temperature_2m"))
        cur = loc.get("current", {})
        out[a["iata"]] = dict(current=dict(code=cur.get("weather_code"), gust=cur.get("wind_gusts_10m"),
                                           wind=cur.get("wind_speed_10m"), vis=cur.get("visibility"),
                                           precip=cur.get("precipitation"), temp=cur.get("temperature_2m")),
                              hours=hours)
    return out


def all_weather():
    """Live weather for every airport, or None when Open-Meteo cannot be reached."""
    hit = _cache.get("all", 1200)
    if hit is not None:
        return hit
    if time.time() - _last_error["t"] < 120:   # don't retry a failing network on every request
        return None
    try:
        return _cache.set("all", _fetch_all())
    except Exception:
        _last_error["t"] = time.time()
        return None


def _sample(iata, utc_hour: dt.datetime):
    """Deterministic sample weather for offline use."""
    a = AP[iata]
    local = utc_hour + dt.timedelta(minutes=a["tz"])
    r = seeded("wx", iata, local.date().isoformat())
    day = r.choices(["clear", "haze", "rain", "storm"], weights=[5, 3 if iata in ("DEL", "LKO", "JAI") else 1.4, 1.6, .7])[0]
    h = local.hour
    if day == "clear": code, gust, vis = 0, 18, 10000
    elif day == "haze": code, gust, vis = (45 if h < 9 else 3), 12, (1200 if h < 9 else 5000)
    elif day == "rain": code, gust, vis = (63 if 11 <= h <= 20 else 3), 30, 6000
    else: code, gust, vis = (95 if 14 <= h <= 20 else 61), (55 if 14 <= h <= 20 else 28), (3000 if 14 <= h <= 20 else 8000)
    return dict(code=code, gust=gust, vis=vis, precip=(6 if code == 95 else 2 if code in (61, 63) else 0),
                temp=28, wind=gust * .6)


def at(iata, utc_hour: dt.datetime):
    """Weather at an airport for a given UTC hour: (record, source)."""
    w = all_weather()
    key = utc_hour.strftime("%Y-%m-%dT%H")
    if w and iata in w and key in w[iata]["hours"] and w[iata]["hours"][key]["code"] is not None:
        return w[iata]["hours"][key], "Open-Meteo (live forecast)"
    return _sample(iata, utc_hour), "sample weather"


def now(iata):
    w = all_weather()
    if w and iata in w and w[iata]["current"]["code"] is not None:
        return w[iata]["current"], "Open-Meteo (live)"
    return _sample(iata, dt.datetime.now(dt.timezone.utc).replace(minute=0, second=0, microsecond=0, tzinfo=None)), "sample weather"
