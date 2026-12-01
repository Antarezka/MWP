// Launcher resource regression checks, including the current 192px WebP source dimensions.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const reviewApkRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const appRoot = path.join(reviewApkRoot, "app", "src", "main");
const resources = path.join(appRoot, "res");

test("launcher manifest uses the grimoire mipmap for normal and round launchers", async () => {
  const manifest = await readFile(path.join(appRoot, "AndroidManifest.xml"), "utf8");
  assert.match(manifest, /android:icon="@mipmap\/ic_launcher"/);
  assert.match(manifest, /android:roundIcon="@mipmap\/ic_launcher"/);
  assert.doesNotMatch(manifest, /@drawable\/ic_launcher(?:["])/);
});

test("adaptive launcher icon keeps transparent background and uses the high-resolution grimoire foreground", async () => {
  const adaptive = await readFile(
    path.join(resources, "mipmap-anydpi-v26", "ic_launcher.xml"),
    "utf8"
  );
  assert.match(adaptive, /<adaptive-icon\b/);
  assert.match(adaptive, /@android:color\/transparent/);
  assert.match(adaptive, /@drawable\/ic_launcher_foreground/);
  assert.ok(
    existsSync(path.join(resources, "drawable-nodpi", "ic_launcher_foreground.webp")),
    "adaptive foreground artwork must exist"
  );
});

test("192px launcher assets are transparent WebP and the old vector default is removed", async () => {
  const fallbackPath = path.join(resources, "mipmap-nodpi", "ic_launcher.webp");
  const foregroundPath = path.join(resources, "drawable-nodpi", "ic_launcher_foreground.webp");
  const fallback = await readFile(fallbackPath);
  const foreground = await readFile(foregroundPath);

  for (const [label, bytes] of [["fallback", fallback], ["foreground", foreground]]) {
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF", `${label} must be a RIFF file`);
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP", `${label} must be WebP`);
    assert.equal(bytes.toString("ascii", 12, 16), "VP8X", `${label} must use extended WebP`);
    assert.ok((bytes[20] & 0x10) !== 0, `${label} must retain alpha transparency`);
    const width = 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16);
    const height = 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16);
    assert.equal(width, 192);
    assert.equal(height, 192);
  }

  assert.deepEqual(fallback, foreground, "fallback and adaptive foreground should use the same artwork");
  assert.equal(
    existsSync(path.join(resources, "drawable", "ic_launcher.xml")),
    false,
    "the previous vector launcher icon must be removed"
  );
});
