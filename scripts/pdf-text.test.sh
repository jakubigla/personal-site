#!/usr/bin/env bash
# Behaviour tests for pdf-text.py on small PDFs built here in the shape Chromium writes: compressed
# content streams, a font with a ToUnicode map. Every word is a made-up placeholder.
set -u
here="$(cd "$(dirname "$0")" && pwd)"
extract="$here/pdf-text.py"
fails=0
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

expect() { # name, want-exit, got-exit
  if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1 (want exit $2, got $3)"; fails=$((fails + 1)); fi
}

# make <file> <content-stream> <font-binding> [<cmap>]: object 2 is a font whose ToUnicode map
# (object 3) sends codes 01, 02 and 03 to "a", "b" and " " unless a cmap is given; object 4 holds
# the content stream and object 5 the page that binds the font names.
make() {
  python3 -I - "$1" "$2" "$3" "${4:-}" <<'PY'
import sys, zlib
out, content, font, cmap = sys.argv[1], sys.argv[2].encode(), sys.argv[3], sys.argv[4].encode()
cmap = cmap or b"1 begincodespacerange\n<00> <FF>\nendcodespacerange\n2 beginbfchar\n<01> <0061>\n<03> <0020>\nendbfchar\n1 beginbfrange\n<02> <02> <0062>\nendbfrange\n"
objs = [
    b"<</Type /Font /Subtype /Type3 /ToUnicode 3 0 R>>",
    b"<</Filter /FlateDecode /Length 0>>\nstream\n" + zlib.compress(cmap) + b"\nendstream",
    b"<</Filter /FlateDecode /Length 0>>\nstream\n" + zlib.compress(content) + b"\nendstream",
    b"<</Type /Page /Resources <</Font <<" + font.encode() + b">>>> /Contents 3 0 R>>",
]
pdf = b"%PDF-1.4\n"
for i, o in enumerate(objs, 2):
    pdf += b"%d 0 obj\n" % i + o + b"\nendobj\n"
open(out, "wb").write(pdf)
PY
}

make "$work/ok.pdf" 'BT /F4 10 Tf <01> Tj 5 0 Td <02> Tj <03> Tj (\001) Tj ET' '/F4 2 0 R'
out="$("$extract" "$work/ok.pdf" 2>&1)"; code=$?
expect "text in compressed streams is extracted" 0 "$code"
[ "$out" = "ab a" ] && echo "ok   the glyphs map to their text" || { echo "FAIL got: $out"; fails=$((fails + 1)); }

make "$work/empty.pdf" 'q Q' '/F4 2 0 R'
"$extract" "$work/empty.pdf" >/dev/null 2>&1; expect "a PDF without text fails closed" 1 $?

make "$work/nofont.pdf" 'BT /F9 10 Tf <01> Tj ET' '/F4 2 0 R'
"$extract" "$work/nofont.pdf" >/dev/null 2>&1; expect "text in a font with no map fails closed" 1 $?

# Mapped text first, so the empty-text guard cannot be what fails it: text set in a font the page
# never bound must fail on its own, not be dropped while the rest passes.
make "$work/unbound.pdf" 'BT /F4 10 Tf <01> Tj ET BT /F9 10 Tf <02> Tj ET' '/F4 2 0 R'
"$extract" "$work/unbound.pdf" >/dev/null 2>&1; expect "text in an unbound font beside mapped text fails closed" 1 $?

# The page binds /F5 to object 4, which is no font with a ToUnicode map: the binding itself fails,
# with its own reason, not a crash.
make "$work/nomap.pdf" 'BT /F4 10 Tf <01> Tj ET' '/F4 2 0 R /F5 4 0 R'
err="$("$extract" "$work/nomap.pdf" 2>&1 >/dev/null)"; code=$?
expect "a bound font without a ToUnicode map fails closed" 1 "$code"
case "$err" in "pdf-text: $work/nomap.pdf: font /F5 has no ToUnicode map") echo "ok   the unmapped font is named as the reason" ;; *) echo "FAIL got: $err"; fails=$((fails + 1)) ;; esac

# A bfrange maps a run of codes to a run of characters, counting up from its first one.
make "$work/range.pdf" 'BT /F4 10 Tf <414243> Tj ET' '/F4 2 0 R' "$(printf '1 begincodespacerange\n<00> <FF>\nendcodespacerange\n1 beginbfrange\n<41> <43> <0070>\nendbfrange\n')"
out="$("$extract" "$work/range.pdf" 2>&1)"
[ "$out" = "pqr" ] && echo "ok   a bfrange counts up from its first character" || { echo "FAIL got: $out"; fails=$((fails + 1)); }

# A literal string's escapes decode to their byte: \n is 0x0A and \( is a bare parenthesis.
make "$work/escapes.pdf" 'BT /F4 10 Tf (\n\() Tj ET' '/F4 2 0 R' "$(printf '1 begincodespacerange\n<00> <FF>\nendcodespacerange\n2 beginbfchar\n<0A> <0078>\n<28> <0079>\nendbfchar\n')"
out="$("$extract" "$work/escapes.pdf" 2>&1)"
[ "$out" = "xy" ] && echo "ok   literal escapes decode to their bytes" || { echo "FAIL got: $out"; fails=$((fails + 1)); }

make "$work/ambiguous.pdf" 'BT /F4 10 Tf <01> Tj ET' '/F4 2 0 R /F4 4 0 R'
"$extract" "$work/ambiguous.pdf" >/dev/null 2>&1; expect "a font name bound twice fails closed" 1 $?

"$extract" >/dev/null 2>&1; expect "no argument is a usage error" 2 $?
"$extract" "$work/missing.pdf" >/dev/null 2>&1; [ $? -ne 0 ] && echo "ok   a missing file fails" || { echo "FAIL a missing file passed"; fails=$((fails + 1)); }

exit "$fails"
