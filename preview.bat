@echo off
rem Double-click to preview the site at http://localhost:5500. Close this window to stop.
rem The edit page is at http://localhost:5500/admin/ and needs Node.js.
rem Uses Node.js if it's installed (tools\serve.js), otherwise Python. With neither, opens index.html directly.
cd /d "%~dp0"

where node >nul 2>&1
if not errorlevel 1 goto node

rem "python --version" fails for the Microsoft Store placeholder too, so this only passes for a real Python.
rem "call" lets this script carry on when python is itself a .bat or .cmd shim (pyenv and similar).
call python --version >nul 2>&1
if not errorlevel 1 goto python

echo Neither Python nor Node.js is installed, so opening index.html directly instead.
start "" index.html
goto :eof

:python
start "" http://localhost:5500
python -m http.server 5500 --bind 127.0.0.1
goto :eof

:node
start "" http://localhost:5500
node tools\serve.js 5500
