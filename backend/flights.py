"""Flight search (prototype schedules) with cabin/passenger pricing and ML delay prediction.

Schedules and fares are generated SAMPLE data (deterministic for a given route and date),
because real airline schedule/fare APIs are paid. Delay predictions come from the trained model.
"""
import datetime as dt

from . import model, weather
from .data import AIRLINES, AP, CONNECT_HUBS, DOMESTIC_HUBS
from .util import dist_km, hour_load, seeded

CABINS = {"economy": ("Economy", 1.0), "premium": ("Premium Economy", 1.65), "business": ("Business", 3.3), "first": ("First", 5.5)}
DAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def is_india(code):
    return AP[code]["country"] == "India"


def carriers(frm, to):
    a, b = AP[frm], AP[to]
    km = dist_km(a["lat"], a["lon"], b["lat"], b["lon"])
    dom = is_india(frm) and is_india(to)
    out = []
    for al in AIRLINES.values():
        if dom:
            if al.get("dom"): out.append((al, None, al["w"]))
            continue
        if al.get("dom") and (is_india(frm) or is_india(to)) and km <= al["intl_max"]:
            out.append((al, None, al["w"]))
        elif al.get("hub") in (frm, to):
            out.append((al, None, al["w"]))
    if not dom:
        for c in CONNECT_HUBS:
            al = AIRLINES[c]; h = al["hub"]
            if h in (frm, to): continue
            H = AP[h]
            detour = (dist_km(a["lat"], a["lon"], H["lat"], H["lon"]) + dist_km(H["lat"], H["lon"], b["lat"], b["lon"])) / km
            if detour < 1.3: out.append((al, h, 2 * al["w"]))
    if dom and km > 900:
        for h in DOMESTIC_HUBS:
            if h in (frm, to): continue
            H = AP[h]
            detour = (dist_km(a["lat"], a["lon"], H["lat"], H["lon"]) + dist_km(H["lat"], H["lon"], b["lat"], b["lon"])) / km
            if detour < 1.45:
                out.append((AIRLINES["6E"], h, 3)); out.append((AIRLINES["AI"], h, 1.2))
    return out


def hm(minutes):
    m = int(round(minutes)) % 1440
    return f"{m // 60:02d}:{m % 60:02d}"


def _explain(contrib, f, wx_desc, wx_src, date):
    al = f["airline"]; o, d = AP[f["from"]], AP[f["to"]]; h = f["dep"] // 60
    labels = {
        "dep_load": f"Departure {h:02d}:00 is " + ("a peak bank" if hour_load(h) > .7 else "off-peak"),
        "orig_cong": f"{o['iata']} congestion {o['cong']}/100",
        "dest_cong": f"{d['iata']} arrival congestion {d['cong']}/100",
        "weather": f"Weather at {o['iata']}: {wx_desc}" + (" (live forecast)" if "live" in wx_src else " (sample)"),
        "airline_ontime": f"{al['name']} on-time record {round(al['ot'] * 100)}%",
        "weekend": DAY[date.weekday()] + (" (heavy travel day)" if date.weekday() in (4, 6) else " (normal day)"),
        "stops": f"Connection via {f['via']}" if f["stops"] else "Non-stop",
        "late_day": "Late-day knock-on delays" if h >= 16 else "Early in the day (fewer knock-on delays)",
        "distance": f"Route length {f['km']:,} km",
    }
    rows = [dict(key=k, label=labels[k], value=round(v, 2)) for k, v in contrib.items()]
    rows.sort(key=lambda r: -abs(r["value"]))
    return rows


