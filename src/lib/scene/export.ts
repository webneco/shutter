import { drawFilm, FRAME, type Fonts, type Stage } from "./frame";
import { mix, RATE, type Film } from "./timeline";
import { audioContext, toBuffer } from "../sound";
import { FilmPlayer } from "../world/play";
import type { World } from "../world/world";

const FPS = 25;
/** Enough for flat drawing and a photo that hardly moves, and light enough to send on mobile data. */
const DRAWN_BITS = 2_500_000;
/** The 3D shop moves all the time and has finer detail. */
const WORLD_BITS = 3_800_000;
/** A phone that needs longer than this for one picture gets a smaller 3D shop inside the same video. */
const SLOW_MS = 70;

export type Video = { blob: Blob; name: string };

/**
 * Makes the video on the phone itself, so the owner's voice and photo never sit on a server.
 * Uses the phone's own H.264 encoder. AAC comes from the phone too, or from a small built-in
 * encoder where the browser has none.
 */
export async function makeVideo(film: Film, fonts: Fonts, world: World | null, onProgress: (done: number) => void): Promise<Video> {
  const media = await import("mediabunny");
  world?.stocked();
  const audio = toBuffer(mix(film.segments, film.duration));
  let size = FRAME;
  if (typeof VideoEncoder === "undefined") return recordLive(film, fonts, world, audio, onProgress);
  if (!(await media.canEncodeVideo("avc", FRAME))) {
    size = { width: 720, height: 1280 };
    if (!(await media.canEncodeVideo("avc", size))) return recordLive(film, fonts, world, audio, onProgress);
  }
  if (!(await media.canEncodeAudio("aac", { numberOfChannels: 1, sampleRate: RATE }))) {
    (await import("@mediabunny/aac-encoder")).registerAacEncoder();
  }

  const { canvas, ctx } = makeCanvas(size);
  if (world) world.casting = "each";
  const stage: Stage | undefined = world ? { player: new FilmPlayer(world), dt: 1 / FPS, size } : undefined;
  const output = new media.Output({
    format: new media.Mp4OutputFormat({ fastStart: "in-memory" }),
    target: new media.BufferTarget(),
  });
  const picture = new media.CanvasSource(canvas, { codec: "avc", quality: new media.Quality({ bitrate: world ? WORLD_BITS : DRAWN_BITS }) });
  const sound = new media.AudioBufferSource({ codec: "aac", quality: media.QUALITY_HIGH });
  output.addVideoTrack(picture, { frameRate: FPS });
  output.addAudioTrack(sound);
  await output.start();
  await sound.add(audio);
  sound.close();

  const frames = Math.ceil(film.duration * FPS);
  let spent = 0;
  for (let i = 0; i < frames; i++) {
    const began = performance.now();
    drawFilm(ctx, film, i / FPS, fonts, stage);
    await picture.add(i / FPS, 1 / FPS);
    spent += performance.now() - began;
    if (stage && (i === 9 || i === 19)) {
      if (spent / 10 > SLOW_MS) stage.size = { width: Math.round(stage.size.width * 0.7), height: Math.round(stage.size.height * 0.7) };
      spent = 0;
    }
    if (i % 5 === 0) {
      onProgress(i / frames);
      // Lets the page repaint its progress.
      await new Promise((r) => setTimeout(r));
    }
  }
  picture.close();
  await output.finalize();
  onProgress(1);
  return { blob: new Blob([output.target.buffer!], { type: "video/mp4" }), name: "shutter.mp4" };
}

function makeCanvas(size: { width: number; height: number }) {
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d", { alpha: false })!;
  ctx.scale(size.width / FRAME.width, size.height / FRAME.height);
  return { canvas, ctx };
}

/** For browsers without a frame-by-frame encoder: plays the film once and records it as it runs. */
async function recordLive(
  film: Film,
  fonts: Fonts,
  world: World | null,
  audio: AudioBuffer,
  onProgress: (done: number) => void,
): Promise<Video> {
  const size = { width: 720, height: 1280 };
  const { canvas, ctx } = makeCanvas(size);
  const stage: Stage | undefined = world ? { player: new FilmPlayer(world), dt: 1 / FPS, size } : undefined;
  const context = audioContext();
  const into = context.createMediaStreamDestination();
  const source = context.createBufferSource();
  source.buffer = audio;
  source.connect(into);
  const stream = new MediaStream([...canvas.captureStream(FPS).getTracks(), ...into.stream.getTracks()]);
  const type = ["video/mp4", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t));
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: world ? WORLD_BITS : DRAWN_BITS });
  const parts: Blob[] = [];
  recorder.ondataavailable = (e) => parts.push(e.data);
  const done = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));
  drawFilm(ctx, film, 0, fonts, stage);
  recorder.start();
  source.start();
  const began = context.currentTime;
  await new Promise<void>((resolve) => {
    let last = 0;
    const tick = () => {
      const time = context.currentTime - began;
      if (stage) stage.dt = Math.min(0.1, time - last);
      last = time;
      onProgress(Math.min(1, time / film.duration));
      if (time >= film.duration) return resolve();
      drawFilm(ctx, film, time, fonts, stage);
      requestAnimationFrame(tick);
    };
    tick();
  });
  recorder.stop();
  await done;
  const mp4 = type === "video/mp4";
  return { blob: new Blob(parts, { type }), name: `shutter.${mp4 ? "mp4" : "webm"}` };
}
