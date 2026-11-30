#!/usr/bin/env bash
# Fails when a tracked file, or a file name, holds a term from the client-name denylist.
# The list comes from $DENYLIST (a CI secret, one term per line) or a gitignored .denylist.local.
# It fails closed when no list exists, and never prints a term: the repo is public, so a leaked
# name could not be taken back out of its history.
#
#   denylist-check.sh [--optional] [file...]
#
# --optional lets a local hook skip when no list is on the machine; CI never passes it.
# DENYLIST_COMMITS (a rev range such as base..head) adds those commits' messages, and
# DENYLIST_TITLE, DENYLIST_BODY and DENYLIST_BRANCH (the PR title, description and branch name) add
# that text: a squash merge copies the messages, title and description into main's history, and the
# branch name is public on the PR page.
#
# Every text is read with its whitespace runs, line breaks included, folded to one space, and so is
# every term: a two-word name that a PDF or a YAML file wraps onto two lines still matches.
# Plain bash, git, grep, sed and tr only, no mise: CI runs it in a job that installs nothing.
set -u

# Case folding must reach non-ASCII letters (a Polish name in capitals), and a runner can start in the
# C locale. Use the first UTF-8 locale the machine has; a bare C locale would only fold ASCII.
for loc in C.UTF-8 C.utf8 en_US.UTF-8 en_US.utf8; do
  if locale -a 2>/dev/null | grep -qix "$loc"; then
    export LC_ALL="$loc"
    break
  fi
done

optional=0
if [ "${1:-}" = "--optional" ]; then
  optional=1
  shift
fi

root="$(git rev-parse --show-toplevel)" || exit 2
cd "$root" || exit 2

terms="$(mktemp)"
trap 'rm -f "$terms" "$terms.branch"' EXIT

if [ -n "${DENYLIST:-}" ]; then
  printf '%s\n' "$DENYLIST" >"$terms"
elif [ -f .denylist.local ]; then
  cat .denylist.local >"$terms"
fi
# Blank lines would match every file. Drop CRs from a pasted secret, trim each term's leading and
# trailing whitespace (padding is not part of a name, so a padded term must still match) and skip
# the lines left empty. Whitespace inside a term folds to one space, as it does in the text read.
tr -d '\r' <"$terms" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/[[:space:]][[:space:]]*/ /g' | grep -v '^$' >"$terms.clean" || true
mv "$terms.clean" "$terms"

if [ ! -s "$terms" ]; then
  if [ "$optional" = 1 ]; then
    echo "denylist-check: no denylist on this machine, skipped (CI still checks)"
    exit 0
  fi
  echo "denylist-check: no denylist found (set DENYLIST or create .denylist.local); failing closed" >&2
  exit 2
fi

# Folds every whitespace run, line breaks included, to one space. Byte-wise (LC_ALL=C): a binary
# file is no valid UTF-8, and only ASCII whitespace separates words here.
flat() { LC_ALL=C tr -s '[:space:]' ' '; }

named=0
if [ "$#" -gt 0 ]; then
  named=1
  files=("$@")
else
  files=()
  # -z: without it git C-quotes a non-ASCII path, the quoted name is no file, and it is skipped.
  while IFS= read -r -d '' f; do files+=("$f"); done < <(git ls-files -z)
fi

bad=0
unreadable=0
for f in "${files[@]}"; do
  if printf '%s\n' "$f" | flat | grep -qiFf "$terms"; then
    # The name itself holds a term, so printing it would print the term.
    echo "denylist-check: a file name holds a denied term (name withheld)" >&2
    bad=1
    continue
  fi
  if [ ! -f "$f" ]; then
    # git ls-files still lists a file deleted from the work tree; a file named on the command line
    # that is not there was never read, so it cannot count as clean.
    if [ "$named" = 1 ]; then
      echo "denylist-check: $f is not a file; failing closed" >&2
      unreadable=1
    fi
    continue
  fi
  # -a: binary files are scanned too, so a term inside one cannot slip through. A file the check
  # cannot read is a failure, not clean: the read (tr) must succeed, and grep exits 1 only for
  # "no match". A match can end tr early with SIGPIPE, so grep's 0 is read first.
  flat <"$f" 2>/dev/null | grep -aqiFf "$terms"
  status=("${PIPESTATUS[@]}")
  if [ "${status[1]}" = 0 ]; then
    echo "denylist-check: denied term in $f" >&2
    bad=1
  elif [ "${status[0]}" != 0 ] || [ "${status[1]}" != 1 ]; then
    echo "denylist-check: cannot read $f; failing closed" >&2
    unreadable=1
  fi
done

if [ -n "${DENYLIST_COMMITS:-}" ]; then
  shas="$(git rev-list "$DENYLIST_COMMITS" --)" || {
    echo "denylist-check: cannot read the commits in DENYLIST_COMMITS; failing closed" >&2
    exit 2
  }
  for sha in $shas; do
    if git log -1 --format=%B "$sha" | flat | grep -qiFf "$terms"; then
      echo "denylist-check: denied term in the message of commit $(git rev-parse --short "$sha")" >&2
      bad=1
    fi
  done
fi

# Free text a PR author writes. Each value arrives only through its environment variable and is
# read as data: printf '%s' takes it as an argument, never as a format or a command, and grep's -f
# reads the terms from a file, so nothing in a text can run or turn into an option.
#
# A branch name holds no spaces, so a name of several words is joined there by '-', '_', '/' or '.'.
# The branch and a copy of the terms are both read with those separators folded to a space; a term
# left empty by the fold is dropped, since an empty pattern would match every branch.
sep='[-_/.]'
sed -e 's#[-_/.]# #g' -e 's/  */ /g' -e 's/^ //' -e 's/ $//' "$terms" | grep -v '^$' >"$terms.branch" || true
for var in DENYLIST_TITLE DENYLIST_BODY DENYLIST_BRANCH; do
  text="${!var:-}"
  [ -n "$text" ] || continue
  list="$terms"
  if [ "$var" = DENYLIST_BRANCH ]; then
    text="${text//$sep/ }"
    list="$terms.branch"
  fi
  [ -s "$list" ] || continue
  if printf '%s\n' "$text" | flat | grep -qiFf "$list"; then
    echo "denylist-check: denied term in $var" >&2
    bad=1
  fi
done

if [ "$bad" = 1 ]; then
  echo "denylist-check: failed; terms are never printed" >&2
  exit 1
fi
if [ "$unreadable" = 1 ]; then
  echo "denylist-check: a file could not be read, so the tree is unchecked" >&2
  exit 2
fi
echo "denylist-check: clean (${#files[@]} files)"
