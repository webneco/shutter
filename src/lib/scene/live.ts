import type { Mood, Who, Word } from "../types";
import { audioContext, toBuffer } from "../sound";
import { drawCaption, drawFilm, drawShelves, drawShutter, drawSign, FRAME, placeCustomer, type Fonts } from "./frame";
import { captions, loudAt, loudness, mix, type Film } from "./timeline";
import type { Pose } from "./customer";

type Line = { words: Word[]; mood: Mood; loud: Float32Array; began: number; seconds: number };

/** The shop counter. The page puts its buttons on it. */
export const COUNTER = 500;

function drawCounter(ctx: CanvasRenderingContext2D, height: number) {
  const top = height - COUNTER;
  ctx.fillStyle = "#5e1a12";
  ctx.fillRect(0, top, FRAME.width, COUNTER);
  ctx.fillStyle = "#4a130d";
  for (let x = 150; x < FRAME.width; x += 260) ctx.fillRect(x, top + 60, 8, COUNTER);
  ctx.fillStyle = "#f2e6d0";
  ctx.fillRect(0, top, FRAME.width, 46);
  ctx.fillStyle = "#c9b48f";
  ctx.fillRect(0, top + 46, FRAME.width, 14);
}

const ease = (x: number) => 1 - (1 - x) ** 3;
const glide = (from: number, to: number, step: number) => from + (to - from) * Math.min(1, step);

/**
 * Runs the shop on the page: the shutter, the customer walking in, the talk, and the finished film
 * playing back. It draws only while something can move.
 */
export class LiveShop {
  private raf = 0;
  private last = 0;
  private height = FRAME.height;
  private shutter = 1;
  private shutterGoal = 1;
  private away = 1;
  private awayGoal = 1;
  private lean = 0;
  private who: Who = "aunty";
  private rest: Pose["mood"] = "listening";
  private line: Line | null = null;
  private source: AudioBufferSourceNode | null = null;
  private film: { film: Film; at: number; began: number | null } | null = null;
  sign = "";
  /** Loudness of the owner's microphone, so the customer nods along. */
  hearing: () => number = () => 0;
  onFilmEnd: () => void = () => {};

  constructor(
    private canvas: HTMLCanvasElement,
    private fonts: Fonts,
    private still: boolean,
  ) {
    this.raf = requestAnimationFrame(this.tick);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.hush();
  }

  /** Fits the drawing to the space on the page. The film itself is always 9 by 16. */
  resize(width: number, height: number) {
    const dense = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(width * dense);
    this.canvas.height = Math.round(height * dense);
    this.height = (FRAME.width * height) / width;
  }

  raise() {
    this.shutterGoal = 0;
    this.awayGoal = 1;
  }

  /** Shutter half up and a customer already bending to look in. For wide screens, where there's room. */
  peek(who: Who) {
    this.who = who;
    this.away = 0;
    this.awayGoal = 0;
    this.rest = "listening";
    this.shutterGoal = 0.68;
  }

  drop() {
    this.hush();
    this.film = null;
    this.line = null;
    this.sign = "";
    this.shutterGoal = 1;
    this.awayGoal = 1;
  }

  enter(who: Who) {
    this.who = who;
    this.away = 1;
    this.awayGoal = 0;
  }

  wait(mood: "listening" | "thinking") {
    this.rest = mood;
    if (mood === "thinking") this.line = null;
  }

  /** The customer says a line. Resolves when it ends or is cut off. */
  say(words: Word[], mood: Mood, samples: Float32Array<ArrayBuffer>): Promise<void> {
    this.hush();
    this.film = null;
    const ctx = audioContext();
    const source = ctx.createBufferSource();
    source.buffer = toBuffer(samples);
    source.connect(ctx.destination);
    this.source = source;
    this.line = { words, mood, loud: loudness(samples), began: ctx.currentTime, seconds: source.buffer.duration };
    this.rest = "listening";
    source.start();
    return new Promise((resolve) => (source.onended = () => resolve()));
  }

