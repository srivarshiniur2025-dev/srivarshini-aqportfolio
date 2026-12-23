// Copies the WOFF files that troika (3D SDF text) needs from @fontsource into /public/fonts.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "public", "fonts");
mkdirSync(out, { recursive: true });

const files = [
  ["cormorant-garamond", "cormorant-garamond-latin-500-normal.woff"],
  ["cormorant-garamond", "cormorant-garamond-latin-600-normal.woff"],
  ["cormorant-garamond", "cormorant-garamond-latin-500-italic.woff"],
  ["eb-garamond", "eb-garamond-latin-400-normal.woff"],
  ["eb-garamond", "eb-garamond-latin-600-normal.woff"],
  ["montserrat", "montserrat-latin-500-normal.woff"],
  ["montserrat", "montserrat-latin-600-normal.woff"],
];

for (const [pkg, file] of files) {
  const src = join(root, "node_modules", "@fontsource", pkg, "files", file);
  if (!existsSync(src)) {
    console.warn(`[fonts] missing ${src}`);
    continue;
  }
  copyFileSync(src, join(out, file));
}
console.log(`[fonts] copied ${files.length} files to public/fonts`);
