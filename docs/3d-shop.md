# The shop in 3D

The owner stands behind the counter of a small Indian shop, the way a game would show it. It is drawn live in the browser with three.js, and the same scene goes into the saved MP4.

- **She listens.** While the owner records, she leans in, nods when a word is stressed and tilts her head when they stop. The ring round the answer button follows their voice, and the shop's lights stay steady (`src/lib/world/actor.ts`, `Shop.tsx`).
- **Her lips follow the words, not just the loudness.** One small table covers nine Indian scripts and Latin, because those scripts share a layout in Unicode (`src/lib/world/lips.ts`).
- **It looks like the owner's own shop.** Sarvam 105B reads what they sell, in any language, and names one of seven shops: clothes, jewellery, sweets, phones, tea and food, bags and shoes, or the general store for everything else. The goods, the paint and the awning then change in place, on the page and in the video. The model picks the shop and never draws one, so nothing odd can end up on the shelves (`src/lib/server/shop.ts`, `world.ts`).
- **It suits the phone.** The shop's surroundings are pictures thrown back onto simple shapes, so only the customer is heavy. The page watches how long each picture takes and gives up size and shadows before smoothness (`src/lib/world/pace.ts`). Where there is no WebGL 2, very little memory or data saving is on, the hand-drawn shop takes over. `?3d=0` shows it anywhere.

Where the pictures and shapes come from is in [`src/lib/world/shop/README.md`](../src/lib/world/shop/README.md).
