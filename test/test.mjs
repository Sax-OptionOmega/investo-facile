import worker from "../worker/worker.js";

const today = Date.now();
const day = (n) => new Date(today - n * 86400000).toISOString().slice(0, 10);

function yahooBody(points, ageOffset = 0) {
	const ts = [], close = [];
	for (let i = points; i >= 0; i--) {
		ts.push(Math.floor((today - (i + ageOffset) * 86400000) / 1000));
		close.push(100 + i * 0.1);
	}
	return { chart: { result: [{ meta: { gmtoffset: 3600 }, timestamp: ts, indicators: { quote: [{ close }], adjclose: [{ adjclose: close.map((c) => c / 2) }] } }] } };
}

function stooqBody(points) {
	let s = "Date,Open,High,Low,Close,Volume\n";
	for (let i = points; i >= 0; i--) s += `${day(i)},1,1,1,${50 + i},100\n`;
	return s;
}

function tdBody(points) {
	const values = [];
	for (let i = 0; i <= points; i++) values.push({ datetime: day(i), close: String(70 + i) });
	return { status: "ok", values };
}

let mode = {};
const calls = [];
globalThis.fetch = async (url) => {
	url = String(url);
	calls.push(url);
	if (url.includes("finance.yahoo.com")) {
		if (mode.yahoo === "fail") return new Response("blocked", { status: 429 });
		if (mode.yahoo === "old") return Response.json(yahooBody(100, 30));
		return Response.json(yahooBody(100));
	}
	if (url.includes("stooq.com")) {
		if (mode.stooq === "fail") return new Response("No data", { status: 200 });
		return new Response(stooqBody(100));
	}
	if (url.includes("eodhd.com")) {
		if (mode.eodhd === "fail") return new Response('{"message":"Ticker not found"}', { status: 404 });
		const out = [];
		for (let i = 100; i >= 0; i--) out.push({ date: day(i), close: 80 + i, adjusted_close: 80.123456 + i });
		return Response.json(out);
	}
	if (url.includes("twelvedata.com")) {
		if (mode.td === "fail") return Response.json({ status: "error", code: 403, message: "plan" });
		return Response.json(tdBody(100));
	}
	throw new Error("unexpected " + url);
};

const kv = new Map();
const KV = {
	get: async (k) => (kv.has(k) ? JSON.parse(kv.get(k)) : null),
	put: async (k, v) => { kv.set(k, v); },
};
const ctx = { waitUntil: (p) => p };

async function call(path, env) {
	const res = await worker.fetch(new Request("https://w.dev" + path), env, ctx);
	return { status: res.status, body: await res.json() };
}

let failed = 0;
function check(name, cond, extra) {
	console.log((cond ? "PASS " : "FAIL ") + name + (cond ? "" : " " + JSON.stringify(extra)));
	if (!cond) failed++;
}

// 1. Yahoo ok
mode = {}; calls.length = 0;
let env = { PRICES: KV, TWELVEDATA_KEY: "k", STOOQ_KEY: "sk" };
let r = await call("/history?symbols=VWCE.DE&days=30", env);
let v = r.body.results["VWCE.DE"];
check("yahoo ok", v.ok && v.source === "yahoo" && v.cache === "miss", v);
check("days filter", v.points <= 31 && v.points >= 28, v.points);
check("lastClose", v.lastClose === 100, v.lastClose);

// 2. cache hit, nessuna chiamata esterna
calls.length = 0;
r = await call("/history?symbols=VWCE.DE", env);
check("cache hit", r.body.results["VWCE.DE"].cache === "hit" && calls.length === 0, calls);

// 3. Yahoo fallisce -> Stooq
kv.clear(); mode = { yahoo: "fail" }; calls.length = 0;
r = await call("/history?symbols=VWCE.DE", env);
v = r.body.results["VWCE.DE"];
check("fallback stooq", v.ok && v.source === "stooq" && v.attempts.length === 1, v.attempts);
check("stooq symbol+key", calls.some((u) => u.includes("s=vwce.de") && u.includes("apikey=sk")), calls);

