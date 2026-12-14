import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const files = [
  ["02", "mext-standard-tables-2023.xlsx", "0d5a77077dd6cd91cbc2e6e317b8b218a38728c409eed452f1c10635a0d3099c"],
  ["16", "mext-corrections-20260327.xlsx", "fb61037c7f66af0db1fb0729977913a629bc17097bc3ff7bf75217f9110acabb"],
];
await mkdir("data/mext/raw", { recursive: true });
for (const [suffix, filename, digest] of files) {
  const path = "data/mext/raw/" + filename;
  let bytes;
  try {
    bytes = await readFile(path);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const existing = Boolean(bytes);
  if (!existing) {
    const url = "https://www.mext.go.jp/content/20260327-mxt_kagsei-mext-000029402_" + suffix + ".xlsx";
    const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new Error(filename + ": HTTP " + response.status);
    bytes = Buffer.from(await response.arrayBuffer());
  }
  if (createHash("sha256").update(bytes).digest("hex") !== digest) {
    throw new Error(filename + ": SHA-256 mismatch. Verify the official revision before proceeding.");
  }
  if (!existing) await writeFile(path, bytes, { flag: "wx" });
  console.log("Verified " + filename);
}
