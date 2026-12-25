// AI connector (MCP server) for the Global Waste Trade Data Observatory, run as a Cloudflare Worker.
//
// It answers MCP requests (JSON-RPC over Streamable HTTP, stateless) at /mcp. Every tool reads the
// small JSON files that pipeline/build_api.py writes to https://globalwastetrade.org/api/v1/compact/,
// so the connector always has the site's own numbers and the site's defaults: the resolved reading
// (reliability-weighted mean), exporters' and importers' reports kept apart and never added, Hong Kong
// counted with mainland China in totals and in the route files, imputed routes left out. No numbers are computed here beyond
// filtering, ranking and summing one reading at a time.
//
// No dependencies, so it stays inside the Workers free plan's CPU budget and needs no build step.

const NAME = "global-waste-trade";
const VERSION = "1.0.4";
const PROTOCOLS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const DEFAULT_ORIGIN = "https://globalwastetrade.org/api/v1/compact/";
const SITE = "https://globalwastetrade.org";
const TTL = 3600 * 1000;
const INCOME = { H: "HIC", U: "UMC", M: "LMC", L: "LIC", N: "NS" };
const READINGS = {
  resolved: "resolved (reliability-weighted mean of the two reports; where only one side reports, that report)",
  exporter_reports: "as reported by the exporting economies",
  importer_reports: "as reported by the importing economies",
};

const INSTRUCTIONS = [
  "Data on the international trade in waste and secondary materials from the Global Waste Trade Data Observatory (globalwastetrade.org), built from UN Comtrade customs reports.",
  "Rules: a route can be reported by the exporter, by the importer or by both. These are separate readings: never add them together. Use the resolved reading unless the user asks for one side's reports.",
  "Weights are tonnes, values US$ FOB. Say which reading you used, give each year's status (reported, part modelled or modelled) and the date the data were built (data_built).",
  "Hong Kong is counted with mainland China in totals and partner lists, as on the site. Imputed routes, for economies that did not report, are not included. The data do not show whether material was recycled, reused or dumped after import.",
  "'Plastic waste' and 'plastic scrap' usually mean HS 3915: group plastic, stream scrap. The whole plastic group also counts used tyres and rubber waste.",
  "Call about_data first if unsure of group or stream keys. Cite the data as: Cook, E. (2026) Global Waste Trade Data Observatory, CC BY 4.0, https://globalwastetrade.org.",
].join(" ");

// ---------- data ----------
const memo = new Map();
async function getJSON(env, path) {
  const origin = (env && env.DATA_ORIGIN) || DEFAULT_ORIGIN;
  const url = origin + path;
  const hit = memo.get(url);
  if (hit && Date.now() - hit.t < TTL) return hit.v;
  const r = await fetch(url, { cf: { cacheTtl: 3600, cacheEverything: true } });
  if (!r.ok) throw new UserError(r.status === 404 ? `No data file for ${path}.` : `Data file ${path} could not be read (${r.status}).`);
  const v = await r.json();
  memo.set(url, { t: Date.now(), v });
  if (memo.size > 40) memo.delete(memo.keys().next().value);
  return v;
}

class UserError extends Error {}

// An option the tool does not offer is an error: ignored, it would come back as "no trade".
function checkOptions(tool, args) {
  const props = tool.inputSchema.properties || {};
  for (const [k, v] of Object.entries(args)) {
    if (!props[k]) throw new UserError(`Unknown option '${k}'. Options: ${Object.keys(props).join(", ") || "none"}.`);
    if (props[k].enum && v != null && v !== "" && !props[k].enum.includes(v)) throw new UserError(`'${k}' must be one of: ${props[k].enum.join(", ")}.`);
  }
  for (const k of tool.inputSchema.required || []) if (args[k] == null || args[k] === "") throw new UserError(`'${k}' is required.`);
}

const round = (v, d = 1) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);

async function index(env) { return getJSON(env, "index.json"); }

function yearStatus(ix, y) { return ix.year_status[String(y)] || "unknown"; }

function checkGroup(ix, group) {
  if (!ix.groups[group]) throw new UserError(`Unknown group '${group}'. Groups: ${Object.keys(ix.groups).join(", ")}.`);
  return ix.groups[group];
}

function checkYear(ix, g, year) {
  const ys = ix.groups[g].years;
  const y = year == null ? ix.default_year : Number(year);
  if (!ys.includes(y)) throw new UserError(`No ${g} data for ${year}. Years: ${ys[0]} to ${ys[ys.length - 1]}.`);
  return y;
}

