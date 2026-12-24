// Quick test frames.  node tools/stills.mjs <short> [frames|all] [scale]
//   node tools/stills.mjs rabbits 30,150,240        chosen frames
//   node tools/stills.mjs rabbits                   first, middle and last frame of every shot
// One loaded page draws them all, so the whole sheet takes little longer than a single picture.
import fs from "node:fs";
import path from "node:path";
import { renderFrames, selectComposition } from "@remotion/renderer";
import { ROOT, browserExecutable, build, chromiumOptions, onBrowserLog } from "./bundle.mjs";

const [id, list = "all", scale = "0.35"] = process.argv.slice(2);
if (!id) throw new Error("usage: node tools/stills.mjs <short> [frames|all] [scale]");
const { shots } = JSON.parse(fs.readFileSync(path.join(ROOT, `src/shorts/${id}/timeline.json`), "utf8"));
const frames = list === "all" ? shots.flatMap(([, a, b]) => [a + 2, Math.floor((a + b) / 2), b - 2]) : list.split(",").map(Number);
const dir = path.join(ROOT, "out", id, "stills");
fs.mkdirSync(dir, { recursive: true });

const serveUrl = await build(), inputProps = { frames };
const composition = await selectComposition({ serveUrl, id, inputProps, browserExecutable, chromiumOptions });
await renderFrames({
  composition, serveUrl, inputProps, outputDir: null, frameRange: [0, frames.length - 1], imageFormat: "jpeg", jpegQuality: 88,
  scale: Math.round(1080 * Number(scale)) / 1080, concurrency: 1, browserExecutable, chromiumOptions, onBrowserLog, timeoutInMilliseconds: 240000,
  onStart: () => {}, onFrameUpdate: () => {},
  onFrameBuffer: (buffer, i) => fs.writeFileSync(path.join(dir, `${String(frames[i]).padStart(5, "0")}.jpg`), buffer),
});
console.log(`${frames.length} stills in ${path.relative(ROOT, dir)}`);
process.exit(0);
