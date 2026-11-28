#!/usr/bin/env bash
# Behaviour tests for dash-check.sh. The dashes are written as escapes so this file holds none itself.
set -u
here="$(cd "$(dirname "$0")" && pwd)"
check="$here/dash-check.sh"
fails=0
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

em="$(printf '\xe2\x80\x94')"
en="$(printf '\xe2\x80\x93')"

new_repo() {
  rm -rf "$work/repo" && mkdir -p "$work/repo/apps/web/content" "$work/repo/apps/web/src" "$work/repo/docs" && cd "$work/repo" || exit 1
  git init -q . && git config user.email t@example.test && git config user.name t
  printf 'plain - hyphen\n' >apps/web/content/en.yaml
}

expect() { # name, want-exit, got-exit
  if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (want exit $2, got $3)"; fails=$((fails + 1)); fi
}

new_repo
git add . && "$check" >/dev/null 2>&1; expect "a tree with plain hyphens passes" 0 $?

new_repo
printf 'headline: one %s two\n' "$em" >apps/web/content/en.yaml
git add . && out="$("$check" 2>&1)"; code=$?
expect "an em dash in the content file fails" 1 "$code"
case "$out" in *apps/web/content/en.yaml:1*) echo "ok   the file and line are named" ;; *) echo "FAIL the offence is not located: $out"; fails=$((fails + 1)) ;; esac

new_repo
printf '// one %s two\n' "$en" >apps/web/src/a.ts
git add . && "$check" >/dev/null 2>&1; expect "an en dash in source code fails" 1 $?

new_repo
printf 'prose %s here\n' "$em" >docs/notes.md
git add . && "$check" >/dev/null 2>&1; expect "prose under docs is not source code and passes" 0 $?

new_repo
printf '// %s\n' "$em" >apps/web/src/staged-only.ts
"$check" >/dev/null 2>&1; expect "an untracked file is not scanned" 0 $?

new_repo
printf '%s\n' "$em" >odd.txt
git add . && "$check" odd.txt >/dev/null 2>&1; expect "a file named on the command line is scanned" 1 $?

new_repo
"$check" no-such-file.txt >/dev/null 2>&1; expect "an unreadable input fails, never passes" 2 $?

new_repo
printf '%s\n' "$em" >"with space.txt"
out="$("$check" "with space.txt" 2>&1)"; code=$?
expect "a path with a space is scanned" 1 "$code"
case "$out" in *"with space.txt:1"*) echo "ok   the spaced path is named whole" ;; *) echo "FAIL spaced path split: $out"; fails=$((fails + 1)) ;; esac

[ "$fails" = 0 ] || { echo "$fails failed"; exit 1; }
