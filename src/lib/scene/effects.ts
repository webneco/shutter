import { audioContext } from "../sound";

/** Small sounds of a shop, made on the phone. They play on the page only, never in the video. */

function noise(ctx: AudioContext, seconds: number): AudioBufferSourceNode {
  const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  return source;
}

/** The slats of a rolling shutter, one after the other, and the knock when it reaches the top. */
export function rattle(seconds: number) {
  const ctx = audioContext();
  const now = ctx.currentTime + 0.02;
  const source = noise(ctx, seconds + 0.4);
  const body = ctx.createBiquadFilter();
  body.type = "bandpass";
  body.frequency.setValueAtTime(900, now);
  body.frequency.linearRampToValueAtTime(1500, now + seconds);
  body.Q.value = 0.9;
  const hits = ctx.createGain();
  hits.gain.value = 0;
  let at = now;
  while (at < now + seconds) {
    // Slow to start, quick in the middle, slow at the top, like a hand pulling it up.
    const share = (at - now) / seconds;
    hits.gain.setValueAtTime(0.1 + Math.random() * 0.06, at);
    hits.gain.exponentialRampToValueAtTime(0.012, at + 0.045);
    at += 0.052 + 0.06 * (1 - Math.sin(share * Math.PI));
  }
  hits.gain.setValueAtTime(0.0001, at + 0.05);
  source.connect(body).connect(hits).connect(ctx.destination);
  source.start(now);
  source.stop(at + 0.1);

  const knock = ctx.createOscillator();
  const fall = ctx.createGain();
  knock.frequency.setValueAtTime(140, at);
  knock.frequency.exponentialRampToValueAtTime(62, at + 0.12);
  fall.gain.setValueAtTime(0.0001, now);
  fall.gain.setValueAtTime(0.22, at);
  fall.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
  knock.connect(fall).connect(ctx.destination);
  knock.start(now);
  knock.stop(at + 0.25);
}

/** The brass bell on the counter: it's the owner's turn. */
export function bell() {
  const ctx = audioContext();
  const now = ctx.currentTime + 0.01;
  for (const [pitch, loud, length] of [[2093, 0.07, 0.9], [4316, 0.03, 0.5], [6120, 0.014, 0.28]] as const) {
    const tone = ctx.createOscillator();
    const fade = ctx.createGain();
    tone.frequency.value = pitch;
    fade.gain.setValueAtTime(loud, now);
    fade.gain.exponentialRampToValueAtTime(0.0001, now + length);
    tone.connect(fade).connect(ctx.destination);
    tone.start(now);
    tone.stop(now + length);
  }
}
