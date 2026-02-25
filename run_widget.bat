@echo off
chcp 65001 >nul 2>&1
title Weeek Widget
echo =============================================
echo   WEEEK Desktop Widget
echo =============================================
echo.

:: Check Python
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Python not found!
    echo Install Python from https://python.org
    echo Make sure to check "Add Python to PATH"
    pause
    exit /b 1
)

:: Install dependencies
echo Checking dependencies...
pip install requests --quiet >nul 2>&1

:: Launch widget
echo Starting widget...
echo (You can close this window)
echo.
pythonw weeek_widget.py
if %errorlevel% neq 0 (
    python weeek_widget.py
    pause
)
