// Backtest delle regole di Portafoglio Trend Leva per diversi livelli di rischio.
import fs from "fs";
const dir = process.argv[2];
const SIG = process.argv[3] || "close"; // prezzi usati per i segnali: close | adj

function load(t) {
	const j = JSON.parse(fs.readFileSync(`${dir}/${t}.json`, "utf8")).chart.result[0];
	const off = j.meta.gmtoffset || 0, q = j.indicators.quote[0].close, a = j.indicators.adjclose ? j.indicators.adjclose[0].adjclose : q;
	const m = new Map();
	j.timestamp.forEach((ts, i) => { if (q[i] > 0 && a[i] > 0) m.set(new Date((ts + off) * 1000).toISOString().slice(0, 10), { c: q[i], a: a[i] }); });
	return m;
}
const S = { SPY: load("SPY"), EFA: load("EFA"), VT: load("VT"), EEM: load("EEM"), VBR: load("VBR"), GLD: load("GLD"), IRX: load("%5EIRX") };
const dates = [...S.SPY.keys()].filter((d) => d >= "2005-01-01").sort();

// serie "mondo": VT quando esiste, prima 55% SPY + 45% EFA
function chain(get) {
	const out = []; let v = 100, prev = null;
	for (const d of dates) { const r = prev ? get(d, prev) : 0; v *= 1 + r; out.push(v); prev = d; }
	return out;
}
const ret = (s, k, d, p) => { const x = S[s].get(d), y = S[s].get(p); return x && y ? x[k] / y[k] - 1 : null; };
const worldR = (k) => (d, p) => { const v = ret("VT", k, d, p); if (v !== null) return v; return 0.55 * (ret("SPY", k, d, p) ?? 0) + 0.45 * (ret("EFA", k, d, p) ?? 0); };
const simple = (s, k) => (d, p) => ret(s, k, d, p) ?? 0;
const sig = { VT: chain(worldR(SIG === "adj" ? "a" : "c")), EEM: chain(simple("EEM", SIG === "adj" ? "a" : "c")), VBR: chain(simple("VBR", SIG === "adj" ? "a" : "c")), GLD: chain(simple("GLD", SIG === "adj" ? "a" : "c")) };
let lastRf = 0.03;
const rf = dates.map((d) => { const x = S.IRX.get(d); if (x) lastRf = x.c / 100; return lastRf; });
const R = { VWCE: [], XS2L: [], EIMI: [], ZPRV: [], SGLD: [], XEON: [] };
dates.forEach((d, i) => {
	const p = dates[i - 1];
	if (!p) { for (const k in R) R[k].push(0); return; }
	const spy = ret("SPY", "a", d, p) ?? 0, rd = rf[i - 1] / 252;
	R.VWCE.push(worldR("a")(d, p));
	R.XS2L.push(2 * spy - rd - 0.006 / 252); // 2x giornaliero: costo del finanziamento + TER
	R.EIMI.push(ret("EEM", "a", d, p) ?? 0);
	R.ZPRV.push(ret("VBR", "a", d, p) ?? 0);
	R.SGLD.push(ret("GLD", "a", d, p) ?? 0);
	R.XEON.push(rd - 0.001 / 252);
});

const SAT = [["EIMI", "EEM", 0.07], ["ZPRV", "VBR", 0.07], ["SGLD", "GLD", 0.06]];
function sma(a, i, n) { let s = 0; for (let k = i - n + 1; k <= i; k++) s += a[k]; return s / n; }
function vol(a, i, n) { const r = []; for (let k = i - n + 1; k <= i; k++) r.push(Math.log(a[k] / a[k - 1])); const m = r.reduce((x, y) => x + y, 0) / n; return Math.sqrt(r.reduce((x, y) => x + (y - m) ** 2, 0) / (n - 1) * 252); }