def search(frm, to, date_str, cabin="economy", pax=1):
    if frm not in AP or to not in AP or frm == to:
        return dict(flights=[], error="Choose two different airports.")
    cabin = cabin if cabin in CABINS else "economy"
    pax = max(1, min(9, int(pax)))
    date = dt.date.fromisoformat(date_str)
    a, b = AP[frm], AP[to]
    km = dist_km(a["lat"], a["lon"], b["lat"], b["lon"])
    cs = carriers(frm, to)
    if not cs:
        return dict(flights=[], error="No airline serves this route in the sample data.")
    r = seeded(frm, to, date_str)
    n = r.randint(9, 14)
    flights, used = [], set()
    for _ in range(n):
        al, via, _w = r.choices(cs, weights=[c[2] for c in cs])[0]
        while True:
            no = f"{al['code']} {r.randint(100, 998)}"
            if no not in used: used.add(no); break
        dep = round((60 + r.random() * 1350) / 5) * 5
        if via:
            V = AP[via]
            mins = (dist_km(a["lat"], a["lon"], V["lat"], V["lon"]) + dist_km(V["lat"], V["lon"], b["lat"], b["lon"])) / 820 * 60 + 56 + 90 + r.randint(0, 110)
        else:
            mins = km / 820 * 60 + 30
        mins = round(mins / 5) * 5
        peak = hour_load(dep // 60)
        base = (2100 + km * 4.1) if (km < 2500 and not via) else (5200 + km * 5.1)
        base *= al["pf"] * (.85 + peak * .35) * (.84 + r.random() * .34) * (.86 if via else 1)
        days_ahead = (date - dt.date.today()).days
        if 0 <= days_ahead < 7: base *= 1.0 + (7 - days_ahead) * .04      # late booking costs more
        base = round(base / 50) * 50
        arr_local = dep + mins + (b["tz"] - a["tz"])
        ac = ("B777-300ER" if r.random() < .5 else "A350-900") if km > 5500 else ("A321neo" if r.random() < .5 else "B787-8") if km > 2500 else ("A320neo" if r.random() < .6 else "B737-8")
        flights.append(dict(id=no.replace(" ", ""), no=no, airline=dict(code=al["code"], name=al["name"], col=al["col"], ot=al["ot"]),
                            **{"from": frm}, to=to, dep=dep, arr=arr_local, days=arr_local // 1440, mins=mins,
                            stops=1 if via else 0, via=via, ac=ac, km=round(km), base_price=base))
    label, mult = CABINS[cabin]
    for f in flights:
        f["price"] = round(f["base_price"] * mult / 50) * 50
        f["total"] = f["price"] * pax
        f["dep_label"], f["arr_label"] = hm(f["dep"]), hm(f["arr"])
        dep_utc = dt.datetime.combine(date, dt.time(f["dep"] // 60)) - dt.timedelta(minutes=a["tz"])
        wx, src = weather.at(frm, dep_utc)
        sev = weather.severity(wx.get("code"), wx.get("gust"), wx.get("vis"), wx.get("precip"))
        feats = dict(dep_load=hour_load(f["dep"] // 60), orig_cong=a["cong"] / 100, dest_cong=b["cong"] / 100, weather=sev,
                     airline_ontime=f["airline"]["ot"], weekend=1.0 if date.weekday() in (4, 6) else 0.0,
                     stops=float(f["stops"]), late_day=max(0, min(1, (f["dep"] // 60 - 16) / 7)), distance=f["km"] / 1000)
        p, contrib, _ = model.predict(feats)
        band = "low" if p < .25 else "med" if p < .5 else "high"
        f["prediction"] = dict(p=round(p, 3), band=band, label={"low": "Low", "med": "Medium", "high": "High"}[band],
                               mins=[round(8 + p * 40), round(20 + p * 70)],
                               factors=_explain(contrib, f, weather.describe(wx.get("code"), wx.get("gust"), wx.get("vis")), src, date),
                               weather_source=src)
    flights.sort(key=lambda f: f["dep"])
    return dict(flights=flights, cabin=cabin, cabin_label=label, pax=pax, date=date_str, km=round(km),
                note="Schedules and fares are sample data; delay risk comes from the trained ML model.")
