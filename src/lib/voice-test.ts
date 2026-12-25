/** The chosen customer, reading and acting the same lines, so a person can compare the two by ear. */
export const TEST_SPEAKER = "ishita_enhi_customer_expressive";

export const TEST_VOICES = [
  { id: "aaj", label: "अभी वाली आवाज़", who: "जो ऐप में है", acts: false },
  { id: "nayi", label: "नई आवाज़", who: "Sarvam की सबसे नई", acts: true },
] as const;

export const TEST_LINES = [
  { id: "shak", mood: "doubt", label: "शक", text: "भैया, एक बात बताओ… ये चांदी काली तो नहीं पड़ेगी? पिछली बार भी यही बोला था!" },
  { id: "behes", mood: "annoyed", label: "बहस", text: "अच्छा? अरे, मेरी बहन की पायल तो दो महीने में ही काली हो गई थी। फिर?" },
  { id: "jaldi", mood: "hurry", label: "जल्दी", text: "भैया, जल्दी बताओ ना! बस निकल जाएगी मेरी। असली है या नहीं?" },
  { id: "hairani", mood: "surprised", label: "हैरानी", text: "मुफ़्त में चमका दोगे? और दुकान बंद मिली तो किसे पकड़ूँगी?" },
  { id: "maangayi", mood: "satisfied", label: "मान गई", text: "अच्छा बाबा, मान गई। निकालो एक जोड़ी।" },
] as const;

/** Two made-up shopkeeper answers, for checking a whole talk without a microphone. */
export const TEST_ANSWERS = [
  { id: "jawab1", text: "नहीं दीदी, ये असली चांदी है, इस पे हॉलमार्क लगा है। थोड़ी काली हर चांदी पड़ती है, ले आना, मैं फ़्री में चमका दूँगा।" },
  { id: "jawab2", text: "अरे, पक्का बिल देता हूँ ना! बिल पे मेरा नंबर है और दुकान बीस साल से यहीं है। जब चाहो आ जाओ।" },
] as const;
