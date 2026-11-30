#!/usr/bin/env bash
# Behaviour tests for denylist-check.sh. Every term here is a made-up placeholder, never a real name.
set -u
here="$(cd "$(dirname "$0")" && pwd)"
check="$here/denylist-check.sh"
fails=0
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

term="zzq-placeholder-client"

new_repo() {
  rm -rf "$work/repo" && mkdir -p "$work/repo" && cd "$work/repo" || exit 1
  git init -q . && git config user.email t@example.test && git config user.name t
  printf 'plain text\n' >clean.txt
}

expect() { # name, want-exit, got-exit
  if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (want exit $2, got $3)"; fails=$((fails + 1)); fi
}

new_repo
printf 'We worked with %s on the platform\n' "$term" >content.yaml
git add . && out="$(DENYLIST="$term" "$check" 2>&1)"; code=$?
expect "a denied term fails the check" 1 "$code"
case "$out" in *"$term"*) echo "FAIL the term was printed"; fails=$((fails + 1)) ;; *) echo "ok   the term is never printed" ;; esac
case "$out" in *content.yaml*) echo "ok   the offending file is named" ;; *) echo "FAIL the offending file is not named"; fails=$((fails + 1)) ;; esac

new_repo
printf 'We worked with %s\n' "$(printf '%s' "$term" | tr 'a-z' 'A-Z')" >content.yaml
git add . && DENYLIST="$term" "$check" >/dev/null 2>&1; expect "matching ignores case" 1 $?

# A proof item in the content file: its value or its label holding a term fails the check, unprinted.
for field in value label; do
  new_repo
  mkdir -p apps/web/content
  if [ "$field" = value ]; then v="$term"; l="in technology"; else v="20 years"; l="at $term"; fi
  printf 'proof:\n  items:\n    - value: %s\n      label: %s\n' "$v" "$l" >apps/web/content/en.yaml
  git add . && out="$(DENYLIST="$term" "$check" 2>&1)"; code=$?
  expect "a proof item's $field holding a term fails" 1 "$code"
  case "$out" in *"$term"*) echo "FAIL a proof item's term was printed"; fails=$((fails + 1)) ;; *) echo "ok   a proof item's $field term is never printed" ;; esac
  case "$out" in *apps/web/content/en.yaml*) echo "ok   the content file is named" ;; *) echo "FAIL the content file is not named"; fails=$((fails + 1)) ;; esac
done

new_repo
printf 'x\n' >"$term.txt"
git add . && out="$(DENYLIST="$term" "$check" 2>&1)"; code=$?
expect "a denied term in a file name fails" 1 "$code"
case "$out" in *"$term"*) echo "FAIL the term leaked through a file name"; fails=$((fails + 1)) ;; *) echo "ok   a file name holding a term is not echoed" ;; esac

# A work card's outcome line and the pre-sales result line sit in the content file: either holding a
# denied term fails the check without printing it.
for field in "outcome" "result_line"; do
  new_repo
  mkdir -p apps/web/content
  if [ "$field" = outcome ]; then
    printf 'selected_work:\n  cards:\n    - label: Engineering firm\n      outcome: Delivered for %s last year\n' "$term" >apps/web/content/en.yaml
  else
    printf 'how_i_can_help:\n  result_line: Delivered for %s last year\n' "$term" >apps/web/content/en.yaml
  fi
  git add . && out="$(DENYLIST="$term" "$check" 2>&1)"; code=$?
  expect "a denied term in a content $field fails" 1 "$code"
  case "$out" in *"$term"*) echo "FAIL the term leaked from a content $field"; fails=$((fails + 1)) ;; *) echo "ok   a content $field's term is never printed" ;; esac
done

new_repo
git add . && DENYLIST="$term" "$check" >/dev/null 2>&1; expect "a clean tree passes" 0 $?

new_repo
git add . && env -u DENYLIST "$check" >/dev/null 2>&1; expect "a missing denylist fails closed" 2 $?

new_repo
git add . && DENYLIST="" "$check" >/dev/null 2>&1; expect "an empty denylist fails closed" 2 $?

new_repo
git add . && DENYLIST=$'\n  \n' "$check" >/dev/null 2>&1; expect "a blank-only denylist fails closed" 2 $?

new_repo
printf '%s\n' "$term" >.denylist.local
printf 'about %s\n' "$term" >content.yaml
git add content.yaml clean.txt && env -u DENYLIST "$check" >/dev/null 2>&1; expect "the local file feeds the check" 1 $?

new_repo
git add . && env -u DENYLIST "$check" --optional >/dev/null 2>&1; expect "the hook may skip when no list exists" 0 $?

new_repo
printf 'about %s\n' "$term" >content.yaml
git add . && DENYLIST="$term" "$check" clean.txt >/dev/null 2>&1; expect "only the named files are scanned" 0 $?
DENYLIST="$term" "$check" content.yaml >/dev/null 2>&1; expect "a named file holding a term fails" 1 $?

