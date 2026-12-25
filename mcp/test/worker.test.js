// Runs the connector against data files built from this repository's site/data
// (pipeline/build_api.py for plastic and metals, 2023), with fetch stubbed to read them.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../src/index.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
let dir;
const env = { DATA_ORIGIN: "https://data.test/" };

before(() => {
  dir = mkdtempSync(join(tmpdir(), "gwt-mcp-"));
  execFileSync("python3", ["-c",
    "import sys; sys.path.insert(0,'pipeline'); import build_api; build_api.main(out=sys.argv[1], groups=['plastic','metals'], years=[2022, 2023])", dir],
    { cwd: ROOT, stdio: "ignore" });
  globalThis.fetch = async url => {
    const p = join(dir, "compact", String(url).replace(env.DATA_ORIGIN, ""));
    return existsSync(p) ? new Response(readFileSync(p), { status: 200 }) : new Response("", { status: 404 });
  };
});
after(() => rmSync(dir, { recursive: true, force: true }));

async function rpc(method, params, id = 1) {
  const r = await worker.fetch(new Request("https://mcp.test/mcp", {
    method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  }), env);
  return r.status === 202 ? null : r.json();
}
const call = async (name, args) => (await rpc("tools/call", { name, arguments: args })).result;

test("initialize negotiates a protocol version and gives instructions", async () => {
  const r = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
  assert.equal(r.result.protocolVersion, "2025-06-18");
  assert.ok(r.result.capabilities.tools);
  assert.match(r.result.instructions, /never add them together/);
  const odd = await rpc("initialize", { protocolVersion: "1999-01-01" });
  assert.equal(odd.result.protocolVersion, "2025-11-25");
});

test("notifications get 202 and no body", async () => {
  const r = await worker.fetch(new Request("https://mcp.test/mcp", { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) }), env);
  assert.equal(r.status, 202);
});

test("tools are listed, read-only, with schemas", async () => {
  const r = await rpc("tools/list", {});
  const names = r.result.tools.map(t => t.name);
  assert.deepEqual(names, ["about_data", "find_country", "world_totals", "country_totals", "rank_countries", "top_partners"]);
  for (const t of r.result.tools) { assert.equal(t.annotations.readOnlyHint, true); assert.equal(t.inputSchema.type, "object"); }
});

test("world totals keep the three readings apart and match totals.csv", async () => {
  const r = await call("world_totals", { group: "plastic", stream: "scrap", year_from: 2023, year_to: 2023 });
  assert.equal(r.isError, false);
  const y = r.structuredContent.years[0];
  const csv = readFileSync(join(dir, "totals.csv"), "utf8").split("\n").find(l => l.startsWith("2023,reported,plastic,scrap,")).split(",");
  assert.equal(y.resolved_t, Math.round(+csv[5] * 10) / 10);
  assert.ok(y.resolved_t < y.exporter_reports_t + y.importer_reports_t);
  assert.ok(r.structuredContent.cite_as.startsWith("Cook, E. (2026)"));
});

test("top partners: Japan's plastic exports 2023, Hong Kong with China", async () => {
  const r = (await call("top_partners", { country: "Japan", group: "plastic", year: 2023, direction: "exports", stream: "scrap" })).structuredContent;
  assert.equal(r.economy.iso3, "JPN");
  assert.ok(r.partners.length > 5);
  assert.ok(!r.partners.some(p => p.iso3 === "HKG"));
  for (const p of r.partners) {
    const v = [p.exporter_report_t, p.importer_report_t].filter(x => x != null);
    if (v.length === 2) assert.ok(p.resolved_t <= Math.max(...v) + 0.2 && p.resolved_t >= Math.min(...v) - 0.2);
  }
  assert.ok(r.partners[0].resolved_t >= r.partners[1].resolved_t);
});

test("partner lists add up to the country's total, China with Hong Kong included", async () => {
  for (const country of ["CHN", "USA", "GBR"]) for (const [direction, key] of [["exports", "exports"], ["imports", "imports"]]) {
    const ct = (await call("country_totals", { country, group: "plastic", year_from: 2023, year_to: 2023 })).structuredContent.years[0][key];
    const tp = (await call("top_partners", { country, group: "plastic", year: 2023, direction })).structuredContent.totals;
    assert.ok(Math.abs(tp.resolved_t - ct.resolved_t) <= 0.05 * 3 * tp.partners + 1, `${country} ${direction}: ${tp.resolved_t} and ${ct.resolved_t}`);
    for (const reading of ["exporter_reports", "importer_reports"])
      assert.deepEqual((await call("top_partners", { country, group: "plastic", year: 2023, direction, reading })).structuredContent.totals, tp, `${country} ${direction} by ${reading}`);
  }
});

test("country totals and ranking agree", async () => {
  const ct = (await call("country_totals", { country: "USA", group: "metals", year_from: 2023, year_to: 2023 })).structuredContent;
  const rk = (await call("rank_countries", { group: "metals", year: 2023, direction: "exports", limit: 50 })).structuredContent;
  const us = rk.ranking.find(r => r.iso3 === "USA");
  assert.equal(us.tonnes, Math.round(ct.years[0].exports.resolved_t * 10) / 10);
  const hic = (await call("rank_countries", { group: "metals", year: 2023, direction: "imports", income_group: "LMC" })).structuredContent;
  assert.ok(hic.ranking.every(r => r.income_group === "LMC"));
});

test("helpful errors", async () => {
  for (const wrong of [{ reading: "exporter" }, { direction: "export" }, { material: "scrap" }]) {
    const w = await call("top_partners", { country: "GBR", group: "plastic", direction: "exports", ...wrong });
    assert.equal(w.isError, true, JSON.stringify(wrong));
  }
  const bad = await call("top_partners", { country: "Atlantis", group: "plastic", direction: "exports" });
  assert.equal(bad.isError, true);
  assert.match(bad.content[0].text, /No economy matches/);
  const g = await call("world_totals", { group: "plastics" });
  assert.match(g.content[0].text, /Unknown group/);
  const y = await call("rank_countries", { group: "plastic", year: 1990, direction: "exports" });
  assert.match(y.content[0].text, /No plastic data for 1990/);
});

test("a GET on the root explains how to connect", async () => {
  const r = await worker.fetch(new Request("https://mcp.test/"), env);
  assert.match(await r.text(), /https:\/\/mcp\.test\/mcp/);
});
