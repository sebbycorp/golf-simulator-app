@echo off
setlocal
set FAIL=0
cd /d "%~dp0"

echo == Range Shot desktop check ==

pushd game
call npm install
if errorlevel 1 set FAIL=1
call npm run build
if errorlevel 1 (echo FAIL  game build & set FAIL=1) else (echo PASS  game build)
call npm test
if errorlevel 1 (echo FAIL  vitest & set FAIL=1) else (echo PASS  vitest)
popd

pushd tracker
py -m pip install -r requirements.txt pytest-asyncio
py -m pytest -q
if errorlevel 1 (echo FAIL  pytest & set FAIL=1) else (echo PASS  pytest)
popd

pushd game
call npx playwright install chromium
call npm run test:e2e
if errorlevel 1 (echo FAIL  playwright e2e & set FAIL=1) else (echo PASS  playwright e2e)
popd

echo.
if "%FAIL%"=="0" (
  echo PASS  all desktop checks
  exit /b 0
)
echo FAIL  one or more desktop checks
exit /b 1
