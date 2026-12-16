@echo off
setlocal
cd /d "%~dp0"
py -3 --version >nul 2>nul
if not errorlevel 1 (
  start "PRACTICE HUB server" /min cmd /c "py -3 -m http.server 8765 --bind 127.0.0.1"
  timeout /t 2 /nobreak >nul
  start "" "http://127.0.0.1:8765/"
  echo PRACTICE HUB is running at http://127.0.0.1:8765/
  echo Close the background server window from Task Manager when finished.
  exit /b 0
)
python --version >nul 2>nul
if not errorlevel 1 (
  start "PRACTICE HUB server" /min cmd /c "python -m http.server 8765 --bind 127.0.0.1"
  timeout /t 2 /nobreak >nul
  start "" "http://127.0.0.1:8765/"
  echo PRACTICE HUB is running at http://127.0.0.1:8765/
  exit /b 0
)
echo Python is not installed. Opening index.html directly; the main site works without a server.
start "" "%~dp0index.html"
pause
