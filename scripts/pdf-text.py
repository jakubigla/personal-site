#!/usr/bin/env -S uv run --script --quiet
# /// script
# requires-python = ">=3.11"
# dependencies = []
# ///
"""Print the text a reader can select in a PDF, using only the Python standard library.

The client-name denylist reads this text. CI runs the extractor in the web job, which holds no
secret, and hands the text to the denylist-pdf job, which installs nothing and so cannot run
Python's toolchain; the extractor itself is this one reviewed file. It reads what Chromium writes for the CV
(compressed content streams, fonts with a ToUnicode map) and fails closed on anything it cannot
read: exit 1 when the PDF has no text, a font it cannot map, or a font name that is ambiguous;
exit 2 on a usage error.

usage: pdf-text.py <file.pdf>
"""
import re
import sys
import zlib

OBJ = re.compile(rb"(\d+)\s+\d+\s+obj\b(.*?)\bendobj", re.S)
STREAM = re.compile(rb"^(.*?)\bstream\r?\n(.*?)\r?\n?endstream", re.S)
TOKEN = re.compile(
    rb"/(?P<font>[^\s/<>\[\]()]+)\s+[-+0-9.]+\s+Tf\b"
    rb"|(?<!<)<(?P<hex>[0-9A-Fa-f\s]*)>(?!>)"
    rb"|\((?P<lit>(?:\\.|[^\\()])*)\)"
    rb"|(?P<et>\bET\b)",
    re.S,
)


def inflate(dic, data):
    if b"/FlateDecode" in dic:
        return zlib.decompress(data)
    if b"/Filter" in dic:
        raise ValueError("a stream filter other than FlateDecode")
    return data


def objects(pdf):
    found = {}
    for m in OBJ.finditer(pdf):
        body = m.group(2)
        s = STREAM.match(body.lstrip())
        if s:
            try:
                found[int(m.group(1))] = (s.group(1), inflate(s.group(1), s.group(2)))
            except (ValueError, zlib.error):
                found[int(m.group(1))] = (s.group(1), b"")
        else:
            found[int(m.group(1))] = (body, None)
    return found


def hex_text(h):
    h = re.sub(rb"\s", b"", h)
    return bytes.fromhex((h + b"0" * (len(h) % 2)).decode())


def utf16(h):
    return hex_text(h).decode("utf-16-be", "replace")


def parse_cmap(cmap):
    width = 1
    space = re.search(rb"begincodespacerange\s*<([0-9A-Fa-f]+)>", cmap)
    if space:
        width = len(space.group(1)) // 2
    table = {}
    for block in re.findall(rb"beginbfchar(.*?)endbfchar", cmap, re.S):
        for src, dst in re.findall(rb"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]*)>", block):
            table[int(src, 16)] = utf16(dst)
    for block in re.findall(rb"beginbfrange(.*?)endbfrange", cmap, re.S):
        for lo, hi, dst in re.findall(rb"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(\[.*?\]|<[0-9A-Fa-f]*>)", block, re.S):
            a, b = int(lo, 16), int(hi, 16)
            if dst.startswith(b"["):
                for i, one in enumerate(re.findall(rb"<([0-9A-Fa-f]*)>", dst)):
                    table[a + i] = utf16(one)
            else:
                first = utf16(dst[1:-1])
                for i in range(b - a + 1):
                    table[a + i] = first[:-1] + chr(ord(first[-1]) + i) if first else ""
    return width, table


def font_maps(objs):
    """Font resource name -> (code width, table). A name bound to two different fonts is ambiguous."""
    by_object = {}
    for num, (dic, _) in objs.items():
        m = re.search(rb"/ToUnicode\s+(\d+)\s+\d+\s+R", dic)
        if m and re.search(rb"/Type\s*/Font\b", dic):
            by_object[num] = parse_cmap(objs.get(int(m.group(1)), (b"", b""))[1] or b"")
    names = {}
    for dic, _ in objs.values():
        for block in re.findall(rb"/Font\s*<<(.*?)>>", dic, re.S):
            for name, num in re.findall(rb"/([^\s/<>\[\]()]+)\s+(\d+)\s+\d+\s+R", block):
                if int(num) not in by_object:
                    raise ValueError(f"font /{name.decode()} has no ToUnicode map")
                if names.setdefault(name, int(num)) != int(num):
                    raise ValueError(f"font name /{name.decode()} is bound to more than one font")
    return {n: by_object[o] for n, o in names.items()}


def literal(raw):
    out = bytearray()
    i = 0
    escapes = {ord("n"): 10, ord("r"): 13, ord("t"): 9, ord("b"): 8, ord("f"): 12}
    while i < len(raw):
        c = raw[i]
        if c == 0x5C and i + 1 < len(raw):
            i += 1
            c = raw[i]
            if 0x30 <= c <= 0x37:
                j = i
                while j < len(raw) and j < i + 3 and 0x30 <= raw[j] <= 0x37:
                    j += 1
                out.append(int(raw[i:j], 8) & 0xFF)
                i = j
                continue
            out.append(escapes.get(c, c))
        else:
            out.append(c)
        i += 1
    return bytes(out)


def extract(pdf):
    objs = objects(pdf)
    fonts = font_maps(objs)
    lines = []
    for dic, data in objs.values():
        if not data or b"/FontFile" in dic or b"BT" not in data:
            continue
        current, line = None, []
        for m in TOKEN.finditer(data):
            if m.group("font"):
                current = fonts.get(m.group("font"))
                if current is None:
                    raise ValueError(f"text uses font /{m.group('font').decode()}, which has no ToUnicode map")
            elif m.group("et"):
                lines.append("".join(line))
                line = []
            elif current is not None:
                raw = hex_text(m.group("hex")) if m.group("hex") is not None else literal(m.group("lit"))
                width, table = current
                for i in range(0, len(raw), width):
                    line.append(table.get(int.from_bytes(raw[i : i + width], "big"), ""))
        if line:
            lines.append("".join(line))
    return "\n".join(l for l in lines if l.strip())


def main():
    if len(sys.argv) != 2:
        sys.stderr.write("usage: pdf-text.py <file.pdf>\n")
        sys.exit(2)
    with open(sys.argv[1], "rb") as fh:
        pdf = fh.read()
    try:
        text = extract(pdf)
    except ValueError as err:
        sys.stderr.write(f"pdf-text: {sys.argv[1]}: {err}\n")
        sys.exit(1)
    # An empty result would make the denylist pass on a PDF it never read.
    if not text.strip():
        sys.stderr.write(f"pdf-text: no selectable text in {sys.argv[1]}\n")
        sys.exit(1)
    print(text)


main()
