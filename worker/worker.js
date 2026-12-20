/**
 * Worker prezzi per "Investo Facile"
 *
 * Restituisce lo storico dei prezzi di chiusura giornalieri di uno o piu' ETF,
 * provando piu' fonti in ordine finche' una risponde con dati validi:
 *   1. Yahoo Finance (nessuna chiave)
 *   2. Stooq        (solo se la variabile segreta STOOQ_KEY e' impostata)
 *   3. EODHD        (solo se la variabile segreta EODHD_KEY e' impostata)
 *   4. Twelve Data  (solo se la variabile segreta TWELVEDATA_KEY e' impostata)
 * Se tutte falliscono, restituisce l'ultimo dato salvato in cache, segnato come "stale".
 *
 * Endpoint:
 *   GET /history?symbols=VWCE.DE,SXR8.DE&days=400
 *   GET /history?symbols=SPY,IEF&days=700&adj=1   (chiusure rettificate per dividendi e cedole, per il momentum)
 *   GET /health
 *
 * I simboli si scrivono nel formato Yahoo (es. VWCE.DE = Xetra, CSSPX.MI = Borsa Italiana).
 *
 * Variabili d'ambiente (Settings > Variables nella dashboard Cloudflare), tutte opzionali:
 *   STOOQ_KEY        (Secret) chiave Stooq, ottenuta con il captcha su stooq.com
 *   EODHD_KEY        (Secret) chiave EODHD (piano gratuito: 20 chiamate al giorno, ultimo anno)
 *   TWELVEDATA_KEY   (Secret) chiave Twelve Data (il piano gratuito copre solo gli USA)
 *   ALLOWED_SYMBOLS  elenco separato da virgole dei soli simboli accettati (consigliato)
 *   ALLOWED_ORIGIN   dominio dell'app per il CORS, es. https://miaapp.pages.dev (default *)
 *   SOURCE_ORDER     ordine delle fonti, default "yahoo,stooq,eodhd,twelvedata"
 *   SYMBOL_MAP       JSON per forzare il simbolo per fonte, es.
 *                    {"CSSPX.MI":{"stooq":null,"eodhd":"CSSPX.MI","twelvedata":"CSSPX:XMIL"}}
 *                    (null = salta quella fonte per quel simbolo)
 *
 * Binding KV (consigliato): un namespace KV collegato con nome PRICES.
 * Senza KV la cache vive solo in memoria e si perde spesso.
 */

const CFG = {
	HISTORY_DAYS: 1100,          // giorni di calendario scaricati e salvati per ogni simbolo (circa 3 anni)
	FRESH_SECONDS: 6 * 3600,     // per quanto tempo un dato in cache e' considerato fresco
	MAX_AGE_DAYS: 7,             // una fonte il cui ultimo dato e' piu' vecchio di cosi' viene scartata
	MIN_POINTS: 20,              // minimo di punti per considerare valida una risposta
	MAX_SYMBOLS: 15,             // simboli massimi per richiesta
	TIMEOUT_MS: 8000,            // timeout per singola chiamata a una fonte
	KV_TTL_SECONDS: 60 * 86400,  // l'ultimo dato resta disponibile come riserva per 60 giorni
};

const SYMBOL_RE = /^[A-Z0-9][A-Z0-9.\-^=]{0,19}$/;

// Suffisso Yahoo -> codice Stooq e codice MIC per Twelve Data.
// null = la fonte non e' usata per quella borsa, salvo override in SYMBOL_MAP.
// Verificare i simboli reali con /history prima di affidarsi a una fonte.
const SUFFIX = {
	DE: { stooq: "de", eodhd: "XETRA", mic: "XETR" },
	MI: { stooq: null, eodhd: "MI", mic: "XMIL" },
	L: { stooq: "uk", eodhd: "LSE", mic: "XLON" },
	AS: { stooq: null, eodhd: "AS", mic: "XAMS" },
	PA: { stooq: "fr", eodhd: "PA", mic: "XPAR" },
	SW: { stooq: null, eodhd: "SW", mic: "XSWX" },
	"": { stooq: "us", eodhd: "US", mic: null },
};

const memoryCache = new Map();

