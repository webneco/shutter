/** Sizes and shadows a slow phone can do without, in the order it gives them up. */
const STEPS = [
  { scale: 1, shadows: "each" },
  { scale: 0.85, shadows: "half" },
  { scale: 0.66, shadows: "half" },
  { scale: 0.5, shadows: "none" },
] as const;
const WINDOW = 45;
/** Fewer than about 26 pictures a second looks jerky. */
const SLOW = 1 / 26;
/** Fewer than 12 even at the smallest size: the drawn shop is the better one here. */
const HOPELESS = 1 / 12;

/** Watches how long each picture takes and keeps the 3D shop smooth. */
export class Pace {
  private step = 0;
  private times: number[] = [];

  /** Notes one frame. True when this phone can't keep up even at the lowest setting. */
  tooSlow(seconds: number): boolean {
    // A tab that was in the background comes back with one huge gap.
    if (seconds >= 0.1) return false;
    this.times.push(seconds);
    if (this.times.length < WINDOW) return false;
    const middle = [...this.times].sort((a, b) => a - b)[WINDOW >> 1]!;
    this.times = [];
    if (middle <= SLOW) return false;
    if (this.step < STEPS.length - 1) this.step += middle > SLOW * 1.8 && this.step < STEPS.length - 2 ? 2 : 1;
    else return middle > HOPELESS;
    return false;
  }

  /** Nothing has been given up yet. */
  get easy() {
    return this.step === 0;
  }

  get shadows() {
    return STEPS[this.step]!.shadows;
  }

  fit(width: number, height: number) {
    const { scale } = STEPS[this.step]!;
    // No phone screen needs more than this for a moving picture.
    const cap = Math.min(1, 1080 / width);
    return { width: Math.round(width * scale * cap), height: Math.round(height * scale * cap) };
  }
}
