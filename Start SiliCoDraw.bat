@echo off
rem Double-click to start SiliCoDraw on Windows: the server starts in a minimized window ("SiliCoDraw server" in the taskbar)
rem and the editor opens as a tab in your browser once the server answers. To stop: File > Quit SiliCoDraw in the editor
rem (or close the server window). Uses Python if it is installed, otherwise the built-in PowerShell server (no installation needed).
rem "Add SiliCoDraw to the Start menu" puts a shortcut with the app icon in the Start menu.
if not exist "%~dp0serve.ps1" (
  echo.
  echo  SiliCoDraw cannot run from inside the ZIP file.
  echo  Right-click the downloaded ZIP file, choose "Extract All...", then open the extracted
  echo  folder and double-click "Start SiliCoDraw" there.
  echo.
  pause
  exit /b 1
)
rem Programs are never looked for in this folder first (a python.bat or powershell.exe that came in with something else), and
rem Windows PowerShell and cmd are named by their full paths
set "NoDefaultCurrentDirectoryInExePath=1"
set "PSH=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
cd /d "%~dp0"
set "PORT=8770"
rem SILICODRAW_PORT (the tests): digits only, checked before it is expanded into a command line
if not defined SILICODRAW_PORT goto portset
set SILICODRAW_PORT | findstr /r /x "SILICODRAW_PORT=[0123456789][0123456789]*" >nul && goto portok
echo  SILICODRAW_PORT must be a port number.
exit /b 1
:portok
set "PORT=%SILICODRAW_PORT%"
:portset
echo Starting SiliCoDraw...
where python >nul 2>nul && python -c "import sys; sys.exit(0 if sys.version_info >= (3, 7) else 1)" >nul 2>nul
rem PSRV: only the PowerShell server is blocked by IT policy (ConstrainedLanguage), so only then does the wait say so.
if %errorlevel%==0 (
  set "PSRV=0"
  start "SiliCoDraw server" /min "%ComSpec%" /c "python serve.py --port %PORT% --no-browser || pause"
) else (
  set "PSRV=1"
  start "SiliCoDraw server" /min "%PSH%" -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" -port %PORT%
)
rem a Start-menu shortcut made for a folder that is gone (this one was moved): it opens this folder from now on (not in the tests:
rem SILICODRAW_NO_BROWSER, set with SILICODRAW_PORT by tests\smoke.ps1)
if not defined SILICODRAW_NO_BROWSER if exist "%APPDATA%\Microsoft\Windows\Start Menu\Programs\SiliCoDraw.lnk" "%PSH%" -NoProfile -ExecutionPolicy Bypass -File "%~dp0shortcut.ps1" -Update >nul 2>nul
rem wait until the server answers (at most 30 s by the clock) instead of opening the browser on an error page, and open it only when the
rem answer proves to be this user's SiliCoDraw (security round 3): asked api/storage with brief=1 and a random nonce, the server adds
rem proof = HMAC-SHA256 of "SiliCoDraw nonce 127.0.0.1 port" with the key in LOCALAPPDATA\SiliCoDraw\server-id (see CLAUDE.md,
rem "Start it"), so another program that took the port never gets the editor's address. Asked at 127.0.0.1 with the name localhost:
rem serve.ps1 answers that name only, and "localhost" alone would try ::1 first (Windows gives up on it only after about 2 s).
rem Exit 2 = something else answers there (another program, or a SiliCoDraw from before an update, which cannot prove itself)
"%PSH%" -NoProfile -ExecutionPolicy Bypass -Command "if ('%PSRV%' -eq '1' -and $ExecutionContext.SessionState.LanguageMode -ne 'FullLanguage') { exit 3 }; $t0 = Get-Date; while (((Get-Date) - $t0).TotalSeconds -lt 30) { $b = New-Object byte[] 16; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); $n = ([BitConverter]::ToString($b) -replace '-', '').ToLower(); try { $q = [Net.HttpWebRequest]::Create('http://127.0.0.1:%PORT%/api/storage?brief=1&nonce=' + $n); $q.Host = 'localhost:%PORT%'; $q.Proxy = $null; $q.Timeout = 5000; $q.ReadWriteTimeout = 5000; $r = $q.GetResponse(); try { $txt = (New-Object IO.StreamReader($r.GetResponseStream())).ReadToEnd() } finally { $r.Close() } } catch { $e = $_.Exception; while ($e.InnerException -and -not $e.Response) { $e = $e.InnerException }; if ($e.Response) { exit 2 }; Start-Sleep -Milliseconds 300; continue }; $k = ''; try { $k = ([IO.File]::ReadAllText($env:LOCALAPPDATA + '\SiliCoDraw\server-id')).Trim() } catch {}; $p = ''; try { $p = [string](($txt | ConvertFrom-Json).proof) } catch {}; if ($k -cmatch '^[0-9a-f]{64}$') { $h = [Security.Cryptography.HMACSHA256]::new([Text.Encoding]::ASCII.GetBytes($k)); $w = ([BitConverter]::ToString($h.ComputeHash([Text.Encoding]::ASCII.GetBytes('SiliCoDraw ' + $n + ' 127.0.0.1 %PORT%'))) -replace '-', '').ToLower(); if ($p -ceq $w) { exit 0 } }; exit 2 }; exit 1"
set "WAITED=%errorlevel%"
if "%WAITED%"=="0" (
  if not defined SILICODRAW_NO_BROWSER start "" http://localhost:%PORT%/
  exit /b 0
)
echo.
if "%WAITED%"=="3" (
  echo  Your IT policy blocks the local SiliCoDraw server on this computer
  echo  ^(PowerShell runs in restricted mode, and Python is not installed^).
  echo  Use SiliCoDraw in your browser instead: https://silicodraw.com
) else if "%WAITED%"=="2" (
  echo  Another program uses port %PORT%, or a SiliCoDraw from before an update is still running there
  echo  ^(quit it with File ^> Quit SiliCoDraw^). Close that program and start SiliCoDraw again.
) else (
  echo  SiliCoDraw did not answer within 30 seconds.
  echo  Click "SiliCoDraw server" in the taskbar to see why, then start SiliCoDraw again.
)
echo.
pause
exit /b 1