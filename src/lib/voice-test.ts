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
