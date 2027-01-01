#!/usr/bin/env bash
# Bir-biriga boğliq bölmagan tekshiruvlarni parallel yuritadi.
set -u
logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT
failed=0
pids=()
tasks=(lint typecheck test:unit test:integration)
for task in "${tasks[@]}"; do
  corepack pnpm run "$task" >"$logs/$task" 2>&1 &
  pids+=($!)
done
for i in "${!tasks[@]}"; do
  if wait "${pids[$i]}"; then
    echo "ok     ${tasks[$i]}  $(grep -E '^ +Tests ' "$logs/${tasks[$i]}" | xargs)"
  else
    failed=1
    echo "XATO   ${tasks[$i]}"
    tail -n 60 "$logs/${tasks[$i]}"
  fi
done
exit $failed
