// Backtest di 10 portafogli dalla letteratura SSRN + la strategia attuale dell'app.
import fs from "fs";
process.argv[2] = "data";
const cur = await import("./bt.mjs");
const DIR = "data";
function load(t) {
	const j = JSON.parse(fs.readFileSync(`${DIR}/${t}.json`, "utf8")).chart.result[0];
	const off = j.meta.gmtoffset || 0, q = j.indicators.quote[0].close, a = j.indicators.adjclose ? j.indicators.adjclose[0].adjclose : q;
	const m = new Map();
	j.timestamp.forEach((ts, i) => { if (q[i] > 0 && a[i] > 0) m.set(new Date((ts + off) * 1000).toISOString().slice(0, 10), a[i]); });
	return m;
}
const T = ["SPY", "EFA", "EEM", "VBR", "GLD", "TLT", "IEF", "SHY", "DBC", "LQD", "AGG", "VT"];
const S = Object.fromEntries(T.map((t) => [t, load(t)]));
const IRX = (() => { const j = JSON.parse(fs.readFileSync(`${DIR}/%5EIRX.json`, "utf8")).chart.result[0]; const m = new Map(); j.timestamp.forEach((ts, i) => { const c = j.indicators.quote[0].close[i]; if (c != null) m.set(new Date((ts + j.meta.gmtoffset) * 1000).toISOString().slice(0, 10), c / 100); }); return m; })();
const dates = [...S.SPY.keys()].filter((d) => d >= "2005-01-01").sort();
const N = dates.length;
let lr = 0.03; const rf = dates.map((d) => (IRX.has(d) ? (lr = IRX.get(d)) : lr));
// rendimenti giornalieri (null = asset non ancora quotato)
const R = {};
for (const t of T) R[t] = dates.map((d, i) => { const p = dates[i - 1]; if (!p) return null; const x = S[t].get(d), y = S[t].get(p); return x && y ? x / y - 1 : null; });
R.WORLD = dates.map((d, i) => R.VT[i] ?? (R.SPY[i] === null ? null : 0.55 * R.SPY[i] + 0.45 * (R.EFA[i] ?? 0)));
R.CASH = dates.map((d, i) => (i ? rf[i - 1] / 252 : 0));
R.INTL = dates.map((d, i) => (R.EFA[i] === null ? null : 0.82 * R.EFA[i] + 0.18 * (R.EEM[i] ?? R.EFA[i]))); // 67% estero: sviluppati + emergenti
R.SPX2 = dates.map((d, i) => (R.SPY[i] === null ? null : 2 * R.SPY[i] - rf[i - 1] / 252 - 0.006 / 252)); // XS2L
// indice di prezzo (total return) per segnali
const IDX = {};
for (const k in R) { let v = 100; IDX[k] = R[k].map((r) => (v *= 1 + (r ?? 0))); }
const avail = (k, i) => R[k][i] !== null;
const isMonthEnd = (i) => i === N - 1 || dates[i + 1].slice(5, 7) !== dates[i].slice(5, 7);
const isWeekEnd = (i) => i === N - 1 || new Date(dates[i + 1]).getUTCDay() < new Date(dates[i]).getUTCDay();
const sma = (k, i, n) => { let s = 0; for (let j = i - n + 1; j <= i; j++) s += IDX[k][j]; return s / n; };
// prezzo a fine mese m mesi fa (approssimato con 21 sedute)
const mret = (k, i, m) => IDX[k][i] / IDX[k][Math.max(0, i - 21 * m)] - 1;
const hasHist = (k, i, n) => i - n >= 0 && R[k][i - n + 1] !== null && avail(k, i);

