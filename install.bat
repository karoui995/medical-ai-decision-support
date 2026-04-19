@echo off
echo.
echo  ==========================================
echo   Medical AI - Installation des dependances
echo  ==========================================
echo.

:: Python
echo [1/2] Installation des packages Python...
python -m pip install -r "%~dp0requirements.txt"
echo  Python OK
echo.

:: Node.js
echo [2/2] Installation des packages Node.js...
cd /d "%~dp0frontend"
npm install
echo  Node.js OK
echo.

echo  ==========================================
echo   Installation terminee !
echo   Lancez maintenant : start.bat
echo  ==========================================
echo.
pause
