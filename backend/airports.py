"""Airport delay analysis: how delayed an airport is now, WHY, and WHEN it should ease.

Inputs (live where available, with offline fallbacks):
  * Weather now and for the next 12 hours: Open-Meteo (live) or sample weather
  * Traffic now: real aircraft count around the airport from ADS-B, or the typical hourly schedule
  * Typical hourly traffic profile and the airport's capacity (project estimates)

Delay model (rule-based prototype, minutes of average departure delay for each hour):
  base 4 min
  + traffic   : 70 x max(0, demand/capacity - 0.72)
  + weather   : 22 x weather severity (0..1.7)
  + capacity  : 0.12 x max(0, congestion - 60)       (structurally busy hubs)
  + knock-on  : 0.35 x max(0, previous hour's delay - 12)   (late aircraft arriving from earlier hours)
"""
import datetime as dt
import math

from . import live, weather
from .data import AIRLINES, AIRPORTS, AP
from .util import dist_km, hour_load


def level(minutes):
    if minutes < 15: return "low", "On time"
    if minutes < 30: return "med", "Moderate delays"
    if minutes < 60: return "high", "Heavy delays"
    return "severe", "Severe delays"


def _demand(a, local_hour):
    return a["cap"] * (.2 + .8 * hour_load(local_hour)) * (a["cong"] / 95)


