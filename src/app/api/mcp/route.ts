import { NextResponse } from "next/server";
import { SHUTTER_URL, shutterLink } from "@/lib/link";
import { withinBudget } from "@/lib/server/budget";
import { dailyDoubt, dailyText, readShop, weekText, weeklyPlan } from "@/lib/server/cowork";
import { tooMany } from "@/lib/server/http";

export const maxDuration = 60;

const SERVER = { name: "shutter-cowork-connector", version: "1.0.0" };
const PROTOCOLS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const DEFAULT_PROTOCOL = "2025-06-18";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, MCP-Protocol-Version",
  "Access-Control-Max-Age": "86400",
};

const SHOP_INPUT = {
  type: "object",
  properties: {
    sells: { type: "string", description: "What the shop sells, in a few words, e.g. \"silver anklets\"" },
    price: { type: "string", description: "The price in rupees, digits only, e.g. \"450\". Leave it out if unknown." },
    language: {
      type: "string",
      description: "The language the customer speaks: hi-IN, mr-IN, en-IN, gu-IN, ta-IN, te-IN, kn-IN, bn-IN, ml-IN, pa-IN or od-IN. Hindi (hi-IN) if left out.",
    },
  },
  required: ["sells"],
  additionalProperties: false,
};

const READ_ONLY = { readOnlyHint: true, openWorldHint: true };

