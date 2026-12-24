// 1 Prompt Art — a short X post plus the clip that goes with it.
//
// The project (https://1prompt.art): one shared painting that everyone
// paints together for a year. Every prompt someone sends is painted into
// the whole canvas by an image AI — each contribution changes the work
// without erasing its past. On 11 December 2027 the work closes and a
// drawing robot paints the physical original, stroke by stroke, for
// auction. One prompt per person per day, 280 characters each.
//
// This entry writes, into MAKEFUN_OUTPUT_DIR (or ./out):
//   post.txt       the ready-to-post text (play code filled in if given)
//   post-meta.json length check + the rules the text must satisfy
//   poster.svg     the finished painting, one still frame
//   animation.svg  the painting growing prompt by prompt (SMIL)
// With --frames it also writes frames/frame-NNN.ppm, a raster sequence
// that ffmpeg turns into the native X video:
//   ffmpeg -framerate 12 -i frames/frame-%03d.ppm -c:v libx264 \
//     -pix_fmt yuv420p -r 30 clip.mp4
//
// Deterministic, no dependencies, Node 22 type stripping only.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const REQUIRED = "#1PromptArt https://1prompt.art";

// The post. Short, one idea per line, and it ends on a question: replies
// are what unlock counted views on this bounty, so the last line asks
// every reader to name the prompt they would add. {{PLAY_CODE}} is where
// the account's makefun-... code goes before posting.
export const POST_TEMPLATE = [
  "One painting. One year. Everyone paints it. 🎨",
  "",
  "Every prompt to 1 Prompt Art repaints the canvas, and every idea stays. In Dec 2027 a robot paints it for auction.",
  "",
  "What would YOUR prompt add? 👇",
  REQUIRED,
  "{{PLAY_CODE}}",
].join("\n");

// X counts every URL as 23 characters, whatever its real length.
export function xLength(text: string): number {
  return [...text.replace(/https?:\/\/\S+/g, "x".repeat(23))].length;
}

export function renderPost(playCode: string): string {
  return POST_TEMPLATE.replace("{{PLAY_CODE}}", playCode).trimEnd() + "\n";
}

export function checkPost(text: string): string[] {
  const problems: string[] = [];
  if (!text.includes(REQUIRED)) problems.push(`missing "${REQUIRED}"`);
  if (!/makefun-[a-z]+-[a-z]+-[a-z]+/.test(text))
    problems.push("missing play code (makefun-<word>-<word>-<word>)");
  if (xLength(text) > 280) problems.push(`too long for X: ${xLength(text)}/280`);
  if (!text.includes("?")) problems.push("no question to invite replies");
  return problems;
}

// --- The painting, prompt by prompt -------------------------------------
// Each scene is one stranger's prompt landing on the shared canvas. The
// order tells the story the post tells: blank sheet, first marks, a world
// growing, then the robot that will one day paint it for real.

export interface Scene {
  prompt: string;
  caption: string;
  draw: string; // SVG fragment, 720x720 canvas
}

const W = 720;
const H = 720;

// Small deterministic PRNG so every run paints the identical picture.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A loose hand-painted stroke: a polyline with seeded wobble.
function stroke(
  seed: number, x0: number, y0: number, x1: number, y1: number,
  color: string, width: number, wobble = 14,
): string {
  const rnd = mulberry32(seed);
  const pts: string[] = [];
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t + (rnd() - 0.5) * wobble;
    const y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * -wobble
      + (rnd() - 0.5) * wobble;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return `<polyline points="${pts.join(" ")}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" opacity="0.85"/>`;
}

function stars(seed: number, n: number): string {
  const rnd = mulberry32(seed);
  let out = "";
  for (let i = 0; i < n; i++) {
    const x = (rnd() * W).toFixed(1);
    const y = (rnd() * H * 0.45).toFixed(1);
    const r = (1.5 + rnd() * 2.5).toFixed(1);
    out += `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff7d6"/>`;
  }
  return out;
}

function flowers(seed: number, n: number): string {
  const rnd = mulberry32(seed);
  const colors = ["#ff5d8f", "#ffb703", "#fb8500", "#e0aaff", "#ffffff"];
  let out = "";
  for (let i = 0; i < n; i++) {
    const x = 30 + rnd() * (W - 60);
    const y = H * 0.78 + rnd() * H * 0.18;
    const c = colors[Math.floor(rnd() * colors.length)];
    out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(4 + rnd() * 5).toFixed(1)}" fill="${c}"/>`;
    out += `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${x.toFixed(1)}" y2="${(y + 16).toFixed(1)}" stroke="#2d6a4f" stroke-width="3"/>`;
  }
  return out;
}

