"""Live aircraft from public ADS-B networks (real data).

Wide areas: OpenSky Network bounding-box query (anonymous, limited credits per day).
Smaller areas or OpenSky unavailable: adsb.lol, airplanes.live, adsb.fi point queries (max 250 NM).
Routes for a callsign: adsb.lol route database.
"""
import math
import time

from .data import AP
from .util import TTLCache, dist_km, http_json

_cache = TTLCache()
_state = {"opensky_blocked_until": 0.0, "readsb_index": 0}

READSB = [
    ("adsb.lol", lambda la, lo, nm: f"https://api.adsb.lol/v2/point/{la}/{lo}/{nm}"),
    ("airplanes.live", lambda la, lo, nm: f"https://api.airplanes.live/v2/point/{la}/{lo}/{nm}"),
    ("adsb.fi", lambda la, lo, nm: f"https://opendata.adsb.fi/api/v2/lat/{la}/lon/{lo}/dist/{nm}"),
]


def _from_readsb(j, src):
    now = time.time()
    out = []
    for a in (j.get("ac") or j.get("aircraft") or []):
        if not a or a.get("lat") is None or a.get("lon") is None or not a.get("hex"):
            continue
        ground = a.get("alt_baro") == "ground"
        alt = 0 if ground else round(float(a.get("alt_baro") or a.get("alt_geom") or 0))
        seen = float(a.get("seen_pos") if a.get("seen_pos") is not None else a.get("seen") or 0)
        out.append(dict(hex=str(a["hex"]).lower(), call=str(a.get("flight") or "").strip(), reg=a.get("r") or "",
                        type=a.get("t") or "", lat=float(a["lat"]), lon=float(a["lon"]), ground=ground, alt=alt,
                        gs=round(float(a.get("gs") or 0)),
                        trk=float(a.get("track") if a.get("track") is not None else a.get("true_heading") or 0),
                        vr=round(float(a.get("baro_rate") if a.get("baro_rate") is not None else a.get("geom_rate") or 0)),
                        sq=a.get("squawk") or "", t=(now - seen) * 1000, src=src))
    return out


def _from_opensky(j):
    now = time.time()
    out = []
    for s in (j.get("states") or []):
        if not s or s[5] is None or s[6] is None:
            continue
        alt_m = s[7] if s[7] is not None else s[13]
        out.append(dict(hex=str(s[0]).lower(), call=str(s[1] or "").strip(), reg="", type="", lat=float(s[6]), lon=float(s[5]),
                        ground=bool(s[8]), alt=round(alt_m * 3.28084) if alt_m is not None else 0,
                        gs=round(s[9] * 1.94384) if s[9] is not None else 0, trk=float(s[10] or 0),
                        vr=round(s[11] * 196.85) if s[11] is not None else 0, sq=s[14] or "",
                        t=min(now, s[3] or now) * 1000, src="OpenSky Network"))
    return out


def _readsb(lat, lon, nm, errors):
    for i in range(len(READSB)):
        k = (_state["readsb_index"] + i) % len(READSB)
        name, url = READSB[k]
        try:
            j = http_json(url(round(lat, 3), round(lon, 3), int(nm)), timeout=10)
            _state["readsb_index"] = k
            return _from_readsb(j, name), name
        except Exception as e:  # try the next network
            errors.append(f"{name}: {e}")
    return None, None