export const TOOLS = [
  {
    name: "get_daily_doubt",
    title: "Today's customer doubt",
    description:
      "Today's realistic customer doubt about what a small shop sells, three ways to open the video about it (trust, punchy, price), and a Shutter link that opens with the shop already filled in.",
    inputSchema: SHOP_INPUT,
    annotations: READ_ONLY,
  },
  {
    name: "generate_weekly_reel_plan",
    title: "A week of shop videos",
    description:
      "A 7-day posting plan for a small shop: one different customer doubt and one angle for each day, each with a Shutter link that opens with the shop already filled in.",
    inputSchema: SHOP_INPUT,
    annotations: READ_ONLY,
  },
  {
    name: "get_shutter_link",
    title: "Shutter recording link",
    description: "The Shutter link that opens with the shop's goods, price and language already filled in, ready to record today's video.",
    inputSchema: SHOP_INPUT,
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];

type Id = string | number | null;
type Rpc = { jsonrpc: "2.0"; id: Id; result?: unknown; error?: { code: number; message: string } };

/** What one answer carries besides its body: the protocol version, and a session id when there is one. */
type Marks = { protocol: string; session?: string };

const acceptOf = (request: Request) => (request.headers.get("accept") ?? "").toLowerCase();

const marksOf = (request: Request, extra: Partial<Marks> = {}): Marks => {
  const asked = request.headers.get("mcp-protocol-version") ?? "";
  const session = request.headers.get("mcp-session-id") ?? undefined;
  return { protocol: PROTOCOLS.includes(asked) ? asked : DEFAULT_PROTOCOL, ...(session ? { session } : {}), ...extra };
};

function headersFor(marks: Marks, more: Record<string, string> = {}) {
  return {
    ...CORS,
    "Cache-Control": "no-store",
    "MCP-Protocol-Version": marks.protocol,
    ...(marks.session ? { "Mcp-Session-Id": marks.session } : {}),
    ...more,
  };
}

/** A client that only reads an event stream gets the answer as one; everyone else gets plain JSON. */
function wantsStream(request: Request) {
  const accept = acceptOf(request);
  return accept.includes("text/event-stream") && !accept.includes("application/json") && !accept.includes("*/*");
}

function reply(request: Request, payload: unknown, marks: Marks, status = 200) {
  if (wantsStream(request)) {
    return new NextResponse(`event: message\ndata: ${JSON.stringify(payload)}\n\n`, {
      status,
      headers: headersFor(marks, { "Content-Type": "text/event-stream; charset=utf-8" }),
    });
  }
  return NextResponse.json(payload, { status, headers: headersFor(marks) });
}

const empty = (status: number, more: Record<string, string> = {}) => new NextResponse(null, { status, headers: { ...CORS, ...more } });

const ok = (id: Id, result: unknown): Rpc => ({ jsonrpc: "2.0", id, result });
const fail = (id: Id, code: number, message: string): Rpc => ({ jsonrpc: "2.0", id, error: { code, message } });
const toolError = (id: Id, text: string): Rpc => ok(id, { content: [{ type: "text", text }], isError: true });

const INFO = {
  ...SERVER,
  title: "Shutter",
  description: "Daily customer doubts, video openings and ready Shutter recording links for small shops in India.",
  protocol: "mcp",
  transport: "streamable-http",
  protocolVersions: PROTOCOLS,
  endpoint: `${SHUTTER_URL}/api/mcp`,
  auth: "none",
  tools: TOOLS.map(({ name, description }) => ({ name, description })),
};

/**
 * What the connector is, for anyone (or any connector check) that opens the address in a browser.
 * An MCP client opening the stream of server messages gets 405, because this server sends none.
 */
export async function GET(request: Request) {
  const accept = acceptOf(request);
  console.log("[mcp]", "GET", { accept, ua: (request.headers.get("user-agent") ?? "").slice(0, 80) });
  if (accept.includes("text/event-stream") && !accept.includes("application/json")) {
    return empty(405, { Allow: "POST, OPTIONS, DELETE", "Cache-Control": "no-store" });
  }
  return NextResponse.json(INFO, { headers: { ...CORS, "Cache-Control": "no-store" } });
}

export async function OPTIONS() {
  return empty(204);
}

/** Streamable HTTP lets a client end its session. This server keeps none, so there is nothing to end. */
export async function DELETE(request: Request) {
  console.log("[mcp]", "DELETE", { hasSession: Boolean(request.headers.get("mcp-session-id")) });
  return empty(204);
}

/** Sarvam Cowork's own connector: MCP over Streamable HTTP, with no sign-in. */
export async function POST(request: Request) {
  let message: unknown;
  try {
    message = await request.json();
  } catch {
    console.log("[mcp]", "POST", { method: "(unreadable)", accept: acceptOf(request) });
    return reply(request, fail(null, -32700, "Parse error"), marksOf(request), 400);
  }

  const batch = Array.isArray(message);
  const items: unknown[] = Array.isArray(message) ? message : [message];
  const first = items[0] as { method?: unknown } | undefined;
  console.log("[mcp]", "POST", {
    method: batch ? "(batch)" : typeof first?.method === "string" ? first.method : "(none)",
    id: batch ? null : ((first as { id?: unknown } | undefined)?.id ?? null),
    accept: acceptOf(request),
    proto: request.headers.get("mcp-protocol-version") ?? "",
    hasSession: Boolean(request.headers.get("mcp-session-id")),
  });

  if (batch && items.length === 0) return reply(request, fail(null, -32600, "Invalid Request"), marksOf(request), 400);

  const marks = marksOf(request);
  const answers: Rpc[] = [];
  let status = 200;
  for (const item of items) {
    const answer = await handle(request, item, marks);
    if (answer.rpc) answers.push(answer.rpc);
    if (answer.status) status = answer.status;
  }

  // Only notifications and replies: nothing to send back.
  if (answers.length === 0) return empty(202);
  return reply(request, batch ? answers : answers[0], marks, batch ? 200 : status);
}

async function handle(request: Request, message: unknown, marks: Marks): Promise<{ rpc?: Rpc; status?: number }> {
  if (!message || typeof message !== "object" || Array.isArray(message)) return { rpc: fail(null, -32600, "Invalid Request"), status: 400 };
  const { id, method, params } = message as { id?: unknown; method?: unknown; params?: Record<string, unknown> };
  const rid: Id = typeof id === "string" || typeof id === "number" ? id : null;
  if (typeof method !== "string") return { rpc: fail(rid, -32600, "Invalid Request"), status: 400 };

  // A notification or a reply from the client gets no answer.
  if (id === undefined || method.startsWith("notifications/")) return {};

  switch (method) {
    case "initialize": {
      const asked = typeof params?.protocolVersion === "string" ? params.protocolVersion : "";
      marks.protocol = PROTOCOLS.includes(asked) ? asked : DEFAULT_PROTOCOL;
      marks.session = crypto.randomUUID();
      return {
        rpc: ok(rid, {
          protocolVersion: marks.protocol,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { ...SERVER, title: "Shutter" },
          instructions:
            "Tools for a small shop owner in India who wants to post a short video every day. Ask what the shop sells if you don't know, then use get_daily_doubt, generate_weekly_reel_plan or get_shutter_link.",
        }),
      };
    }
    case "ping":
      return { rpc: ok(rid, {}) };
    case "tools/list":
      return { rpc: ok(rid, { tools: TOOLS }) };
    case "tools/call":
      return { rpc: await callTool(request, rid, params) };
    case "resources/list":
      return { rpc: ok(rid, { resources: [] }) };
    case "resources/templates/list":
      return { rpc: ok(rid, { resourceTemplates: [] }) };
    case "prompts/list":
      return { rpc: ok(rid, { prompts: [] }) };
    default:
      return { rpc: fail(rid, -32601, `Method not found: ${method}`) };
  }
}

async function callTool(request: Request, id: Id, params: Record<string, unknown> | undefined): Promise<Rpc> {
  const name = typeof params?.name === "string" ? params.name : "";
  if (!TOOLS.some((tool) => tool.name === name)) return fail(id, -32602, `Unknown tool: ${name || "(none)"}`);
  const shop = readShop(params?.arguments);
  if (!shop) return toolError(id, "Tell me what the shop sells, in a few words (\"sells\").");

  if (name === "get_shutter_link") {
    const url = shutterLink(shop);
    return ok(id, { content: [{ type: "text", text: url }], structuredContent: { ...shop, shutter_url: url } });
  }

  if (!process.env.SARVAM_API_KEY) return toolError(id, "Shutter's Sarvam key isn't working right now. get_shutter_link still works.");
  if (tooMany(request, "cowork", 40)) return toolError(id, "Too many requests at once. Try again in a few minutes.");
  try {
    if (!(await withinBudget("talk"))) return toolError(id, "Shutter has used up today's share. It opens again at midnight India time.");
    if (name === "get_daily_doubt") {
      const daily = await dailyDoubt(shop);
      return ok(id, { content: [{ type: "text", text: dailyText(daily) }], structuredContent: daily });
    }
    const plan = await weeklyPlan(shop);
    return ok(id, { content: [{ type: "text", text: weekText(plan) }], structuredContent: plan });
  } catch (problem) {
    console.error("cowork", name, problem instanceof Error ? problem.name : "error");
    return toolError(id, "The customer doubt couldn't be written just now. Try again in a minute, or use get_shutter_link.");
  }
}