export default {
	async fetch(request, env, ctx) {
		const url = new URL(request.url);
		const cors = corsHeaders(env);

		if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
		if (request.method !== "GET") return json({ error: "Metodo non consentito" }, 405, cors);

		try {
			if (url.pathname === "/health") {
				return json({ ok: true, sources: activeSources(env).map((s) => s.name), kv: Boolean(env.PRICES) }, 200, cors);
			}
			if (url.pathname === "/history") return await handleHistory(url, env, ctx, cors);
			return json({ error: "Percorso non trovato" }, 404, cors);
		} catch (e) {
			return json({ error: errMsg(e) }, 500, cors);
		}
	},
};

// ---------------------------------------------------------------------------
// Richiesta /history
// ---------------------------------------------------------------------------

async function handleHistory(url, env, ctx, cors) {
	const raw = (url.searchParams.get("symbols") || url.searchParams.get("symbol") || "").toUpperCase();
	const symbols = [...new Set(raw.split(",").map((s) => s.trim()).filter(Boolean))];

	if (!symbols.length) return json({ error: "Parametro symbols mancante" }, 400, cors);
	if (symbols.length > CFG.MAX_SYMBOLS) return json({ error: `Massimo ${CFG.MAX_SYMBOLS} simboli per richiesta` }, 400, cors);

	const allowed = parseList(env.ALLOWED_SYMBOLS);
	for (const s of symbols) {
		if (!SYMBOL_RE.test(s)) return json({ error: `Simbolo non valido: ${s}` }, 400, cors);
		if (allowed && !allowed.has(s)) return json({ error: `Simbolo non consentito: ${s}` }, 403, cors);
	}

	let days = parseInt(url.searchParams.get("days") || "400", 10);
	if (!Number.isFinite(days)) days = 400;
	days = Math.min(Math.max(days, 1), CFG.HISTORY_DAYS);

	const adj = url.searchParams.get("adj") === "1";
	const store = makeStore(env, adj);
	const entries = await Promise.all(symbols.map((s) => getSeries(s, env, ctx, store, adj)));

	const results = {};
	for (const e of entries) results[e.symbol] = formatEntry(e, days);

	return json({ generatedAt: new Date().toISOString(), results }, 200, { ...cors, "Cache-Control": "public, max-age=300" });
}

async function getSeries(symbol, env, ctx, store, adj = false) {
	const now = Date.now();
	const cached = await store.get(symbol).catch(() => null);

	if (cached && now - cached.fetchedAt < CFG.FRESH_SECONDS * 1000) {
		return { ...cached, cache: "hit" };
	}

	const attempts = [];
	for (const src of activeSources(env)) {
		const srcSymbol = mapSymbol(symbol, src.name, env);
		if (!srcSymbol) {
			attempts.push({ source: src.name, error: "simbolo non mappato per questa fonte" });
			continue;
		}
		try {
			const rows = await src.fetch(srcSymbol, CFG.HISTORY_DAYS, env, adj);
			const data = validate(rows);
			const entry = { symbol, source: src.name, fetchedAt: now, data };
			const saving = store.put(symbol, entry).catch(() => {});
			if (ctx && ctx.waitUntil) ctx.waitUntil(saving);
			return { ...entry, cache: "miss", attempts };
		} catch (e) {
			attempts.push({ source: src.name, error: errMsg(e) });
		}
	}

	if (cached) return { ...cached, cache: "stale", attempts };
	return { symbol, error: "Nessuna fonte ha restituito dati validi", attempts };
}

function formatEntry(e, days) {
	if (e.error) return { ok: false, error: e.error, attempts: e.attempts };

	const cutoff = isoDate(Date.now() - days * 86400000);
	const data = e.data.filter((p) => p[0] >= cutoff);
	const last = e.data[e.data.length - 1];

	const out = {
		ok: true,
		source: e.source,
		cache: e.cache,
		stale: e.cache === "stale",
		fetchedAt: new Date(e.fetchedAt).toISOString(),
		lastDate: last[0],
		lastClose: last[1],
		points: data.length,
		data,
	};
	if (e.attempts && e.attempts.length) out.attempts = e.attempts;
	return out;
}

