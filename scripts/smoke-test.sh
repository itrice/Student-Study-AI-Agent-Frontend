#!/usr/bin/env bash
set -euo pipefail

base_url="${PROD_URL:-http://student-study-ai-agent-frontend.home.arpa}"

curl --fail --silent --show-error --retry 10 --retry-connrefused \
  --retry-delay 3 --max-time 10 "${base_url}/" --output /dev/null

for path in /practice /mistakes /profile /parent /service-worker.js /api/health; do
  curl --fail --silent --show-error --max-time 10 \
    "${base_url}${path}" --output /dev/null
done

echo "Production smoke test passed: ${base_url}"
