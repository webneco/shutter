# The shop in 3D

The owner stands behind the counter of a small Indian shop, the way a game would show it. It is drawn live in the browser with three.js, and the same scene goes into the saved MP4.

- **She listens.** While the owner records, she leans in, nods when a word is stressed and tilts her head when they stop. The fairy lights over the counter carry the last second of their voice (`src/lib/world/actor.ts`, `world.ts`).
- **Her lips follow the words, not just the loudness.** One small table covers nine Indian scripts and Latin, because those scripts share a layout in Unicode (`src/lib/world/lips.ts`).
- **It suits the phone.** The shop's surroundings are pictures thrown back onto simple shapes, so only the customer is heavy. The page watches how long each picture takes and gives up size and shadows before smoothness (`src/lib/world/pace.ts`). Where there is no WebGL 2, very little memory or data saving is on, the hand-drawn shop takes over. `?3d=0` shows it anywhere.

Where the pictures and shapes come from is in [`src/lib/world/shop/README.md`](../src/lib/world/shop/README.md).
