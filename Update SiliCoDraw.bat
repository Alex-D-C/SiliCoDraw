@echo off
rem Double-click to update SiliCoDraw to the latest version from GitHub.
rem It asks before changing anything, makes a copy of your figures first, and never touches your figures,
rem history, exports or assets. The file runs as a copy from the temp folder so that the update can replace it.
rem Programs are never looked for in this folder first (a python.bat or powershell.exe that came in with something else):
set "NoDefaultCurrentDirectoryInExePath=1"
if "%~1"=="run" if defined SDDIR goto run
if not exist "%~dp0update.ps1" (
  echo.
  echo  This file cannot run from inside the ZIP file.
  echo  Right-click the downloaded ZIP file, choose "Extract All...", then open the extracted
  echo  SiliCoDraw folder and double-click "Update SiliCoDraw" there.
  echo.
  pause
  exit /b 1
)
rem the folder goes to the copy in a variable, expanded once: a folder name with %% or ^ stays as it is (call would expand it again)
set "SDDIR=%~dp0"
set "SDTMP=%TEMP%\silicodraw-update-%RANDOM%%RANDOM%.bat"
copy /y "%~f0" "%SDTMP%" >nul
call "%SDTMP%" run
del "%SDTMP%" >nul 2>nul
exit /b

:run
cd /d "%SDDIR%"
where python >nul 2>nul && python -c "import sys; sys.exit(0 if sys.version_info >= (3, 6) else 1)" >nul 2>nul
if %errorlevel%==0 (
  python "%SDDIR%update.py" --pause
) else (
  "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%SDDIR%update.ps1" -Pause
)