def area(s, w, n, e):
    """Aircraft in a map view. Returns dict(ok, source, coverage, aircraft, errors)."""
    key = tuple(round(v, 1) for v in (s, w, n, e))
    hit = _cache.get(("area",) + key, 8)
    if hit:
        return hit
    clat = (s + n) / 2
    clon = ((w + e) / 2 + 540) % 360 - 180
    corner_km = dist_km(clat, clon, n, e)
    wide = corner_km / 1.852 > 260
    errors, result = [], None
    if wide and time.time() > _state["opensky_blocked_until"]:
        ww, ee = (w + 540) % 360 - 180, (e + 540) % 360 - 180
        if e - w >= 355 or ee < ww:
            ww, ee = -180, 180
        url = (f"https://opensky-network.org/api/states/all?lamin={max(-85, s):.2f}&lomin={ww:.2f}"
               f"&lamax={min(85, n):.2f}&lomax={ee:.2f}")
        try:
            result = dict(aircraft=_from_opensky(http_json(url, timeout=15)), source="OpenSky Network", coverage="whole map")
        except Exception as ex:
            errors.append(f"OpenSky: {ex}")
            _state["opensky_blocked_until"] = time.time() + (1200 if "429" in str(ex) else 90)
    if result is None:
        nm = max(30, min(250, round(corner_km / 1.852)))
        ac, name = _readsb(clat, clon, nm, errors)
        if ac is not None:
            result = dict(aircraft=ac, source=name, coverage="whole map" if nm < 250 else "within 460 km of the map centre")
    if result is None:
        return dict(ok=False, source=None, coverage=None, aircraft=[], errors=errors)
    ac = [a for a in result["aircraft"] if not a["ground"]]
    ac.sort(key=lambda a: dist_km(clat, clon, a["lat"], a["lon"]))
    result.update(ok=True, aircraft=ac[:400], errors=errors)
    return _cache.set(("area",) + key, result)


def near_airport(iata, radius_nm=40):
    """Real aircraft count around an airport (used by the airport delay analysis)."""
    hit = _cache.get(("near", iata), 60)
    if hit is not None:
        return hit
    a = AP[iata]
    ac, name = _readsb(a["lat"], a["lon"], radius_nm, [])
    if ac is None:
        return None
    airborne = [x for x in ac if not x["ground"]]
    low = [x for x in airborne if x["alt"] < 12000]
    arriving = [x for x in low if x["vr"] < -300]
    departing = [x for x in low if x["vr"] > 300]
    res = dict(source=name, total=len(airborne), low=len(low), arriving=len(arriving), departing=len(departing),
               on_ground=len([x for x in ac if x["ground"]]))
    return _cache.set(("near", iata), res)


def route(callsign, lat, lon):
    """Origin and destination for a callsign from the adsb.lol route database, or None."""
    callsign = (callsign or "").strip().upper()
    if not callsign:
        return None
    hit = _cache.get(("route", callsign), 3600)
    if hit is not None:
        return hit or None
    try:
        j = http_json("https://api.adsb.lol/api/0/routeset", timeout=10,
                      body={"planes": [{"callsign": callsign, "lat": round(lat, 4), "lng": round(lon, 4)}]})
        arr = j if isinstance(j, list) else (j.get("routes") or [])
        r = next((x for x in arr if str(x.get("callsign", "")).strip().upper() == callsign), arr[0] if arr else None)
        aps = []
        if r and isinstance(r.get("_airports"), list) and len(r["_airports"]) >= 2:
            for x in r["_airports"]:
                known = AP.get(x.get("iata"))
                aps.append(dict(iata=x.get("iata") or x.get("icao") or "?", city=x.get("location") or (known or {}).get("city") or x.get("name", ""),
                                name=x.get("name", ""), lat=float(x["lat"]) if x.get("lat") is not None else None,
                                lon=float(x["lon"]) if x.get("lon") is not None else None))
        elif r:
            for c in str(r.get("_airport_codes_iata") or r.get("airport_codes") or "").split("-"):
                if not c:
                    continue
                k = AP.get(c)
                aps.append(dict(iata=c, city=k["city"] if k else "", name=k["name"] if k else "",
                                lat=k["lat"] if k else None, lon=k["lon"] if k else None))
        res = dict(origin=aps[0], destination=aps[-1], via=aps[1:-1],
                   unverified=r.get("plausible") in (0, False)) if len(aps) >= 2 else {}
    except Exception:
        res = {}
    _cache.set(("route", callsign), res)
    return res or None