// Country by ISO3 code or name (case-insensitive; exact name first, then a unique partial match).
function findCountry(ix, q) {
  if (!q) throw new UserError("Give a country name or ISO3 code.");
  const s = String(q).trim();
  const up = s.toUpperCase();
  if (ix.countries[up]) return up;
  const low = s.toLowerCase();
  const all = Object.entries(ix.countries);
  const exact = all.filter(([, c]) => c[0].toLowerCase() === low);
  if (exact.length) return exact[0][0];
  const part = all.filter(([, c]) => c[0].toLowerCase().includes(low));
  if (part.length === 1) return part[0][0];
  if (part.length > 1) throw new UserError(`'${s}' matches several economies: ${part.slice(0, 12).map(([k, c]) => `${c[0]} (${k})`).join(", ")}. Use an ISO3 code.`);
  throw new UserError(`No economy matches '${s}'. Use find_country to search.`);
}

function countryInfo(ix, iso, year) {
  const c = ix.countries[iso];
  if (!c) return { iso3: iso, name: iso };
  const i = year == null ? -1 : ix.years.indexOf(Number(year));
  const out = { iso3: iso, name: iso === "CHN" ? "China incl. Hong Kong" : c[0], region: c[1] };
  if (i >= 0) out.income_group = INCOME[c[2][i]] || "NS";
  return out;
}

const hk = iso => (iso === "HKG" ? "CHN" : iso);

function footer(ix, extra = []) {
  return {
    notes: [
      "Exporters' and importers' reports are separate readings of the same trade and are never added together.",
      "Hong Kong is counted with mainland China: trade with each was resolved, then the two were added. Trade between them is left out.",
      "Imputed routes (for economies that did not report) are not included.",
      "A resolved total can be larger than either side's total, because it also counts routes that only one side reported.",
      ...extra,
    ],
    units: { weight: "tonnes", value: "US$ (FOB)" },
    data_built: ix.built,
    cite_as: ix.cite_as,
    licence: ix.licence,
  };
}

