import type { ShopKind } from "../shops";
import type { Mood, Who, Word } from "../types";
import { audioContext, toBuffer } from "../sound";
import { drawCaption, drawFilm, drawShelves, drawShutter, FRAME, placeCustomer, shadeTop, type Fonts } from "./frame";
import { captions, guessWords, loudAt, loudness, mix, RATE, type Film } from "./timeline";
import { rattle } from "./effects";
import type { Pose } from "./customer";
import { Actor, ARRIVE_SECONDS, WALK_SECONDS, type Mind } from "../world/actor";
import { LIPS, lipsAt } from "../world/lips";
import { Pace } from "../world/pace";
import { FilmPlayer, QUIET } from "../world/play";
import { mixShots, SHOTS, type Shot, type World } from "../world/world";

type Line = { words: Word[]; mood: Mood; loud: Float32Array; began: number; seconds: number };
export type Hello = { text: string; samples: Float32Array<ArrayBuffer> };

/** Before the talk the shutter hangs this far down, with the street and today's customer behind it. */
const WAITING = 0.3;
/** The page's own bar at the top, in CSS pixels. Her words start under it. */
const BAR = 76;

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
  private world: World | null = null;
  /** The goods on the shelves, also for a 3D shop that is still on its way. */
  private kind: ShopKind = "general";
  private actor = new Actor();
  private player: FilmPlayer | null = null;
  private pace = new Pace();
  private shot: Shot = SHOTS.back;
  /** Seconds since she set off from the far side of the street. Null while she is away. */
  private walk: number | null = null;
  private peeking = false;
  private arrivals: (() => void)[] = [];
  private voice = 0;
  private chatting = false;
  private skipped = 0;
  /** Nobody has raised the shutter yet: the form is up. */
  private home = true;
  private under = 200;
  private look: [number, number] = [0, 0];
  private hello: Line | null = null;
  /** The owner's pointer, -1 to 1 across the shop, so the shop turns a little with it. */
  pointer: [number, number] = [0, 0];
  /** The form covers the lower part of the shop, as on a phone. */
  low = false;
  /** A phone held upright, where another page covers all of the shop. */
  upright = false;
  /** Another page lies over the shop, so nobody would see it move. */
  covered = false;
  /** Her spoken namaste, when it has loaded by the time she arrives. */
  greeting: Hello | null = null;
  /** The video is being made on the same 3D shop, so the page leaves it alone. */
  busy = false;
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
    this.under = (BAR * FRAME.width) / width;
  }

  /** Swaps the drawn shop for the 3D one. */
  useWorld(world: World) {
    this.world = world;
    this.player = new FilmPlayer(world);
    void this.stock(this.kind);
    if (this.home) return this.ready();
    // It loaded in the middle of a talk: she is where the drawn customer was.
    if (this.away < 0.5) {
      this.walk = ARRIVE_SECONDS;
      this.shot = SHOTS.hear;
    }
  }

  /** Fills the 3D shop with other goods. Without a network it stays as it is. The drawn shop is the same for all. */
  async stock(kind: ShopKind) {
    this.kind = kind;
    await this.world?.stock(kind).catch(() => undefined);
  }

  /** Before the talk: today's customer waits across the street, behind a shutter that is nearly up. */
  private ready() {
    this.peeking = false;
    this.shutterGoal = this.world ? WAITING : 1;
    this.awayGoal = 1;
    this.walk = this.world ? 0 : null;
  }

  /** This phone can't keep the 3D shop smooth, so the drawn one takes over. */
  private leaveWorld() {
    this.world = this.player = null;
    if (this.home) this.ready();
    this.arrive();
  }

  /** What the video should be made with, so it looks the way the page did. */
  get stage() {
    return this.world;
  }

  raise() {
    this.home = false;
    this.hello = null;
    this.shutterGoal = 0;
    this.awayGoal = 1;
    this.peeking = false;
    this.walk = this.world ? 0 : null;
    this.rest = "listening";
    if (!this.still) rattle(this.world ? 0.75 : 0.9);
  }

  /** In the drawn shop: shutter half up and a customer bending to look in. For wide screens, where there's room. */
  peek(who: Who) {
    if (this.world) return;
    this.who = who;
    this.away = 0;
    this.awayGoal = 0;
    this.rest = "listening";
    this.shutterGoal = 0.68;
    this.peeking = true;
  }

  drop() {
    this.hush();
    this.film = null;
    this.line = null;
    this.hello = null;
    this.chatting = false;
    this.busy = false;
    this.home = true;
    this.ready();
    this.arrive();
  }

  /** Puts her at the counter at once, for a talk that is already over. */
  stand(who: Who) {
    this.who = who;
    this.home = this.peeking = false;
    this.shutter = this.shutterGoal = 0;
    this.away = this.awayGoal = 0;
    this.walk = this.world ? ARRIVE_SECONDS : null;
    this.shot = SHOTS.hear;
    this.rest = "listening";
  }

  /** The customer comes in. Resolves when she stands at the counter and has said namaste. */
  enter(who: Who): Promise<void> {
    this.who = who;
    if (this.awayGoal === 1) this.away = 1;
    this.awayGoal = 0;
    if (!this.world) return new Promise((resolve) => setTimeout(resolve, this.still ? 0 : 450));
    if (this.still) this.walk = ARRIVE_SECONDS;
    if (this.here()) return Promise.resolve();
    return new Promise((resolve) => this.arrivals.push(resolve));
  }

  /** She stands at the counter and has said her namaste. */
  private here(): boolean {
    return this.walk !== null && this.walk >= ARRIVE_SECONDS && (!this.hello || audioContext().currentTime > this.hello.began + this.hello.seconds + 0.15);
  }

  /** Her namaste, with her hands folded. */
  private greet() {
    if (!this.greeting || this.hello || this.line || this.still) return;
    const { text, samples } = this.greeting;
    const ctx = audioContext();
    const source = ctx.createBufferSource();
    source.buffer = toBuffer(samples);
    source.connect(ctx.destination);
    this.source = source;
    const seconds = samples.length / RATE;
    this.hello = { words: guessWords(text, seconds), mood: "satisfied", loud: loudness(samples), began: ctx.currentTime, seconds };
    source.start();
  }

  private arrive() {
    for (const done of this.arrivals.splice(0)) done();
  }

  /** In a live call her words come from elsewhere, so her lips only follow whether she talks. */
  chat(speaking: boolean) {
    this.chatting = speaking;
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
    this.chatting = false;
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
    this.raf = requestAnimationFrame(this.tick);
    if (this.busy || (this.covered && this.upright && this.home)) return void (this.last = now);
    // Behind the form the shop is only scenery, so half the pictures will do, and none once it has scrolled away.
    const idle = this.world && this.home && !this.film;
    if (idle && (++this.skipped % (this.pace.easy ? 2 : 4) || (this.low && window.scrollY > window.innerHeight * 0.6))) return;
    const took = (now - this.last) / 1000;
    const step = Math.min(0.1, took);
    this.last = now;
    if (this.world && !idle && this.pace.tooSlow(took)) this.leaveWorld();
    if (this.world) this.world.casting = this.pace.shadows;
    this.draw(now / 1000, step);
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
      const { player } = this;
      const size = this.pace.fit(this.canvas.width, Math.round((this.canvas.width * FRAME.height) / FRAME.width));
      drawFilm(ctx, film, began === null ? at : audioContext().currentTime - began, this.fonts, player ? { player, dt: step, size, still: began === null } : undefined);
      return;
    }
    if (this.world) return this.drawWorld(ctx, this.world, time, step);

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

  /** The shop as the owner sees it from behind the counter. */
  private drawWorld(ctx: CanvasRenderingContext2D, world: World, time: number, step: number) {
    const gap = this.shutterGoal - this.shutter;
    this.shutter = this.still ? this.shutterGoal : this.shutter + Math.sign(gap) * Math.min(Math.abs(gap), step / 1.9);
    const open = 1 - this.shutter;

    // She sets off as soon as the shutter is out of her way.
    if (this.shutterGoal === 0 && open > 0.86) this.walk = (this.walk ?? 0) + step;
    if (!this.home && this.walk !== null && this.walk > WALK_SECONDS - 0.2) this.greet();
    if (this.here()) this.arrive();

    const said = this.line ?? this.hello;
    const within = said ? audioContext().currentTime - said.began : Infinity;
    const talking = !!said && within < said.seconds;
    const heard = Math.min(1, this.hearing() * 1.5);
    this.voice += (heard - this.voice) * (1 - Math.exp(-step * (heard > this.voice ? 26 : 9)));

    const there = this.walk === null || this.walk >= WALK_SECONDS;
    const goal = this.home ? (this.low ? SHOTS.home : SHOTS.front) : !there ? SHOTS.wide : this.chatting || (talking && this.line) ? SHOTS.talk : SHOTS.hear;
    // The camera glides like a held breath: slower into a close look, quicker out of the dark.
    this.shot = this.still ? goal : mixShots(this.shot, goal, 1 - Math.exp(-step * (goal === SHOTS.wide ? 1.7 : 2.1)));
    const follow = 1 - Math.exp(-step * 4);
    for (const i of [0, 1] as const) this.look[i] += (this.pointer[i] * (i ? -0.025 : 0.07) - this.look[i]) * follow;

    const mind: Mind = { ...QUIET, mood: this.rest, hearing: this.voice, walking: this.walk !== null && this.walk < ARRIVE_SECONDS ? this.walk : null };
    if (talking) {
      const { mood, words, loud } = said;
      Object.assign(mind, { mood, speaking: true, within, lips: lipsAt(words, loud, within), loud: loudAt(loud, within) });
    } else if (this.chatting) Object.assign(mind, babble(time));
    const body = this.actor.step(mind, step);

    const size = this.pace.fit(this.canvas.width, this.canvas.height);
    const shown = world.draw({ ...size, shot: this.shot, open, voice: this.voice, time, look: this.still ? undefined : this.look, empty: this.walk === null }, body, step);
    ctx.drawImage(shown, 0, 0, FRAME.width, this.height);

    if (this.home) return;
    // The page's own buttons sit on the near side of the counter.
    const dark = ctx.createLinearGradient(0, this.height - 620, 0, this.height);
    dark.addColorStop(0, "rgba(22, 7, 2, 0)");
    dark.addColorStop(0.6, "rgba(22, 7, 2, 0.5)");
    dark.addColorStop(1, "rgba(22, 7, 2, 0.8)");
    ctx.fillStyle = dark;
    ctx.fillRect(0, this.height - 620, FRAME.width, 620);
    shadeTop(ctx, FRAME.width, 620);
    if (this.line) this.words(ctx, this.line, talking, within);
    else if (talking) this.words(ctx, said, talking, within);
  }

  /** Her line, word by word, and whole while the owner answers. */
  private words(ctx: CanvasRenderingContext2D, line: Line, talking: boolean, within: number) {
    const caption = captions(line.words).find((c) => within >= c.start && within < c.end);
    drawCaption(ctx, talking && caption ? caption : { words: line.words, start: 0, end: Infinity }, within, "customer", this.fonts, this.under);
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
    if (this.line && this.away < 0.5) this.words(ctx, this.line, talking, within);
  }
}

/** Lips for a voice that can't be measured: syllables of uneven size, with pauses. */
function babble(time: number): Partial<Mind> {
  const wave = (speed: number, shift = 0) => Math.max(0, Math.sin(time * speed + shift));
  const pause = Math.sin(time * 0.9) + Math.sin(time * 2.3 + 1) > -1.1 ? 1 : 0;
  const loud = pause * (0.25 + 0.6 * wave(13) * (0.6 + 0.4 * wave(3.1, 1)));
  const at = Math.floor(time * 4.3) % 5;
  return { mood: "doubt", speaking: true, within: time % 60, loud, lips: LIPS.map((_, i) => loud * (i === [0, 1, 2, 0, 3][at] ? 1 : i === 0 ? 0.35 : 0)) };
}
