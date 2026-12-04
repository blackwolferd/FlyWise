import hashlib
import json
import math
import random
import time
import urllib.request
import urllib.error

USER_AGENT = "FlyWise-student-prototype/1.0 (Mini Project II, educational use)"


def seeded(*parts) -> random.Random:
    """Deterministic random generator, so the same search always gives the same sample flights."""
    h = hashlib.sha1("|".join(str(p) for p in parts).encode()).hexdigest()
    return random.Random(int(h[:12], 16))


def dist_km(lat1, lon1, lat2, lon2) -> float:
    r = math.radians
    dla, dlo = r(lat2 - lat1), r(lon2 - lon1)
    h = math.sin(dla / 2) ** 2 + math.cos(r(lat1)) * math.cos(r(lat2)) * math.sin(dlo / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


def hour_load(h: float) -> float:
    """Typical share of the day's traffic in a given local hour (0..1): morning and evening banks."""
    m = math.exp(-((h - 7.5) ** 2) / 5)
    e = math.exp(-((h - 19.5) ** 2) / 6)
    mid = .45 * math.exp(-((h - 13) ** 2) / 10)
    return min(1.0, .12 + .88 * max(m, e, mid))


def sigmoid(x):
    return 1 / (1 + math.exp(-x))


def http_json(url, timeout=10, body=None):
    """GET (or POST when body is given) a JSON URL. Raises on any error."""
    data = None
    headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method="POST" if body is not None else "GET")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


class TTLCache:
    def __init__(self):
        self._d = {}

    def get(self, key, ttl):
        v = self._d.get(key)
        if v and time.time() - v[0] < ttl:
            return v[1]
        return None

    def set(self, key, value):
        self._d[key] = (time.time(), value)
        return value
