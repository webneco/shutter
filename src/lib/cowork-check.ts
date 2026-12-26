/** The three tools the Shutter connector gives Sarvam Cowork. */
export const COWORK_TOOLS = ["get_daily_doubt", "generate_weekly_reel_plan", "get_shutter_link"] as const;

export type ListedTool = { name: string; title: string };

type RpcBody = {
  result?: {
    serverInfo?: { name?: unknown };
    tools?: { name?: unknown; title?: unknown }[];
  };
  error?: unknown;
};

async function ask(body: unknown): Promise<RpcBody> {
  const response = await fetch("/api/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  const answer = (await response.json().catch(() => null)) as RpcBody | null;
  if (!response.ok || !answer || answer.error) throw new Error("no answer");
  return answer;
}

/**
 * Talks to the Cowork connector the way Cowork does: starts a session, then asks for its tools.
 * Resolves with the tools it lists, and fails if it isn't the Shutter connector or a tool is missing.
 */
export async function checkCoworkConnector(): Promise<ListedTool[]> {
  const started = await ask({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "shutter-page", version: "1" } },
  });
  if (started.result?.serverInfo?.name !== "shutter-cowork-connector") throw new Error("not the Shutter connector");

  const listed = await ask({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  const tools = (listed.result?.tools ?? [])
    .filter((tool): tool is { name: string; title?: unknown } => typeof tool?.name === "string")
    .map((tool) => ({ name: tool.name, title: typeof tool.title === "string" ? tool.title : tool.name }));
  const names = new Set(tools.map((tool) => tool.name));
  if (!COWORK_TOOLS.every((name) => names.has(name))) throw new Error("a tool is missing");
  return tools;
}
