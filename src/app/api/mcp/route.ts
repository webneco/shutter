import { NextResponse } from "next/server";
import { SHUTTER_URL, shutterLink } from "@/lib/link";
import { withinBudget } from "@/lib/server/budget";
import { dailyDoubt, dailyText, readShop, weekText, weeklyPlan } from "@/lib/server/cowork";
import { tooMany } from "@/lib/server/http";

export const maxDuration = 60;

const SERVER = { name: "shutter-cowork-connector", version: "1.0.0" };
const PROTOCOLS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, Mcp-Protocol-Version",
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

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { ...CORS, "Cache-Control": "no-store" } });

const ok = (id: Id, result: unknown) => json({ jsonrpc: "2.0", id, result });

const error = (id: Id, code: number, message: string, status = 200) => json({ jsonrpc: "2.0", id, error: { code, message } }, status);

const toolError = (id: Id, text: string) => ok(id, { content: [{ type: "text", text }], isError: true });

/** What the connector is, for anyone (or any connector check) that opens the address in a browser. */
export async function GET() {
  return json({
    ...SERVER,
    title: "Shutter",
    description: "Daily customer doubts, video openings and ready Shutter recording links for small shops in India.",
    protocol: "mcp",
    transport: "streamable-http",
    protocolVersions: PROTOCOLS,
    endpoint: `${SHUTTER_URL}/api/mcp`,
    auth: "none",
    tools: TOOLS.map(({ name, description }) => ({ name, description })),
  });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

/** Streamable HTTP lets a client end its session. This server keeps none, so there is nothing to end. */
export async function DELETE() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

/** Sarvam Cowork's own connector: MCP over Streamable HTTP, with no sign-in. */
export async function POST(request: Request) {
  let message: unknown;
  try {
    message = await request.json();
  } catch {
    return error(null, -32700, "Parse error", 400);
  }
  if (Array.isArray(message)) return error(null, -32600, "Batches are not supported", 400);
  if (!message || typeof message !== "object") return error(null, -32600, "Invalid Request", 400);
  const { id, method, params } = message as { id?: unknown; method?: unknown; params?: Record<string, unknown> };
  const rid: Id = typeof id === "string" || typeof id === "number" ? id : null;
  if (typeof method !== "string") return error(rid, -32600, "Invalid Request", 400);

  // A notification or a reply from the client gets no answer.
  if (id === undefined || method.startsWith("notifications/")) return new NextResponse(null, { status: 202, headers: CORS });

  switch (method) {
    case "initialize": {
      const asked = typeof params?.protocolVersion === "string" ? params.protocolVersion : "";
      return ok(rid, {
        protocolVersion: PROTOCOLS.includes(asked) ? asked : "2025-06-18",
        capabilities: { tools: { listChanged: false } },
        serverInfo: { ...SERVER, title: "Shutter" },
        instructions:
          "Tools for a small shop owner in India who wants to post a short video every day. Ask what the shop sells if you don't know, then use get_daily_doubt, generate_weekly_reel_plan or get_shutter_link.",
      });
    }
    case "ping":
      return ok(rid, {});
    case "tools/list":
      return ok(rid, { tools: TOOLS });
    case "tools/call":
      return callTool(request, rid, params);
    default:
      return error(rid, -32601, `Method not found: ${method}`);
  }
}

async function callTool(request: Request, id: Id, params: Record<string, unknown> | undefined) {
  const name = typeof params?.name === "string" ? params.name : "";
  if (!TOOLS.some((tool) => tool.name === name)) return error(id, -32602, `Unknown tool: ${name || "(none)"}`);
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
