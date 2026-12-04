"""FlyWise one-click launcher.

    python run.py            (Windows: double-click run.bat, or type  python run.py  in cmd)

First run: creates a private virtual environment (.venv), installs the packages
in requirements.txt, trains the delay model (a few seconds), then starts the
server and opens http://127.0.0.1:8000 in your browser. Later runs start in seconds.
Press Ctrl+C in this window to stop the server.
"""
import os
import socket
import subprocess
import sys
import threading
import time
import webbrowser

ROOT = os.path.dirname(os.path.abspath(__file__))
VENV = os.path.join(ROOT, ".venv")
WIN = os.name == "nt"
VPY = os.path.join(VENV, "Scripts" if WIN else "bin", "python.exe" if WIN else "python")
REQ = os.path.join(ROOT, "requirements.txt")
STAMP = os.path.join(VENV, ".installed")
HOST = "127.0.0.1"


def say(msg):
    print(f"[FlyWise] {msg}", flush=True)


def free_port(start=8000):
    for p in range(start, start + 20):
        with socket.socket() as s:
            try:
                s.bind((HOST, p)); return p
            except OSError:
                continue
    return start


def ensure_env():
    if sys.version_info < (3, 9):
        say(f"Python 3.9 or newer is needed (you have {sys.version.split()[0]}). Get it from https://www.python.org/downloads/")
        sys.exit(1)
    if not os.path.exists(VPY):
        say("First run: creating virtual environment (.venv) ...")
        subprocess.check_call([sys.executable, "-m", "venv", VENV])
    req_time = os.path.getmtime(REQ)
    if not os.path.exists(STAMP) or os.path.getmtime(STAMP) < req_time:
        say("Installing packages (FastAPI, Uvicorn, scikit-learn, NumPy). This takes 1-3 minutes the first time ...")
        subprocess.check_call([VPY, "-m", "pip", "install", "--disable-pip-version-check", "-q", "--upgrade", "pip"])
        subprocess.check_call([VPY, "-m", "pip", "install", "--disable-pip-version-check", "-r", REQ])
        open(STAMP, "w").write(time.ctime())


def open_when_ready(url, port):
    for _ in range(240):
        try:
            with socket.create_connection((HOST, port), timeout=1):
                break
        except OSError:
            time.sleep(.5)
    say(f"FlyWise is live at {url}  (press Ctrl+C to stop)")
    if not os.environ.get("FLYWISE_NO_BROWSER"):
        webbrowser.open(url)


def main():
    try:
        ensure_env()
    except subprocess.CalledProcessError:
        say("Package installation failed. Check your internet connection and run again.")
        sys.exit(1)
    port = int(os.environ.get("FLYWISE_PORT") or free_port())
    url = f"http://{HOST}:{port}"
    say(f"Starting server on {url} (training the delay model on first start) ...")
    threading.Thread(target=open_when_ready, args=(url, port), daemon=True).start()
    try:
        subprocess.call([VPY, "-m", "uvicorn", "backend.main:app", "--host", HOST, "--port", str(port), "--log-level", "warning"], cwd=ROOT)
    except KeyboardInterrupt:
        pass
    say("Server stopped.")


if __name__ == "__main__":
    main()
