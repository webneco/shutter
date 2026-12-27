import type { Who, Word } from "../types";
import { CUSTOMER_BOX, drawCustomer, type Pose } from "./customer";
import type { FilmPlayer } from "../world/play";
import { captions, evenRows, loudAt, momentAt, type Caption, type Film } from "./timeline";

export const FRAME = { width: 1080, height: 1920 };

type Ctx = CanvasRenderingContext2D;

export type Fonts = { sign: string; text: string };

const YELLOW = "#ffc61a";
const RED = "#d4231a";
const BLUE = "#123a8c";
const DEEP = "#0b2560";
const INK = "#26120b";
/** About two short rows of the second language. */
const SECOND_LETTERS = 54;

/** The painted shutter behind the counter, used when there is no photo. */
export function drawShutter(ctx: Ctx, width: number, height: number, lift = 0) {
  ctx.fillStyle = BLUE;
  ctx.fillRect(0, 0, width, height);
  const slat = 64;
  for (let y = -slat + (lift % slat); y < height; y += slat) {
    ctx.fillStyle = "#1a4aa8";
    ctx.fillRect(0, y, width, slat * 0.42);
    ctx.fillStyle = DEEP;
    ctx.fillRect(0, y + slat - 7, width, 7);
  }
}

const JARS = ["#ffc61a", "#f2e6d0", "#e8447a", "#ff8a3d", "#8fd3c1"];

/** Inside the shop: plain shelves with jars and boxes, so the page never needs a stock picture. */
export function drawShelves(ctx: Ctx, width: number, height: number) {
  ctx.fillStyle = "#0d6b58";
  ctx.fillRect(0, 0, width, height);
  const step = 330;
  for (let row = 0; row * step < height + step; row++) {
    const floor = 330 + row * step;
    let x = -((row * 83) % 90);
    for (let i = 0; x < width; i++) {
      const pick = (row * 7 + i * 3) % 5;
      const w = 84 + ((row * 31 + i * 47) % 70);
      const h = 110 + ((row * 53 + i * 29) % 110);
      ctx.globalAlpha = 0.34;
      ctx.fillStyle = JARS[pick]!;
      ctx.beginPath();
      if (pick % 2 === 0) {
        ctx.roundRect(x, floor - h, w, h, [26, 26, 10, 10]);
        ctx.roundRect(x + 10, floor - h - 24, w - 20, 22, 6);
      } else ctx.rect(x, floor - h * 0.8, w, h * 0.8);
      ctx.fill();
      x += w + 22 + ((i * 17 + row * 11) % 30);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#0a5142";
    ctx.fillRect(0, floor, width, 20);
  }
}

function drawPhoto(ctx: Ctx, photo: ImageBitmap, time: number) {
  const { width, height } = FRAME;
  const zoom = 1.04 + Math.min(1, time / 30) * 0.12;
  const scale = Math.max(width / photo.width, height / photo.height) * zoom;
  const w = photo.width * scale;
  const h = photo.height * scale;
  ctx.drawImage(photo, (width - w) / 2, (height - h) / 2, w, h);
}

/** Splits text into lines that fit. */
function wrap(ctx: Ctx, words: string[], maxWidth: number): string[][] {
  const space = ctx.measureText(" ").width;
  const rows = evenRows(words.map((w) => ctx.measureText(w).width + space), maxWidth + space);
  return rows.map((row) => row.map((i) => words[i]!));
}

/** The signboard over the shop, lettered the way sign painters do it: a face and a hard drop shade. */
export function drawSign(ctx: Ctx, text: string, fonts: Fonts, y = 150): number {
  if (!text) return y;
  let size = 108;
  let lines: string[][];
  do {
    ctx.font = `400 ${size}px ${fonts.sign}`;
    lines = wrap(ctx, text.split(/\s+/), 860);
    size -= 6;
  } while ((lines.length > 2 || lines.some((l) => ctx.measureText(l.join(" ")).width > 880)) && size > 54);
  const step = (size + 6) * 1.24;
  const height = lines.length * step + 66;
  ctx.fillStyle = RED;
  ctx.fillRect(60, y, 960, height);
  ctx.strokeStyle = YELLOW;
  ctx.lineWidth = 7;
  ctx.strokeRect(78, y + 18, 924, height - 36);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const [i, line] of lines.entries()) {
    const at = y + 33 + step * (i + 0.54);
    ctx.fillStyle = "#5e0a0a";
    ctx.fillText(line.join(" "), 546, at + 7);
    ctx.fillStyle = YELLOW;
    ctx.fillText(line.join(" "), 540, at);
  }
  return y + height;
}

