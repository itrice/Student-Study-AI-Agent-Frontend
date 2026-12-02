#!/usr/bin/env bash
set -euo pipefail

base_url="${SMOKE_TEST_URL:-http://student-study-ai-agent-frontend.home.arpa}"
curl_resolve=()

if [[ -n "${SMOKE_TEST_INGRESS_IP:-}" ]]; then
  host="${base_url#*://}"
  host="${host%%/*}"
  case "${base_url}" in
    http://*) port=80 ;;
    https://*) port=443 ;;
    *)
      echo "Unsupported smoke test URL: ${base_url}" >&2
      exit 1
      ;;
  esac
  curl_resolve=(--resolve "${host}:${port}:${SMOKE_TEST_INGRESS_IP}")
fi

curl --noproxy '*' "${curl_resolve[@]}" --fail --silent --show-error --retry 10 --retry-connrefused \
  --retry-delay 3 --max-time 10 "${base_url}/" --output /dev/null

for path in /practice /mistakes /profile /parent /service-worker.js /api/health; do
  curl --noproxy '*' "${curl_resolve[@]}" --fail --silent --show-error --max-time 10 \
    "${base_url}${path}" --output /dev/null
done

echo "Smoke test passed: ${base_url}"
