@echo off
title Weeek Widget - Autostart Setup
echo =============================================
echo   Adding widget to Windows Startup
echo =============================================
echo.

set SCRIPT_DIR=%~dp0
set STARTUP_DIR=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup
set SHORTCUT_NAME=WeeekWidget.vbs

:: Create VBS script for hidden launch (no black console window)
echo Creating startup shortcut...
(
echo Set WshShell = CreateObject("WScript.Shell"^)
echo WshShell.CurrentDirectory = "%SCRIPT_DIR%"
echo WshShell.Run "pythonw ""%SCRIPT_DIR%weeek_widget.py""", 0, False
) > "%STARTUP_DIR%\%SHORTCUT_NAME%"

echo.
echo [OK] Widget added to startup!
echo     File: %STARTUP_DIR%\%SHORTCUT_NAME%
echo.
echo To remove from startup, delete the file:
echo     %SHORTCUT_NAME%
echo from the Startup folder.
echo.
pause