// Ordina, pulisce e controlla che i dati siano utilizzabili e recenti.
function validate(rows) {
	const byDate = new Map();
	for (const [d, c] of rows || []) {
		if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(c) && c > 0) byDate.set(d, Math.round(c * 10000) / 10000);
	}
	const data = [...byDate.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));

	if (data.length < CFG.MIN_POINTS) throw new Error(`dati insufficienti (${data.length} punti)`);

	const lastDate = data[data.length - 1][0];
	const ageDays = (Date.now() - Date.parse(lastDate + "T00:00:00Z")) / 86400000;
	if (ageDays > CFG.MAX_AGE_DAYS) throw new Error(`ultimo dato troppo vecchio (${lastDate})`);

	return data;
}

// ---------------------------------------------------------------------------
// Fonti
// ---------------------------------------------------------------------------

const SOURCES = {
	yahoo: { name: "yahoo", fetch: fromYahoo },
	stooq: { name: "stooq", fetch: fromStooq, needsKey: "STOOQ_KEY" },
	eodhd: { name: "eodhd", fetch: fromEodhd, needsKey: "EODHD_KEY" },
	twelvedata: { name: "twelvedata", fetch: fromTwelveData, needsKey: "TWELVEDATA_KEY" },
};

function activeSources(env) {
	const order = parseList(env.SOURCE_ORDER || "yahoo,stooq,eodhd,twelvedata", false) || [];
	return [...order]
		.map((n) => SOURCES[n.toLowerCase()])
		.filter((s) => s && (!s.needsKey || env[s.needsKey]));
}

function mapSymbol(symbol, source, env) {
	const overrides = parseJson(env.SYMBOL_MAP);
	if (overrides && overrides[symbol] && source in overrides[symbol]) return overrides[symbol][source];

	const dot = symbol.lastIndexOf(".");
	const base = dot > 0 ? symbol.slice(0, dot) : symbol;
	const suffix = dot > 0 ? symbol.slice(dot + 1) : "";
	const info = SUFFIX[suffix];

	if (source === "yahoo") return symbol;
	if (!info) return null;
	if (source === "stooq") return info.stooq ? `${base.toLowerCase()}.${info.stooq}` : null;
	if (source === "eodhd") return info.eodhd ? `${base}.${info.eodhd}` : null;
	if (source === "twelvedata") return info.mic ? `${base}:${info.mic}` : base;
	return null;
}

async function fromYahoo(symbol, days, env, adj = false) {
	const p2 = Math.floor(Date.now() / 1000);
	const p1 = p2 - days * 86400;
	const path = `/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${p1}&period2=${p2}&interval=1d&events=div%2Csplit`;
	const errors = [];

	for (const host of ["query1", "query2"]) {
		try {
			const res = await fetchWithTimeout(`https://${host}.finance.yahoo.com${path}`, {
				headers: {
					"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
					Accept: "application/json",
				},
			});
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const j = await res.json();
			const r = j && j.chart && j.chart.result && j.chart.result[0];
			if (!r) throw new Error((j && j.chart && j.chart.error && j.chart.error.description) || "risposta vuota");

			const ts = r.timestamp || [];
			const ind = r.indicators || {};
			const adjc = ind.adjclose && ind.adjclose[0] && ind.adjclose[0].adjclose;
			const close = ind.quote && ind.quote[0] && ind.quote[0].close;
			// chiusura semplice (gia' rettificata per gli split), come Twelve Data, per segnali coerenti tra le fonti;
			// con adj=1 la chiusura rettificata per dividendi e cedole (rendimento totale)
			const series = (adj ? adjc || close : close || adjc) || [];
			const offset = (r.meta && r.meta.gmtoffset) || 0;

			return ts.map((t, i) => [isoDate((t + offset) * 1000), Number(series[i])]);
		} catch (e) {
			errors.push(`${host}: ${errMsg(e)}`);
		}
	}
	throw new Error(errors.join("; "));
}

async function fromStooq(symbol, days, env) {
	const d2 = isoDate(Date.now()).replace(/-/g, "");
	const d1 = isoDate(Date.now() - days * 86400000).replace(/-/g, "");
	const res = await fetchWithTimeout(`https://stooq.com/q/d/l/?s=${encodeURIComponent(symbol)}&d1=${d1}&d2=${d2}&i=d&apikey=${encodeURIComponent(env.STOOQ_KEY)}`);
	if (!res.ok) throw new Error(`HTTP ${res.status}`);

	const text = (await res.text()).trim();
	if (!text.startsWith("Date,")) throw new Error(`risposta inattesa: ${text.slice(0, 60)}`);

	const lines = text.split(/\r?\n/);
	const header = lines[0].split(",");
	const ci = header.indexOf("Close");
	if (ci < 0) throw new Error("colonna Close assente");

	return lines.slice(1).map((l) => {
		const f = l.split(",");
		return [f[0], Number(f[ci])];
	});
}