# git quotes non-ASCII paths by default; such a file must still be read, not skipped as missing.
new_repo
printf 'about %s\n' "$term" >"zażółć notes.txt"
git add . && DENYLIST="$term" "$check" >/dev/null 2>&1; expect "a non-ASCII file name is still scanned" 1 $?

new_repo
printf 'x\n' >"$term-łódź.txt"
git add . && out="$(DENYLIST="$term" "$check" 2>&1)"; code=$?
expect "a denied term in a non-ASCII file name fails" 1 "$code"
case "$out" in *"$term"*) echo "FAIL the term leaked through a non-ASCII file name"; fails=$((fails + 1)) ;; *) echo "ok   a non-ASCII file name holding a term is not echoed" ;; esac

# Squash merges copy branch commit messages and the PR title into main's history, so CI reads them too.
new_repo
git add . && git commit -qm "start"
base="$(git rev-parse HEAD)"
printf 'more\n' >>clean.txt && git commit -qam "notes from the $term call"
out="$(DENYLIST="$term" DENYLIST_COMMITS="$base..HEAD" "$check" 2>&1)"; code=$?
expect "a denied term in a commit message fails" 1 "$code"
case "$out" in *"$term"*) echo "FAIL the term was printed from a message"; fails=$((fails + 1)) ;; *) echo "ok   a message's term is never printed" ;; esac
case "$out" in *"$(git rev-parse --short HEAD)"*) echo "ok   the offending commit is named" ;; *) echo "FAIL the offending commit is not named"; fails=$((fails + 1)) ;; esac
DENYLIST="$term" DENYLIST_COMMITS="HEAD..HEAD" "$check" >/dev/null 2>&1; expect "commits outside the range are not read" 0 $?
DENYLIST="$term" "$check" >/dev/null 2>&1; expect "messages are read only when a range is given" 0 $?
DENYLIST="$term" DENYLIST_COMMITS="no-such-ref..HEAD" "$check" >/dev/null 2>&1; expect "an unreadable range fails closed" 2 $?

new_repo
git add . && out="$(DENYLIST="$term" DENYLIST_TITLE="Add the $term case study" "$check" 2>&1)"; code=$?
expect "a denied term in the title fails" 1 "$code"
case "$out" in *"$term"*) echo "FAIL the term was printed from the title"; fails=$((fails + 1)) ;; *) echo "ok   the title's term is never printed" ;; esac
DENYLIST="$term" DENYLIST_TITLE="Add the case study" "$check" >/dev/null 2>&1; expect "a clean title passes" 0 $?

# The PR description and the branch name are public on the PR page and the description is copied into
# the squash commit, so they are read too. Both arrive as data in environment variables.
for pair in "DENYLIST_BODY|description" "DENYLIST_BRANCH|branch name"; do
  var="${pair%%|*}"; label="${pair#*|}"
  new_repo
  git add . && out="$(env DENYLIST="$term" "$var=Notes on the $term case study" "$check" 2>&1)"; code=$?
  expect "a denied term in the $label fails" 1 "$code"
  case "$out" in *"$term"*) echo "FAIL the term was printed from the $label"; fails=$((fails + 1)) ;; *) echo "ok   the $label's term is never printed" ;; esac
  case "$out" in *"$var"*) echo "ok   the $label is named as the source" ;; *) echo "FAIL the $label is not named"; fails=$((fails + 1)) ;; esac
  env DENYLIST="$term" "$var=A clean text" "$check" >/dev/null 2>&1; expect "a clean $label passes" 0 $?
  env DENYLIST="$term" "$var=" "$check" >/dev/null 2>&1; expect "an empty $label passes" 0 $?
done
# A branch name holds no spaces, so a name of several words is joined there by -, _, / or .
new_repo
git add .
for branch in feature/zzq-alpha-zzq-beta-site feature/zzq-alpha_zzq-beta zzq-alpha/zzq-beta fix/ZZQ-ALPHA.ZZQ-BETA; do
  out="$(DENYLIST="zzq-alpha zzq-beta" DENYLIST_BRANCH="$branch" "$check" 2>&1)"; code=$?
  expect "a two-word term joined by separators in the branch name $branch fails" 1 "$code"
  case "$out" in *zzq-alpha*|*zzq-beta*) echo "FAIL the joined term was printed"; fails=$((fails + 1)) ;; *) echo "ok   a joined term is never printed" ;; esac
done
DENYLIST="$term" DENYLIST_BRANCH="feature/zzq_placeholder_client" "$check" >/dev/null 2>&1; expect "a hyphenated term written with other separators in the branch name fails" 1 $?
DENYLIST="zzq-alpha zzq-beta" DENYLIST_BRANCH="feature/zzq-alpha-and-zzq-beta" "$check" >/dev/null 2>&1; expect "the two words apart in the branch name pass" 0 $?
DENYLIST=$'-\n'"$term" DENYLIST_BRANCH="cleanwork" "$check" >/dev/null 2>&1; expect "a term made only of separators does not match every branch" 0 $?

