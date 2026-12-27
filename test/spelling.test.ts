import { describe, expect, it } from "vitest";
import { brokenLetters, misspelt } from "../src/lib/spelling";

/** Headlines Sarvam 105B wrote for one talk about sarees on 27 December 2026, on the live site. */
const talk = {
  goods: "साड़ियाँ",
  said: "ये बॉर्डर की सिलाई खुल तो नहीं जाएगी? नहीं मैडम, दो बार सिलते हैं। खुले तो मुफ़्त में ठीक कर दूँगा, बिल पर लिख दूँगा।",
};
const wrong = [
  "सिल्ई खुली सड़ियाँ?",
  "सड़ियाँ बॉर्डर की सिलाई खुल जाएगी?",
  "सड़ी के बॉर्डर खुल जाएंगे?",
  "सिल्ई की साड़ी खुल जाएगी?",
  "सड़ियाँ की बॉर्डर सिलाई खुल जाएगी?",
  "सिल्ई की सिलाई खुल जाएगी?",
];
const right = ["साड़ी की बॉर्डर खुल जाएगी?", "साड़ी की बॉर्डर सिलाई खुल जाएगी?", "क्या साड़ियों का रंग उड़ेगा?", "साड़ी टिकेगी या फट जाएगी?"];

describe("a headline", () => {
  it.each(wrong)("with a vowel lost is caught: %s", (hook) => expect(misspelt(hook, talk)).toBe(true));
  it.each(right)("that is spelled right passes: %s", (hook) => expect(misspelt(hook, talk)).toBe(false));

  it("about shoes, soap or a car keeps its everyday words", () => {
    expect(misspelt("जूते बारिश में फट जाते हैं?", { goods: "जूते", said: "" })).toBe(false);
    expect(misspelt("साबुन से सब दाग जाएंगे?", { goods: "साबुन", said: "" })).toBe(false);
    expect(misspelt("कार ठीक कर दोगे?", { goods: "कार रिपेयर", said: "काम पक्का है" })).toBe(false);
    expect(misspelt("मिठाई ज़्यादा मीठी है?", { goods: "मिठाई", said: "" })).toBe(false);
  });

  it("in Latin letters is left alone", () => expect(misspelt("Will this border come undone?", { goods: "Sarees", said: "" })).toBe(false));
});

describe("letters that can't stand together", () => {
  it("are found in any Indian script", () => {
    expect(["सिल्ई", "ાકામ", "తెల్ఆ", "কাাজ"].map(brokenLetters)).toEqual([true, true, true, true]);
  });

  it("are not seen in good words", () => {
    const good = [
      "क्या स्कूल बैग का बकल ढीला पड़ेगा? फ़ोन, ज़्यादा, ऑर्डर, गाँव, दुःख, आइए, गई, हुआ",
      "मुलींच्या साड्या, दुकानदार, ऱ्हास, पैसे परत करीन, आई, ऐका, ॲप",
      "દુકાન, કપડાં, ઘઉં, સાડીઓ, ઑર્ડર, જ્ઞાન",
      "பட்டுப் புடவை, கொலுசு, மௌனம், ஸ்ரீ, கொடுக்கிறேன், கோயில், ஃபர்ம்ஆ இருக்கு",
      "చీరలు, గ్యారంటీ, కొత్తది, పౌడర్, ఇస్తాను, కై",
      "ಸೀರೆ, ಕೊಡುತ್ತೇನೆ, ಗ್ಯಾರಂಟಿ, ಹೋಗುತ್ತದೆ, ಕೈ, ಮೌನ",
      "শাড়ি, অ্যাপ, অ্যালার্ম, কোনো, দৌড়, উৎসব, বাংলা, চাঁদ",
      "സാരി, എന്ത്, വീട്, അതു്, കൊടുക്കാം, പൗഡർ, അവൻ, കോഴി",
      "ਸਾੜ੍ਹੀ, ਦੁਕਾਨ, ਪੱਕਾ, ਹਾਂ, ਉੱਥੇ, ਔਰਤ, ਨੂੰ",
      "ଶାଢ଼ୀ, ଦୋକାନ, ଗ୍ୟାରେଣ୍ଟି, କୌଣସି, ଆସିବେ, ନୂଆ",
    ];
    expect(good.filter(brokenLetters)).toEqual([]);
  });
});
