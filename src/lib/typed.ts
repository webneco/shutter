/** The longest answer an owner can type. It takes about 15 seconds to read aloud. */
export const MAX_TYPED = 160;

/**
 * An answer typed instead of spoken, ready for the customer to hear. Null when there is nothing to say.
 * Brackets go, because a voice model can take what is inside them for a stage direction.
 */
export function readTyped(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[<>[\]{}]/g, " ").replace(/\s+/g, " ").trim();
  return text.length <= MAX_TYPED && (text.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 2 ? text : null;
}
