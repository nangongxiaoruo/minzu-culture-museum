@echo off
setlocal
cd /d "%~dp0" || exit /b 1

if not exist "dist\main.js" (
  echo Project is not built. Run npm install and npm run build from this folder.
  goto :failed
)

if defined MUSEUM_NODE_EXE (
  if not exist "%MUSEUM_NODE_EXE%" (
    echo MUSEUM_NODE_EXE does not point to an existing node.exe.
    goto :failed
  )
  goto :check_node
)

if exist "%~dp0runtime\node.exe" (
  set "MUSEUM_NODE_EXE=%~dp0runtime\node.exe"
  goto :check_node
)

where.exe node.exe >nul 2>&1
if not errorlevel 1 set "MUSEUM_NODE_EXE=node.exe"
if defined MUSEUM_NODE_EXE goto :check_node

if exist "%ProgramFiles%\nodejs\node.exe" set "MUSEUM_NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if defined MUSEUM_NODE_EXE goto :check_node

if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "MUSEUM_NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if defined MUSEUM_NODE_EXE goto :check_node

if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" set "MUSEUM_NODE_EXE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if defined MUSEUM_NODE_EXE goto :check_node

echo Node.js was not found. Install Node.js 24 LTS from https://nodejs.org/
echo Then close this window and open this launcher again.
goto :failed

:check_node
"%MUSEUM_NODE_EXE%" --disable-warning=ExperimentalWarning -e "require('node:sqlite').DatabaseSync"
if errorlevel 1 (
  echo This project requires Node.js 22.13 or later. Node.js 24 LTS is recommended.
  goto :failed
)
if not defined PORT set "PORT=0"
set "MUSEUM_OPEN_BROWSER=1"
"%MUSEUM_NODE_EXE%" --disable-warning=ExperimentalWarning "dist\main.js"
if errorlevel 1 goto :failed
exit /b 0

:failed
pause
exit /b 1