  hush() {
    this.source?.stop();
    this.source = null;
    if (this.film) this.film.began = null;
  }

  showFilm(film: Film) {
    const at = this.film?.at ?? 0;
    const playing = this.film?.began != null;
    this.film = { film, at: Math.min(at, film.duration), began: this.film?.began ?? null };
    if (!playing) this.film.at = film.segments[0]!.start + 0.9;
  }

  playFilm() {
    if (!this.film) return;
    this.hush();
    const { film } = this.film;
    const ctx = audioContext();
    const source = ctx.createBufferSource();
    source.buffer = toBuffer(mix(film.segments, film.duration));
    source.connect(ctx.destination);
    source.onended = () => {
      if (this.source !== source || !this.film) return;
      this.source = null;
      this.film.began = null;
      this.film.at = film.segments[0]!.start + 0.9;
      this.onFilmEnd();
    };
    this.source = source;
    this.film.at = 0;
    this.film.began = ctx.currentTime;
    source.start();
  }

  private tick = (now: number) => {
    const step = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.draw(now / 1000, step);
    this.raf = requestAnimationFrame(this.tick);
  };

  private draw(time: number, step: number) {
    const ctx = this.canvas.getContext("2d", { alpha: false })!;
    const scale = this.canvas.width / FRAME.width;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const jump = this.still ? 1 : step;

    if (this.film) {
      const { film, at, began } = this.film;
      // Rounding can leave the box a hair taller than 9 by 16.
      const cover = Math.max(1, this.height / FRAME.height);
      ctx.scale(cover, cover);
      drawFilm(ctx, film, began === null ? at : audioContext().currentTime - began, this.fonts);
      return;
    }

    this.shutter = this.still
      ? this.shutterGoal
      : this.shutter + Math.sign(this.shutterGoal - this.shutter) * Math.min(Math.abs(this.shutterGoal - this.shutter), step / 0.9);
    this.away = glide(this.away, this.awayGoal, jump * 5);

    if (this.shutter < 1) this.inside(ctx, time, jump);
    if (this.shutter > 0) {
      const open = ease(1 - this.shutter);
      const bottom = this.height * (1 - open);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, FRAME.width, bottom);
      ctx.clip();
      drawShutter(ctx, FRAME.width, this.height, 6400 - this.height * open);
      ctx.restore();
      if (open > 0) {
        ctx.fillStyle = "#26120b";
        ctx.fillRect(0, bottom - 34, FRAME.width, 34);
        ctx.fillStyle = "#ffc61a";
        ctx.fillRect(FRAME.width / 2 - 90, bottom - 25, 180, 16);
      }
    }
  }

  private inside(ctx: CanvasRenderingContext2D, time: number, jump: number) {
    drawShelves(ctx, FRAME.width, this.height);
    const within = this.line ? audioContext().currentTime - this.line.began : Infinity;
    const talking = !!this.line && within < this.line.seconds;
    this.lean = glide(this.lean, talking ? 1 : 0, jump * 9);
    const listening = this.hearing();
    placeCustomer(
      ctx,
      this.who,
      {
        mood: talking ? this.line!.mood : this.rest,
        mouth: talking ? loudAt(this.line!.loud, within) : 0,
        time: time + listening * 0.05,
      },
      this.lean,
      this.height - COUNTER,
      this.away,
      // The counter takes the lower part of the screen, so she stays clear of her own words.
      0.12,
    );
    drawCounter(ctx, this.height);
    const under = this.sign ? drawSign(ctx, this.sign, this.fonts, 130) : 130;
    if (this.line && this.away < 0.5) {
      const shown = captions(this.line.words);
      const caption = shown.find((c) => within >= c.start && within < c.end);
      const all = { words: this.line.words, start: 0, end: Infinity };
      drawCaption(ctx, talking && caption ? caption : all, within, "customer", this.fonts, under + 70);
    }
  }
}
