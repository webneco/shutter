import type * as THREE from "three";
import type { World } from "./world";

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
 * memory, or the owner asked their browser to save data.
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
    failIfMajorPerformanceCaveat: asked() !== "1",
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
  const models = new GLTFLoader().setPath("/3d/").setMeshoptDecoder(MeshoptDecoder);
  const pictures = new three.ImageBitmapLoader().setPath("/3d/").setOptions({ imageOrientation: "none", premultiplyAlpha: "none", colorSpaceConversion: "none" });
  const world = await World.build(renderer, {
    model: (name) => models.loadAsync(`${name}.glb`),
    picture: async (name) => {
      const texture: THREE.Texture = new three.Texture(await pictures.loadAsync(`${name}.webp`));
      texture.minFilter = three.LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      return texture;
    },
  });
  await world.warm();
  return world;
}
