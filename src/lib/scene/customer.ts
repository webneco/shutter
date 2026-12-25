import type { Mood, Who } from "../types";

/**
 * The customer, drawn in code so the same face can act live on the page and frame by frame in the
 * video. Coordinates are in a 600 by 700 box with the shoulders resting on the bottom edge.
 */
export const CUSTOMER_BOX = { width: 600, height: 700 };

export type Pose = {
  mood: Mood | "listening" | "thinking";
  /** 0 to 1, how open the mouth is. Follows the loudness of the voice. */
  mouth: number;
  /** Seconds, for blinking and small movements. */
  time: number;
};

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

type Face = { browLeft: number; browRight: number; browLift: number; lid: number; look: number; tilt: number; smile: number };

const FACES: Record<Pose["mood"], Face> = {
  doubt: { browLeft: 0.28, browRight: -0.3, browLift: 10, lid: 0.34, look: -0.35, tilt: -0.05, smile: -0.35 },
  annoyed: { browLeft: 0.38, browRight: 0.38, browLift: -8, lid: 0.3, look: 0, tilt: 0.03, smile: -0.8 },
  hurry: { browLeft: -0.12, browRight: -0.12, browLift: 14, lid: 0.02, look: 0.6, tilt: 0.06, smile: -0.1 },
  surprised: { browLeft: -0.2, browRight: -0.2, browLift: 26, lid: -0.1, look: 0, tilt: -0.02, smile: 0 },
  satisfied: { browLeft: -0.16, browRight: -0.16, browLift: 8, lid: 0.3, look: 0, tilt: 0.05, smile: 1 },
  listening: { browLeft: 0.12, browRight: -0.34, browLift: 12, lid: 0.22, look: -0.7, tilt: -0.07, smile: -0.25 },
  thinking: { browLeft: -0.05, browRight: -0.32, browLift: 14, lid: 0.12, look: 0.9, tilt: 0.08, smile: -0.15 },
};

const INK = "#26120b";

const LOOKS = {
  aunty: { skin: "#c67e4f", shade: "#a9633a", hair: "#2a1614", cloth: "#d3135f", clothShade: "#a30b48", trim: "#ffc61a" },
  uncle: { skin: "#b26d42", shade: "#935330", hair: "#d9d3cc", cloth: "#d95f1e", clothShade: "#a84212", trim: "#f3e9d8" },
} as const;

export function drawCustomer(ctx: Ctx, who: Who, pose: Pose): void {
  const face = FACES[pose.mood];
  const look = LOOKS[who];
  const sway = Math.sin(pose.time * 1.7) * 0.012;
  const nod = -pose.mouth * 9;

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  if (who === "aunty") auntyBody(ctx, look);
  else uncleBody(ctx, look);

  // The head turns around the neck.
  ctx.translate(300, 470 + nod);
  ctx.rotate(face.tilt + sway);
  ctx.translate(-300, -470);
  if (who === "aunty") auntyHair(ctx, look);
  head(ctx, look);
  if (who === "aunty") auntyFront(ctx, look);
  else uncleFront(ctx, look);
  eyes(ctx, look, face, pose.time);
  brows(ctx, who, face, pose.mouth);
  nose(ctx, look);
  mouth(ctx, who, face, pose.mouth);
  if (who === "aunty") auntyExtras(ctx);
  else uncleExtras(ctx, look);
  ctx.restore();
}

type Look = (typeof LOOKS)[Who];

function fill(ctx: Ctx, color: string, path: () => void) {
  ctx.beginPath();
  path();
  ctx.fillStyle = color;
  ctx.fill();
}

function head(ctx: Ctx, look: Look) {
  // Neck
  fill(ctx, look.shade, () => ctx.roundRect(248, 400, 104, 130, 40));
  // Ears
  fill(ctx, look.shade, () => {
    ctx.ellipse(150, 318, 26, 38, 0.1, 0, Math.PI * 2);
    ctx.ellipse(450, 318, 26, 38, -0.1, 0, Math.PI * 2);
  });
  // Face: wide cheeks, soft chin
  fill(ctx, look.skin, () => {
    ctx.moveTo(156, 270);
    ctx.bezierCurveTo(156, 130, 444, 130, 444, 270);
    ctx.bezierCurveTo(448, 380, 400, 470, 300, 474);
    ctx.bezierCurveTo(200, 470, 152, 380, 156, 270);
  });
}

