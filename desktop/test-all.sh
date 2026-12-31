#!/usr/bin/env bash
set -u
ROOT="$(cd "$(dirname "$0")" && pwd)"
fail=0
pass() { echo "PASS  $1"; }
bad() { echo "FAIL  $1"; fail=1; }

echo "== Range Shot desktop check =="

if (cd "$ROOT/game" && npm install && npm run build); then pass "game build"; else bad "game build"; fi
if (cd "$ROOT/game" && npm test); then pass "vitest"; else bad "vitest"; fi
if (cd "$ROOT/tracker" && python3 -m pip install -r requirements.txt pytest-asyncio >/dev/null && python3 -m pytest -q); then pass "pytest"; else bad "pytest"; fi
if (cd "$ROOT/game" && npx playwright install chromium >/dev/null && npm run test:e2e); then pass "playwright e2e"; else bad "playwright e2e"; fi

echo
if [ "$fail" -eq 0 ]; then
  echo "PASS  all desktop checks"
  exit 0
fi
echo "FAIL  one or more desktop checks"
exit 1