// 4. Yahoo con dati vecchi e Stooq fallisce -> Twelve Data con mic
kv.clear(); mode = { yahoo: "old", stooq: "fail" }; calls.length = 0;
r = await call("/history?symbols=VWCE.DE", env);
v = r.body.results["VWCE.DE"];
check("fallback twelvedata", v.ok && v.source === "twelvedata", v.attempts);
check("td mic", calls.some((u) => u.includes("mic_code=XETR")), calls);

// 5. tutte falliscono, cache scaduta -> stale
const entry = JSON.parse(kv.get("h:VWCE.DE"));
entry.fetchedAt -= 24 * 3600 * 1000;
kv.set("h:VWCE.DE", JSON.stringify(entry));
mode = { yahoo: "fail", stooq: "fail", td: "fail" };
r = await call("/history?symbols=VWCE.DE", env);
v = r.body.results["VWCE.DE"];
check("stale", v.ok && v.stale && v.attempts.length === 3, v);

// 6. tutte falliscono, nessuna cache -> errore leggibile
kv.clear();
r = await call("/history?symbols=VWCE.DE", env);
v = r.body.results["VWCE.DE"];
check("all fail", !v.ok && v.attempts.length === 3, v);

// 7. borsa italiana: stooq saltato
kv.clear(); mode = { yahoo: "fail" }; calls.length = 0;
r = await call("/history?symbols=CSSPX.MI", env);
v = r.body.results["CSSPX.MI"];
check("MI skip stooq", v.source === "twelvedata" && v.attempts.some((a) => a.source === "stooq" && a.error.includes("mappato")), v);

// 8. senza chiave Twelve Data la fonte non c'e'
r = await call("/health", { PRICES: KV });
check("health only yahoo", JSON.stringify(r.body.sources) === '["yahoo"]', r.body);

// 9. whitelist e validazione
r = await call("/history?symbols=AAPL", { PRICES: KV, ALLOWED_SYMBOLS: "VWCE.DE" });
check("whitelist 403", r.status === 403, r);
r = await call("/history?symbols=<script>", env);
check("bad symbol 400", r.status === 400, r);

// 10. override SYMBOL_MAP
kv.clear(); mode = { yahoo: "fail" }; calls.length = 0;
r = await call("/history?symbols=CSSPX.MI", { PRICES: KV, STOOQ_KEY: "sk", SYMBOL_MAP: '{"CSSPX.MI":{"stooq":"csspx.it"}}' });
check("override stooq", r.body.results["CSSPX.MI"].source === "stooq" && calls.some((u) => u.includes("s=csspx.it")), calls);

// 10b. eodhd tra stooq e twelvedata, simbolo XETRA, arrotondamento
kv.clear(); mode = { yahoo: "fail", stooq: "fail" }; calls.length = 0;
r = await call("/history?symbols=VWCE.DE", { ...env, EODHD_KEY: "ek" });
v = r.body.results["VWCE.DE"];
check("eodhd fallback", v.source === "eodhd" && calls.some((u) => u.includes("/eod/VWCE.XETRA")), v.attempts);
check("rounding", v.lastClose === 80.1235, v.lastClose);

// 10c. adj=1: chiusura rettificata da Yahoo e cache separata
kv.clear(); mode = {}; calls.length = 0;
r = await call("/history?symbols=SPY&adj=1", env);
v = r.body.results["SPY"];
check("adj source", v.ok && v.source === "yahoo" && kv.has("a:SPY") && !kv.has("h:SPY"), [...kv.keys()]);
check("adj value", v.lastClose === 50, v.lastClose);

// 11. senza KV funziona con memoria
mode = {};
r = await call("/history?symbols=SPY", {});
check("no KV", r.body.results["SPY"].ok, r.body);

// 12. CORS preflight
const pre = await worker.fetch(new Request("https://w.dev/history", { method: "OPTIONS" }), {}, ctx);
check("preflight", pre.status === 204 && pre.headers.get("Access-Control-Allow-Origin") === "*", pre.status);

console.log(failed ? `\n${failed} FALLITI` : "\nTutti i test passati");
process.exit(failed ? 1 : 0);
