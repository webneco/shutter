import type { MetadataRoute } from "next";

/** On a phone's home screen Shutter opens like any other app: its own icon and no browser bar. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Shutter शटर",
    short_name: "Shutter",
    description: "Answer one doubtful customer, get today's shop video.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0c2e29",
    theme_color: "#0c2e29",
    lang: "hi",
    categories: ["business", "photo & video"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
