#!/usr/bin/env bash
set -euo pipefail

namespace="${1:?Namespace is required}"
deployment="${2:?Deployment is required}"
revision="$(
  kubectl -n "${namespace}" get "deployment/${deployment}" \
    --ignore-not-found \
    -o jsonpath='{.metadata.annotations.deployment\.kubernetes\.io/revision}'
)"

if [[ -z "${revision}" ]]; then
  echo "Deployment ${deployment} has no rollout revision; skipping rollback."
  exit 0
fi

if [[ ! "${revision}" =~ ^[0-9]+$ ]]; then
  echo "Unable to determine rollout revision for ${deployment}: ${revision}" >&2
  exit 1
fi

if (( revision <= 1 )); then
  echo "Deployment ${deployment} has no previous rollout revision; skipping rollback."
  exit 0
fi

kubectl -n "${namespace}" rollout undo "deployment/${deployment}"
