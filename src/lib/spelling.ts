/**
 * Sarvam 105B now and then loses the long "aa" inside a Hindi word: सिलाई comes out as सिल्ई, and साड़ी as सड़ी.
 * In the big letters on a video that is the first thing people see. Two checks catch it. One needs no
 * dictionary, because some pairs of letters can't stand together in any Indian script. The other holds each
 * word against the goods and the words of the talk, which are known to be right.
 */
const NOT_WRITTEN = /[\u200c\u200d]/g;
const INDIC_WORD = /[\u0900-\u0963\u0966-\u0d7f]+/gu;

/** The Indian scripts share one layout in Unicode, so a letter's place in its block tells what it is. */
const placeOf = (letter: string) => letter.codePointAt(0)! & 0x7f;
const isVowel = (place: number) => place >= 0x05 && place <= 0x14;
const isSign = (place: number) => place >= 0x3e && place <= 0x4c;
const VIRAMA = 0x4d;
const NUKTA = 0x3c;
const YA = 0x2f;

const wordsOf = (text: string) => text.normalize("NFC").replace(NOT_WRITTEN, "").match(INDIC_WORD) ?? [];

/** Everyday Tamil joins its endings to English words so ("ஃபர்ம்ஆ"), which would look broken. */
const TAMIL = /[\u0b80-\u0bff]/;

/** True when a word holds letters that can't follow each other, such as a silenced consonant before a full vowel. */
export function brokenLetters(text: string): boolean {
  return wordsOf(text).some((word) => {
    if (TAMIL.test(word)) return false;
    const places = [...word].map(placeOf);
    return places.some((place, i) => {
      const before = places[i - 1];
      if (before === undefined) return isSign(place) || place === VIRAMA;
      return (before === VIRAMA && (isVowel(place) || isSign(place) || place === VIRAMA)) || (isSign(before) && isSign(place));
    });
  });
}

/** A word as its consonants, each with the vowel that goes with it. 0 is the vowel nobody writes. */
type Beat = { letter: number; vowel: number };

function beats(word: string): Beat[] {
  const all: Beat[] = [];
  for (const letter of word.normalize("NFD")) {
    const place = placeOf(letter);
    if (isSign(place) || place === VIRAMA) {
      if (all.length > 0) all.at(-1)!.vowel = place;
    } else if (place > 0x03 && place !== NUKTA && place < 0x70) {
      all.push({ letter: place, vowel: 0 });
    }
  }
  return all;
}

const silent = ({ vowel }: Beat) => vowel === 0 || vowel === VIRAMA;
/** साड़ी, साड़ियाँ and साड़ियों are one word. Only the end changes, and at most by a "ya" or a vowel. */
const onlyEnds = (longer: Beat[], shorter: Beat[]) =>
  longer.length === shorter.length || (longer.length === shorter.length + 1 && (longer.at(-1)!.letter === YA || isVowel(longer.at(-1)!.letter)));

/** True when `word` is `known` with a vowel sign lost on the way to its last letter. */
function lostVowel(word: Beat[], known: Beat[]): boolean {
  const shared = Math.min(word.length, known.length);
  if (shared < 2 || !(word.length >= known.length ? onlyEnds(word, known) : onlyEnds(known, word))) return false;
  let lost = false;
  for (let i = 0; i < shared; i++) {
    const [a, b] = [word[i]!, known[i]!];
    if (a.letter !== b.letter) return false;
    if (i === shared - 1 || a.vowel === b.vowel) continue;
    if (!silent(a) || silent(b)) return false;
    lost = true;
  }
  return lost;
}

/** What is known to be spelled right: the goods in the script of the talk, and what both of them said. */
export type Known = { goods: string; said: string };

/** True when a word in `text` is broken, or is one of the known words with a vowel missing. */
export function misspelt(text: string, { goods, said }: Known): boolean {
  if (brokenLetters(text)) return true;
  const right = new Set(wordsOf(`${goods} ${said}`));
  const things = wordsOf(goods).map(beats);
  const spoken = wordsOf(said).map(beats).filter((known) => known.length >= 3);
  return wordsOf(text).some((word) => {
    if (right.has(word)) return false;
    const mine = beats(word);
    // Two bare consonants are a word of their own more often than a slip: कर is not कार, कम is not काम.
    if (mine.length === 2 && mine.every(silent)) return false;
    return things.some((known) => lostVowel(mine, known)) || spoken.some((known) => known.length === mine.length && lostVowel(mine, known));
  });
}