// motore generico: weightsFn(i) -> pesi; rebalance quando when(i)
function sim(weightsFn, when, from = "2006-01-01") {
	const i0 = dates.findIndex((d) => d >= from);
	let pos = {}, val = 10000; const eq = [];
	for (let i = i0; i < N; i++) {
		if (i > i0) { let v = 0; for (const k in pos) { pos[k] *= 1 + (R[k][i] ?? R.CASH[i]); v += pos[k]; } val = v; }
		if (i === i0 || when(i)) {
			let w = weightsFn(i);
			// asset non ancora disponibili -> liquidità
			const w2 = {}; let miss = 0;
			for (const k in w) { if (w[k] && avail(k, i)) w2[k] = (w2[k] || 0) + w[k]; else miss += w[k] || 0; }
			if (miss) w2.CASH = (w2.CASH || 0) + miss;
			const keys = new Set([...Object.keys(pos), ...Object.keys(w2)]);
			let traded = 0; for (const k of keys) traded += Math.abs((w2[k] || 0) * val - (pos[k] || 0));
			val -= traded * 0.001;
			pos = {}; for (const k in w2) pos[k] = w2[k] * val;
		}
		eq.push([dates[i], Object.values(pos).reduce((a, b) => a + b, 0) || val]);
	}
	return eq;
}
const fixed = (w) => sim(() => w, isMonthEnd);

const P = [];
P.push({ id: "pp", name: "Permanent Portfolio", ref: "Browne (1981); analizzato in Harvey et al., SSRN 3813202", eq: fixed({ SPY: .25, TLT: .25, GLD: .25, SHY: .25 }) });
P.push({ id: "gb", name: "Golden Butterfly", ref: "Tyler; studi su portafogli 'all-season'", eq: fixed({ SPY: .2, VBR: .2, TLT: .2, SHY: .2, GLD: .2 }) });
P.push({ id: "aw", name: "All Weather (risk parity semplificato)", ref: "Bridgewater; Asness-Frazzini-Pedersen, SSRN 1998405", eq: fixed({ WORLD: .3, TLT: .4, IEF: .15, GLD: .075, DBC: .075 }) });
P.push({ id: "gtaa", name: "GTAA 5 di Faber (media 10 mesi)", ref: "Faber, SSRN 962461; aggiornato Gabriel-Pagani-Zarattini, SSRN 5230603", eq: sim((i) => {
	const w = {}; for (const k of ["SPY", "EFA", "IEF", "DBC", "GLD"]) { const ok = hasHist(k, i, 210) && IDX[k][i] > sma(k, i, 210); w[ok ? k : "CASH"] = (w[ok ? k : "CASH"] || 0) + .2; } return w; }, isMonthEnd) });
P.push({ id: "6040", name: "60/40 globale", ref: "riferimento classico; Anarkulova et al., SSRN 4590406", eq: fixed({ WORLD: .6, IEF: .4 }) });
P.push({ id: "vaa", name: "Vigilant Asset Allocation G4", ref: "Keller-Keuning, SSRN 3002624", eq: sim((i) => {
	const m13612 = (k) => (12 * mret(k, i, 1) + 4 * mret(k, i, 3) + 2 * mret(k, i, 6) + mret(k, i, 12)) / 19;
	const off = ["SPY", "EFA", "EEM", "AGG"], def = ["LQD", "IEF", "SHY"];
	if (!off.every((k) => hasHist(k, i, 260))) return { SHY: 1 };
	const sc = off.map((k) => [k, m13612(k)]);
	if (sc.every(([, s]) => s > 0)) return { [sc.sort((a, b) => b[1] - a[1])[0][0]]: 1 };
	return { [def.map((k) => [k, m13612(k)]).sort((a, b) => b[1] - a[1])[0][0]]: 1 }; }, isMonthEnd) });
P.push({ id: "gem", name: "Global Equity Momentum (dual momentum)", ref: "Antonacci, SSRN 2042750", eq: sim((i) => {
	if (!hasHist("SPY", i, 260)) return { IEF: 1 };
	const us = mret("SPY", i, 12), ex = mret("EFA", i, 12), bill = mret("CASH", i, 12);
	if (Math.max(us, ex) <= bill) return { IEF: 1 }; return us >= ex ? { SPY: 1 } : { EFA: 1 }; }, isMonthEnd) });
