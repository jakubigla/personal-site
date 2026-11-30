#!/usr/bin/env bash
# Behaviour tests for check-dependabot-cooldown.py: the real config passes and each way an updates
# entry can fall short of the seven-day cooldown is rejected.
set -u
here="$(cd "$(dirname "$0")" && pwd)"
check="$here/check-dependabot-cooldown.py"
root="$here/.."
fails=0
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

expect() { # name, want-exit, got-exit
  if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (want exit $2, got $3)"; fails=$((fails + 1)); fi
}

cfg() { # name, then the yaml of the updates list
  printf 'version: 2\nupdates:\n%s\n' "$2" >"$work/$1.yml"
}
ok='  - package-ecosystem: npm
    directory: /apps/web
    schedule:
      interval: weekly
    cooldown:
      default-days: 7'

cfg good "$ok"
"$check" "$work/good.yml" >/dev/null 2>&1; expect "an entry with a seven-day cooldown passes" 0 $?
cfg longer "$(printf '%s' "$ok" | sed 's/default-days: 7/default-days: 14/')"
"$check" "$work/longer.yml" >/dev/null 2>&1; expect "a longer cooldown passes" 0 $?

cfg missing '  - package-ecosystem: npm
    directory: /apps/web
    schedule:
      interval: weekly'
out="$("$check" "$work/missing.yml" 2>&1)"; code=$?
expect "an entry without a cooldown is rejected" 1 "$code"
case "$out" in *npm*/apps/web*) echo "ok   the failing entry is named" ;; *) echo "FAIL the failing entry is not named"; fails=$((fails + 1)) ;; esac

cfg three "$(printf '%s' "$ok" | sed 's/default-days: 7/default-days: 3/')"
"$check" "$work/three.yml" >/dev/null 2>&1; expect "default-days of 3 is rejected" 1 $?
cfg six "$(printf '%s' "$ok" | sed 's/default-days: 7/default-days: 6/')"
"$check" "$work/six.yml" >/dev/null 2>&1; expect "default-days of 6 is rejected" 1 $?
cfg zero "$(printf '%s' "$ok" | sed 's/default-days: 7/default-days: 0/')"
"$check" "$work/zero.yml" >/dev/null 2>&1; expect "default-days of 0 is rejected" 1 $?
cfg text "$(printf '%s' "$ok" | sed 's/default-days: 7/default-days: seven/')"
"$check" "$work/text.yml" >/dev/null 2>&1; expect "a non-numeric default-days is rejected" 1 $?
cfg bool "$(printf '%s' "$ok" | sed 's/default-days: 7/default-days: true/')"
"$check" "$work/bool.yml" >/dev/null 2>&1; expect "a boolean default-days is rejected" 1 $?
cfg nodefault '  - package-ecosystem: npm
    directory: /apps/web
    schedule:
      interval: weekly
    cooldown:
      semver-major-days: 30'
"$check" "$work/nodefault.yml" >/dev/null 2>&1; expect "a cooldown with no default-days is rejected" 1 $?

# A per-update-type override or a dependency list can shorten the wait below 7 days for some
# releases while default-days still says 7.
for kind in major minor patch; do
  cfg "short-$kind" "$ok
      semver-$kind-days: 1"
  out="$("$check" "$work/short-$kind.yml" 2>&1)"; code=$?
  expect "semver-$kind-days of 1 is rejected" 1 "$code"
  case "$out" in *semver-$kind-days*) echo "ok   the short semver-$kind-days is named" ;; *) echo "FAIL the short semver-$kind-days is not named"; fails=$((fails + 1)) ;; esac
  cfg "long-$kind" "$ok
      semver-$kind-days: 30"
  "$check" "$work/long-$kind.yml" >/dev/null 2>&1; expect "semver-$kind-days of 30 passes" 0 $?
done
cfg semvertext "$ok
      semver-patch-days: soon"
"$check" "$work/semvertext.yml" >/dev/null 2>&1; expect "a non-numeric semver-patch-days is rejected" 1 $?
cfg exclude "$ok
      exclude: ['*']"
"$check" "$work/exclude.yml" >/dev/null 2>&1; expect "a cooldown that excludes dependencies is rejected" 1 $?
cfg excludeone "$ok
      exclude: [lodash]"
"$check" "$work/excludeone.yml" >/dev/null 2>&1; expect "a cooldown that excludes one dependency is rejected" 1 $?
cfg include "$ok
      include: [lodash]"
"$check" "$work/include.yml" >/dev/null 2>&1; expect "a cooldown limited to some dependencies is rejected" 1 $?
cfg includeall "$ok
      include: ['*']"
"$check" "$work/includeall.yml" >/dev/null 2>&1; expect "a cooldown that includes every dependency passes" 0 $?

# A new entry beside a compliant one is the case a pull request adds.
cfg added "$ok
  - package-ecosystem: github-actions
    directory: /
    schedule:
      interval: weekly"
"$check" "$work/added.yml" >/dev/null 2>&1; expect "a new entry without a cooldown beside a good one is rejected" 1 $?
cfg multi "$ok
  - package-ecosystem: terraform
    directories: [/infra/a, /infra/b]
    schedule:
      interval: weekly
    cooldown:
      default-days: 7"
"$check" "$work/multi.yml" >/dev/null 2>&1; expect "an entry with several directories and a cooldown passes" 0 $?

printf 'version: 2\n' >"$work/none.yml"
"$check" "$work/none.yml" >/dev/null 2>&1; expect "a config with no updates is rejected" 1 $?
"$check" "$work/absent.yml" >/dev/null 2>&1; expect "a missing file fails closed" 1 $?

"$check" "$root/.github/dependabot.yml"; expect "dependabot.yml passes" 0 $?

exit "$fails"
