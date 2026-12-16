@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist node_modules (
  echo Устанавливаю зависимости приложения. Это может занять несколько минут.
  call npm install
  if errorlevel 1 (
    echo.
    echo Не удалось установить зависимости. Проверьте подключение к интернету и наличие Node.js.
    pause
    exit /b 1
  )
)
call npm run dev -- --host 127.0.0.1 --open
pause