// ---------- tools ----------
const TOOLS = {
  about_data: {
    description: "What the Global Waste Trade Data Observatory covers: material groups and their streams (with HS codes), years and their status, the rules for reading the data, and how to cite it. Call this first when unsure which group or stream key to use.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    async run(env) {
      const ix = await index(env);
      return {
        site: SITE,
        groups: Object.fromEntries(Object.entries(ix.groups).map(([g, v]) => [g, {
          name: v.name, years: `${v.years[0]} to ${v.years[v.years.length - 1]}`,
          streams: Object.fromEntries(v.streams.map(k => [k, `${ix.streams[k].name} (${ix.streams[k].hs})`])),
        }])),
        default_year: ix.default_year,
        year_status: ix.year_status,
        readings: READINGS,
        rules: ix.rules,
        downloads: "Every file as CSV: https://globalwastetrade.org/api/v1/index.json (see https://globalwastetrade.org/llms.txt)",
        ...footer(ix),
      };
    },
  },

  find_country: {
    description: "Look up economies by name or ISO3 code. Returns ISO3 code, name, World Bank region and income group for a year.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Name or part of a name, or an ISO3 code" },
        year: { type: "integer", description: "Year for the income group (default: the site's default year)" },
      },
      required: ["query"], additionalProperties: false,
    },
    async run(env, a) {
      const ix = await index(env);
      const low = String(a.query).toLowerCase(), y = a.year || ix.default_year;
      const hits = Object.entries(ix.countries)
        .filter(([k, c]) => k.toLowerCase() === low || c[0].toLowerCase().includes(low))
        .slice(0, 25).map(([k]) => ({ ...countryInfo(ix, k, y), name: ix.countries[k][0] }));
      return { year: y, matches: hits };
    },
  },

  world_totals: {
    description: "World totals for a material group (or one stream) by year: resolved, exporters' reports and importers' reports, in tonnes, with resolved value in US$. Use for questions about the size of the trade and how it changed.",
    inputSchema: {
      type: "object",
      properties: {
        group: { type: "string", description: "Group key, e.g. plastic, paper, metals, textiles, ewaste (see about_data)" },
        stream: { type: "string", description: "Optional stream key within the group, e.g. scrap, tyres, fe, cu" },
        year_from: { type: "integer" }, year_to: { type: "integer" },
        by_stream: { type: "boolean", description: "Also list each stream separately (default false)" },
      },
      required: ["group"], additionalProperties: false,
    },
    async run(env, a) {
      const ix = await index(env);
      const g = checkGroup(ix, a.group);
      if (a.stream && !g.streams.includes(a.stream)) throw new UserError(`Stream '${a.stream}' is not in ${a.group}. Streams: ${g.streams.join(", ")}.`);
      const t = await getJSON(env, "totals.json");
      const lo = a.year_from || g.years[0], hi = a.year_to || g.years[g.years.length - 1];
      const by = new Map();
      for (const r of t.rows) {
        const [y, grp, k, rt, xt, mt, ru] = r;
        if (grp !== a.group || y < lo || y > hi || (a.stream && k !== a.stream)) continue;
        const e = by.get(y) || { year: y, year_status: yearStatus(ix, y), resolved_t: 0, exporter_reports_t: 0, importer_reports_t: 0, resolved_usd: 0, streams: {} };
        e.resolved_t += rt || 0; e.exporter_reports_t += xt || 0; e.importer_reports_t += mt || 0; e.resolved_usd += ru || 0;
        if (a.by_stream) e.streams[k] = { name: ix.streams[k] ? ix.streams[k].name : k, resolved_t: round(rt), exporter_reports_t: round(xt), importer_reports_t: round(mt) };
        by.set(y, e);
      }
      const rows = [...by.values()].sort((p, q) => p.year - q.year).map(e => {
        const o = { ...e, resolved_t: round(e.resolved_t), exporter_reports_t: round(e.exporter_reports_t), importer_reports_t: round(e.importer_reports_t), resolved_usd: Math.round(e.resolved_usd) };
        if (!a.by_stream) delete o.streams;
        return o;
      });
      return {
        group: a.group, group_name: g.name,
        stream: a.stream ? `${a.stream}: ${ix.streams[a.stream].name} (${ix.streams[a.stream].hs})` : "all streams in the group (whole shipments)",
        years: rows,
        explore: `${SITE}/explorer.html#time-series`,
        ...footer(ix),
      };
    },
  },

  country_totals: {
    description: "One economy's total exports and imports of a material group, by year, in each reading (resolved, its own reports, its partners' reports). Use for a country's trend over time.",
    inputSchema: {
      type: "object",
      properties: {
        country: { type: "string", description: "Name or ISO3 code" },
        group: { type: "string", description: "Group key (see about_data)" },
        year_from: { type: "integer" }, year_to: { type: "integer" },
      },
      required: ["country", "group"], additionalProperties: false,
    },
    async run(env, a) {
      const ix = await index(env);
      const g = checkGroup(ix, a.group);
      const iso = hk(findCountry(ix, a.country));
      const ct = await getJSON(env, `country-totals/${a.group}.json`);
      const lo = a.year_from || g.years[0], hi = a.year_to || g.years[g.years.length - 1];
      const rows = ct.rows.filter(r => r[1] === iso && r[0] >= lo && r[0] <= hi).sort((p, q) => p[0] - q[0]).map(r => ({
        year: r[0], year_status: yearStatus(ix, r[0]), income_group: countryInfo(ix, iso, r[0]).income_group,
        exports: { resolved_t: r[2], own_reports_t: r[3], partners_reports_t: r[4], resolved_usd: r[8] },
        imports: { resolved_t: r[5], partners_reports_t: r[6], own_reports_t: r[7], resolved_usd: r[9] },
      }));
      return {
        economy: countryInfo(ix, iso), group: a.group, group_name: g.name,
        years: rows,
        reading_note: "own_reports: as this economy reported; partners_reports: as its trading partners reported. Separate readings: never add them.",
        explore: `${SITE}/explorer.html#time-series`,
        ...footer(ix, rows.length ? [] : ["No trade reported for this economy and group in these years."]),
      };
    },
  },

  rank_countries: {
    description: "Rank economies by their exports or imports of a material group in one year. Optional filters by World Bank income group (HIC, UMC, LMC, LIC) or region.",
    inputSchema: {
      type: "object",
      properties: {
        group: { type: "string" },
        year: { type: "integer", description: "Default: the site's default year" },
        direction: { type: "string", enum: ["exports", "imports"] },
        reading: { type: "string", enum: Object.keys(READINGS), description: "Default resolved" },
        income_group: { type: "string", enum: ["HIC", "UMC", "LMC", "LIC"] },
        region: { type: "string", description: "World Bank region, or part of its name" },
        limit: { type: "integer", minimum: 1, maximum: 100, description: "Default 15" },
      },
      required: ["group", "direction"], additionalProperties: false,
    },
    async run(env, a) {
      const ix = await index(env);
      checkGroup(ix, a.group);
      const y = checkYear(ix, a.group, a.year);
      const reading = a.reading || "resolved";
      const col = { resolved: 0, exporter_reports: 1, importer_reports: 2 }[reading] + (a.direction === "imports" ? 5 : 2);
      const ct = await getJSON(env, `country-totals/${a.group}.json`);
      let rows = ct.rows.filter(r => r[0] === y && r[col] > 0).map(r => ({ ...countryInfo(ix, r[1], y), tonnes: r[col], resolved_usd: r[a.direction === "imports" ? 9 : 8] }));
      if (a.income_group) rows = rows.filter(r => r.income_group === a.income_group);
      if (a.region) rows = rows.filter(r => (r.region || "").toLowerCase().includes(a.region.toLowerCase()));
      rows.sort((p, q) => q.tonnes - p.tonnes);
      const total = rows.reduce((s, r) => s + r.tonnes, 0);
      return {
        group: a.group, year: y, year_status: yearStatus(ix, y), direction: a.direction, reading: READINGS[reading],
        total_of_listed_economies_t: round(total), economies_with_trade: rows.length,
        ranking: rows.slice(0, a.limit || 15).map((r, i) => ({ rank: i + 1, ...r, tonnes: round(r.tonnes), share_pct: total ? round(100 * r.tonnes / total) : null })),
        explore: `${SITE}/explorer.html`,
        ...footer(ix),
      };
    },
  },

  top_partners: {
    description: "An economy's trading partners for a material group in one year: where its exports went, or where its imports came from, with resolved tonnes and both sides' reports for each partner. Optional stream filter.",
    inputSchema: {
      type: "object",
      properties: {
        country: { type: "string", description: "Name or ISO3 code" },
        group: { type: "string" },
        year: { type: "integer", description: "Default: the site's default year" },
        direction: { type: "string", enum: ["exports", "imports"] },
        stream: { type: "string", description: "Optional stream key (see about_data)" },
        reading: { type: "string", enum: Object.keys(READINGS), description: "Reading to rank by, default resolved" },
        limit: { type: "integer", minimum: 1, maximum: 200, description: "Default 15" },
      },
      required: ["country", "group", "direction"], additionalProperties: false,
    },
    async run(env, a) {
      const ix = await index(env);
      const g = checkGroup(ix, a.group);
      if (a.stream && !g.streams.includes(a.stream)) throw new UserError(`Stream '${a.stream}' is not in ${a.group}. Streams: ${g.streams.join(", ")}.`);
      const y = checkYear(ix, a.group, a.year);
      const iso = hk(findCountry(ix, a.country));
      const d = await getJSON(env, `routes/${a.group}/${y}.json`);
      const si = a.stream ? d.streams.indexOf(a.stream) : -1;
      if (a.stream && si < 0) return { group: a.group, year: y, partners: [], ...footer(ix, [`No ${a.stream} trade reported in ${y}.`]) };
      const exp = a.direction === "exports";
      const by = new Map();
      for (const r of d.rows) {
        if (si >= 0 && r[0] !== si) continue;
        const ex = hk(d.iso3[r[1]]), im = hk(d.iso3[r[2]]);
        if (ex === im) continue;
        if ((exp ? ex : im) !== iso) continue;
        const p = exp ? im : ex;
        const e = by.get(p) || { r: 0, x: 0, m: 0, u: 0, xn: 0, mn: 0 };
        e.r += r[3] || 0; e.u += r[6] || 0;
        if (r[4] != null) { e.x += r[4]; e.xn++; }
        if (r[5] != null) { e.m += r[5]; e.mn++; }
        by.set(p, e);
      }
      const key = { resolved: "r", exporter_reports: "x", importer_reports: "m" }[a.reading || "resolved"];
      const list = [...by.entries()].filter(([, e]) => e[key] > 0).sort((p, q) => q[1][key] - p[1][key]);
      const tot = { r: 0, x: 0, m: 0 };
      // Totals cover every partner, also those the ranked side did not report.
      for (const e of by.values()) { tot.r += e.r; tot.x += e.x; tot.m += e.m; }
      return {
        economy: countryInfo(ix, iso, y), group: a.group, group_name: g.name,
        stream: a.stream ? `${a.stream}: ${ix.streams[a.stream].name}` : "all streams in the group (whole shipments)",
        year: y, year_status: yearStatus(ix, y), direction: a.direction, ranked_by: READINGS[a.reading || "resolved"],
        totals: { resolved_t: round(tot.r), exporter_reports_t: round(tot.x), importer_reports_t: round(tot.m), partners: by.size },
        partners: list.slice(0, a.limit || 15).map(([p, e], i) => ({
          rank: i + 1, ...countryInfo(ix, p, y),
          resolved_t: round(e.r), exporter_report_t: e.xn ? round(e.x) : null, importer_report_t: e.mn ? round(e.m) : null,
          resolved_usd: Math.round(e.u),
          share_of_resolved_pct: tot.r ? round(100 * e.r / tot.r) : null,
        })),
        reading_note: "exporter_report_t: as the exporting economy reported; importer_report_t: as the importing economy reported; null: that side did not report this route.",
        explore: `${SITE}/explorer.html`,
        ...footer(ix),
      };
    },
  },
};