def analyse(iata, use_live_traffic=True, now_utc=None):
    a = AP[iata]
    now_utc = (now_utc or dt.datetime.now(dt.timezone.utc).replace(tzinfo=None))
    hour0 = now_utc.replace(minute=0, second=0, microsecond=0)
    local_now = now_utc + dt.timedelta(minutes=a["tz"])
    traffic_live = live.near_airport(iata) if use_live_traffic else None

    rows, prev, wx_src_now = [], 8.0, None
    for k in range(-4, 13):                                    # 4 hours of history to build up knock-on delays
        t = hour0 + dt.timedelta(hours=k)
        lh = (t + dt.timedelta(minutes=a["tz"])).hour
        wx, src = (weather.now(iata) if k == 0 else weather.at(iata, t))
        if k == 0: wx_src_now = src
        sev = weather.severity(wx.get("code"), wx.get("gust"), wx.get("vis"), wx.get("precip"))
        demand = _demand(a, lh)
        ratio = demand / a["cap"]
        if k == 0 and traffic_live and traffic_live["low"] is not None:
            live_ratio = (traffic_live["low"] * 3.2) / a["cap"]        # aircraft below 12,000 ft within 40 NM ≈ 20 min of movements
            ratio = .5 * ratio + .5 * live_ratio
            demand = ratio * a["cap"]
        traffic_min = 70 * max(0.0, ratio - .72)
        weather_min = 22 * sev
        cap_min = .12 * max(0, a["cong"] - 60)
        knock_min = .35 * max(0.0, prev - 12)
        total = 4 + traffic_min + weather_min + cap_min + knock_min
        rows.append(dict(k=k, utc=t, local_hour=lh, demand=demand, ratio=ratio, sev=sev, wx=wx, wx_src=src,
                         traffic=traffic_min, weather=weather_min, capacity=cap_min, knock=knock_min, total=total, prev=prev))
        prev = total

    cur = next(r for r in rows if r["k"] == 0)
    lv, lv_label = level(cur["total"])
    wx_desc = weather.describe(cur["wx"].get("code"), cur["wx"].get("gust"), cur["wx"].get("vis"))
    peak = hour_load(cur["local_hour"]) > .7
    reasons = [
        dict(key="traffic", label="Traffic vs capacity", minutes=round(cur["traffic"], 1),
             detail=(f"{'Peak bank' if peak else 'Off-peak'} at {cur['local_hour']:02d}:00 — about {round(cur['demand'])} movements/hour "
                     f"against a comfortable capacity of ~{a['cap']}/hour" + (" (live ADS-B count blended in)" if traffic_live else ""))),
        dict(key="weather", label="Weather", minutes=round(cur["weather"], 1),
             detail=f"{wx_desc}" + (f", {round(cur['wx']['temp'])}°C" if cur["wx"].get("temp") is not None else "") + f" · {wx_src_now}"),
        dict(key="knock", label="Knock-on from earlier delays", minutes=round(cur["knock"], 1),
             detail=f"Aircraft arriving late from the previous hour (average delay then ~{round(cur['prev'])} min)"),
        dict(key="capacity", label="Busy-hub runway & airspace limits", minutes=round(cur["capacity"], 1),
             detail=f"Typical congestion score {a['cong']}/100 adds a constant queue at the runway"),
    ]
    reasons.sort(key=lambda r: -r["minutes"])
    main = reasons[0]

    future = [r for r in rows if r["k"] >= 0]
    if cur["total"] < 15:
        ease = dict(state="normal", text="Operations are running normally — no recovery needed.")
    else:
        nxt = next((r for r in future if r["k"] > 0 and r["total"] < 15), None)
        if nxt:
            mins_to = nxt["k"] * 60 - now_utc.minute
            lt = nxt["local_hour"]
            ease = dict(state="easing", hours=round(mins_to / 60, 1), at=f"{lt:02d}:00",
                        text=f"Expected to return to normal by about {lt:02d}:00 local time (in ~{math.floor(mins_to/60)} h {mins_to % 60:02d} min).")
        else:
            best = min(future, key=lambda r: r["total"])
            ease = dict(state="persisting", at=f"{best['local_hour']:02d}:00",
                        text=f"Delays are likely to continue for the next 12 hours; lightest around {best['local_hour']:02d}:00 (~{round(best['total'])} min).")

    forecast = [dict(hour=f"{r['local_hour']:02d}:00", minutes=round(r["total"]), level=level(r["total"])[0],
                     main=max(("traffic", r["traffic"]), ("weather", r["weather"]), ("knock", r["knock"]), ("capacity", r["capacity"]),
                              key=lambda x: x[1])[0]) for r in future]
    ontime = round(100 * math.exp(-cur["total"] / 38))
    advice = {"low": "Normal check-in time is fine.",
              "med": "Allow 20–30 extra minutes; check your flight status before leaving.",
              "high": "Expect queues and late departures; check status and consider an earlier or later flight.",
              "severe": "Significant disruption; contact the airline before travelling."}[lv]
    return dict(iata=iata, name=a["name"], city=a["city"], local_time=local_now.strftime("%H:%M"),
                delay_minutes=round(cur["total"]), level=lv, level_label=lv_label, ontime_pct=ontime,
                main_reason=(main["label"] if cur["total"] >= 15 else "No significant delay factors"), reasons=reasons, ease=ease, forecast=forecast, advice=advice,
                weather=dict(desc=wx_desc, temp=cur["wx"].get("temp"), wind=cur["wx"].get("wind"), gust=cur["wx"].get("gust"),
                             vis=cur["wx"].get("vis"), source=wx_src_now),
                traffic=dict(live=traffic_live, demand=round(cur["demand"]), capacity=a["cap"],
                             source=("Live ADS-B (" + traffic_live["source"] + ")") if traffic_live else "Typical schedule"),
                model_note="Prototype rule-based airport model; weather and aircraft counts are live when online.")


def summary_all():
    out = []
    for a in AIRPORTS:
        s = analyse(a["iata"], use_live_traffic=False)
        out.append(dict(iata=a["iata"], delay_minutes=s["delay_minutes"], level=s["level"], level_label=s["level_label"],
                        main_reason=s["main_reason"], weather=s["weather"]["desc"], local_time=s["local_time"]))
    return out


def info(iata):
    a = AP[iata]
    from .flights import carriers
    dests, airlines = [], set()
    for b in AIRPORTS:
        if b["iata"] == iata: continue
        direct = [c for c in carriers(iata, b["iata"]) if c[1] is None]
        if direct:
            dests.append((dist_km(a["lat"], a["lon"], b["lat"], b["lon"]) * (1.4 - b["cong"] / 100), b["iata"]))
            airlines.update(c[0]["name"] for c in direct)
    daily = round(120 + a["cong"] * 8.4)
    hourly = [round(_demand(a, h)) for h in range(24)]
    return dict(**a, airlines=sorted(airlines)[:12], routes=[d for _, d in sorted(dests)[:8]], daily=daily, hourly=hourly,
                peak_hour=f"{hourly.index(max(hourly)):02d}:00")
