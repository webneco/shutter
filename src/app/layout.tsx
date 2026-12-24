import type { Metadata, Viewport } from "next";
import { Hind, Tiro_Devanagari_Hindi } from "next/font/google";
import "./globals.css";

const body = Hind({ subsets: ["latin", "devanagari"], weight: ["400", "500", "600"], variable: "--font-body" });
const letter = Tiro_Devanagari_Hindi({
  subsets: ["latin", "devanagari"],
  weight: "400",
  variable: "--font-letter",
});

export const metadata: Metadata = {
  title: "Haal Chaal: know what to ask before you ring home",
  description:
    "Haal Chaal turns your parent's voice note into a short spoken brief of what to ask on your next call, with their exact words beside each question.",
};

export const viewport: Viewport = { themeColor: "#a9cbe0", colorScheme: "light" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${body.variable} ${letter.variable}`}>
      <body>{children}</body>
    </html>
  );
}