export function drawCaption(ctx: Ctx, caption: Caption, within: number, by: "customer" | "owner", fonts: Fonts, y: number): number {
  const owner = by === "owner";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  // A whole long line, shown while the owner answers, gets smaller letters so it stays off her face.
  let size = 88;
  let lines: string[][];
  do {
    size -= 6;
    ctx.font = `800 ${size}px ${fonts.text}`;
    lines = wrap(ctx, caption.words.map((w) => w.text), 800);
  } while (lines.length * size > 250 && size > 52);
  const height = Math.round(size * 1.49);
  const pop = Math.min(1, (within - caption.start) / 0.14);
  const top = y + (1 - pop) * 24;
  let index = 0;
  for (const [i, line] of lines.entries()) {
    const width = ctx.measureText(line.join(" ")).width;
    const x = 60;
    ctx.fillStyle = owner ? "#ffffff" : YELLOW;
    ctx.beginPath();
    ctx.roundRect(x, top + i * (height - 2), width + 64, height, 22);
    ctx.fill();
    let pen = x + 32;
    for (const word of line) {
      const { start } = caption.words[index++]!;
      const said = within >= start - 0.05;
      ctx.globalAlpha = said ? 1 : 0.45;
      ctx.fillStyle = owner ? BLUE : INK;
      ctx.fillText(word, pen, top + i * (height - 2) + height / 2 + 11);
      pen += ctx.measureText(`${word} `).width;
    }
    ctx.globalAlpha = 1;
  }
  return top + lines.length * (height - 2);
}

/** The line in a second language: small, steady, two rows at most, on a dark strip so any photo works behind it. */
function drawSecond(ctx: Ctx, words: Word[], within: number, fonts: Fonts, y: number) {
  const shown = captions(words, SECOND_LETTERS);
  const caption = shown.find((c) => within >= c.start && within < c.end) ?? shown.at(-1);
  if (!caption) return;
  ctx.font = `600 46px ${fonts.text}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const lines = wrap(ctx, caption.words.map((w) => w.text), 720).map((line) => line.join(" "));
  const width = Math.max(...lines.map((line) => ctx.measureText(line).width)) + 48;
  ctx.fillStyle = "rgba(20, 10, 6, 0.86)";
  ctx.beginPath();
  ctx.roundRect(60, y, width, lines.length * 60 + 24, 16);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  for (const [i, line] of lines.entries()) ctx.fillText(line, 84, y + 12 + 60 * (i + 0.5) + 6);
}

/** The customer leans in from the right edge: large when talking, smaller while listening. */
export function placeCustomer(ctx: Ctx, who: Who, pose: Pose, lean: number, height = FRAME.height, away = 0, grow = 0.42) {
  const scale = 1.05 + lean * grow;
  ctx.save();
  ctx.translate(
    FRAME.width - CUSTOMER_BOX.width * scale * 0.93 + away * 1000,
    height - CUSTOMER_BOX.height * scale + (1 - lean) * 40,
  );
  ctx.scale(scale, scale);
  drawCustomer(ctx, who, pose);
  ctx.restore();
}

/** Says plainly that the customer is a made-up voice, and whose shop this is. */
function drawTag(ctx: Ctx, text: string, fonts: Fonts, y: number) {
  ctx.font = `600 36px ${fonts.text}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const width = ctx.measureText(text).width + 40;
  ctx.fillStyle = INK;
  ctx.fillRect(60, y, width, 62);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(text, 80, y + 36);
}

