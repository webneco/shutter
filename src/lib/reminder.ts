import { languageOf, type Language } from "./languages";

/** The page speaks English or Hindi to the owner. */
export type PageTongue = "en" | "hi";

export const REMINDER_TIMES = ["8 AM", "9 AM", "11 AM", "7 PM"] as const;
export type ReminderTime = (typeof REMINDER_TIMES)[number];

export const REMINDER_CHANNELS = ["email", "slack", "cowork"] as const;
export type ReminderChannel = (typeof REMINDER_CHANNELS)[number];

const HI_TIME: Record<ReminderTime, string> = { "8 AM": "सुबह 8 बजे", "9 AM": "सुबह 9 बजे", "11 AM": "सुबह 11 बजे", "7 PM": "शाम 7 बजे" };

const HI_CHANNEL: Record<ReminderChannel, string> = {
  email: "और ईमेल पर मुझे रिकॉर्डिंग के लिए मेरा Shutter लिंक भेजो।",
  slack: "और Slack पर मुझे रिकॉर्डिंग के लिए मेरा Shutter लिंक भेजो।",
  cowork: "और यहीं Cowork में मुझे रिकॉर्डिंग के लिए मेरा Shutter लिंक भेजो।",
};

const EN_CHANNEL: Record<ReminderChannel, string> = {
  email: "and email me my 1-tap Shutter recording link.",
  slack: "and send me my 1-tap Shutter recording link on Slack.",
  cowork: "and send me my 1-tap Shutter recording link here in Cowork.",
};

/** Without this Cowork runs the doubt, the openings and the link into one paragraph. */
const LAYOUT: Record<PageTongue, string> = {
  en: "Format the reply in Markdown: the doubt in bold, then a blank line, then the 3 openings as a numbered list with one opening per item, then a blank line, then the link in a paragraph of its own.",
  hi: "जवाब Markdown में लिखो: ग्राहक का शक bold में, फिर एक खाली लाइन, फिर 3 शुरुआत की नंबर वाली लिस्ट, फिर एक खाली लाइन, और आख़िर में लिंक अलग लाइन में।",
};

/** The reminder a shopkeeper pastes into a Cowork scheduled task, with their shop, time and delivery place filled in. */
export function reminderFor(
  shop: { sells: string; price: string; language: Language },
  tongue: PageTongue,
  time: ReminderTime = "9 AM",
  channel: ReminderChannel = "cowork",
): string {
  const goods = shop.sells.trim();
  const lang = languageOf(shop.language);
  const evening = time === "7 PM";
  const layout = channel === "cowork" ? " " + LAYOUT[tongue] : "";
  if (tongue === "hi") {
    const when = evening ? "हर शाम 7 बजे" : "हर " + HI_TIME[time];
    const place = goods ? "मेरी दुकान के लिए, जो " + goods + (shop.price ? " (₹" + shop.price + ")" : "") + " बेचती है," : "मेरी दुकान के लिए";
    return when + " Shutter connector से " + place + " आज के ग्राहक का शक और वीडियो की 3 शुरुआत " + lang.native + " में लाओ, " + HI_CHANNEL[channel] + layout;
  }
  const when = evening ? "Every evening at 7 PM" : "Every morning at " + time;
  const place = goods ? "for my shop, which sells " + goods + (shop.price ? " (₹" + shop.price + ")" : "") + "," : "for my shop";
  return when + ", use the Shutter connector to fetch today's customer doubt and 3 video openings " + place + " in " + lang.name + ", " + EN_CHANNEL[channel] + layout;
}

/** The doubt as the talk accepts it: at most 120 letters, cut at a word. */
export function doubtForTalk(doubt: string): string {
  const text = doubt.trim().replace(/\s+/g, " ");
  if (text.length <= 120) return text;
  const cut = text.slice(0, 120);
  const space = cut.lastIndexOf(" ");
  return (space > 60 ? cut.slice(0, space) : cut).trim();
}