export const SCENES: Scene[] = [
  {
    prompt: "(the empty sheet)",
    caption: "It starts as a blank sheet.",
    draw: `<rect width="${W}" height="${H}" fill="#f7f0dd"/>`,
  },
  {
    prompt: "Let a quiet blue river run through the empty corner",
    caption: "One prompt: a river appears.",
    draw:
      `<rect width="${W}" height="${H}" fill="#bfe3f2"/>` +
      stroke(11, -20, 560, 740, 640, "#2a9d8f", 90, 26) +
      stroke(12, -20, 545, 740, 625, "#48cae4", 46, 20),
  },
  {
    prompt: "Put a warm light where it is still dark",
    caption: "Another prompt: the sun answers.",
    draw:
      `<circle cx="540" cy="150" r="86" fill="#ffd166" opacity="0.55"/>` +
      `<circle cx="540" cy="150" r="58" fill="#ffb703"/>`,
  },
  {
    prompt: "Green hills, so the river has somewhere to go",
    caption: "Every idea builds on the last.",
    draw:
      `<path d="M0,520 Q180,400 360,500 T720,470 V720 H0 Z" fill="#74c69d"/>` +
      `<path d="M0,600 Q220,500 430,580 T720,560 V720 H0 Z" fill="#40916c"/>` +
      stroke(13, -20, 640, 740, 700, "#2a9d8f", 54, 18),
  },
  {
    prompt: "A small red house that nobody lives in yet",
    caption: "Nothing is erased. It all stays.",
    draw:
      `<rect x="150" y="430" width="130" height="105" fill="#e63946"/>` +
      `<path d="M135,432 L215,368 L295,432 Z" fill="#7f1d1d"/>` +
      `<rect x="196" y="472" width="38" height="63" fill="#5b21b6"/>` +
      `<rect x="164" y="452" width="30" height="30" fill="#ffe8a3"/>` +
      `<rect x="238" y="452" width="30" height="30" fill="#ffe8a3"/>`,
  },
  {
    prompt: "Stars, even though it is daytime — it is our sky",
    caption: "Contradictions share the same sky.",
    draw: stars(21, 90) + flowers(31, 46),
  },
  {
    prompt: "Birds on their way to somewhere in the painting",
    caption: "One world. One year. One masterpiece.",
    draw:
      stroke(41, 90, 170, 150, 140, "#1d3557", 7, 4) +
      stroke(42, 150, 140, 210, 170, "#1d3557", 7, 4) +
      stroke(43, 240, 120, 292, 96, "#1d3557", 6, 4) +
      stroke(44, 292, 96, 344, 120, "#1d3557", 6, 4) +
      stroke(45, 380, 200, 424, 180, "#1d3557", 5, 4) +
      stroke(46, 424, 180, 468, 200, "#1d3557", 5, 4),
  },
];

// The finished painting: every prompt's layer, in order, over the sheet.
export function posterSvg(): string {
  const layers = SCENES.map((s) => s.draw).join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
${layers}
<rect x="0" y="${H - 92}" width="${W}" height="92" fill="#111827" opacity="0.88"/>
<text x="36" y="${H - 52}" font-family="sans-serif" font-size="34" font-weight="bold" fill="#ffffff">1 Prompt Art</text>
<text x="36" y="${H - 18}" font-family="sans-serif" font-size="24" fill="#ffd166">One world. One year. One masterpiece. · 1prompt.art</text>
</svg>
`;
}

// The same painting as a looping SMIL animation: one prompt at a time,
// each layer fading in and staying, captions underneath.
export function animationSvg(secondsPerScene = 1.6): string {
  const total = SCENES.length * secondsPerScene;
  const layers = SCENES.map((scene, i) => {
    const begin = (i * secondsPerScene).toFixed(2);
    return `<g opacity="0">
<animate attributeName="opacity" values="0;1;1" keyTimes="0;0.08;1" begin="${begin}s" dur="${(total - i * secondsPerScene).toFixed(2)}s" repeatCount="indefinite"/>
${scene.draw}
</g>`;
  }).join("\n");
  const captions = SCENES.map((scene, i) => {
    const begin = (i * secondsPerScene).toFixed(2);
    return `<text x="36" y="${H - 34}" font-family="sans-serif" font-size="30" font-weight="bold" fill="#ffffff" opacity="0">
<animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.1;0.9;1" begin="${begin}s" dur="${secondsPerScene}s" repeatCount="indefinite"/>
${scene.caption}</text>`;
  }).join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
${layers}
<rect x="0" y="${H - 84}" width="${W}" height="84" fill="#111827" opacity="0.88"/>
${captions}
</svg>
`;
}

// --- Raster frames for the X video --------------------------------------
// X wants a native video, not an SVG. These frames are the same painting
// drawn with plain pixel primitives (no image library), one PPM per
// frame, ready for ffmpeg. Each prompt's layer grows in over its scene:
// the river widens, the sun rises, the hills lift, the house is built,
// stars and flowers multiply, birds cross. Captions use a tiny built-in
// 5x7 bitmap font, scaled up.

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

