#!/usr/bin/env bash
# Behaviour test for the deploy job's sync steps (ADR-0011): the `aws s3 sync` commands are read out
# of ci.yml and run, as written, against a local S3 stand-in (moto, pinned). A stale page goes, a
# hashed asset of the previous release stays, and the new release lands.
set -u
here="$(cd "$(dirname "$0")" && pwd)"
ci="$here/../.github/workflows/ci.yml"
fails=0
work="$(mktemp -d)"
moto_pid=""
cleanup() { [ -z "$moto_pid" ] || kill "$moto_pid" 2>/dev/null; rm -rf "$work"; }
trap cleanup EXIT

expect() { # name, status (0 = holds)
  if [ "$2" = 0 ]; then echo "ok   $1"; else echo "FAIL $1"; fails=$((fails + 1)); fi
}

for tool in aws uvx python3; do
  command -v "$tool" >/dev/null 2>&1 || { echo "FAIL $tool not found: the sync semantics cannot be tested"; exit 1; }
done

port="$(python3 -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')"
uvx --from 'moto[server]==5.2.6' moto_server -H 127.0.0.1 -p "$port" >"$work/moto.log" 2>&1 &
moto_pid=$!
up=1
for _ in $(seq 1 90); do
  if curl -s "http://127.0.0.1:$port" >/dev/null 2>&1; then up=0; break; fi
  sleep 1
done
expect "the S3 stand-in starts" $up
[ "$up" = 0 ] || { cat "$work/moto.log"; exit 1; }

# Fake credentials and the stand-in endpoint only for this test: nothing here reaches AWS.
export AWS_ENDPOINT_URL="http://127.0.0.1:$port" AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_DEFAULT_REGION=eu-central-1
unset AWS_PROFILE
export AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null
export SITE_BUCKET=site-test-bucket

# The deploy job's `aws s3 sync` commands, in order, as written in the workflow.
cmds="$(python3 -I - "$ci" <<'PY'
import sys, yaml
wf = yaml.safe_load(open(sys.argv[1]))
for step in wf["jobs"]["deploy"]["steps"]:
    run = step.get("run", "")
    if "aws s3 sync" in run:
        print(run.strip())
PY
)"
[ "$(printf '%s\n' "$cmds" | grep -c .)" -ge 3 ]; expect "the deploy job syncs hashed assets, the rest and a prune" $?

first_cmd="$(printf '%s\n' "$cmds" | head -n1)"
grep -q '/_astro' <<<"$first_cmd" && ! grep -q -- '--delete' <<<"$first_cmd"; expect "hashed assets are uploaded before the HTML, and never with delete" $?

aws s3 mb "s3://$SITE_BUCKET" >/dev/null 2>&1; expect "the test bucket is created" $?
# The previous release is live: a hashed asset, a page, and a page the new release drops.
mkdir -p "$work/prev/_astro" "$work/site/_astro"
echo old-asset >"$work/prev/_astro/app.OLD1234.js"
echo old-index >"$work/prev/index.html"
echo gone >"$work/prev/retired.html"
aws s3 sync "$work/prev" "s3://$SITE_BUCKET" >/dev/null 2>&1; expect "the previous release is uploaded" $?
# The new release: a new hashed asset, a changed page, no retired.html.
echo new-asset >"$work/site/_astro/app.NEW5678.js"
echo new-index >"$work/site/index.html"

while IFS= read -r cmd; do
  [ -n "$cmd" ] || continue
  # A page that differs from the bucket's copy when the prune runs is re-sent by it, so the header
  # the prune itself sets is what that page is served with.
  if grep -q -- '--delete' <<<"$cmd"; then echo rebuilt-index >"$work/site/index.html"; fi
  (cd "$work" && eval "$cmd") >/dev/null 2>&1; expect "runs: ${cmd:0:72}" $?
done <<<"$cmds"

listing="$(aws s3 ls "s3://$SITE_BUCKET" --recursive 2>&1)"
! grep -q retired.html <<<"$listing"; expect "a stale page is removed" $?
grep -q "_astro/app.OLD1234.js" <<<"$listing"; expect "a hashed asset from the previous release stays" $?
grep -q "_astro/app.NEW5678.js" <<<"$listing"; expect "the new hashed asset is uploaded" $?
[ "$(aws s3 cp "s3://$SITE_BUCKET/index.html" - 2>/dev/null)" = rebuilt-index ]; expect "the page is replaced by the new release, the prune's copy last" $?

cache_control() { aws s3api head-object --bucket "$SITE_BUCKET" --key "$1" --query CacheControl --output text 2>/dev/null; }
[ "$(cache_control _astro/app.NEW5678.js)" = "public, max-age=31536000, immutable" ]; expect "a hashed asset is served immutable for a year" $?
max_age="$(cache_control index.html | sed -n 's/.*max-age=\([0-9]*\).*/\1/p')"
[ -n "$max_age" ] && [ "$max_age" -le 300 ]; expect "HTML is cached for at most 300 s, a page the prune re-sent included" $?

exit "$fails"
