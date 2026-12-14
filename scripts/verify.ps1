# Verify backend pytest, frontend typecheck/build, and frontend unit tests
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

& "$root\backend\.venv\Scripts\python.exe" -m pytest "$root\backend\tests" -v
Set-Location "$root\frontend"
npm test
npm run build