P.push({ id: "app", name: "Strategia attuale dell'app (livello 5)", ref: "volatility targeting (Moreira-Muir) + trend 200 gg", eq: cur.run({}) });
P.push({ id: "eq100", name: "100% azioni: 33% USA + 67% estero", ref: "Anarkulova-Cederburg-O'Doherty, SSRN 4590406", eq: fixed({ SPY: .33, INTL: .67 }) });
P.push({ id: "ntsx", name: "Return stacking 90/55", ref: "Gordillo-Butler-Hoffstein, 'Return Stacking'", eq: fixed({ SPX2: .45, IEF: .55 }) });
P.push({ id: "lrs", name: "Leva 2x S&P 500 con media 200 gg", ref: "Gayed-Bilello, 'Leverage for the Long Run', SSRN 2741701", eq: sim((i) => (hasHist("SPY", i, 200) && IDX.SPY[i] > sma("SPY", i, 200) ? { SPX2: 1 } : { CASH: 1 }), isWeekEnd) });
// riferimenti
const REF = [{ id: "world", name: "Azionario mondiale compra e tieni", eq: fixed({ WORLD: 1 }) }, { id: "spy", name: "S&P 500 compra e tieni", eq: fixed({ SPY: 1 }) }];

function st(eq) {
	const s = cur.stats(eq); const vals = eq.map((x) => x[1]);
	const dr = vals.slice(1).map((v, i) => v / vals[i] - 1); const m = dr.reduce((a, b) => a + b, 0) / dr.length;
	const vol = Math.sqrt(dr.reduce((a, b) => a + (b - m) ** 2, 0) / dr.length * 252);
	const yr = (y) => { const a = eq.filter((x) => x[0].startsWith(String(y))); const p = eq.filter((x) => x[0] < String(y)); return (a.at(-1)[1] / (p.length ? p.at(-1)[1] : a[0][1]) - 1); };
	const rfAvg = 0.0145;
	return { cagr: +(s.cagr * 100).toFixed(1), mdd: +(s.mdd * 100).toFixed(1), worst: +(s.worst * 100).toFixed(1), vol: +(vol * 100).toFixed(1), sharpe: +((s.cagr - rfAvg) / vol).toFixed(2), x: +s.final.toFixed(2), y2008: +(yr(2008) * 100).toFixed(1), y2022: +(yr(2022) * 100).toFixed(1) };
}
const out = P.map((p) => ({ id: p.id, name: p.name, ref: p.ref, ...st(p.eq), curve: p.eq.filter((x, i, a) => i === a.length - 1 || x[0].slice(5, 7) !== a[i + 1][0].slice(5, 7)).map((x) => Math.round(x[1])) }));
const ref = REF.map((p) => ({ id: p.id, name: p.name, ...st(p.eq) }));
out.sort((a, b) => b.mdd - a.mdd);
console.log("rischio | portafoglio | CAGR | MDD | anno peggiore | vol | Sharpe | x | 2008 | 2022");
out.forEach((p, i) => console.log(i + 1, "|", p.name, "|", p.cagr, "|", p.mdd, "|", p.worst, "|", p.vol, "|", p.sharpe, "|", p.x, "|", p.y2008, "|", p.y2022));
ref.forEach((p) => console.log("rif |", p.name, "|", p.cagr, "|", p.mdd, "|", p.worst, "|", p.vol, "|", p.sharpe, "|", p.x, "|", p.y2008, "|", p.y2022));
fs.writeFileSync("portfolios.json", JSON.stringify({ out, ref, months: P[0].eq.filter((x, i, a) => i === a.length - 1 || x[0].slice(5, 7) !== a[i + 1][0].slice(5, 7)).map((x) => x[0].slice(0, 7)) }));
