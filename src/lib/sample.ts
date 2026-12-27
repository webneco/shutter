import type { Language } from "./languages";
import type { Coach, Mood, Post, Who } from "./types";

type SampleLine = { by: "customer" | "owner"; mood: Mood; /** The owner's words this line picks at. */ heard: string; text: string; english: string };

/**
 * One finished talk, so anyone can see what Shutter makes without a microphone.
 * It is a real talk with the customer, kept as it came: her lines, the line on top, the words to post, the
 * other openings and the English captions are what the live site wrote on 27 December 2026. The shop is made
 * up, its two answers were written for the sample, and an AI voice reads both sides.
 */
export const SAMPLE: { sells: string; language: Language; who: Who; lines: SampleLine[]; post: Post; coach: Coach } = {
  sells: "चांदी की पायल",
  language: "hi-IN",
  who: "aunty",
  lines: [
    {
      by: "customer",
      mood: "doubt",
      heard: "",
      text: "भैया, इनमें छोटे घुँघरू गिर तो नहीं जाएँगे? उधर वाले ने तो दो ही दिनों में तोड़ दिए थे!",
      english: "Will the small bells fall out of these? The other one broke them in just two days!",
    },
    {
      by: "owner",
      mood: "doubt",
      heard: "",
      text: "नहीं मैडम, हर घुँघरू को अलग से टाँका लगाते हैं। एक भी गिरा तो मुफ़्त में लगा दूँगा।",
      english: "No madam, we solder each bell separately. If even one falls out, I'll fix it for free.",
    },
    {
      by: "customer",
      mood: "annoyed",
      heard: "एक भी गिरा तो",
      text: "एक भी गिरा तो? अरे, मुझे तो ये भी नहीं पता चलेगा कि गिरा कब। टांका तो अंदर दिखेगा नहीं। सच में मुफ्त लगा दोगे?",
      english: "If even one falls out? Hey, I won't even know when it fell out. The stitch won't show from the inside. Will you really fix it for free?",
    },
    {
      by: "owner",
      mood: "doubt",
      heard: "",
      text: "हाँ मैडम, बिल पर लिख देता हूँ। महीने में एक बार ले आना, मैं ख़ुद देखकर कस दूँगा।",
      english: "Yes madam, I'll write it on the bill. Bring it in once a month, I'll check it myself and tighten it.",
    },
    {
      by: "customer",
      mood: "satisfied",
      heard: "बिल पर लिख देता हूँ",
      text: "ठीक है, बिल पर लिख दो। निकालो एक सेट।",
      english: "Okay, write it on the bill. Take out one set.",
    },
  ],
  post: {
    hook: "चांदी की पायल टिकाऊ है?",
    caption: "हर घुंघरू को अलग से टांका लगाते हैं। महीने में एक बार ले आना, मैं खुद देखकर कस दूँगा। #चांदीकीपायल #घुंघरू #टांका",
  },
  coach: {
    hooks: [
      { style: "trust", hook: "क्या पायल के घुँघरू गिर जाएंगे?", caption: "हम हर घुँघरू पर अलग टांका लगाते हैं। बिल पर गारंटी के साथ। #चांदीकीपायल #भरोसा #ज्वैलरी" },
      { style: "punchy", hook: "पायल के घुँघरू टिकेंगे या नहीं?", caption: "टेंशन छोड़िये और पायल पहनिए। हम बिल पर लिख कर देते हैं। #पायल #दुकान #गहने" },
      { style: "price", hook: "क्या ये पायल पैसा वसूल हैं?", caption: "मजबूत टांकों वाली चांदी की पायल। सर्विस की पूरी जिम्मेदारी हमारी। #चांदी #क्वालिटी #शॉपिंग" },
    ],
    coach: "बिल पर लिखित गारंटी देने के वादे ने ग्राहक का भरोसा जीत लिया।",
    tomorrow: ["क्या इस चांदी की पायल का रंग समय के साथ काला पड़ जाएगा?", "क्या इन पायलों का साइज छोटा होने पर बदला जा सकता है?"],
  },
};
