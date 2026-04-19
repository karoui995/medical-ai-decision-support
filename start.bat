@echo off
echo.
echo  ==========================================
echo   Medical AI - Lancement du projet
echo  ==========================================
echo.

:: Backend FastAPI
echo [1/3] Demarrage du Backend API (port 8000)...
start "Backend API" cmd /k "cd /d %~dp0code && python -m uvicorn app:app --host 0.0.0.0 --port 8000 --reload"
timeout /t 3 /nobreak >nul

:: MLflow
echo [2/3] Demarrage de MLflow UI (port 5001)...
start "MLflow UI" cmd /k "cd /d %~dp0 && python -m mlflow ui --host 0.0.0.0 --port 5001 --backend-store-uri ./mlruns"
timeout /t 2 /nobreak >nul

:: Frontend React
echo [3/3] Demarrage du Frontend React (port 3000)...
start "Frontend React" cmd /k "cd /d %~dp0frontend && npm start"
timeout /t 5 /nobreak >nul

:: Ouvrir les URLs dans le navigateur
echo.
echo  Ouverture des URLs dans le navigateur...
start http://localhost:3000
start http://localhost:8000/docs
start http://localhost:5001

echo.
echo  ==========================================
echo   Tout est lance !
echo   Dashboard  : http://localhost:3000
echo   API Docs   : http://localhost:8000/docs
echo   MLflow     : http://localhost:5001
echo  ==========================================
echo.
pause
