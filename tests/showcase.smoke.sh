#!/usr/bin/env bash
# Smoke-test harness for the start page: clip playback, the rules that drive the dots, the
# page's sections and links, the capture frame, and its byte budgets. Every budget is a byte
# count against a clean build's dist/, never wall-clock.
set -euo pipefail

cd "$(dirname "$0")/.."
. tests/helpers/build.sh

echo "== Clip playback: near the viewport, at most two, never under reduced motion =="
node --input-type=module -e '
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const file = process.argv[1];
const { setupClipPlay } = await import(pathToFileURL(file).href);
assert.equal(typeof setupClipPlay, "function", "clip-play.ts exports no setupClipPlay");

const world = ({ reduce = false, saveData = false, count = 4 } = {}) => {
  const touched = [];
  const videos = Array.from({ length: count }, (_, i) => {
    const v = { id: i, paused: true, plays: 0, pauses: 0 };
    v.play = () => { v.plays++; v.paused = false; return Promise.resolve(); };
    v.pause = () => { v.pauses++; v.paused = true; };
    Object.defineProperty(v, "currentTime", { get: () => { touched.push(i); return 0; }, set: () => touched.push(i) });
    return v;
  });
  const observers = [];
  class IntersectionObserver {
    constructor(callback, options) { this.callback = callback; this.options = options; this.targets = []; observers.push(this); }
    observe(t) { this.targets.push(t); }
    unobserve() {}
    disconnect() {}
  }
  const listeners = [];
  const mq = { matches: reduce, media: "(prefers-reduced-motion: reduce)", addEventListener: (type, l) => { assert.equal(type, "change"); listeners.push(l); }, removeEventListener() {} };
  const queries = [];
  const matchMedia = function (q) { queries.push(q); return mq; };
  setupClipPlay(videos, { IntersectionObserver, matchMedia, saveData });
  assert.equal(observers.length, 1, "expected one IntersectionObserver");
  const io = observers[0];
  const fire = (entries) => io.callback(entries.map(([v, isIntersecting]) => ({ target: v, isIntersecting })), io);
  const setReduce = (matches) => { mq.matches = matches; for (const l of listeners) l({ matches, media: mq.media }); };
  const playing = () => videos.filter((v) => !v.paused).length;
  return { videos, io, fire, setReduce, playing, touched, queries };
};

{
  const w = world();
  assert.deepEqual(w.io.targets, w.videos, "observer does not watch every clip");
  assert.ok(w.queries.includes("(prefers-reduced-motion: reduce)"), "never queries prefers-reduced-motion: reduce");
  w.fire([[w.videos[0], true]]);
  assert.equal(w.videos[0].plays, 1, "an intersecting clip did not play");
  w.fire([[w.videos[0], false]]);
  assert.equal(w.videos[0].pauses, 1, "a leaving clip did not pause");
  assert.equal(w.playing(), 0);
}
{
  const w = world();
  w.fire(w.videos.map((v) => [v, true]));
  assert.ok(w.playing() <= 2, `${w.playing()} clips playing with four near`);
  assert.equal(w.playing(), 2, "two near clips should play");
  const first = w.videos.find((v) => !v.paused);
  w.fire([[first, false]]);
  assert.equal(w.playing(), 2, "a waiting near clip should take the freed slot");
  assert.ok(first.paused);
}
{
  const w = world({ reduce: true });
  w.fire(w.videos.map((v) => [v, true]));
  w.fire(w.videos.map((v) => [v, false]));
  w.fire(w.videos.map((v) => [v, true]));
  assert.equal(w.videos.reduce((n, v) => n + v.plays, 0), 0, "play() was called under reduced motion");
}
{
  const w = world();
  w.fire(w.videos.map((v) => [v, true]));
  assert.equal(w.playing(), 2);
  w.setReduce(true);
  assert.equal(w.playing(), 0, "a switch to reduce left clips playing");
  const plays = w.videos.reduce((n, v) => n + v.plays, 0);
  w.fire(w.videos.map((v) => [v, true]));
  assert.equal(w.videos.reduce((n, v) => n + v.plays, 0), plays, "play() was called after the switch to reduce");
  assert.deepEqual(w.touched, [], "currentTime was touched");
}
{
  const w = world({ saveData: true });
  w.fire(w.videos.map((v) => [v, true]));
  assert.equal(w.videos.reduce((n, v) => n + v.plays, 0), 0, "play() was called with saveData on");
}
console.log("clip-play OK");
' "$PWD/src/scripts/clip-play.ts"

