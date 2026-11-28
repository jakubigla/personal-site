#!/usr/bin/env bash
# Fails when the content file or source code holds an em dash (U+2014) or an en dash (U+2013): the
# site's style rule is the plain hyphen only. Prose under docs/ and the xpm bookkeeping under .xpm/
# are not source and stay out of scope.
#
#   dash-check.sh [file...]
#
# With no files it scans every tracked file in scope; named files are scanned as given.
set -u

root="$(git rev-parse --show-toplevel)" || exit 2
cd "$root" || exit 2

# Byte sequences, matched in the C locale, so the check does not depend on the runner's locale.
em="$(printf '\xe2\x80\x94')"
en="$(printf '\xe2\x80\x93')"

if [ "$#" -gt 0 ]; then
  files=("$@")
else
  files=()
  while IFS= read -r f; do files+=("$f"); done < <(
    git ls-files -- . ':!:.xpm' ':!:docs' ':!:*package-lock.json' ':!:*.lock.hcl'
  )
fi

[ "${#files[@]}" -gt 0 ] || exit 0

# -I skips binary files; -H and -n always locate the file and line.
hits="$(LC_ALL=C grep -HInF -e "$em" -e "$en" -- "${files[@]}" 2>/dev/null | cut -d: -f1,2)"
if [ -n "$hits" ]; then
  echo "em or en dash found (use a plain hyphen):"
  printf '  %s\n' $hits
  exit 1
fi
