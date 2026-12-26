import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "../src/app/api/mcp/route";
import { checkCoworkConnector } from "../src/lib/cowork-check";

/** Sends the page's calls to the real connector, and remembers what was asked. */
function connector(answer?: (body: { method: string }) => Response | undefined) {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { method: string };
    asked.push(body.method);
    const custom = answer?.(body);
    if (custom) return custom;
    return POST(new Request("http://localhost/api/mcp", { method: "POST", headers: init.headers, body: String(init.body) }));
  });
  return asked;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => vi.unstubAllGlobals());

describe("checking the Cowork connector from the page", () => {
  it("starts a session like Cowork does, then finds the three tools", async () => {
    const asked = connector();
    const tools = await checkCoworkConnector();
    expect(asked).toEqual(["initialize", "tools/list"]);
    expect(tools.map((tool) => tool.name)).toEqual(["get_daily_doubt", "generate_weekly_reel_plan", "get_shutter_link"]);
    expect(tools.map((tool) => tool.title)).toEqual(["Today's customer doubt", "A week of shop videos", "Shutter recording link"]);
  });

  it("fails when a tool is missing", async () => {
    connector((body) =>
      body.method === "tools/list"
        ? json({ jsonrpc: "2.0", id: 2, result: { tools: [{ name: "get_daily_doubt", title: "Today's customer doubt" }] } })
        : undefined,
    );
    await expect(checkCoworkConnector()).rejects.toThrow();
  });

  it("fails when something else answers at the connector's address", async () => {
    connector((body) =>
      body.method === "initialize" ? json({ jsonrpc: "2.0", id: 1, result: { serverInfo: { name: "another-server" } } }) : undefined,
    );
    await expect(checkCoworkConnector()).rejects.toThrow();
  });

  it("fails when the connector is down", async () => {
    connector(() => json({ error: "down" }, 503));
    await expect(checkCoworkConnector()).rejects.toThrow();
  });
});
