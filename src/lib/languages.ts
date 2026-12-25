import type { Who } from "./types";

/**
 * Languages the customer speaks. The voices were picked from Bulbul's most conversational and
 * expressive personas. `example` seeds the first question when the owner taps a ready-made shop.
 */
export const LANGUAGES = [
  { code: "hi-IN", name: "Hindi", native: "हिन्दी", aunty: "ishita_enhi_customer_expressive", uncle: "ratan_hi_customer_expressive", call: "भैया" },
  { code: "mr-IN", name: "Marathi", native: "मराठी", aunty: "ishita_mr_conversational", uncle: "nilesh_mr_conversation", call: "दादा" },
  { code: "en-IN", name: "English", native: "English", aunty: "shalini_en_companion", uncle: "dev_en_conversational", call: "boss" },
  { code: "gu-IN", name: "Gujarati", native: "ગુજરાતી", aunty: "pooja_gu_conversational", uncle: "bhavik_gu_conversation", call: "ભાઈ" },
  { code: "ta-IN", name: "Tamil", native: "தமிழ்", aunty: "meenakshi_ta_narration", uncle: "gokul_ta_narration", call: "அண்ணா" },
  { code: "te-IN", name: "Telugu", native: "తెలుగు", aunty: "kavitha_te_conversation", uncle: "charan_te_companion", call: "అన్నా" },
  { code: "kn-IN", name: "Kannada", native: "ಕನ್ನಡ", aunty: "chaitra_kn_conversation", uncle: "chetan_kn_conversation", call: "ಅಣ್ಣಾ" },
  { code: "bn-IN", name: "Bengali", native: "বাংলা", aunty: "roopa_bn_conversational", uncle: "arnab_bn_conversation", call: "দাদা" },
  { code: "ml-IN", name: "Malayalam", native: "മലയാളം", aunty: "anagha_ml_companion", uncle: "midhun_ml_companion", call: "ചേട്ടാ" },
  { code: "pa-IN", name: "Punjabi", native: "ਪੰਜਾਬੀ", aunty: "harpreet_pa_narration", uncle: "anand_pa_conversation", call: "ਭਾਜੀ" },
  { code: "od-IN", name: "Odia", native: "ଓଡ଼ିଆ", aunty: "rashmita_or_companion", uncle: "niranjan_or_companion", call: "ଭାଇ" },
] as const;

export type Language = (typeof LANGUAGES)[number]["code"];

export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code) as [Language, ...Language[]];

export const languageOf = (code: Language) => LANGUAGES.find((l) => l.code === code)!;

export const voiceFor = (code: Language, who: Who): string => languageOf(code)[who];

const SCRIPTS: Record<Language, RegExp> = {
  "hi-IN": /\p{Script=Devanagari}/gu,
  "mr-IN": /\p{Script=Devanagari}/gu,
  "en-IN": /\p{Script=Latin}/gu,
  "bn-IN": /\p{Script=Bengali}/gu,
  "gu-IN": /\p{Script=Gujarati}/gu,
  "kn-IN": /\p{Script=Kannada}/gu,
  "ml-IN": /\p{Script=Malayalam}/gu,
  "od-IN": /\p{Script=Oriya}/gu,
  "pa-IN": /\p{Script=Gurmukhi}/gu,
  "ta-IN": /\p{Script=Tamil}/gu,
  "te-IN": /\p{Script=Telugu}/gu,
};

const INDIC = /[\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gujarati}\p{Script=Gurmukhi}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}]/gu;
/** Hindi in the middle of a Marathi line. The two share a script, so the words have to tell. */
const HINDI_IN_MARATHI = /(^|\s)(उधर|वाले|वाला|वाली|दूसरी|दूसरे|दुकान से|नहीं|क्या|है|हैं|था|थी|थे|मेरी|मेरे)(?=[\s.,!?।]|$)/u;

/** True when words of another Indian language slipped into the line. The full stop "।" is shared by several. */
export function mixesLanguages(text: string, language: Language): boolean {
  const own = new Set(text.match(SCRIPTS[language]) ?? []);
  const strays = (text.replace(/[।॥]/g, "").match(INDIC) ?? []).filter((letter) => !own.has(letter));
  return strays.length > 0 || (language === "mr-IN" && HINDI_IN_MARATHI.test(text));
}

/** True when most of the text is in the script this language is written in. */
export function inOwnScript(text: string, language: Language): boolean {
  const letters = text.match(/[\p{L}\p{M}]/gu)?.length ?? 0;
  const own = text.match(SCRIPTS[language])?.length ?? 0;
  return letters > 0 && own / letters > 0.6;
}
