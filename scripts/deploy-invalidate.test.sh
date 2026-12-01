#!/usr/bin/env bash
# Behaviour test for the deploy job's invalidation step: the step is read out of ci.yml and run, as
# written, against a stand-in `aws` that answers like CloudFront. The run's log must name the status
# Completed, and a status that is anything else must fail the run.
set -u
here="$(cd "$(dirname "$0")" && pwd)"
ci="$here/../.github/workflows/ci.yml"
fails=0
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

expect() { # name, status (0 = holds)
  if [ "$2" = 0 ]; then echo "ok   $1"; else echo "FAIL $1"; fails=$((fails + 1)); fi
}

step="$(python3 -I - "$ci" <<'PY'
import sys, yaml
wf = yaml.safe_load(open(sys.argv[1]))
for s in wf["jobs"]["deploy"]["steps"]:
    if "create-invalidation" in s.get("run", ""):
        print(s["run"])
PY
)"
[ -n "$step" ]; expect "the deploy job has an invalidation step" $?

mkdir -p "$work/bin"
cat >"$work/bin/aws" <<'SH'
#!/usr/bin/env bash
# Records each call; get-invalidation answers with $FAKE_STATUS.
echo "$*" >>"$FAKE_LOG"
case "$*" in
  *create-invalidation*) echo I123 ;;
  *wait*) ;;
  *get-invalidation*) echo "$FAKE_STATUS" ;;
esac
SH
chmod +x "$work/bin/aws"

run_step() { # status -> exit code, output in $work/out
  FAKE_STATUS="$1" FAKE_LOG="$work/calls" DISTRIBUTION_ID=EDIST PATH="$work/bin:$PATH" bash -c "set -e; $step" >"$work/out" 2>&1
}

: >"$work/calls"
run_step Completed; expect "a completed invalidation passes the step" $?
grep -q "invalidation I123 status: Completed" "$work/out"; expect "the log shows the invalidation reached Completed" $?
[ "$(grep -n 'wait invalidation-completed' "$work/calls" | cut -d: -f1)" -lt "$(grep -n 'get-invalidation' "$work/calls" | cut -d: -f1)" ]; expect "the status is read after the wait" $?
run_step InProgress; [ $? -ne 0 ]; expect "an invalidation still in progress fails the run" $?

exit "$fails"
