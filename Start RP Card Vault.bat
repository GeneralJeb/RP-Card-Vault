@echo off
setlocal
cd /d "%~dp0"

rem The port the vault runs on. Browser storage is keyed to the address, so
rem every port is a separate vault: its own database and folder permissions.
rem To run a second copy side by side, give it its own port in a file named
rem vault.local next to this one (see HOW TO RUN.txt), e.g.  port=8791
set VAULT_PORT=8790
set VAULT_LABEL=
rem Spaces around a name or value are dropped and a port that isn't a number
rem means 8790, the same as in RP Card Vault.vbs, so every launcher agrees.
if exist "%~dp0vault.local" (
  for /f "usebackq tokens=1,* delims==" %%a in ("%~dp0vault.local") do (
    for /f "tokens=1,2" %%k in ("%%a") do if "%%l"=="" (
      if /i "%%k"=="port" for /f "tokens=1" %%v in ("%%b") do set VAULT_PORT=%%v
      if /i "%%k"=="label" for /f "tokens=*" %%v in ("%%b") do set VAULT_LABEL=%%v
    )
  )
)
for /f "delims=0123456789" %%x in ("%VAULT_PORT%") do set VAULT_PORT=8790
rem Brackets inside an if block need ^ before them, or cmd ends the block there.
rem The label goes in by a for variable, read after the line is parsed, so its
rem own brackets or & are just text.
if defined VAULT_LABEL (
  for /f "delims=" %%t in ("%VAULT_LABEL%") do title RP Card Vault ^(%%t, port %VAULT_PORT%^)
) else (
  title RP Card Vault ^(port %VAULT_PORT%^)
)

if not exist "RP_Card_Vault.html" (
  echo.
  echo   RP_Card_Vault.html is not in this folder:
  rem The folder goes in by a for variable, like the label above, so a ) or &
  rem in its name ("RP-Card-Vault (1)") is just text and doesn't end this block.
  for %%d in ("%~dp0") do echo     %%~d
  echo.
  echo   Put this .bat file next to RP_Card_Vault.html and run it again.
  echo.
  pause
  exit /b 1
)

rem Always start from a clean slate. "RP Card Vault.vbs" leaves node running in
rem a hidden window, so without this you would edit serve.js, run this, be told
rem the vault is "already running", and go on testing the OLD code.
rem
rem --restart does the work: the new server asks the running one to stand down
rem over HTTP and then takes the port. No netstat parsing, no PID matching, and
rem it can only ever stop a server that answers to the vault's own API.
rem
rem Stop RP Card Vault.bat stays as the fallback for the two cases HTTP cannot
rem cover: a server too old to have the shutdown route, and one that has wedged.
rem A portable Node kept with the vault comes first (node\node.exe, or node.exe
rem next to this file), so the vault can run from a USB drive on a computer
rem that has no Node installed. Download the Windows "zip" build from
rem nodejs.org and unpack it into a folder named node here.
rem The quotes around name=value keep an & in the folder's name inside the value.
set NODE_EXE=
if exist "%~dp0node\node.exe" set "NODE_EXE=%~dp0node\node.exe"
if not defined NODE_EXE if exist "%~dp0node.exe" set "NODE_EXE=%~dp0node.exe"
if defined NODE_EXE (
  echo   Starting with the portable Node on port %VAULT_PORT%...
  "%NODE_EXE%" "%~dp0serve.js" %VAULT_PORT% --restart
  goto :done
)

rem Then an installed Node - you already have it if you run SillyTavern.
where node >nul 2>nul
if %errorlevel%==0 (
  echo   Starting with Node on port %VAULT_PORT%...
  node "%~dp0serve.js" %VAULT_PORT% --restart
  goto :done
)

rem No Node: say how to get it. There is no fallback to another web server on
rem purpose: only serve.js adds the protections SECURITY.md describes (the
rem page's security policy, its headers, the address check), and a plain server
rem would quietly serve the vault without them.
echo.
echo   Node.js was not found on this machine.
echo.
echo   Get it from https://nodejs.org  (LTS installer), or put a portable
echo   Node in a folder named node next to this file (node\node.exe).
echo   If you run SillyTavern, you already have it; this window just
echo   cannot see it, which usually means Node is not on your PATH.
echo.
echo   RP_Card_Vault.html still opens straight from its file, with fewer
echo   features: folders are read-only there, and nothing is kept between visits.
echo.
pause
exit /b 1

:done
echo.
echo   Server stopped.
echo.
echo   Running this again always restarts from the serve.js on disk, so there
echo   is no need to stop anything by hand after an edit.
echo.
pause