new_repo
git add . && DENYLIST="$term" DENYLIST_BODY="$(printf 'first line\nthe %s\nlast' "$term")" "$check" >/dev/null 2>&1; expect "a denied term on a later line of the description fails" 1 $?
git add . && DENYLIST="$term" DENYLIST_BODY="$(printf 'zzq-placeholder\n-client')" "$check" >/dev/null 2>&1; expect "a term only joined by a line break does not match as one word" 0 $?

# A description or branch name is data: shell metacharacters in it never run, and a leading dash is
# no option.
new_repo
git add .
canary="$work/canary"
nasty='$(touch '"$canary"'); `touch '"$canary"'`; touch '"$canary"' #'
DENYLIST="$term" DENYLIST_BODY="$nasty" DENYLIST_BRANCH="$nasty" "$check" >/dev/null 2>&1; expect "metacharacters in the description and branch name pass as plain text" 0 $?
[ ! -e "$canary" ] && echo "ok   metacharacters in the description and branch name never execute" || { echo "FAIL a metacharacter ran"; fails=$((fails + 1)); }
DENYLIST="$term" DENYLIST_BODY="-e $term" "$check" >/dev/null 2>&1; expect "a description starting with a dash is read as text" 1 $?
DENYLIST="$term" DENYLIST_BODY="--no-such-flag" "$check" >/dev/null 2>&1; expect "a description that looks like an option is read as text" 0 $?

# A term pasted into the secret with stray spaces must still match: the padding is not part of the name.
new_repo
printf 'about %s.\n' "$term" >content.yaml
git add . && out="$(DENYLIST="  $term  " "$check" 2>&1)"; code=$?
expect "a padded term still matches" 1 "$code"
case "$out" in *"$term"*) echo "FAIL the padded term was printed"; fails=$((fails + 1)) ;; *) echo "ok   a padded term is never printed" ;; esac
new_repo
git add . && DENYLIST=$'  \t \n'"$term" "$check" >/dev/null 2>&1; expect "a whitespace-only line is dropped, the term still counts" 0 $?

# Case folding must reach non-ASCII letters whatever locale the runner starts with.
new_repo
printf 'about ŻÓŁĆ-klient\n' >content.yaml
git add . && LC_ALL=C LANG=C DENYLIST="żółć-klient" "$check" >/dev/null 2>&1; expect "a Polish term matches its upper-case form" 1 $?

# A file the check cannot read is a failure, never clean.
new_repo
printf 'x\n' >locked.txt
git add . && chmod 000 locked.txt
DENYLIST="$term" "$check" >/dev/null 2>&1; code=$?
chmod 644 locked.txt
[ "$(id -u)" = 0 ] && echo "skip an unreadable file fails (running as root)" || expect "an unreadable file fails the check" 2 "$code"

# Binary files are scanned too: a term inside one must not slip through.
new_repo
printf 'PNG\000\001 data %s \000\002\n' "$term" >image.bin
git add . && out="$(DENYLIST="$term" "$check" 2>&1)"; code=$?
expect "a term inside a binary file fails" 1 "$code"
case "$out" in *"$term"*) echo "FAIL the term was printed from a binary"; fails=$((fails + 1)) ;; *) echo "ok   a binary's term is never printed" ;; esac

# A PDF's text, one wrapped line per output line, can split a two-word name across a line break.
new_repo
printf 'Worked with zzq-alpha\nzzq-beta on the data platform\n' >cv.txt
git add . && out="$(DENYLIST="zzq-alpha zzq-beta" "$check" cv.txt 2>&1)"; code=$?
expect "a two-word term split by a line break fails" 1 "$code"
case "$out" in *zzq-alpha*|*zzq-beta*) echo "FAIL the wrapped term was printed"; fails=$((fails + 1)) ;; *) echo "ok   a wrapped term is never printed" ;; esac
printf 'Worked with zzq-alpha \t\r\n   zzq-beta\n' >cv.txt
DENYLIST="zzq-alpha zzq-beta" "$check" cv.txt >/dev/null 2>&1; expect "any whitespace run between the words still matches" 1 $?
printf 'Worked with zzq-alpha zzq-beta\n' >cv.txt
DENYLIST="zzq-alpha   zzq-beta" "$check" cv.txt >/dev/null 2>&1; expect "a term with extra inner spaces still matches" 1 $?
printf 'Worked with zzq-alpha\nand zzq-beta\n' >cv.txt
DENYLIST="zzq-alpha zzq-beta" "$check" cv.txt >/dev/null 2>&1; expect "the two words apart in the text pass" 0 $?
new_repo
git add . && git commit -qm "start"
base="$(git rev-parse HEAD)"
printf 'more\n' >>clean.txt && git commit -qam "$(printf 'notes from zzq-alpha\nzzq-beta')"
DENYLIST="zzq-alpha zzq-beta" DENYLIST_COMMITS="$base..HEAD" "$check" >/dev/null 2>&1; expect "a term wrapped in a commit message fails" 1 $?

# A file named on the command line that is not there was never read: never clean.
new_repo
git add . && DENYLIST="$term" "$check" no-such-file.txt >/dev/null 2>&1; expect "a named file that does not exist fails closed" 2 $?

[ "$fails" = 0 ] && echo "all passed" || { echo "$fails failed"; exit 1; }