echo "== Dots: each section rests on its own shape, slow machines draw fewer dots =="
node --input-type=module -e '
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const { shapeFromScroll, createPace } = await import(pathToFileURL(process.argv[1]).href);

const tops = [0, 1350, 3450, 5550, 7650];
const at = (scroll, rest = 0) => shapeFromScroll(scroll, 1000, tops, rest);
tops.forEach((top, shape) => assert.equal(at(top), shape));
assert.equal(at(350), 0, "the first shape left before the next section came into view");
assert.equal(at(850), 0.5);
assert.equal(at(1350 - 200, 200), 1, "a shape was not complete where its text comes to rest");

const run = (ms, frames) => {
  const pace = createPace(17000);
  for (let i = 0; i < frames; i++) pace.frame(ms);
  return pace.dots();
};
assert.equal(run(16.7, 2000), 17000, "a machine that keeps up lost dots");
assert.equal(run(500, 2000), 17000, "pauses counted as a slow machine");
assert.ok(run(40, 100) < 17000, "a slow machine kept every dot");
assert.ok(run(40, 5000) >= 17000 * 0.45, "a slow machine lost the picture");
console.log("dots rules OK");
' "$PWD/src/scripts/dots/rules.ts"

echo "== Clean build =="
build_site

T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT

BASE=$(grep -oP "^const BASE = '\K[^']+" astro.config.mjs)
NORMALIZED_BASE="${BASE%/}/"
INVITE=$(site_value DISCORD_INVITE_URL)

echo "== The page works with the models, a turning model, the empty frame and a capture =="
scratch_tree "$T/turning"
sed -i '0,/"clip": false/s//"clip": true/' "$T/turning/src/assets/models/models.json"
build_in "$T/turning" >/dev/null
build_variant "$T/frame" CAPTURE_FRAME=on >/dev/null
scratch_tree "$T/capture"
mkdir -p "$T/capture/public/showcase"
touch "$T/capture/public/showcase/demo.webm" "$T/capture/public/showcase/demo.mp4"
cp public/og-default.png "$T/capture/src/assets/showcase/demo-poster.png"
echo '{"demo":{"kind":"clip","captured":"2031-04-05"}}' >"$T/capture/src/assets/showcase/captures.json"
build_in "$T/capture" CAPTURE_FRAME=on >/dev/null
node -e '
const fs = require("fs");
const [base, invite, scratch] = process.argv.slice(1);
const fails = [];
const pages = { models: "dist/index.html", turning: `${scratch}/turning/dist/index.html`, frame: `${scratch}/frame/dist/index.html`, capture: `${scratch}/capture/dist/index.html` };
for (const [name, file] of Object.entries(pages)) {
  const html = fs.readFileSync(file, "utf8");
  const h1s = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => m[1].trim());
  if (h1s.length !== 1 || h1s[0] !== "Setare Aerospace") fails.push(`${name}: H1s are ${JSON.stringify(h1s)}`);
  const sections = [...html.matchAll(/<section\b[^>]*data-shape[^>]*>([\s\S]*?)<\/section>/g)];
  if (sections.length !== 5) fails.push(`${name}: ${sections.length} sections for five shapes`);
  if (!sections.every((s) => /<h[12]\b/.test(s[1]))) fails.push(`${name}: a shape has no heading beside it`);
  for (const href of [`${base}roadmap/`, `${base}feedback/`, `${base}newsletter/`, invite])
    if (!html.includes(`href="${href}"`)) fails.push(`${name}: no link to ${href}`);
  if (html.includes("class=\"plate empty") !== (name === "frame")) fails.push(`${name}: the empty frame is ${name === "frame" ? "missing" : "there"}`);
  const count = (re) => [...html.matchAll(re)].length;
  const want = { models: [3, 0], turning: [2, 1], frame: [0, 0], capture: [0, 1] }[name];
  if (count(/<picture\b/g) !== want[0] || count(/<video\b/g) !== want[1]) fails.push(`${name}: ${count(/<picture\b/g)} stills and ${count(/<video\b/g)} clips, expected ${want}`);
  for (const [, alt] of html.matchAll(/<picture\b[\s\S]*?<img\b[^>]*\balt="([^"]*)"/g)) if (!alt) fails.push(`${name}: a model has no description`);
  if (html.includes("2031-04-05") !== (name === "capture")) fails.push(`${name}: wrong capture date`);
}
for (const f of fails) console.log(`FAIL: ${f}`);
process.exit(fails.length ? 1 : 0);
' "$NORMALIZED_BASE" "$INVITE" "$T"
echo "start page OK"

