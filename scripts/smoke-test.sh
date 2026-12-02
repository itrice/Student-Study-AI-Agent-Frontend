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

check_url() {
  local url="$1"

  if ! curl --noproxy '*' "${curl_resolve[@]}" \
    --fail --silent --show-error \
    --retry 5 --retry-all-errors --retry-delay 2 --retry-max-time 20 \
    --max-time 10 "${url}" --output /dev/null; then
    echo "Smoke test failed for ${url}" >&2
    return 1
  fi
}

check_url "${base_url}/"

for path in /practice /mistakes /profile /parent /service-worker.js /api/health; do
  check_url "${base_url}${path}"
done

echo "Smoke test passed: ${base_url}"