function eyes(ctx: Ctx, look: Look, face: Face, time: number) {
  const beat = time % 3.7;
  const blink = beat < 0.14 ? Math.sin((beat / 0.14) * Math.PI) : 0;
  const lid = Math.min(1, Math.max(0, face.lid + blink));
  for (const x of [232, 368]) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x, 300, 40, 33, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#fffaf0";
    ctx.fill();
    ctx.clip();
    fill(ctx, INK, () => ctx.arc(x + face.look * 17, 303, 19, 0, Math.PI * 2));
    fill(ctx, "#fffaf0", () => ctx.arc(x + face.look * 17 + 7, 296, 6, 0, Math.PI * 2));
    // Upper lid comes down over the eye.
    fill(ctx, look.shade, () => ctx.rect(x - 45, 262, 90, 70 * lid + 4));
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(x - 41, 300);
    ctx.bezierCurveTo(x - 36, 258 + 62 * lid, x + 36, 258 + 62 * lid, x + 41, 300);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.stroke();
  }
}

function brows(ctx: Ctx, who: Who, face: Face, open: number) {
  const thick = who === "uncle" ? 19 : 12;
  const colour = who === "uncle" ? "#8d857d" : LOOKS.aunty.hair;
  const lift = face.browLift + open * 7;
  for (const [x, turn] of [[232, face.browLeft], [368, -face.browRight]] as const) {
    ctx.save();
    ctx.translate(x, 246 - lift);
    ctx.rotate(turn);
    ctx.beginPath();
    ctx.moveTo(-42, 6);
    ctx.quadraticCurveTo(0, -16, 42, 4);
    ctx.strokeStyle = colour;
    ctx.lineWidth = thick;
    ctx.stroke();
    ctx.restore();
  }
}

function nose(ctx: Ctx, look: Look) {
  ctx.beginPath();
  ctx.moveTo(302, 306);
  ctx.quadraticCurveTo(330, 362, 296, 366);
  ctx.strokeStyle = look.shade;
  ctx.lineWidth = 9;
  ctx.stroke();
}

function mouth(ctx: Ctx, who: Who, face: Face, open: number) {
  const y = who === "uncle" ? 418 : 410;
  const half = 48 - open * 8 + Math.max(0, face.smile) * 14;
  const curve = face.smile * 20;
  if (open < 0.06) {
    ctx.beginPath();
    ctx.moveTo(300 - half, y);
    ctx.quadraticCurveTo(300, y + curve, 300 + half, y - (face.smile < 0 ? 4 : 0));
    ctx.strokeStyle = who === "aunty" ? "#8c1734" : INK;
    ctx.lineWidth = 11;
    ctx.stroke();
    return;
  }
  const drop = 8 + open * 46;
  const lips = () => {
    ctx.beginPath();
    ctx.moveTo(300 - half, y - 4);
    ctx.quadraticCurveTo(300, y - 12 + curve * 0.4, 300 + half, y - 4);
    ctx.bezierCurveTo(300 + half, y + drop, 300 - half, y + drop, 300 - half, y - 4);
  };
  ctx.save();
  lips();
  ctx.fillStyle = "#4a0d14";
  ctx.fill();
  ctx.clip();
  fill(ctx, "#fffaf0", () => ctx.rect(300 - half, y - 16, half * 2, 17));
  fill(ctx, "#d8535a", () => ctx.ellipse(300, y + drop * 0.86, half * 0.62, drop * 0.4, 0, 0, Math.PI * 2));
  ctx.restore();
  lips();
  ctx.closePath();
  ctx.strokeStyle = who === "aunty" ? "#8c1734" : INK;
  ctx.lineWidth = 7;
  ctx.stroke();
}

function auntyBody(ctx: Ctx, look: Look) {
  // Blouse
  fill(ctx, look.clothShade, () => {
    ctx.moveTo(60, 700);
    ctx.bezierCurveTo(70, 560, 170, 520, 250, 505);
    ctx.lineTo(350, 505);
    ctx.bezierCurveTo(430, 520, 530, 560, 540, 700);
  });
  // Pallu across the shoulder with its gold border
  fill(ctx, look.cloth, () => {
    ctx.moveTo(60, 700);
    ctx.bezierCurveTo(66, 580, 150, 520, 232, 506);
    ctx.bezierCurveTo(300, 600, 430, 660, 470, 700);
  });
  ctx.beginPath();
  ctx.moveTo(232, 506);
  ctx.bezierCurveTo(300, 600, 430, 660, 470, 700);
  ctx.strokeStyle = look.trim;
  ctx.lineWidth = 20;
  ctx.stroke();
}

