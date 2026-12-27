import type { Film } from "../scene/timeline";
import { loudAt, momentAt } from "../scene/timeline";
import { Actor, type Mind } from "./actor";
import { lipsAt } from "./lips";
import { mixShots, SHOTS, type View, type World } from "./world";

export const QUIET: Mind = { mood: "listening", speaking: false, within: 0, lips: null, loud: 0, hearing: 0, walking: null };

/** In the video she sits a little lower, so the captions stay off her face. */
const NEAR = { ...SHOTS.talk, half: 0.248, over: 0.51 };
const FAR = { ...SHOTS.hear, over: 0.5 };

const ease = (x: number) => x * x * (3 - 2 * x);

/** Plays the talk in the 3D shop, for the page and for the saved video. It keeps her pose from one frame to the next. */
export class FilmPlayer {
  private actor = new Actor();
  private last = -1;
  private lean = 1;

  constructor(private world: World) {}

  /** Draws the shop at `time`. While the film stands still she only breathes and blinks. */
  draw(film: Film, time: number, dt: number, size: { width: number; height: number }, still = false): HTMLCanvasElement {
    const { segment, within, speaking } = momentAt(film.segments, time);
    const hers = segment.by === "customer";
    // After a jump back she starts fresh, so a second playing looks like the first.
    const fresh = this.last < 0 || time < this.last - 0.5;
    if (fresh) this.actor = new Actor();
    this.last = time;
    const talks = hers && speaking && !still;
    const loud = talks ? loudAt(segment.loud, within) : 0;
    const voice = !hers && speaking && !still ? loudAt(segment.loud, within) : 0;
    const mind: Mind = {
      mood: hers ? segment.mood : "listening",
      speaking: talks,
      within,
      lips: talks ? lipsAt(segment.words, segment.loud, within) : null,
      loud,
      hearing: voice,
      walking: null,
    };
    if (fresh) {
      for (let i = 0; i < 45; i++) this.world.settle(this.actor.step({ ...mind, speaking: false, lips: null }, 1 / 30));
      this.lean = hers ? 1 : 0;
    }
    const body = this.actor.step(mind, dt);
    this.lean += ((hers ? 1 : 0) - this.lean) * (1 - Math.exp(-dt * 3.2));
    const near = ease(Math.min(1, Math.max(0, this.lean)));
    // The camera creeps in a little as she talks.
    const shot = mixShots(FAR, NEAR, near);
    const view: View = { ...size, shot, open: 1, voice, time };
    if (film.photo) {
      view.alone = true;
      view.shot = { ...shot, half: shot.half * 1.12, over: 0.52 };
      view.shift = [-0.2, 0.06];
    }
    return this.world.draw(view, body, fresh ? 0 : dt);
  }
}
