import type { Pose } from "../scene/customer";
import { LIPS } from "./lips";
import type { PoseName } from "./poses";

type Mood = Pose["mood"];

/** What she knows at this moment. Everything she does comes from this and the clock. */
export type Mind = {
  mood: Mood;
  speaking: boolean;
  /** How far into her line, in seconds. */
  within: number;
  /** One value for each of LIPS. */
  lips: ArrayLike<number> | null;
  /** How loud her own voice is, 0 to 1. */
  loud: number;
  /** How loud the owner's voice is, 0 to 1. */
  hearing: number;
  /** Seconds since she set off across the street. Null when she already stands at the counter. */
  walking: number | null;
};

export const FACE = [
  "smile", "frown", "smirk", "pout", "sneer", "blinkL", "blinkR", "wideL", "wideR", "squintL", "squintR",
  "browUpL", "browUpR", "browInL", "browInR", "browDownL", "browDownR",
] as const;
type FaceShape = (typeof FACE)[number];
type Look = Partial<Record<FaceShape, number>>;

/** The left and right here are hers. */
const FACES: Record<Mood, Look> = {
  doubt: { browUpL: 0.95, browDownR: 0.75, squintR: 0.4, squintL: 0.12, frown: 0.3, smirk: -0.15 },
  annoyed: { browDownL: 0.95, browDownR: 0.95, squintL: 0.35, squintR: 0.35, frown: 0.45, sneer: 0.6 },
  hurry: { browInL: 0.6, browInR: 0.6, browUpL: 0.35, browUpR: 0.35, wideL: 0.3, wideR: 0.3 },
  surprised: { browUpL: 1, browUpR: 1, wideL: 0.85, wideR: 0.85 },
  satisfied: { smile: 0.85, squintL: 0.3, squintR: 0.3, browUpL: 0.25, browUpR: 0.25 },
  listening: { browUpL: 0.4, browDownR: 0.15, squintR: 0.14, smile: 0.24, smirk: 0.1 },
  thinking: { browUpR: 0.75, browInL: 0.5, smirk: 0.45, pout: 0.12, squintL: 0.15 },
};

/** Yaw, pitch and roll of the head, in radians. */
const HEADS: Record<Mood, [number, number, number]> = {
  doubt: [0.05, 0.05, -0.11],
  annoyed: [0, 0.07, 0.03],
  hurry: [-0.06, 0.02, 0.04],
  surprised: [0, -0.07, 0],
  satisfied: [0.03, 0.05, 0.08],
  listening: [0.06, 0.03, -0.08],
  thinking: [-0.2, -0.1, 0.1],
};

/** Hands for each mood. She moves on to the next one every couple of seconds. */
const HANDS: Record<Mood, PoseName[]> = {
  doubt: ["ask", "counter", "ask", "point"],
  annoyed: ["open", "point", "open", "counter"],
  hurry: ["point", "ask"],
  surprised: ["open", "counter"],
  satisfied: ["counter", "ask", "counter"],
  listening: ["counter"],
  thinking: ["think"],
};
const HAND_SECONDS = 2.1;

/** She needs this long from the far side of the street to the counter. At 0 she stands there and waits. */
export const WALK_SECONDS = 2.7;
const NAMASTE = [WALK_SECONDS - 0.35, WALK_SECONDS + 1.45] as const;
export const ARRIVE_SECONDS = NAMASTE[1];

/** The same number for the same input, so a saved video comes out the same every time. */
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const ease = (x: number) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};

class Spring {
  v = 0;
  constructor(public x = 0) {}
  to(goal: number, speed: number, dt: number, damp = 1) {
    // Small steps keep it steady when a phone drops frames.
    for (let left = dt; left > 1e-5; left -= 1 / 120) {
      const step = Math.min(left, 1 / 120);
      this.v += ((goal - this.x) * speed * speed - this.v * 2 * damp * speed) * step;
      this.x += this.v * step;
    }
    return this.x;
  }
}

/** How her body stands right now. The stage puts it on the bones. */
export type Body = {
  face: Record<string, number>;
  hands: PoseName;
  /** How quickly the hands go there. */
  handSpeed: number;
  /** Extra lift of the forearms with the beat of the voice. */
  beat: number;
  yaw: number;
  pitch: number;
  roll: number;
  eyeYaw: number;
  eyePitch: number;
  lean: number;
  sway: number;
  breath: number;
  /** Where her feet are, in metres, and which way she faces. */
  at: [number, number, number];
  turn: number;
  /** The swing of a walk, -1 to 1, and how much of it there is. */
  stride: number;
  gait: number;
  /** How far the earrings swing out, in radians. */
  jhumka: [number, number];
};

