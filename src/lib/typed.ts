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

/** Small words that English sentences lean on, and that Hindi or Tamil in English letters doesn't have. "the" and "is" are left out: थे and इस are typed so. */
const ENGLISH = /\b(it|if|and|we|you|your|will|i'll|my|this|that|with|for|not|from|every|then|can|have|our|all|any|when|was|what)\b/i;

/** True for an English sentence, and not for Hindi typed in English letters ("bill par likh doonga"). */
export const isEnglish = (text: string) => !/[^\u0000-\u024f\u2010-\u2027]/.test(text) && ENGLISH.test(text);