/** The price off the rate card, on a tag that hangs from the signboard. */
function drawPrice(ctx: Ctx, price: string, fonts: Fonts, y: number) {
  const text = `₹${Number(price).toLocaleString("en-IN")}`;
  ctx.font = `800 64px ${fonts.text}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const width = ctx.measureText(text).width + 96;
  const x = 1020 - width;
  ctx.fillStyle = YELLOW;
  ctx.beginPath();
  ctx.roundRect(x, y, width, 104, [0, 0, 18, 18]);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x + 32, y + 52, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillText(text, x + 62, y + 58);
}

/** Bars that move with the owner's own voice, where the photo would be. */
function drawVoice(ctx: Ctx, loud: Float32Array, within: number, show: number) {
  const bars = 11;
  ctx.fillStyle = "#ffffff";
  ctx.globalAlpha = show;
  for (let i = 0; i < bars; i++) {
    const size = Math.max(0.08, loudAt(loud, Math.max(0, within - Math.abs(i - (bars - 1) / 2) * 0.045)));
    const height = 40 + size * 330 * (1 - Math.abs(i - (bars - 1) / 2) / 9);
    ctx.beginPath();
    ctx.roundRect(70 + i * 46, 1330 - height / 2, 26, height, 13);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

const ease = (x: number) => x * x * (3 - 2 * x);

/** A little shade behind the sign and the captions, so they read against the bright street. */
export function shadeTop(ctx: Ctx, width: number, height = 900) {
  const shade = ctx.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, "rgba(24, 8, 2, 0.5)");
  shade.addColorStop(1, "rgba(24, 8, 2, 0)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
}

/** The 3D shop, when this phone can show it, and how long since the last frame. */
export type Stage = { player: FilmPlayer; dt: number; size: { width: number; height: number }; still?: boolean };

/** One frame of the finished video. */
export function drawFilm(ctx: Ctx, film: Film, time: number, fonts: Fonts, stage?: Stage) {
  const { segment, within, speaking } = momentAt(film.segments, time);
  const customerTalks = segment.by === "customer";
  if (film.photo) drawPhoto(ctx, film.photo, time);
  if (stage) {
    ctx.drawImage(stage.player.draw(film, time, stage.dt, stage.size, stage.still), 0, 0, FRAME.width, FRAME.height);
    if (!film.photo) shadeTop(ctx, FRAME.width);
  } else {
    if (!film.photo) drawShelves(ctx, FRAME.width, FRAME.height);
    const turn = ease(Math.min(1, within / 0.3));
    const first = segment === film.segments[0];
    const lean = customerTalks ? (first ? 1 : turn) : 1 - turn;
    placeCustomer(
      ctx,
      film.who,
      {
        mood: customerTalks ? segment.mood : "listening",
        mouth: customerTalks && speaking ? loudAt(segment.loud, within) : 0,
        time,
      },
      lean,
    );
    if (!film.photo && !customerTalks) drawVoice(ctx, segment.loud, within, turn);
  }

  const under = drawSign(ctx, film.hook || film.shop || film.sells, fonts);
  drawTag(ctx, [film.shop, film.label].filter(Boolean).join("  |  "), fonts, under);
  if (film.price) drawPrice(ctx, film.price, fonts, under);
  const shown = captions(segment.words);
  const caption = shown.find((c) => within >= c.start && within < c.end) ?? shown.at(-1);
  if (!caption) return;
  const below = drawCaption(ctx, caption, within, segment.by, fonts, under + (stage && !film.photo ? 72 : customerTalks ? 130 : 230));
  if (segment.second?.length) drawSecond(ctx, segment.second, within, fonts, below + 18);
}
