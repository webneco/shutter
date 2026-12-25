/**
 * Voice Agents: a live call with a doubtful customer.
 * The browser SDK asks for a signed, single-use WebSocket address before every call. It asks our own
 * server, so the Voice Agents key never reaches the phone.
 */
export type CallSetup = { key: string; org: string; workspace: string; app: string };

/** The agent, its workspace and its key are set up once in the Sarvam Voice Agents dashboard. */
export function callSetup(): CallSetup | null {
  const key = process.env.SARVAM_VOICE_AGENTS_API_KEY || process.env.SARVAM_API_KEY;
  const org = process.env.SARVAM_VOICE_ORG_ID;
  const workspace = process.env.SARVAM_VOICE_WORKSPACE_ID;
  const app = process.env.SARVAM_VOICE_APP_ID;
  return key && org && workspace && app ? { key, org, workspace, app } : null;
}

const RUNTIME = "https://apps.sarvam.ai/api/app-runtime";

/** Asks Voice Agents for the signed address of one call. */
export async function signedCallUrl(setup: CallSetup, search: URLSearchParams): Promise<Response> {
  const query = new URLSearchParams({ interaction_type: search.get("interaction_type") === "chat" ? "chat" : "call" });
  const version = search.get("version");
  if (version && /^\d+$/.test(version)) query.set("version", version);
  const path = [setup.org, setup.workspace, setup.app].map(encodeURIComponent);
  return fetch(`${RUNTIME}/orgs/${path[0]}/workspaces/${path[1]}/apps/${path[2]}/url?${query}`, {
    headers: { "X-API-Key": setup.key },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
}
