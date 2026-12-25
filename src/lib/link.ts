import { LANGUAGE_CODES, LANGUAGES, type Language } from "./languages";

/** The public shop. Links a Cowork reminder sends always point here, wherever the server runs. */
export const SHUTTER_URL = "https://shutter-dukaan.vercel.app";

export const DEFAULT_LANGUAGE: Language = "hi-IN";

const PRICE = /^\d{1,7}(\.\d{1,2})?$/;

/** A language as a Cowork agent or a link might write it: "hi-IN", "hi", "Hindi" or "हिन्दी". Anything else is Hindi. */
export function readLanguage(value: unknown): Language {
  if (typeof value !== "string") return DEFAULT_LANGUAGE;
  const wanted = value.trim().toLowerCase();
  if (!wanted) return DEFAULT_LANGUAGE;
  const exact = LANGUAGE_CODES.find((code) => code.toLowerCase() === wanted);
  if (exact) return exact;
  const named = LANGUAGES.find((l) => l.name.toLowerCase() === wanted || l.native.toLowerCase() === wanted);
  if (named) return named.code;
  // Odia is written "or" in some older codes.
  const short = wanted === "or" ? "od" : wanted.split(/[-_]/)[0];
  return LANGUAGE_CODES.find((code) => code.slice(0, 2) === short) ?? DEFAULT_LANGUAGE;
}

/** A price as shops write it ("₹1,200", "Rs 450"), as plain digits. Empty when there isn't one clear price. */
export function readPrice(value: unknown): string {
  if (typeof value !== "string" && typeof value !== "number") return "";
  const bare = String(value)
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/^(rs\.?|inr|₹)\s*/i, "")
    .replace(/[,\s₹]/g, "")
    .replace(/\/-$/, "");
  return PRICE.test(bare) && Number(bare) > 0 ? bare : "";
}

export function readSells(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, 60) : "";
}

/** The link that opens Shutter with the goods, the price and the language already filled in. */
export function shutterLink(input: { sells?: unknown; price?: unknown; language?: unknown }, base = SHUTTER_URL): string {
  const params = new URLSearchParams();
  const sells = readSells(input.sells);
  const price = readPrice(input.price);
  if (sells) params.set("sells", sells);
  if (price) params.set("price", price);
  params.set("lang", readLanguage(input.language));
  return `${base}/?${params.toString()}`;
}

export type Prefill = { sells: string; price: string; language: Language | null };

/** What a link like ?sells=...&price=...&lang=... asks the page to fill in. Null when it asks for nothing. */
export function readPrefill(search: string): Prefill | null {
  const params = new URLSearchParams(search);
  const sells = readSells(params.get("sells"));
  const price = sells ? readPrice(params.get("price")) : "";
  const lang = params.get("lang") ?? params.get("language");
  const language = lang ? readLanguage(lang) : null;
  if (!sells && !language) return null;
  return { sells, price, language };
}
