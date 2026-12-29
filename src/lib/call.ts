import type { Language } from "./languages";
import { languageOf } from "./languages";

export type Said = { by: "customer" | "owner"; text: string };

export type LiveCall = {
  stop: () => Promise<void>;
  mute: (on: boolean) => void;
};

type Handlers = {
  onSaid: (said: Said) => void;
  onState: (state: "connecting" | "live" | "speaking" | "listening" | "ended" | "error") => void;
};

/**
 * Voice Agents: one live call with the doubtful customer agent.
 * The SDK gets its signed address from /api/call, which adds the key on the server.
 */
export async function startLiveCall(sells: string, price: string, language: Language, handlers: Handlers): Promise<LiveCall> {
  const { BrowserAudioInterface, ConversationAgent, InteractionType } = await import("@sarvam/voice-agents-sdk/browser");
  const audio = new BrowserAudioInterface(16000);
  const agent = new ConversationAgent({
    apiKey: "",
    baseUrl: "/api/call/",
    platform: "browser",
    config: {
      org_id: "shutter",
      workspace_id: "shutter",
      app_id: "shutter",
      user_identifier: `shop-${crypto.randomUUID()}`,
      user_identifier_type: "custom",
      interaction_type: InteractionType.CALL,
      input_sample_rate: 16000,
      output_sample_rate: 16000,
      initial_language_name: languageOf(language).name as NonNullable<import("@sarvam/voice-agents-sdk/browser").InteractionConfig["initial_language_name"]>,
      agent_variables: { sells, price: price || "", language: languageOf(language).name },
    },
    audioInterface: audio,
    transcriptCallback: async (msg) => {
      // The SDK types a Role for the browser but doesn't ship its value there, so compare the word itself.
      const text = msg.content.trim();
      if (text) handlers.onSaid({ by: String(msg.role) === "user" ? "owner" : "customer", text });
    },
    stateCallback: (state) => {
      const name = String(state).toLowerCase();
      if (name === "speaking") handlers.onState("speaking");
      else if (name === "listening") handlers.onState("listening");
      else if (name === "connected") handlers.onState("live");
      else if (name === "error") handlers.onState("error");
    },
    endCallback: async () => handlers.onState("ended"),
  });
  handlers.onState("connecting");
  await agent.start();
  const connected = await agent.waitForConnect(12);
  if (!connected) {
    await agent.stop().catch(() => undefined);
    throw new Error("call");
  }
  handlers.onState("live");
  return {
    stop: () => agent.stop(),
    mute: (on) => (on ? agent.mute() : agent.unmute()),
  };
}
