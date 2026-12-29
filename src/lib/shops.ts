/**
 * The shops the 3D world can become. "general" is the store with jars and packets: it is there before
 * the owner has said what they sell, and it stays for goods that fit none of the others.
 */
export const SHOPS = ["general", "clothes", "jewellery", "sweets", "phones", "tea", "bags"] as const;
export type ShopKind = (typeof SHOPS)[number];