// ---------- MCP over HTTP ----------
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS, DELETE",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
};
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", ...CORS } });
const rpcError = (id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

async function handle(msg, env) {
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return rpcError(msg && msg.id, -32600, "Invalid request");
  const { id, method, params = {} } = msg;
  const isNote = id === undefined || id === null;
  switch (method) {
    case "initialize": {
      const v = PROTOCOLS.includes(params.protocolVersion) ? params.protocolVersion : PROTOCOLS[0];
      return { jsonrpc: "2.0", id, result: { protocolVersion: v, capabilities: { tools: { listChanged: false } }, serverInfo: { name: NAME, title: "Global Waste Trade Data Observatory", version: VERSION, websiteUrl: SITE }, instructions: INSTRUCTIONS } };
    }
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return { jsonrpc: "2.0", id, result: { tools: Object.entries(TOOLS).map(([name, t]) => ({ name, title: name.replace(/_/g, " ").replace(/^./, c => c.toUpperCase()), description: t.description, inputSchema: t.inputSchema, annotations: { title: name.replace(/_/g, " ").replace(/^./, c => c.toUpperCase()), readOnlyHint: true, destructiveHint: false, openWorldHint: false } })) } };
    case "tools/call": {
      const t = TOOLS[params.name];
      if (!t) return rpcError(id, -32602, `Unknown tool: ${params.name}`);
      try {
        const args = params.arguments || {};
        checkOptions(t, args);
        const out = await t.run(env, args);
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(out) }], structuredContent: out, isError: false } };
      } catch (e) {
        const text = e instanceof UserError ? e.message : `The data could not be read just now (${e.message}). Try again shortly.`;
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text }], isError: true } };
      }
    }
    default:
      if (isNote || method.startsWith("notifications/")) return null;
      return rpcError(id, -32601, `Method not found: ${method}`);
  }
}

