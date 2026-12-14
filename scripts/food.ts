import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { lookupFoods } from "../src/lib/mext/lookup.ts";

const usage = "Usage: npm run --silent food -- [--sample] <food name or alias> [grams]";

async function main() {
  const { values, positionals } = parseArgs({
    options: { sample: { type: "boolean" }, help: { type: "boolean", short: "h" } },
    allowPositionals: true,
  });
  if (values.help) {
    console.log(usage);
    return;
  }
  if (!positionals.length || positionals.length > 2) throw new Error(usage);
  const [query, weight = "100"] = positionals;
  if (!/^\d+(?:\.\d+)?$/.test(weight)) throw new Error("Use a decimal weight in grams, e.g. 150 or 37.5.");
  const path = values.sample ? "../examples/foods.json" : "../data/mext/generated/mext-foods-2023.json";
  const rows = JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
  console.log(JSON.stringify(lookupFoods(rows, query, Number(weight)), null, 2));
}

main().catch((error: NodeJS.ErrnoException) => {
  console.error(error.code === "ENOENT" ? "Missing catalog. Run npm run mext:prepare or try --sample." : error.message);
  process.exitCode = 1;
});
