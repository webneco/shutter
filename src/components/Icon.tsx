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
} as const;

const SOLID = new Set<keyof typeof PATHS>(["stop", "play", "hang"]);

export function Icon({ name, size = 24 }: { name: keyof typeof PATHS; size?: number }) {
  const solid = SOLID.has(name);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={solid ? "currentColor" : "none"} stroke="currentColor" strokeWidth={solid ? 1.4 : 1.9} strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  );
}
