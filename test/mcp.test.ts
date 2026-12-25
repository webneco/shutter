import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, OPTIONS, POST } from "../src/app/api/mcp/route";
import { readLanguage, readPrefill, readPrice, shutterLink } from "../src/lib/link";

const ENDPOINT = "http://localhost/api/mcp";

function post(body: unknown, headers: Record<string, string> = {}) {
  return POST(
    new Request(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

const get = (accept?: string) => GET(new Request(ENDPOINT, { headers: accept ? { Accept: accept } : {} }));

const rpc = (method: string, params?: unknown, id: number | string = 1) => ({ jsonrpc: "2.0", id, method, ...(params === undefined ? {} : { params }) });

afterEach(() => vi.unstubAllGlobals());

describe("the Cowork connector", () => {
  it("says what it is when opened", async () => {
    const response = await get();
    const body = await response.json();
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(body.name).toBe("shutter-cowork-connector");
    expect(body.endpoint).toBe("https://shutter-dukaan.vercel.app/api/mcp");
    expect(body.tools.map((t: { name: string }) => t.name)).toEqual(["get_daily_doubt", "generate_weekly_reel_plan", "get_shutter_link"]);
  });

  it("answers the browser's check before a cross-site call", async () => {
    const response = await OPTIONS();
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-methods")).toContain("POST");
  });

  it("starts a session and keeps the protocol version the client asked for", async () => {
    const body = await (await post(rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "cowork", version: "1" } }))).json();
    expect(body).toMatchObject({
      jsonrpc: "2.0",
      id: 1,
      result: { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "shutter-cowork-connector", version: "1.0.0" } },
    });
  });

  it("takes the initialized notice without a reply, and answers a ping", async () => {
    const notice = await post({ jsonrpc: "2.0", method: "notifications/initialized" });
    expect(notice.status).toBe(202);
    expect(await notice.text()).toBe("");
    expect(await (await post(rpc("ping", undefined, "p1"))).json()).toEqual({ jsonrpc: "2.0", id: "p1", result: {} });
  });

  it("lists the three tools with their inputs", async () => {
    const body = await (await post(rpc("tools/list"))).json();
    expect(body.result.tools.map((t: { name: string }) => t.name)).toEqual(["get_daily_doubt", "generate_weekly_reel_plan", "get_shutter_link"]);
    for (const tool of body.result.tools) {
      expect(tool.inputSchema.required).toEqual(["sells"]);
      expect(Object.keys(tool.inputSchema.properties)).toEqual(["sells", "price", "language"]);
    }
  });

  it("gives the filled-in Shutter link without calling Sarvam", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const body = await (await post(rpc("tools/call", { name: "get_shutter_link", arguments: { sells: "चाँदी की पायल", price: "₹1,200", language: "Marathi" } }))).json();
    expect(fetchSpy).not.toHaveBeenCalled();
    const url = "https://shutter-dukaan.vercel.app/?sells=%E0%A4%9A%E0%A4%BE%E0%A4%81%E0%A4%A6%E0%A5%80+%E0%A4%95%E0%A5%80+%E0%A4%AA%E0%A4%BE%E0%A4%AF%E0%A4%B2&price=1200&lang=mr-IN";
    expect(body.result.structuredContent).toEqual({ sells: "चाँदी की पायल", price: "1200", language: "mr-IN", shutter_url: url });
    expect(body.result.content).toEqual([{ type: "text", text: url }]);
  });

  it("asks what the shop sells when that is missing", async () => {
    const body = await (await post(rpc("tools/call", { name: "get_shutter_link", arguments: {} }))).json();
    expect(body.result.isError).toBe(true);
  });

  it("refuses an unknown tool and an unknown method", async () => {
    expect((await (await post(rpc("tools/call", { name: "delete_shop", arguments: { sells: "sarees" } }))).json()).error.code).toBe(-32602);
    expect((await (await post(rpc("logging/setLevel"))).json()).error.code).toBe(-32601);
  });

  it("tells a client that opens a stream of server messages that there is none", async () => {
    const response = await get("text/event-stream");
    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("POST, OPTIONS, DELETE");
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("still describes itself when asked for JSON", async () => {
    const response = await get("application/json");
    expect(response.status).toBe(200);
    expect((await response.json()).name).toBe("shutter-cowork-connector");
    expect((await get("application/json, text/event-stream")).status).toBe(200);
  });

  it("gives a new session id and the protocol version when a session starts", async () => {
    const response = await post(rpc("initialize", { protocolVersion: "2025-03-26" }));
    expect(response.headers.get("mcp-session-id")).toMatch(/^[0-9a-f-]{36}$/);
    expect(response.headers.get("mcp-protocol-version")).toBe("2025-03-26");
    const later = await post(rpc("tools/list"), { "Mcp-Session-Id": "kept-session", "MCP-Protocol-Version": "2025-06-18" });
    expect(later.headers.get("mcp-session-id")).toBe("kept-session");
    expect(later.headers.get("mcp-protocol-version")).toBe("2025-06-18");
  });

  it("answers as an event stream when the client only reads one", async () => {
    const response = await post(rpc("initialize", { protocolVersion: "2025-06-18" }), { Accept: "text/event-stream" });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/event-stream; charset=utf-8");
    const text = await response.text();
    expect(text.startsWith("event: message\ndata: ")).toBe(true);
    const payload = JSON.parse(text.split("data: ")[1]!.trim());
    expect(payload.result.serverInfo.name).toBe("shutter-cowork-connector");
    const both = await post(rpc("ping"), { Accept: "application/json, text/event-stream" });
    expect(both.headers.get("content-type")).toContain("application/json");
  });

  it("says it has no resources or prompts, instead of an error", async () => {
    expect((await (await post(rpc("resources/list"))).json()).result).toEqual({ resources: [] });
    expect((await (await post(rpc("prompts/list"))).json()).result).toEqual({ prompts: [] });
    const cancelled = await post({ jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: 1 } });
    expect(cancelled.status).toBe(202);
  });

  it("answers a batch, and stays quiet when the batch is only notices", async () => {
    const body = await (await post([rpc("ping", undefined, 7), { jsonrpc: "2.0", method: "notifications/initialized" }, rpc("tools/list", undefined, 8)])).json();
    expect(body.map((r: { id: number }) => r.id)).toEqual([7, 8]);
    expect((await post([{ jsonrpc: "2.0", method: "notifications/initialized" }])).status).toBe(202);
  });

  it("refuses a body that isn't JSON", async () => {
    const response = await post("{not json");
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe(-32700);
  });
});

