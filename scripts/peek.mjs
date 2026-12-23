import { readFileSync } from "node:fs";

const s = JSON.parse(readFileSync(new URL("../aquarium-portfolio-spec.json", import.meta.url)));
const want = process.argv.slice(2);
const walk = (o, path) => {
  if (Array.isArray(o)) o.forEach((v, i) => walk(v, `${path}[${i}]`));
  else if (o && typeof o === "object") {
    if (typeof o.id === "string" && want.includes(o.id)) console.log(path, JSON.stringify(o));
    for (const [k, v] of Object.entries(o)) {
      if (want.includes(k)) console.log(`${path}.${k}`, JSON.stringify(v));
      walk(v, `${path}.${k}`);
    }
  }
};
walk(s, "$");