class Canvas {
  px = new Uint8Array(W * H * 3);
  set(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3;
    this.px[i] = c[0]; this.px[i + 1] = c[1]; this.px[i + 2] = c[2];
  }
  fill(c: RGB): void {
    for (let i = 0; i < W * H; i++) {
      this.px[i * 3] = c[0]; this.px[i * 3 + 1] = c[1]; this.px[i * 3 + 2] = c[2];
    }
  }
  rect(x0: number, y0: number, w: number, h: number, c: RGB): void {
    for (let y = Math.max(0, y0 | 0); y < Math.min(H, y0 + h); y++)
      for (let x = Math.max(0, x0 | 0); x < Math.min(W, x0 + w); x++) this.set(x, y, c);
  }
  circle(cx: number, cy: number, r: number, c: RGB): void {
    for (let y = Math.floor(cy - r); y <= cy + r; y++)
      for (let x = Math.floor(cx - r); x <= cx + r; x++)
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) this.set(x, y, c);
  }
  line(x0: number, y0: number, x1: number, y1: number, width: number, c: RGB): void {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
    for (let i = 0; i <= steps; i++) {
      const t = steps === 0 ? 0 : i / steps;
      this.circle(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, width / 2, c);
    }
  }
  // Fill everything below a sine hill line.
  hill(baseY: number, amp: number, phase: number, c: RGB): void {
    for (let x = 0; x < W; x++) {
      const top = Math.round(baseY + Math.sin(x / 140 + phase) * amp);
      for (let y = top; y < H; y++) this.set(x, y, c);
    }
  }
  triangle(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, c: RGB): void {
    const minX = Math.floor(Math.min(ax, bx, cx)), maxX = Math.ceil(Math.max(ax, bx, cx));
    const minY = Math.floor(Math.min(ay, by, cy)), maxY = Math.ceil(Math.max(ay, by, cy));
    const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    for (let y = minY; y <= maxY; y++)
      for (let x = minX; x <= maxX; x++) {
        const a = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d;
        const b = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
        if (a >= 0 && b >= 0 && a + b <= 1) this.set(x, y, c);
      }
  }
  ppm(): Buffer {
    return Buffer.concat([
      Buffer.from(`P6\n${W} ${H}\n255\n`, "ascii"),
      Buffer.from(this.px),
    ]);
  }
}

// 5x7 bitmap font, rows top to bottom, "#" = lit pixel.
const FONT: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", ".#.#.", "..#..", "..#..", "..#..", ".#.#.", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#..##", "#.#.#", "##..#", "#...#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", "#####"],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "7": ["#####", "....#", "...#.", "..#..", "..#..", "..#..", "..#.."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  ",": [".....", ".....", ".....", ".....", ".##..", ".##..", "#...."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
  "?": [".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#.."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
};

function drawText(cv: Canvas, text: string, x: number, y: number, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of text.toUpperCase()) {
    const glyph = FONT[ch] ?? FONT[" "];
    glyph.forEach((row, ry) => {
      [...row].forEach((bit, rx) => {
        if (bit === "#") cv.rect(cx + rx * scale, y + ry * scale, scale, scale, c);
      });
    });
    cx += 6 * scale;
  }
}

