@echo off
setlocal EnableExtensions DisableDelayedExpansion
rem Use the installed Node.js from PATH, never a bundled executable beside a document.
set "DEBUG="
set "PWDEBUG="
set "NODE_DEBUG="
set "PW_PROFILE_DIR="
set "ITRSNAP_NODE="
for %%N in (node.exe) do set "ITRSNAP_NODE=%%~$PATH:N"
if not defined ITRSNAP_NODE goto :setup
pushd "%~dp0" || goto :setup
if not exist "ITRSnap.html" goto :missing
if not exist "portal\start.cjs" goto :missing
if not exist "portal\node_modules\playwright-core\index.js" goto :missing
"%ITRSNAP_NODE%" "portal\start.cjs"
set "RESULT=%ERRORLEVEL%"
popd
if not "%RESULT%"=="0" pause
exit /b %RESULT%

:missing
popd
:setup
echo Extract the entire ITRSnap folder first. For the portal helper,
echo install Node.js 20 or newer and Chrome or Microsoft Edge.
echo For offline imports, simply open ITRSnap.html.
pause
exit /b 1