export class Actor {
  private time = 0;
  private face = new Map<string, Spring>();
  private yaw = new Spring();
  private pitch = new Spring();
  private roll = new Spring();
  private lean = new Spring();
  private nod = new Spring();
  private beat = new Spring();
  private eyes = [new Spring(), new Spring()] as const;
  private swing = [new Spring(), new Spring()] as const;
  private heard = 0;
  private quiet = 0;
  private spokeFor = 0;
  private lastYaw = 0;
  private lastRoll = 0;

  /** Moves her on by `dt` seconds. */
  step(mind: Mind, dt: number): Body {
    this.time += dt;
    const t = this.time;
    const walk = mind.walking;
    const greeting = walk !== null && walk > NAMASTE[0] && walk < NAMASTE[1];
    const onTheWay = walk !== null && walk < WALK_SECONDS;

    this.listen(mind, dt);
    const waiting = !mind.speaking && mind.mood === "listening" && this.quiet > 1.1;
    const attentive = !mind.speaking && this.heard > 0.12;

    // Face
    const want: Look = { ...(walk !== null && walk < NAMASTE[1] ? { smile: greeting ? 0.8 : 0.35, squintL: 0.2, squintR: 0.2, browUpL: 0.3, browUpR: 0.3 } : FACES[mind.mood]) };
    if (attentive) {
      want.browUpL = Math.max(want.browUpL ?? 0, 0.3 + this.heard * 0.6);
      want.browUpR = Math.max(want.browUpR ?? 0, this.heard * 0.45);
    }
    if (waiting) want.browUpR = Math.max(want.browUpR ?? 0, 0.5);
    const beatBrow = mind.speaking ? mind.loud * 0.28 : 0;
    const shut = this.blink(t, mind.mood);
    const face: Record<string, number> = {};
    for (const name of FACE) {
      let goal = want[name] ?? 0;
      if (name.startsWith("browUp")) goal += beatBrow;
      // An open mouth has no room for a full smile.
      if (mind.speaking && (name === "smile" || name === "frown" || name === "smirk" || name === "pout")) goal *= 0.55;
      let spring = this.face.get(name);
      if (!spring) this.face.set(name, (spring = new Spring(goal)));
      face[name] = clamp(spring.to(goal, 11, dt), -0.4, 1.2);
    }
    face.blinkL = Math.max(face.blinkL!, shut);
    face.blinkR = Math.max(face.blinkR!, shut);
    const size: Record<string, number> = { aa: 0.72, ee: 0.8, oh: 0.8, oo: 0.85, mm: 1, ff: 0.8, ss: 0.75 };
    for (const [i, lip] of LIPS.entries()) face[lip] = (mind.lips?.[i] ?? 0) * size[lip]!;

    // Head
    const [yaw, pitch, roll] = walk !== null && walk < NAMASTE[1] ? [0, greeting ? 0.17 : 0, 0] : HEADS[mind.mood];
    const drift = (k: number, speed: number) => Math.sin(t * speed + k * 2.4) * 0.5 + Math.sin(t * speed * 0.43 + k * 5.1) * 0.5;
    const talkNod = mind.speaking ? mind.loud * 0.055 : 0;
    this.nod.to(0, 13, dt, 0.42);
    this.yaw.to(yaw + drift(1, 0.9) * (mind.speaking ? 0.055 : 0.025), 6, dt);
    this.pitch.to(pitch + drift(2, 1.1) * 0.022 + talkNod - (waiting ? 0.02 : 0), 8, dt);
    this.roll.to(roll * (waiting ? 1.9 : 1) + drift(3, 0.7) * (mind.speaking ? 0.04 : 0.018), 5, dt);

    // Eyes: small jumps between the owner's eyes, and up and away when she thinks.
    const jump = Math.floor(t / 1.35 + hash(Math.floor(t / 1.35)) * 0.6);
    const away = mind.mood === "thinking" && !mind.speaking;
    const eyeYaw = away ? -0.3 + (hash(jump) - 0.5) * 0.14 : (hash(jump) - 0.5) * 0.09;
    const eyePitch = away ? -0.2 : (hash(jump + 50) - 0.5) * 0.05;
    this.eyes[0].to(eyeYaw, 38, dt);
    this.eyes[1].to(eyePitch, 38, dt);

    // Body
    this.lean.to(onTheWay ? 0 : greeting ? 0.06 : mind.speaking ? 0.11 + mind.loud * 0.03 : attentive ? 0.17 : waiting ? 0.12 : 0.08, 3.6, dt);
    this.beat.to(mind.speaking ? mind.loud : 0, 12, dt, 0.8);

    const turnOf = HANDS[mind.mood];
    const hands: PoseName = onTheWay && !greeting ? "rest" : greeting ? "namaste" : mind.speaking ? turnOf[Math.floor(mind.within / HAND_SECONDS) % turnOf.length]! : mind.mood === "thinking" ? "think" : "counter";

    const dYaw = (this.yaw.x - this.lastYaw) / Math.max(dt, 1e-3);
    const dRoll = (this.roll.x - this.lastRoll) / Math.max(dt, 1e-3);
    this.lastYaw = this.yaw.x;
    this.lastRoll = this.roll.x;
    const step = walk === null ? null : this.path(walk);
    const bounce = step ? Math.sin(step.phase * 2) * step.gait * 0.25 : 0;
    this.swing[0].to(clamp(-dRoll * 0.5 - this.roll.x, -0.6, 0.6), 9, dt, 0.16);
    this.swing[1].to(clamp(-dYaw * 0.35 - (this.nod.v + this.pitch.v) * 0.3 + bounce, -0.6, 0.6), 8, dt, 0.16);

    return {
      face,
      hands,
      handSpeed: greeting ? 9 : 7,
      beat: this.beat.x,
      yaw: this.yaw.x,
      pitch: this.pitch.x + this.nod.x,
      roll: this.roll.x,
      eyeYaw: this.eyes[0].x - this.yaw.x * 0.75,
      eyePitch: this.eyes[1].x - (this.pitch.x + this.nod.x) * 0.75,
      lean: this.lean.x,
      sway: drift(4, 0.55),
      breath: Math.sin(t * 1.7),
      at: step ? step.at : [0, 0, 0],
      turn: step ? step.turn : 0,
      stride: step ? Math.sin(step.phase) : 0,
      gait: step ? step.gait : 0,
      jhumka: [this.swing[0].x, this.swing[1].x],
    };
  }