const PAGE = `Global Waste Trade Data Observatory: AI connector (MCP)

Add this address as a custom connector in Claude, ChatGPT or another AI app that supports MCP:

  {URL}

Then ask about the international trade in waste and secondary materials.
Data and method: ${SITE} . Files for download: ${SITE}/api/v1/index.json . How to set it up: ${SITE}/ai.html . Licence CC BY 4.0.
`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (url.pathname === "/" && request.method === "GET")
      return new Response(PAGE.replace("{URL}", `${url.origin}/mcp`), { headers: { "Content-Type": "text/plain; charset=utf-8", ...CORS } });
    if (url.pathname !== "/mcp") return new Response("Not found", { status: 404, headers: CORS });
    if (request.method === "GET") return new Response("This connector does not stream; send JSON-RPC by POST.", { status: 405, headers: { Allow: "POST, OPTIONS", ...CORS } });
    if (request.method === "DELETE") return new Response(null, { status: 405, headers: { Allow: "POST, OPTIONS", ...CORS } });
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: CORS });
    let body;
    try { body = await request.json(); } catch { return json(rpcError(null, -32700, "Parse error"), 400); }
    if (Array.isArray(body)) {
      const out = (await Promise.all(body.map(m => handle(m, env)))).filter(Boolean);
      return out.length ? json(out) : new Response(null, { status: 202, headers: CORS });
    }
    const out = await handle(body, env);
    return out ? json(out) : new Response(null, { status: 202, headers: CORS });
  },
};

export { TOOLS, handle };
