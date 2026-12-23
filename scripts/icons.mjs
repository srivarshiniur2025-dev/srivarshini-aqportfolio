import { readFileSync } from "node:fs";
import * as lucide from "lucide";

const s = readFileSync(new URL("../aquarium-portfolio-spec.json", import.meta.url), "utf8");
const names = new Set([...s.matchAll(/"icon":\s*"([^"]+)"/g)].map((m) => m[1]));
const pascal = (n) => n.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join("");
for (const n of names) console.log(n, pascal(n), lucide[pascal(n)] ? "ok" : "MISSING");