async function fromEodhd(symbol, days, env) {
	const from = isoDate(Date.now() - days * 86400000);
	const params = new URLSearchParams({ api_token: env.EODHD_KEY, fmt: "json", period: "d", from });
	const res = await fetchWithTimeout(`https://eodhd.com/api/eod/${encodeURIComponent(symbol)}?${params}`);
	const text = await res.text();
	if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 80)}`);

	let j;
	try {
		j = JSON.parse(text);
	} catch {
		throw new Error(`risposta non JSON: ${text.slice(0, 60)}`);
	}
	if (!Array.isArray(j)) throw new Error((j && (j.message || j.error)) || "formato inatteso");

	return j.map((r) => [String(r.date).slice(0, 10), Number(r.adjusted_close ?? r.close)]);
}

async function fromTwelveData(symbol, days, env) {
	const [sym, mic] = symbol.split(":");
	const params = new URLSearchParams({
		symbol: sym,
		interval: "1day",
		outputsize: String(Math.min(5000, Math.ceil(days * 0.72) + 10)),
		apikey: env.TWELVEDATA_KEY,
	});
	if (mic) params.set("mic_code", mic);

	const res = await fetchWithTimeout(`https://api.twelvedata.com/time_series?${params}`);
	const j = await res.json().catch(() => null);
	if (!j) throw new Error(`HTTP ${res.status}, risposta non JSON`);
	if (j.status === "error") throw new Error(`${j.code || res.status}: ${j.message || "errore"}`);
	if (!Array.isArray(j.values)) throw new Error("campo values assente");

	return j.values.map((v) => [String(v.datetime).slice(0, 10), Number(v.close)]);
}

// ---------------------------------------------------------------------------
// Cache: KV se presente, altrimenti memoria del singolo processo
// ---------------------------------------------------------------------------

function makeStore(env, adj = false) {
	const pre = adj ? "a:" : "h:";
	if (env.PRICES) {
		return {
			get: (k) => env.PRICES.get(pre + k, "json"),
			put: (k, v) => env.PRICES.put(pre + k, JSON.stringify(v), { expirationTtl: CFG.KV_TTL_SECONDS }),
		};
	}
	return {
		get: async (k) => memoryCache.get(pre + k) || null,
		put: async (k, v) => {
			memoryCache.set(pre + k, v);
		},
	};
}

// ---------------------------------------------------------------------------
// Utilita'
// ---------------------------------------------------------------------------

async function fetchWithTimeout(url, opts = {}) {
	const ctrl = new AbortController();
	const timer = setTimeout(() => ctrl.abort(), CFG.TIMEOUT_MS);
	try {
		return await fetch(url, { ...opts, signal: ctrl.signal });
	} catch (e) {
		if (e && e.name === "AbortError") throw new Error(`timeout dopo ${CFG.TIMEOUT_MS} ms`);
		throw e;
	} finally {
		clearTimeout(timer);
	}
}

function corsHeaders(env) {
	return {
		"Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
		"Access-Control-Allow-Methods": "GET, OPTIONS",
		"Access-Control-Allow-Headers": "Content-Type",
		"Access-Control-Max-Age": "86400",
	};
}

function json(body, status, headers) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json; charset=utf-8", ...headers },
	});
}

function parseList(value, upper = true) {
	if (!value) return null;
	const items = String(value)
		.split(",")
		.map((s) => (upper ? s.trim().toUpperCase() : s.trim()))
		.filter(Boolean);
	return items.length ? new Set(items) : null;
}

function parseJson(value) {
	if (!value) return null;
	if (typeof value === "object") return value;
	try {
		return JSON.parse(value);
	} catch {
		return null;
	}
}

function isoDate(ms) {
	return new Date(ms).toISOString().slice(0, 10);
}

function errMsg(e) {
	return (e && e.message) || String(e);
}