export function run(set, from = "2006-01-01") {
	const s = { tv: 18, max: 1.5, off: 0.3, thr: 2, min: 200, dthr: 20, dadd: 10, dmax: 1, ...set };
	const i0 = dates.findIndex((d) => d >= from);
	let val = { VWCE: 0, XS2L: 0, EIMI: 0, ZPRV: 0, SGLD: 0, XEON: 0 }, cash = 10000;
	let prevT = {}, peak = 0, lvl = 0, first = true;
	const eq = [];
	for (let i = i0; i < dates.length; i++) {
		if (!first) for (const k in val) val[k] *= 1 + R[k][i];
		peak = Math.max(peak, sig.VT[i]);
		const fri = i === dates.length - 1 || new Date(dates[i + 1] + "T00:00:00Z").getUTCDay() < new Date(dates[i] + "T00:00:00Z").getUTCDay() || first;
		if (fri) {
			const T = {};
			for (const k of ["VT", "EEM", "VBR", "GLD"]) {
				const p = sig[k][i], m = sma(sig[k], i, 200);
				T[k] = prevT[k] === true ? p >= m * 0.99 : prevT[k] === false ? p > m * 1.01 : p > m;
			}
			prevT = T;
			let E = Math.min(s.max, s.tv / 100 / vol(sig.VT, i, 60)); if (!T.VT) E = Math.min(E, s.off); E = Math.max(0, E);
			const w = { VWCE: 0, XS2L: 0, EIMI: 0, ZPRV: 0, SGLD: 0, XEON: 0 };
			if (E <= 1) w.VWCE = 0.8 * E; else { w.XS2L = 0.8 * (E - 1); w.VWCE = 0.8 * (2 - E); }
			for (const [id, px, ww] of SAT) w[id] = T[px] ? ww : 0;
			const dd = sig.VT[i] / peak - 1;
			if (dd > -0.05) lvl = 0; else if (s.dmax > 0) lvl = Math.max(lvl, Math.min(Math.floor(-dd / (s.dthr / 100) + 1e-9), s.dmax));
			const used = () => Object.keys(w).filter((k) => k !== "XEON").reduce((a, k) => a + w[k], 0);
			if (lvl > 0) w.VWCE += Math.min(lvl * s.dadd / 100, Math.max(0, 1 - used()));
			w.XEON = Math.max(0, 1 - used());
			const tot = cash + Object.values(val).reduce((a, b) => a + b, 0);
			const band = Math.max(s.thr / 100 * tot, s.min * tot / 10000 * 0 + s.min);
			for (const k in val) {
				const d = w[k] * tot - val[k];
				if (Math.abs(d) >= band) { val[k] += d; cash -= d + Math.abs(d) * 0.001; }
			}
			// la liquidità residua rende come XEON
			first = false;
		}
		cash *= 1 + R.XEON[i] * (first ? 0 : 1);
		eq.push([dates[i], cash + Object.values(val).reduce((a, b) => a + b, 0)]);
	}
	return eq;
}
export function stats(eq) {
	const v0 = eq[0][1], v1 = eq[eq.length - 1][1];
	const yrs = (Date.parse(eq[eq.length - 1][0]) - Date.parse(eq[0][0])) / 365.25 / 864e5;
	let pk = 0, mdd = 0; for (const [, v] of eq) { pk = Math.max(pk, v); mdd = Math.min(mdd, v / pk - 1); }
	const ye = new Map(); let prevEnd = v0;
	for (const [d, v] of eq) ye.set(d.slice(0, 4), v);
	let worst = 0; for (const [, v] of ye) { worst = Math.min(worst, v / prevEnd - 1); prevEnd = v; }
	return { cagr: (v1 / v0) ** (1 / yrs) - 1, mdd, worst, final: v1 / v0 };
}

if (process.argv[4] === "check") {
	for (const [n, set] of [["18/1.5", {}], ["26/2", { tv: 26, max: 2 }]]) {
		const st = stats(run(set));
		console.log(SIG, n, (st.cagr * 100).toFixed(1) + "%", (st.mdd * 100).toFixed(1) + "%", "worst", (st.worst * 100).toFixed(1) + "%", "x" + st.final.toFixed(2));
	}
}
