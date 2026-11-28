// Prints the text a reader can select in a PDF, so a plain-text check (the client-name denylist)
// can read it: the words inside a PDF sit in compressed streams that grep cannot see.
//
//   node scripts/pdf-text.mjs <file.pdf>
import process from "node:process";
import { readFileSync } from "node:fs";
import { extractText, getDocumentProxy } from "unpdf";

const [path] = process.argv.slice(2);
if (!path) {
  process.stderr.write("usage: pdf-text.mjs <file.pdf>\n");
  process.exit(2);
}
const doc = await getDocumentProxy(new Uint8Array(readFileSync(path)));
const { text } = await extractText(doc, { mergePages: true });
// An empty result would make the denylist pass on a PDF it never read.
if (!text.trim()) {
  process.stderr.write(`pdf-text: no selectable text in ${path}\n`);
  process.exit(1);
}
process.stdout.write(`${text}\n`);
