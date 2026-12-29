import type * as THREE from "three";
import type { World } from "./world";

/** Each file gets its contents in its address, so a phone never mixes an old shop with a new one. */
const FILES: Record<string, URL> = {
  aunty: new URL("./shop/aunty.glb", import.meta.url),
  street: new URL("./shop/street.webp", import.meta.url),
  soft: new URL("./shop/soft.webp", import.meta.url),
  awning: new URL("./shop/awning.webp", import.meta.url),
  frame: new URL("./shop/frame.webp", import.meta.url),
  counter: new URL("./shop/counter.webp", import.meta.url),
  inside: new URL("./shop/inside.webp", import.meta.url),
  roller: new URL("./shop/roller.webp", import.meta.url),
  auto: new URL("./shop/auto.webp", import.meta.url),
  env: new URL("./shop/env.webp", import.meta.url),
  skin: new URL("./shop/skin.webp", import.meta.url),
  "skin-normal": new URL("./shop/skin-normal.webp", import.meta.url),
  "skin-rough": new URL("./shop/skin-rough.webp", import.meta.url),
  sari: new URL("./shop/sari.webp", import.meta.url),
  "sari-metal": new URL("./shop/sari-metal.webp", import.meta.url),
  hair: new URL("./shop/hair.webp", import.meta.url),
  "hair-normal": new URL("./shop/hair-normal.webp", import.meta.url),
  eye: new URL("./shop/eye.webp", import.meta.url),
  "clothes-frame": new URL("./shop/clothes/frame.webp", import.meta.url),
  "clothes-counter": new URL("./shop/clothes/counter.webp", import.meta.url),
  "clothes-awning": new URL("./shop/clothes/awning.webp", import.meta.url),
  "clothes-inside": new URL("./shop/clothes/inside.webp", import.meta.url),
  "jewellery-frame": new URL("./shop/jewellery/frame.webp", import.meta.url),
  "jewellery-counter": new URL("./shop/jewellery/counter.webp", import.meta.url),
  "jewellery-awning": new URL("./shop/jewellery/awning.webp", import.meta.url),
  "jewellery-inside": new URL("./shop/jewellery/inside.webp", import.meta.url),
  "sweets-frame": new URL("./shop/sweets/frame.webp", import.meta.url),
  "sweets-counter": new URL("./shop/sweets/counter.webp", import.meta.url),
  "sweets-awning": new URL("./shop/sweets/awning.webp", import.meta.url),
  "sweets-inside": new URL("./shop/sweets/inside.webp", import.meta.url),
  "phones-frame": new URL("./shop/phones/frame.webp", import.meta.url),
  "phones-counter": new URL("./shop/phones/counter.webp", import.meta.url),
  "phones-awning": new URL("./shop/phones/awning.webp", import.meta.url),
  "phones-inside": new URL("./shop/phones/inside.webp", import.meta.url),
  "tea-frame": new URL("./shop/tea/frame.webp", import.meta.url),
  "tea-counter": new URL("./shop/tea/counter.webp", import.meta.url),
  "tea-awning": new URL("./shop/tea/awning.webp", import.meta.url),
  "tea-inside": new URL("./shop/tea/inside.webp", import.meta.url),
  "bags-frame": new URL("./shop/bags/frame.webp", import.meta.url),
  "bags-counter": new URL("./shop/bags/counter.webp", import.meta.url),
  "bags-awning": new URL("./shop/bags/awning.webp", import.meta.url),
  "bags-inside": new URL("./shop/bags/inside.webp", import.meta.url),
};

let opened: Promise<World | null> | null = null;

/** `?3d=0` shows the drawn shop, `?3d=1` the 3D one even where it will be slow. */
const asked = () => new URLSearchParams(window.location.search).get("3d");

function able(): boolean {
  if (asked() === "0") return false;
  if (asked() === "1") return true;
  const { deviceMemory, connection } = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return !(deviceMemory && deviceMemory <= 2) && !connection?.saveData;
}

/**
 * Loads the 3D shop once. Null means this phone keeps the drawn one: no WebGL 2, very little
 * memory, or the owner asked their browser to save data. One that turns out too slow goes back to
 * the drawn shop by itself, see pace.ts.
 */
export function openWorld(): Promise<World | null> {
  opened ??= able() ? build().catch((error) => (console.warn("3D shop not available", error), null)) : Promise.resolve(null);
  return opened;
}

async function build(): Promise<World | null> {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    powerPreference: "high-performance",
  });
  if (!context) return null;
  const [three, { GLTFLoader }, { MeshoptDecoder }, { World }] = await Promise.all([
    import("three"),
    import("three/examples/jsm/loaders/GLTFLoader.js"),
    import("three/examples/jsm/libs/meshopt_decoder.module.js"),
    import("./world"),
  ]);
  const renderer = new three.WebGLRenderer({ canvas, context, antialias: true, alpha: true });
  renderer.setPixelRatio(1);
  const models = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const pictures = new three.ImageBitmapLoader().setOptions({ imageOrientation: "none", premultiplyAlpha: "none", colorSpaceConversion: "none" });
  const world = await World.build(renderer, {
    model: (name) => models.loadAsync(FILES[name]!.href),
    picture: async (name) => {
      const texture: THREE.Texture = new three.Texture(await pictures.loadAsync(FILES[name]!.href));
      texture.minFilter = three.LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      return texture;
    },
  });
  await world.warm();
  return world;
}
