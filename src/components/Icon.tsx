/** Line icons on a 24 by 24 grid, drawn for this page. They sit beside words, so screen readers skip them. */
const PATHS = {
  mic: "M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v3.5M8.5 21h7",
  stop: "M7.5 7.5h9v9h-9z",
  close: "M6 6l12 12M18 6 6 18",
  replay: "M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4v4.2h4.2",
  camera: "M4 8.5h3.2L9 6h6l1.8 2.5H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1ZM12 16.6a3.3 3.3 0 1 0 0-6.6 3.3 3.3 0 0 0 0 6.6Z",
  phone: "M6.2 3.8h3l1.5 4-2 1.6a12 12 0 0 0 5.9 5.9l1.6-2 4 1.5v3a1.8 1.8 0 0 1-2 1.8A16 16 0 0 1 4.4 5.8a1.8 1.8 0 0 1 1.8-2Z",
  hang: "M3.5 13.8c4.9-4.4 12.1-4.4 17 0l-1.7 3-3.6-1.3v-2.6a13 13 0 0 0-6.4 0v2.6l-3.6 1.3-1.7-3Z",
  play: "M8 5.2v13.6L19 12 8 5.2Z",
  pause: "M8 5.5v13M16 5.5v13",
  send: "M12 19V5M6 11l6-6 6 6",
  up: "M4 4.5h16M4 8.5h16M6.5 20h11M12 19v-6.8M8.8 15 12 11.8 15.2 15",
  share: "M12 15V4M8 7.6 12 3.6l4 4M5 12.5V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6.5",
  save: "M12 4v11M8 11.4l4 4 4-4M5 16.5V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2.5",
  film: "M4 6h16v12H4zM8 6v12M16 6v12M4 10h4M4 14h4M16 10h4M16 14h4",
  keys: "M3.5 6.5h17v11h-17zM7 10h.01M10.3 10h.01M13.7 10h.01M17 10h.01M8 14h8",
  week: "M4 6.5h16V20H4zM4 10.5h16M8 4v4M16 4v4",
  shop: "M4 9.5 5.5 4h13L20 9.5M4 9.5c0 3 4 3 4 0 0 3 4 3 4 0 0 3 4 3 4 0 0 3 4 3 4 0M5.5 12v8h13v-8M10 20v-5h4v5",
  captions: "M3.5 5.5h17v13h-17zM7 11h5M14 11h3M7 14.5h3M12 14.5h5",
  voice: "M4 10v4M8 7v10M12 4.5v15M16 8v8M20 10.5v3",
  headline: "M3.5 18.5 8 5.5l4.5 13M5.2 14h5.6M20 11.5v7M20 15a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  down: "m7 10 5 5 5-5",
  next: "m9.5 6 6 6-6 6",
  back: "m14.5 6-6 6 6 6",
  bell: "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15L6 16.5ZM10 20.5h4",
  install: "M7.5 3h9A1.5 1.5 0 0 1 18 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5v-15A1.5 1.5 0 0 1 7.5 3ZM12 7.5v7M9.2 12l2.8 2.8 2.8-2.8",
  link: "M9.5 14.5l5-5M8 11l-2 2a3.5 3.5 0 0 0 5 5l2-2M16 13l2-2a3.5 3.5 0 0 0-5-5l-2 2",
} as const;

const SOLID = new Set<keyof typeof PATHS>(["stop", "play", "hang"]);

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  const solid = SOLID.has(name);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={solid ? "currentColor" : "none"} stroke="currentColor" strokeWidth={solid ? 1.4 : 1.9} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}