function auntyHair(ctx: Ctx, look: Look) {
  // Bun with a string of jasmine
  fill(ctx, look.hair, () => ctx.ellipse(300, 104, 92, 70, 0, 0, Math.PI * 2));
  ctx.fillStyle = "#fff6e0";
  for (let i = 0; i < 9; i++) {
    const a = Math.PI + (i / 8) * Math.PI;
    ctx.beginPath();
    ctx.arc(300 + Math.cos(a) * 92, 118 + Math.sin(a) * 66, 15, 0, Math.PI * 2);
    ctx.fill();
  }
  fill(ctx, look.hair, () => {
    ctx.moveTo(140, 340);
    ctx.bezierCurveTo(112, 90, 488, 90, 460, 340);
  });
}

function auntyFront(ctx: Ctx, look: Look) {
  // Centre parting
  fill(ctx, look.hair, () => {
    ctx.moveTo(300, 146);
    ctx.bezierCurveTo(220, 150, 176, 196, 158, 292);
    ctx.bezierCurveTo(136, 180, 190, 120, 300, 122);
    ctx.bezierCurveTo(410, 120, 464, 180, 442, 292);
    ctx.bezierCurveTo(424, 196, 380, 150, 300, 146);
  });
}

function auntyExtras(ctx: Ctx) {
  fill(ctx, "#c4122f", () => ctx.arc(300, 216, 13, 0, Math.PI * 2));
  for (const x of [146, 454]) {
    fill(ctx, "#ffc61a", () => {
      ctx.moveTo(x - 24, 362);
      ctx.lineTo(x + 24, 362);
      ctx.quadraticCurveTo(x + 22, 408, x, 410);
      ctx.quadraticCurveTo(x - 22, 408, x - 24, 362);
    });
    fill(ctx, "#ffc61a", () => ctx.arc(x, 350, 11, 0, Math.PI * 2));
  }
  fill(ctx, "#ffc61a", () => ctx.arc(326, 356, 7, 0, Math.PI * 2));
}

function uncleBody(ctx: Ctx, look: Look) {
  // Shirt under a sleeveless sweater
  fill(ctx, look.trim, () => {
    ctx.moveTo(56, 700);
    ctx.bezierCurveTo(66, 566, 160, 520, 246, 504);
    ctx.lineTo(354, 504);
    ctx.bezierCurveTo(440, 520, 534, 566, 544, 700);
  });
  fill(ctx, look.cloth, () => {
    ctx.moveTo(128, 700);
    ctx.lineTo(176, 520);
    ctx.lineTo(224, 508);
    ctx.lineTo(300, 640);
    ctx.lineTo(376, 508);
    ctx.lineTo(424, 520);
    ctx.lineTo(472, 700);
  });
  ctx.beginPath();
  ctx.moveTo(224, 508);
  ctx.lineTo(300, 640);
  ctx.lineTo(376, 508);
  ctx.strokeStyle = look.clothShade;
  ctx.lineWidth = 16;
  ctx.stroke();
  // Collar
  fill(ctx, "#ffffff", () => {
    ctx.moveTo(236, 496);
    ctx.lineTo(300, 560);
    ctx.lineTo(236, 590);
    ctx.lineTo(204, 520);
    ctx.moveTo(364, 496);
    ctx.lineTo(300, 560);
    ctx.lineTo(364, 590);
    ctx.lineTo(396, 520);
  });
}

function uncleFront(ctx: Ctx, look: Look) {
  // Hair at the sides and a few careful strands across the top
  fill(ctx, look.hair, () => {
    ctx.ellipse(160, 252, 26, 58, 0.18, 0, Math.PI * 2);
    ctx.ellipse(440, 252, 26, 58, -0.18, 0, Math.PI * 2);
  });
  ctx.strokeStyle = look.hair;
  ctx.lineWidth = 11;
  for (const [i, y] of [168, 182, 198].entries()) {
    ctx.beginPath();
    ctx.moveTo(176 - i * 7, y + 26);
    ctx.quadraticCurveTo(290, y - 48 + i * 7, 420 + i * 8, y + 16);
    ctx.stroke();
  }
}

function uncleExtras(ctx: Ctx, look: Look) {
  // Moustache sits over the lip.
  fill(ctx, look.hair, () => {
    ctx.moveTo(300, 384);
    ctx.bezierCurveTo(262, 366, 214, 384, 196, 420);
    ctx.bezierCurveTo(232, 414, 268, 412, 300, 402);
    ctx.bezierCurveTo(332, 412, 368, 414, 404, 420);
    ctx.bezierCurveTo(386, 384, 338, 366, 300, 384);
  });
  // Spectacles
  ctx.strokeStyle = INK;
  ctx.lineWidth = 8;
  for (const x of [232, 368]) {
    ctx.beginPath();
    ctx.roundRect(x - 56, 258, 112, 88, 26);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(288, 296);
  ctx.quadraticCurveTo(300, 286, 312, 296);
  ctx.stroke();
}