// progress runs 0..SCENES.length; scene i grows in during [i, i+1).
export function drawFrame(progress: number): Canvas {
  const cv = new Canvas();
  const grow = (scene: number) => Math.min(1, Math.max(0, progress - scene));
  cv.fill(rgb("#f7f0dd")); // the blank sheet
  if (progress >= 1) { // river prompt: sky wash + widening river
    const t = grow(1);
    cv.rect(0, 0, W, H, rgb("#bfe3f2"));
    cv.line(-20, 560, -20 + 760 * t, 560 + 80 * t, 90, rgb("#2a9d8f"));
    cv.line(-20, 545, -20 + 760 * t, 545 + 80 * t, 46, rgb("#48cae4"));
  }
  if (progress >= 2) { // sun prompt
    const t = grow(2);
    cv.circle(540, 150, 86 * t, rgb("#ffe3a3"));
    cv.circle(540, 150, 58 * t, rgb("#ffb703"));
  }
  if (progress >= 3) { // hills prompt: hills lift into place
    const t = grow(3);
    cv.hill(720 - 220 * t, 42, 0.4, rgb("#74c69d"));
    cv.hill(720 - 140 * t, 36, 2.1, rgb("#40916c"));
    cv.line(-20, 598, 740, 638, 34, rgb("#48cae4"));
  }
  if (progress >= 4) { // house prompt: walls, then roof, then door
    const t = grow(4);
    cv.rect(150, 535 - 105 * t, 130, 105 * t, rgb("#e63946"));
    if (t > 0.55) cv.triangle(135, 432, 215, 368, 295, 432, rgb("#7f1d1d"));
    if (t > 0.8) {
      cv.rect(196, 472, 38, 63, rgb("#5b21b6"));
      cv.rect(164, 452, 30, 30, rgb("#ffe8a3"));
      cv.rect(238, 452, 30, 30, rgb("#ffe8a3"));
    }
  }
  if (progress >= 5) { // stars + flowers prompt
    const t = grow(5);
    const rnd = mulberry32(21);
    for (let i = 0; i < Math.floor(90 * t); i++)
      cv.circle(rnd() * W, rnd() * H * 0.45, 1.5 + rnd() * 2.5, rgb("#fff7d6"));
    const frnd = mulberry32(31);
    const colors = ["#ff5d8f", "#ffb703", "#fb8500", "#e0aaff", "#ffffff"];
    for (let i = 0; i < Math.floor(46 * t); i++) {
      const x = 30 + frnd() * (W - 60);
      const y = H * 0.78 + frnd() * H * 0.18;
      cv.line(x, y, x, y + 16, 3, rgb("#2d6a4f"));
      cv.circle(x, y, 4 + frnd() * 5, rgb(colors[Math.floor(frnd() * colors.length)]));
    }
  }
  if (progress >= 6) { // birds prompt: they cross as they appear
    const t = grow(6);
    const bird = (x: number, y: number, s: number) => {
      cv.line(x - s, y, x, y - s * 0.55, 6, rgb("#1d3557"));
      cv.line(x, y - s * 0.55, x + s, y, 6, rgb("#1d3557"));
    };
    bird(60 + 90 * t, 165, 38);
    bird(210 + 80 * t, 112, 32);
    bird(360 + 70 * t, 196, 27);
  }
  // Caption bar: the current scene's line, then the end card.
  const scene = Math.min(SCENES.length - 1, Math.floor(progress));
  cv.rect(0, H - 84, W, 84, rgb("#111827"));
  if (progress >= SCENES.length - 0.01) {
    drawText(cv, "1 PROMPT ART", 36, H - 72, 4, rgb("#ffffff"));
    drawText(cv, "ONE WORLD. ONE YEAR. ONE MASTERPIECE.", 36, H - 36, 2, rgb("#ffd166"));
  } else {
    const caption = SCENES[scene].caption.replace(/—/g, "-");
    const scale = caption.length > 34 ? 2 : 3;
    drawText(cv, caption, 36, H - 84 + (84 - 7 * scale) / 2, scale, rgb("#ffffff"));
  }
  return cv;
}

export function writeFrames(outDir: string, fps = 12, secondsPerScene = 1.4): number {
  const dir = join(outDir, "frames");
  mkdirSync(dir, { recursive: true });
  const total = Math.round(SCENES.length * secondsPerScene * fps) + fps; // +1s end card
  for (let f = 0; f < total; f++) {
    const progress = Math.min(SCENES.length, (f / fps / secondsPerScene));
    const name = `frame-${String(f).padStart(3, "0")}.ppm`;
    writeFileSync(join(dir, name), drawFrame(progress).ppm());
  }
  return total;
}

function main(): void {
  const args = process.argv.slice(2);
  const codeAt = args.indexOf("--play-code");
  const playCode = codeAt >= 0 ? (args[codeAt + 1] ?? "") : "makefun-xxx-xxx-xxx";
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "out";
  mkdirSync(outDir, { recursive: true });

  const post = renderPost(playCode);
  const problems = checkPost(post);
  writeFileSync(join(outDir, "post.txt"), post);
  writeFileSync(
    join(outDir, "post-meta.json"),
    JSON.stringify(
      {
        x_length: xLength(post),
        x_limit: 280,
        required_text: REQUIRED,
        play_code_filled: playCode !== "makefun-xxx-xxx-xxx",
        problems,
        scenes: SCENES.map((s) => ({ prompt: s.prompt, caption: s.caption })),
      },
      null,
      2,
    ) + "\n",
  );
  writeFileSync(join(outDir, "poster.svg"), posterSvg());
  writeFileSync(join(outDir, "animation.svg"), animationSvg());
  console.log(`post.txt (${xLength(post)}/280 chars), poster.svg, animation.svg -> ${outDir}`);
  if (problems.length) console.log("problems:", problems.join("; "));
  if (args.includes("--frames")) {
    const n = writeFrames(outDir);
    console.log(
      `${n} frames -> ${join(outDir, "frames")} ` +
      `(ffmpeg -framerate 12 -i frames/frame-%03d.ppm -c:v libx264 -pix_fmt yuv420p -r 30 clip.mp4)`,
    );
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
