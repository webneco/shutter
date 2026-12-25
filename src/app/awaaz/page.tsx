import type { Metadata } from "next";
import { VoiceTest } from "@/components/VoiceTest";

export const metadata: Metadata = { title: "ग्राहक की आवाज़ चुनें", robots: { index: false } };

export default function Page() {
  return <VoiceTest />;
}
