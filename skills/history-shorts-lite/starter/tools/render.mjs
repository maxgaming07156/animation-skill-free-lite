// Full picture without captions.  node tools/render.mjs <short> [--draft] [--sharp] [--cool]
//   default   720x1280, made larger by tools/burn.py. Smooth and light.
//   --sharp   1080x1920 straight away. Crisper and slower.
//   --cool    rests between parts, for laptops that run hot
//   --draft   small, every 3rd frame, to check movement: out/<short>/draft.mp4
// The film is made in 10-second parts. If it stops, run the same command again and it carries on from the last part.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { ROOT, browserExecutable, build, chromiumOptions, onBrowserLog } from "./bundle.mjs";

const PART = 300, REST = 30; // frames, seconds
const args = process.argv.slice(2), has = (flag) => args.includes(flag), id = args.find((a) => !a.startsWith("--"));
if (!id) throw new Error("usage: node tools/render.mjs <short> [--draft] [--sharp] [--cool]");
const draft = has("--draft"), scale = draft ? 1 / 3 : has("--sharp") ? 1 : 2 / 3;
const dir = path.join(ROOT, "out", id), parts = path.join(dir, "parts");

/** Changes whenever the scenes, the script or the size change, so an old part is never mixed into a new film. */
const fingerprint = () => {
  const hash = createHash("sha1").update(String(scale));
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (path.basename(d) !== "shorts" || e.name === id) walk(p); }
    else hash.update(e.name).update(fs.readFileSync(p));
  });
  walk(path.join(ROOT, "src"));
  return hash.digest("hex").slice(0, 10);
};

const mark = fingerprint(), serveUrl = await build(), inputProps = { captions: false };
const composition = await selectComposition({ serveUrl, id, inputProps, browserExecutable, chromiumOptions });
const total = composition.durationInFrames, clock = (s) => (s < 90 ? `${Math.round(s)} s` : `${Math.round(s / 60)} min`);
const make = (outputLocation, frameRange, onProgress) => renderMedia({
  composition, serveUrl, inputProps, outputLocation, frameRange, onProgress, codec: "h264", muted: true, imageFormat: "jpeg", jpegQuality: 92,
  crf: draft ? 26 : 15, x264Preset: "veryfast", scale, everyNthFrame: draft ? 3 : 1, concurrency: 1,
  browserExecutable, chromiumOptions, onBrowserLog, timeoutInMilliseconds: 240000,
});

if (draft) {
  fs.mkdirSync(dir, { recursive: true });
  await make(path.join(dir, "draft.mp4"), null, () => {});
  console.log(`out/${id}/draft.mp4`);
  process.exit(0);
}

fs.mkdirSync(parts, { recursive: true });
for (const old of fs.readdirSync(parts)) if (!old.startsWith(mark)) fs.rmSync(path.join(parts, old));
const jobs = [];
for (let a = 0; a < total; a += PART) jobs.push([a, Math.min(total, a + PART) - 1, path.join(parts, `${mark}-${String(a).padStart(5, "0")}.mp4`)]);
const todo = jobs.filter(([, , file]) => !fs.existsSync(file)), left = todo.reduce((n, [a, b]) => n + b - a + 1, 0);
if (todo.length < jobs.length) console.log(`Carrying on: ${jobs.length - todo.length} of ${jobs.length} parts are already done.`);

let done = 0, busy = 0;
for (const [i, [a, b, file]] of todo.entries()) {
  const start = Date.now(), half = file.replace(".mp4", ".half.mp4");
  let told = i > 0, first = 0; // the first picture is slow because everything loads, so time the ones after it
  await make(half, [a, b], ({ renderedFrames: n }) => {
    first ||= n ? Date.now() : 0;
    if (told || n < 45) return;
    told = true;
    console.log(`About ${clock(((Date.now() - first) / 1000 / (n - 1)) * left + 10 * todo.length + (has("--cool") ? REST * (todo.length - 1) : 0))} in total.`);
  });
  fs.renameSync(half, file);
  done += b - a + 1;
  busy += (Date.now() - start) / 1000;
  const more = i < todo.length - 1;
  console.log(`${Math.round((100 * (total - left + done)) / total)}%${more ? `, about ${clock((busy / done) * (left - done) + (has("--cool") ? REST * (todo.length - 1 - i) : 0))} left` : ""}`);
  if (more && has("--cool")) await new Promise((r) => setTimeout(r, REST * 1000));
}

const list = path.join(parts, `${mark}.txt`), picture = path.join(dir, "picture.mp4");
fs.writeFileSync(list, jobs.map(([, , file]) => `file '${path.basename(file)}'`).join("\n"));
execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", picture]);
console.log(path.relative(ROOT, picture));
process.exit(0);
