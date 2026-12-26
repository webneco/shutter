import { describe, expect, it } from "vitest";
import { doubtForTalk, reminderFor } from "../src/lib/reminder";

describe("the Cowork reminder", () => {
  const shop = { sells: "silver anklets", price: "1200", language: "hi-IN" as const };

  it("starts at 9 AM in Cowork, and says how to lay the answer out", () => {
    expect(reminderFor(shop, "en")).toBe(
      "Every morning at 9 AM, use the Shutter connector to fetch today's customer doubt and 3 video openings for my shop, which sells silver anklets (₹1200), in Hindi, and send me my 1-tap Shutter recording link here in Cowork. Format the reply in Markdown: the doubt in bold, then a blank line, then the 3 openings as a numbered list with one opening per item, then a blank line, then the link in a paragraph of its own.",
    );
  });

  it("follows the time and the place the owner picks", () => {
    expect(reminderFor(shop, "en", "7 PM", "email")).toMatch(/^Every evening at 7 PM, .* and email me my 1-tap Shutter recording link\.$/);
    expect(reminderFor(shop, "en", "11 AM", "slack")).toMatch(/^Every morning at 11 AM, .* on Slack\.$/);
    expect(reminderFor(shop, "hi", "8 AM", "email")).toBe(
      "हर सुबह 8 बजे Shutter connector से मेरी दुकान के लिए, जो silver anklets (₹1200) बेचती है, आज के ग्राहक का शक और वीडियो की 3 शुरुआत हिन्दी में लाओ, और ईमेल पर मुझे रिकॉर्डिंग के लिए मेरा Shutter लिंक भेजो।",
    );
  });

  it("leaves the goods out when the owner hasn't typed them", () => {
    expect(reminderFor({ sells: "", price: "", language: "mr-IN" }, "en", "9 AM", "cowork")).toContain("openings for my shop in Marathi");
  });

  it("keeps a day's doubt within what the talk accepts", () => {
    expect(doubtForTalk("  ये पायल   असली है? ")).toBe("ये पायल असली है?");
    const long = Array.from({ length: 40 }, (_, i) => "शब्द" + i).join(" ");
    const cut = doubtForTalk(long);
    expect(cut.length).toBeLessThanOrEqual(120);
    expect(long.startsWith(cut)).toBe(true);
    expect(long[cut.length]).toBe(" ");
  });
});
