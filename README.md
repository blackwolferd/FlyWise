# FlyWise: AI-Powered Flight & Airport Discovery and Tracking System

Mini Project II · B.E. CSE (AI&ML) · Methodist College of Engineering & Technology · 2026–27
Team: Syed Azeem Sadiq · Syed Omer Ali · Mohammed Rafan Ahamed Khan · Guide: Ms. K. Sindhuja Priya

## Documentation and presentation

| File | What it is |
|---|---|
| [Team copy](docs/FlyWise%20Report%20-%20Team%20Copy.docx) | Full project report with all three team members |
| [Individual – Syed Azeem Sadiq](docs/FlyWise%20Report%20-%20Individual%20-%20Syed%20Azeem%20Sadiq.docx) | Individual copy of the report |
| [Individual – Syed Omer Ali](docs/FlyWise%20Report%20-%20Individual%20-%20Syed%20Omer%20Ali.docx) | Individual copy of the report |
| [Individual – Mohammed Rafan Ahamed Khan](docs/FlyWise%20Report%20-%20Individual%20-%20Mohammed%20Rafan%20Ahamed%20Khan.docx) | Individual copy of the report |
| [Presentation](docs/FlyWise%20Presentation.pptx) | Review presentation (PPT) |

Project folder (Google Drive): https://drive.google.com/drive/folders/1zkp_kyY6y0-UaTfvoctZrBPEVaFp8FLY  
The QR code on the last page of the report ([image](docs/FlyWise%20QR%20-%20Drive.png)) opens this folder.

## Run it (Windows)

1. Install **Python 3.9+** from https://www.python.org/downloads/ and tick **"Add Python to PATH"** during setup.
2. Unzip this folder, open **cmd** in it, and type:

   ```
   python run.py
   ```

   You can also just double-click **run.bat**.
3. The first run sets up a `.venv` folder and installs the packages, which takes 1–3 minutes and needs internet.
4. Your browser then opens **http://127.0.0.1:8000** automatically.
5. Later runs start in a few seconds.
6. To stop the app, press **Ctrl+C** in the cmd window.

### Run it on macOS / Linux

1. Install **Python 3.9+** from https://www.python.org/downloads/ (on a Mac, use the macOS installer).
2. Click the green **Code** button on this page and choose **Download ZIP**, then unzip it. Or run `git clone https://github.com/blackwolferd/FlyWise.git`.
3. Open **Terminal** in the folder (`cd ~/Downloads/FlyWise-main`) and type:

   ```
   python3 run.py
   ```

4. The first run installs the packages (1–3 minutes, needs internet). After that, your browser opens **http://127.0.0.1:8000** automatically.
5. To stop the app, press **Ctrl+C** in Terminal.

## What's inside

| Part | What it does |
|---|---|
| **Search** | Flight search for 30 airports, with cabin class and 1–9 travellers. Prices show per person and in total, with a fare breakdown. |
| **Filters** | All filters work: sort, best-match weights, price range (slider + typed values), stops, departure time, max duration, max delay risk, airlines, and reset. |
| **Delay prediction** | A Logistic Regression model gives each flight a risk %, plus an explanation of which factors pushed the risk up or down. Random Forest and Gradient Boosting are trained alongside it for comparison. |
| **Live map** | Real aircraft from free ADS-B sources (OpenSky, adsb.lol, airplanes.live, adsb.fi) on a free OpenStreetMap map. Click a plane for its route, altitude, speed and ETA. The map falls back to simulated traffic when you're offline. |
| **Airports** | Click any airport to see: the current delay, **why** it's delayed (traffic vs capacity, weather, knock-on, hub limits), **when it will ease**, a 12-hour outlook, live weather and traffic, and advice. |

## Project structure

```
run.py / run.bat / run.sh   one-click launcher
requirements.txt
backend/   FastAPI server (Python)
  main.py      API routes
  model.py     ML delay model (scikit-learn)
  flights.py   flight search + pricing
  airports.py  airport delay reasons + recovery time
  weather.py   Open-Meteo live weather (sample weather offline)
  live.py      ADS-B live aircraft proxy
  data.py      airports, airlines
frontend/  index.html, app.js, CSS, Leaflet map library
```

API docs (auto-generated) are at http://127.0.0.1:8000/docs while the app is running.

## Notes

- No API keys are needed. Every data source is free.
- The flight schedules and the model's training data are **synthetic**; this is a student prototype. Weather and aircraft positions are real when you're online.
- If port 8000 is busy, the launcher picks the next free port.
