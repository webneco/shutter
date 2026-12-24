/** Languages the brief can be spoken in. Notes can be in any language Saaras hears. */
export const BRIEF_LANGUAGES = [
  { code: "hi-IN", name: "Hindi", native: "हिन्दी", speaker: "shalini_hi_companion" },
  { code: "en-IN", name: "English", native: "English", speaker: "shalini_en_companion" },
  { code: "mr-IN", name: "Marathi", native: "मराठी", speaker: "ishita_mr_conversational" },
  { code: "bn-IN", name: "Bengali", native: "বাংলা", speaker: "roopa_bn_conversational" },
  { code: "gu-IN", name: "Gujarati", native: "ગુજરાતી", speaker: "pooja_gu_conversational" },
  { code: "kn-IN", name: "Kannada", native: "ಕನ್ನಡ", speaker: "chaitra_kn_conversation" },
  { code: "ml-IN", name: "Malayalam", native: "മലയാളം", speaker: "anagha_ml_companion" },
  { code: "od-IN", name: "Odia", native: "ଓଡ଼ିଆ", speaker: "rashmita_or_companion" },
  { code: "pa-IN", name: "Punjabi", native: "ਪੰਜਾਬੀ", speaker: "harpreet_pa_narration" },
  { code: "ta-IN", name: "Tamil", native: "தமிழ்", speaker: "meenakshi_ta_narration" },
  { code: "te-IN", name: "Telugu", native: "తెలుగు", speaker: "sravani_te_companion" },
] as const;

export type BriefLanguage = (typeof BRIEF_LANGUAGES)[number]["code"];

export const BRIEF_LANGUAGE_CODES = BRIEF_LANGUAGES.map((l) => l.code) as [
  BriefLanguage,
  ...BriefLanguage[],
];

const OTHER_NOTE_LANGUAGES: Record<string, string> = {
  "as-IN": "Assamese",
  "brx-IN": "Bodo",
  "doi-IN": "Dogri",
  "kok-IN": "Konkani",
  "ks-IN": "Kashmiri",
  "mai-IN": "Maithili",
  "mni-IN": "Manipuri",
  "ne-IN": "Nepali",
  "sa-IN": "Sanskrit",
  "sat-IN": "Santali",
  "sd-IN": "Sindhi",
  "ur-IN": "Urdu",
};

export function languageName(code: string | null | undefined): string | null {
  if (!code) return null;
  return BRIEF_LANGUAGES.find((l) => l.code === code)?.name ?? OTHER_NOTE_LANGUAGES[code] ?? null;
}

export function defaultSpeaker(code: BriefLanguage): string {
  return BRIEF_LANGUAGES.find((l) => l.code === code)!.speaker;
}

/** The language most of the note is in, weighed by how much was said and how sure Saaras was. */
export function mainLanguage(
  parts: { transcript: string; language: string | null; sure: number }[],
): string | null {
  const weights = new Map<string, number>();
  for (const { transcript, language, sure } of parts) {
    if (!language) continue;
    weights.set(language, (weights.get(language) ?? 0) + transcript.length * sure);
  }
  return [...weights].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
