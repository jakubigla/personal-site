#!/usr/bin/env bash
# Scan one Terraform root with the built-in checks plus the custom policies and fail on any
# finding. With --require-budget the root must also contain a budget that passes CKV_PS_009, and
# with --require-deploy-role a deploy role that passes CKV_PS_010 and CKV_PS_011: a per-resource
# policy cannot fire on a resource that was deleted, and it returns UNKNOWN (neither pass nor
# fail) for a policy Checkov cannot render, so presence of a pass is asserted here.
set -euo pipefail

here="$(cd "$(dirname "$0")/.." && pwd)"
require_budget=0
require_deploy_role=0
while [ $# -gt 0 ]; do
  case "$1" in
    --require-budget) require_budget=1; shift ;;
    --require-deploy-role) require_deploy_role=1; shift ;;
    *) break ;;
  esac
done
root="${1:?usage: check.sh [--require-budget] [--require-deploy-role] <terraform root>}"

out="$(mktemp)"
trap 'rm -f "$out"' EXIT

checkov -d "$root" --config-file "$here/../.checkov.yaml" --external-checks-dir "$here/policies/checks" \
  -o json >"$out" || true

python3 -I - "$out" "$require_budget" "$require_deploy_role" <<'PY'
import json, sys

data = json.load(open(sys.argv[1]))
reports = data if isinstance(data, list) else [data]
failed, passed = [], set()
for rep in reports:
    res = rep.get("results", {})
    failed += [f'{c["check_id"]} {c["resource"]} ({c["file_path"]})' for c in res.get("failed_checks", [])]
    passed |= {c["check_id"] for c in res.get("passed_checks", [])}
if failed:
    print("policy failures:\n  " + "\n  ".join(sorted(set(failed))))
    sys.exit(1)
if sys.argv[2] == "1" and "CKV_PS_009" not in passed:
    print("policy failure: CKV_PS_009 no monthly budget in this root")
    sys.exit(1)
if sys.argv[3] == "1":
    missing = sorted({"CKV_PS_010", "CKV_PS_011"} - passed)
    if missing:
        print("policy failure: no deploy role passes " + ", ".join(missing) + " (absent or written so the check cannot read it)")
        sys.exit(1)
print("policies pass")
PY