echo "== Eager bytes within budget =="
PERF_OUT=$(bash tools/perf-log.sh)
echo "perf log: $PERF_OUT"
node -e '
const rec = JSON.parse(process.argv[1]);
if (rec.metric !== "home_eager_bytes" || !(rec.value > 0)) throw new Error("perf log reports no eager bytes");
if (rec.value > 500000) throw new Error(`eager bytes ${rec.value} exceed 500000`);
' "$PERF_OUT"

echo "== The dots load on / only, within the gzip budget, and no script calls out =="
node -e '
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const [base, site] = process.argv.slice(1);
const fails = [];
const fail = (m) => fails.push(m);

const scriptsBesidesAnalytics = (file) =>
  [...fs.readFileSync(file, "utf8").matchAll(/<script\b[^>]*>[\s\S]*?<\/script>/g)].map((m) => m[0]).filter((s) => !s.includes("gc.zgo.at"));

const pages = fs.readdirSync("dist", { recursive: true }).filter((p) => p.endsWith(".html")).map((p) => `dist/${p}`).filter((p) => !fs.readFileSync(p, "utf8").includes(`http-equiv="refresh"`));
const shared = scriptsBesidesAnalytics("dist/index.html").filter((s) => pages.every((p) => scriptsBesidesAnalytics(p).includes(s)));
const pageOwnScripts = (file) => scriptsBesidesAnalytics(file).filter((s) => !shared.includes(s));

const home = pageOwnScripts("dist/index.html");
const escapedBase = base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const moduleSrc = new RegExp("^" + escapedBase + "_astro/[^\"/]+\\.[A-Za-z0-9_-]{6,}\\.js$");
let entry = null;
if (home.length !== 1) fail(`dist/index.html carries ${home.length} scripts besides GoatCounter and those every page carries, expected 1`);
else {
  const m = home[0].match(/\bsrc="([^"]+)"/);
  if (!m || !/\btype="module"/.test(home[0]) || !moduleSrc.test(m[1])) fail(`the script on dist/index.html is ${home[0].slice(0, 160)}, expected a hashed module under ${base}_astro/`);
  else entry = "dist/" + m[1].slice(base.length);
}
for (const page of ["dist/roadmap/index.html", "dist/404.html"]) {
  const extra = pageOwnScripts(page);
  if (extra.length) fail(`${page} carries ${extra.length} scripts besides GoatCounter and those every page carries`);
}

if (entry) {
  const seen = new Set();
  const queue = [entry];
  while (queue.length) {
    const f = queue.shift();
    if (seen.has(f)) continue;
    if (!fs.existsSync(f)) { fail(`${f} is imported but missing`); continue; }
    seen.add(f);
    for (const m of fs.readFileSync(f, "utf8").matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["\x27`]([^"\x27`]+\.js)["\x27`]/g)) {
      const spec = m[1];
      if (spec.startsWith("./") || spec.startsWith("../")) queue.push(path.join(path.dirname(f), spec));
      else if (spec.startsWith(`${base}_astro/`)) queue.push("dist/" + spec.slice(base.length));
      else fail(`${f} imports ${spec}, outside ${base}_astro/`);
    }
  }
  const gz = [...seen].reduce((sum, f) => sum + execFileSync("gzip", ["-c"], { input: fs.readFileSync(f) }).length, 0);
  console.log(`page JS: ${[...seen].join(" ")} gzip=${gz}`);
  if (gz > 20000) fail(`page JS is ${gz} bytes gzip, over 20000`);
}

const siteHost = new URL(site).host;
const jsFiles = [];
const walk = (dir) => {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) walk(p);
    else if (/\.m?js$/.test(d.name)) jsFiles.push(p);
  }
};
walk("dist");
for (const f of jsFiles) {
  const text = fs.readFileSync(f, "utf8");
  if (text.includes("document.cookie")) fail(`${f} references document.cookie`);
  for (const m of text.matchAll(/(?:https?:\/\/|["\x27`]\/\/)([a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi)) {
    const host = m[1].toLowerCase();
    if (host !== siteHost && host !== "www.w3.org") fail(`${f} references the origin ${host}`);
  }
}

if (fails.length) {
  for (const f of fails) console.log(`FAIL: ${f}`);
  process.exit(1);
}
' "$NORMALIZED_BASE" "$(grep -oP "site:\s*'\K[^']+" astro.config.mjs)"
echo "page script OK"

echo "ALL CHECKS PASSED"
