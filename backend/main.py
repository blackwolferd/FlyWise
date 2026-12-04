"""FlyWise API server (FastAPI). Start with:  python run.py"""
import datetime as dt
import os

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import airports, flights, live, model, weather
from .data import AIRLINES, AIRPORTS, AP

FRONTEND = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend")

app = FastAPI(title="FlyWise API", description="AI Flight & Airport Tracking System — Mini Project II prototype", version="1.0")


@app.on_event("startup")
def _warm():
    model.bundle()          # train or load the ML model once at startup


@app.get("/api/health")
def health():
    return dict(ok=True, time=dt.datetime.now().isoformat(timespec="seconds"), weather_online=weather.all_weather() is not None)


@app.get("/api/airports")
def list_airports():
    return [dict(iata=a["iata"], icao=a["icao"], name=a["name"], city=a["city"], country=a["country"], lat=a["lat"], lon=a["lon"],
                 cong=a["cong"], tz=a["tz"]) for a in AIRPORTS]


@app.get("/api/airlines")
def list_airlines():
    return [dict(code=k, name=v["name"], col=v["col"], ot=v["ot"]) for k, v in AIRLINES.items()]


@app.get("/api/airports/status")
def airports_status():
    return airports.summary_all()


@app.get("/api/airports/{iata}")
def airport_detail(iata: str):
    iata = iata.upper()
    if iata not in AP:
        raise HTTPException(404, "Unknown airport")
    return dict(info=airports.info(iata), status=airports.analyse(iata))


@app.get("/api/flights/search")
def flight_search(frm: str = Query(..., alias="from"), to: str = Query(...), date: str = Query(...),
                  cabin: str = "economy", pax: int = 1):
    try:
        dt.date.fromisoformat(date)
    except ValueError:
        raise HTTPException(400, "Date must be YYYY-MM-DD")
    return flights.search(frm.upper(), to.upper(), date, cabin, pax)


@app.get("/api/live")
def live_area(s: float, w: float, n: float, e: float):
    return live.area(s, w, n, e)


@app.get("/api/route")
def live_route(callsign: str, lat: float, lon: float):
    return live.route(callsign, lat, lon) or {}


@app.get("/api/model")
def model_info():
    return model.info()


app.mount("/static", StaticFiles(directory=FRONTEND), name="static")


@app.get("/")
def index():
    return FileResponse(os.path.join(FRONTEND, "index.html"), headers={"Cache-Control": "no-store"})


@app.exception_handler(Exception)
async def _err(request, exc):
    return JSONResponse(status_code=500, content=dict(error=str(exc)))
