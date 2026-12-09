#!/bin/sh
# Starts a packaged Lightz.app and fails unless its window loads.
#
# With LIGHTZ_SMOKE_TEST=1 the app quits with 0 once its window has loaded
# (electron/main/index.ts). A crash at start, such as a module missing from
# the package, either exits non-zero or leaves an error dialog open, which
# the timeout catches.
#
# Usage: sh scripts/smoke-test-app.sh dist-electron/mac-arm64/Lightz.app
set -u

app="${1:?path to Lightz.app}"
bin="$app/Contents/MacOS/Lightz"
timeout_s=60
log=$(mktemp)

LIGHTZ_SMOKE_TEST=1 "$bin" > "$log" 2>&1 &
pid=$!

waited=0
while kill -0 "$pid" 2>/dev/null; do
  if [ "$waited" -ge "$timeout_s" ]; then
    kill "$pid" 2>/dev/null
    echo "smoke test: $app did not finish loading within ${timeout_s}s" >&2
    tail -20 "$log" >&2
    rm -f "$log"
    exit 1
  fi
  sleep 1
  waited=$((waited + 1))
done

wait "$pid"
status=$?
if [ "$status" -ne 0 ]; then
  echo "smoke test: $app exited with $status" >&2
  tail -20 "$log" >&2
  rm -f "$log"
  exit 1
fi
rm -f "$log"
echo "smoke test: $app loaded"
