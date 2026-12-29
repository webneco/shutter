import type { Metadata, Viewport } from "next";
import {
  Anek_Bangla, Anek_Devanagari, Anek_Gujarati, Anek_Gurmukhi, Anek_Kannada, Anek_Malayalam, Anek_Odia, Anek_Tamil,
  Anek_Telugu, Yatra_One,
} from "next/font/google";
import "./globals.css";

// Yatra One is drawn after the hand-painted signs of Mumbai's local trains.
const sign = Yatra_One({ subsets: ["latin", "devanagari"], weight: "400", variable: "--sign-face" });
const devanagari = Anek_Devanagari({ subsets: ["latin", "devanagari"], variable: "--anek-deva" });
// The same family in every other script the customer speaks. A phone fetches one only when it is used.
const bangla = Anek_Bangla({ subsets: ["bengali"], preload: false, variable: "--anek-beng" });
const gujarati = Anek_Gujarati({ subsets: ["gujarati"], preload: false, variable: "--anek-gujr" });
const gurmukhi = Anek_Gurmukhi({ subsets: ["gurmukhi"], preload: false, variable: "--anek-guru" });
const kannada = Anek_Kannada({ subsets: ["kannada"], preload: false, variable: "--anek-knda" });
const malayalam = Anek_Malayalam({ subsets: ["malayalam"], preload: false, variable: "--anek-mlym" });
const odia = Anek_Odia({ subsets: ["oriya"], preload: false, variable: "--anek-orya" });
const tamil = Anek_Tamil({ subsets: ["tamil"], preload: false, variable: "--anek-taml" });
const telugu = Anek_Telugu({ subsets: ["telugu"], preload: false, variable: "--anek-telu" });
const faces = [sign, devanagari, bangla, gujarati, gurmukhi, kannada, malayalam, odia, tamil, telugu];

export const metadata: Metadata = {
  metadataBase: new URL("https://shutter-dukaan.vercel.app"),
  title: "Shutter: answer one doubtful customer, get today's post",
  description:
    "An AI customer walks into your shop with a doubt. Answer by voice and the talk becomes a captioned video for Instagram and WhatsApp Status.",
  appleWebApp: { capable: true, title: "Shutter", statusBarStyle: "black" },
};

export const viewport: Viewport = {
  themeColor: "#0c2e29",
  colorScheme: "light",
  viewportFit: "cover",
  // With the keyboard up, her question and the writing box both stay in sight.
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={faces.map((f) => f.variable).join(" ")}>
      <body>{children}</body>
    </html>
  );
}
