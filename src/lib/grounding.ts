/**
 * The customer has to react to what the owner really said. The model names the words it picked at;
 * this file decides whether those words are in the transcript.
 */

const WORD = /[\p{L}\p{M}\p{N}]+/gu;

function tokens(text: string): string[] {
  return [...text.matchAll(WORD)].map((m) => m[0].normalize("NFC").toLowerCase());
}

/** True when `heard` appears in the transcript as an unbroken run of words. */
export function wasSaid(heard: string, transcript: string): boolean {
  const needle = tokens(heard);
  const said = tokens(transcript);
  if (needle.length === 0) return false;
  for (let i = 0; i + needle.length <= said.length; i++) {
    if (needle.every((word, j) => said[i + j] === word)) return true;
  }
  return false;
}

/** Numbers in `text` that nobody has said yet, such as a price the model made up. */
export function newNumbers(text: string, said: string): string[] {
  const known = new Set(said.match(/\p{N}+/gu) ?? []);
  return (text.match(/\p{N}+/gu) ?? []).filter((n) => !known.has(n));
}