  /** Follows the owner's voice: a nod when they lean on a word, a tilt of the head when they stop. */
  private listen(mind: Mind, dt: number) {
    const now = mind.hearing;
    this.heard += (now - this.heard) * (1 - Math.exp(-dt * (now > this.heard ? 16 : 4.5)));
    if (now > 0.16) {
      if (this.quiet > 0.22 && this.spokeFor > 0.35) this.nod.v += 1.15 + hash(Math.floor(this.time * 3)) * 0.7;
      this.quiet = 0;
      this.spokeFor += dt;
    } else {
      this.quiet += dt;
      if (this.quiet > 1.4) this.spokeFor = 0;
    }
  }

  /** Shuts the eyes for a moment, at uneven times. */
  private blink(t: number, mood: Mood): number {
    const every = mood === "surprised" ? 4.2 : 3.1;
    const turn = Math.floor(t / every);
    const at = (turn + 0.2 + hash(turn) * 0.6) * every;
    const into = t - at;
    if (into < 0 || into > 0.24) return 0;
    return into < 0.08 ? ease(into / 0.08) : 1 - ease((into - 0.1) / 0.14);
  }

  /** Across the street, round the cart and up to the counter. */
  private path(walk: number) {
    const share = clamp(walk / WALK_SECONDS);
    // A steady walk that slows down over the last steps.
    const gone = share < 0.72 ? share * 1.163 : 0.8374 + 0.1626 * (1 - (1 - (share - 0.72) / 0.28) ** 2);
    const at = (s: number): [number, number] => {
      const k = 1 - s;
      return [k ** 3 * 0.42 + 3 * k * k * s * 0.85 + 3 * k * s * s * 0.06, k ** 3 * -5.2 + 3 * k * k * s * -3.5 + 3 * k * s * s * -1.1];
    };
    const [x, z] = at(gone);
    const [x2, z2] = at(Math.min(1, gone + 0.02));
    const gait = clamp((1 - share) * 6) * clamp(walk * 5);
    const heading = Math.atan2(x2 - x, Math.max(1e-4, z2 - z)) * Math.max(gait, walk > 0 ? 0 : 0.7);
    const phase = gone * 5.2 * 1.9;
    // The road lies lower than the shop, so she comes up a few steps.
    const low = -0.62 * (1 - gone) ** 1.6;
    return { at: [x, low + Math.abs(Math.cos(phase)) * 0.022 * gait, z] as [number, number, number], turn: heading, phase, gait };
  }
}