describe("a Shutter link from Cowork", () => {
  it("fills in the goods, the price and the language", () => {
    expect(shutterLink({ sells: "silver anklets", price: "450", language: "hi-IN" })).toBe("https://shutter-dukaan.vercel.app/?sells=silver+anklets&price=450&lang=hi-IN");
    expect(shutterLink({ sells: "sarees" })).toBe("https://shutter-dukaan.vercel.app/?sells=sarees&lang=hi-IN");
  });

  it("reads the language by code, short code or name, and falls back to Hindi", () => {
    expect(["ta-IN", "TA", "Tamil", "मराठी", "or", "klingon", undefined].map(readLanguage)).toEqual(["ta-IN", "ta-IN", "ta-IN", "mr-IN", "od-IN", "hi-IN", "hi-IN"]);
  });

  it("keeps only a clear price", () => {
    expect(["₹ 450", "Rs. 1,200", "१२००", 80].map(readPrice)).toEqual(["450", "1200", "1200", "80"]);
    expect(["40/70", "free", "", "0"].map(readPrice)).toEqual(["", "", "", ""]);
  });

  it("reads what a link asks the page to fill in", () => {
    expect(readPrefill("?sells=cotton+kurti&price=450&lang=mr-IN")).toEqual({ sells: "cotton kurti", price: "450", language: "mr-IN" });
    expect(readPrefill("?lang=ta")).toEqual({ sells: "", price: "", language: "ta-IN" });
    expect(readPrefill("?sells=x".replace("x", "a".repeat(80)))?.sells.length).toBe(60);
    expect(readPrefill("")).toBeNull();
    expect(readPrefill("?price=450")).toBeNull();
  });
});
