/** Four voices and three moods, so a person can choose by ear who plays the doubtful customer. */
export const TEST_VOICES = [
  { id: "1", speaker: "ratan_hi_customer_expressive", label: "आवाज़ 1", who: "आदमी" },
  { id: "2", speaker: "ishita_enhi_customer_expressive", label: "आवाज़ 2", who: "औरत" },
  { id: "3", speaker: "roopa_hi_companion", label: "आवाज़ 3", who: "औरत" },
  { id: "4", speaker: "aditya_hi_conversational", label: "आवाज़ 4", who: "आदमी" },
] as const;

export const TEST_LINES = [
  {
    id: "shak",
    mood: "शक",
    text: "भैया, एक बात बताओ… ये चांदी काली तो नहीं पड़ेगी? पिछली बार भी यही बोला था!",
  },
  {
    id: "behes",
    mood: "बहस",
    text: "अच्छा? अरे, मेरी बहन की पायल तो दो महीने में ही काली हो गई थी। फिर?",
  },
  {
    id: "jaldi",
    mood: "जल्दी",
    text: "भैया, जल्दी बताओ ना! बस निकल जाएगी मेरी। असली है या नहीं?",
  },
] as const;

/** Two made-up shopkeeper answers, for checking a whole talk without a microphone. */
export const TEST_ANSWERS = [
  { id: "jawab1", text: "नहीं दीदी, ये असली चांदी है, इस पे हॉलमार्क लगा है। थोड़ी काली हर चांदी पड़ती है, ले आना, मैं फ़्री में चमका दूँगा।" },
  { id: "jawab2", text: "अरे, पक्का बिल देता हूँ ना! बिल पे मेरा नंबर है और दुकान बीस साल से यहीं है। जब चाहो आ जाओ।" },
] as const;
