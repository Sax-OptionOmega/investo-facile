// Modular Dual Momentum (Antonacci; script ModularDualMomentum.R) a confronto con gli 11 livelli.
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
const T = ["SPY", "EFA", "EEM", "VBR", "GLD", "TLT", "IEF", "SHY", "DBC", "LQD", "AGG", "VT", "CWI", "IGSB", "HYG", "VWEHX", "VFSTX"];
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
let COST=0.001;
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
			val -= traded * COST;
			pos = {}; for (const k in w2) pos[k] = w2[k] * val;
		}
		eq.push([dates[i], Object.values(pos).reduce((a, b) => a + b, 0) || val]);
	}
	return eq;
}
const fixed = (w) => sim(() => w, isMonthEnd);

function st(eq) {
	const s = cur.stats(eq); const vals = eq.map((x) => x[1]);
	const dr = vals.slice(1).map((v, i) => v / vals[i] - 1); const m = dr.reduce((a, b) => a + b, 0) / dr.length;
	const vol = Math.sqrt(dr.reduce((a, b) => a + (b - m) ** 2, 0) / dr.length * 252);
	const yr = (y) => { const a = eq.filter((x) => x[0].startsWith(String(y))); const p = eq.filter((x) => x[0] < String(y)); return (a.at(-1)[1] / (p.length ? p.at(-1)[1] : a[0][1]) - 1); };
	const rfAvg = 0.0145;
	return { cagr: +(s.cagr * 100).toFixed(1), mdd: +(s.mdd * 100).toFixed(1), worst: +(s.worst * 100).toFixed(1), vol: +(vol * 100).toFixed(1), sharpe: +((s.cagr - rfAvg) / vol).toFixed(2), x: +s.final.toFixed(2), y2008: +(yr(2008) * 100).toFixed(1), y2022: +(yr(2022) * 100).toFixed(1) };
}
// Componenti tattiche: pesi calcolati solo alla loro data di decisione (fine mese o fine settimana) e poi tenuti fermi.
function gtaaW(i){const w={};for(const k of ["SPY","EFA","IEF","DBC","GLD"]){const ok=hasHist(k,i,210)&&IDX[k][i]>sma(k,i,210);w[ok?k:"CASH"]=(w[ok?k:"CASH"]||0)+.2}return w}
function vaaW(i){const m13612=(k)=>(12*mret(k,i,1)+4*mret(k,i,3)+2*mret(k,i,6)+mret(k,i,12))/19;const off=["SPY","EFA","EEM","AGG"],def=["LQD","IEF","SHY"];
 if(!off.every((k)=>hasHist(k,i,260)))return{SHY:1};const sc=off.map((k)=>[k,m13612(k)]);
 if(sc.every(([,x])=>x>0))return{[sc.sort((a,b)=>b[1]-a[1])[0][0]]:1};return{[def.map((k)=>[k,m13612(k)]).sort((a,b)=>b[1]-a[1])[0][0]]:1}}
function lrsW(i){return hasHist("SPY",i,200)&&IDX.SPY[i]>sma("SPY",i,200)?{SPX2:1}:{CASH:1}}
const PPW={SPY:.25,TLT:.25,GLD:.25,SHY:.25};
function blend(parts){ // parts: [[peso, "gtaa"|"vaa"|"lrs"|"pp"], ...]
 const cache={};
 return sim((i)=>{const w={};for(const [a,id] of parts){
  if(id==="pp")cache.pp=PPW;
  else if(id==="lrs"){if(isWeekEnd(i)||!cache.lrs)cache.lrs=lrsW(i)}
  else if(isMonthEnd(i)||!cache[id])cache[id]=id==="gtaa"?gtaaW(i):vaaW(i);
  for(const k in cache[id])w[k]=(w[k]||0)+a*cache[id][k]}return w},(i)=>isWeekEnd(i)||isMonthEnd(i));
}
const LV=[[[.75,"gtaa"],[.25,"pp"]],[[.5,"gtaa"],[.5,"vaa"]],[[.25,"gtaa"],[.75,"vaa"]],[[.25,"pp"],[.25,"gtaa"],[.25,"vaa"],[.25,"lrs"]],[[.34,"gtaa"],[.33,"vaa"],[.33,"lrs"]],[[.8,"vaa"],[.2,"lrs"]],[[.65,"vaa"],[.35,"lrs"]],[[.5,"vaa"],[.5,"lrs"]],[[.35,"vaa"],[.65,"lrs"]],[[.2,"vaa"],[.8,"lrs"]],[[1,"lrs"]]];
const eqs=LV.map(blend);
const world=sim(()=>({WORLD:1}),isMonthEnd),spy=sim(()=>({SPY:1}),isMonthEnd);
const stats=eqs.map(st).concat([st(world),st(spy)]);
console.log(JSON.stringify(stats.map(s=>[s.cagr,s.mdd,s.worst,s.x,s.y2008,s.y2022])));
const me=(eq)=>eq.filter((x,i,a)=>i===a.length-1||x[0].slice(5,7)!==a[i+1][0].slice(5,7));
const q=(eq)=>me(eq).filter((x,i,a)=>["03","06","09","12"].includes(x[0].slice(5,7))||i===a.length-1);
const ddm=(eq)=>{let pk=0;const out=[];const m=new Set(me(eq).map(x=>x[0]));let worst=0,cur=null;for(const [d,v] of eq){pk=Math.max(pk,v);const dd=v/pk-1;const mo=d.slice(0,7);if(cur!==mo){if(cur!==null)out.push(+(worst*100).toFixed(1));cur=mo;worst=0}worst=Math.min(worst,dd)}out.push(+(worst*100).toFixed(1));return out};

// ---- Modular Dual Momentum
const TY=(()=>{const j=JSON.parse(fs.readFileSync(`${DIR}/%5ETYX.json`,"utf8")).chart.result[0];const m=new Map();j.timestamp.forEach((t,i)=>{const c=j.indicators.quote[0].close[i];if(c!=null)m.set(new Date((t+j.meta.gmtoffset)*1000).toISOString().slice(0,10),c/100)});let l=.045;return dates.map(d=>m.has(d)?(l=m.get(d)):l)})();
// ETF originali; prima della quotazione (2007) fondi equivalenti
R.XUS=dates.map((d,i)=>R.CWI[i]??R.INTL[i]);R.HY=dates.map((d,i)=>R.HYG[i]??R.VWEHX[i]);R.SC=dates.map((d,i)=>R.IGSB[i]??R.VFSTX[i]);
R.TYX=dates.map((d,i)=>i?TY[i-1]/252:0);
for(const k of ["XUS","HY","SC","CASH"]){let v=100;IDX[k]=R[k].map(r=>v*=1+(r??0))}
const ends=dates.map((d,i)=>i).filter(isMonthEnd);
const r12=(k,i)=>{const p=ends.indexOf(i);const j=p>=12?ends[p-12]:0;return IDX[k][i]/IDX[k][j]-1};
const log=[];
function mdm(i,hurdle,safe){const w={};for(const [share,a,b] of [[.6,"SPY","XUS"],[.4,"HY","SC"]]){const ra=r12(a,i),rb=r12(b,i),h=hurdle==="tyx"?TY[i]:r12("CASH",i);const best=ra>=rb?a:b,m=Math.max(ra,rb);const k=m>h?best:safe;w[k]=(w[k]||0)+share}return w}
function runM(hurdle,safe,cost,from){COST=cost;let last=null;const e=sim((i)=>{if(isMonthEnd(i)||!last){let j=i;if(!isMonthEnd(i))while(!isMonthEnd(--j));last=mdm(j,hurdle,safe)}return last},isMonthEnd,from);COST=.001;return e}
const cut=(eq,from)=>{const a=eq.filter(x=>x[0]>=from);return a.map(x=>[x[0],x[1]/a[0][1]*10000])};
const rows=(from)=>{const M=[["MDM script (30 anni come cassa, 0 costi)",runM("tyx","TYX",0,from)],["MDM reale (soglia 30 anni, XEON, costi)",runM("tyx","CASH",.001,from)],["MDM Antonacci (soglia T-bill, costi)",runM("bil","CASH",.001,from)],["60/40 fisso stessi ETF",sim(()=>({SPY:.3,XUS:.3,HY:.2,SC:.2}),isMonthEnd,from)]];
 eqs.forEach((e,i)=>M.push(["Livello "+(i+1),cut(e,from)]));M.push(["S&P 500",cut(spy,from)]);
 return M};
const mm=(eq)=>{const m=me(eq);let pk=0,w=0;for(const [,v] of m){pk=Math.max(pk,v);w=Math.min(w,v/pk-1)}return +(w*100).toFixed(1)};
const span=(eq,a,b)=>{const x=eq.filter(e=>e[0]>=a&&e[0]<=b);const y=(new Date(x.at(-1)[0])-new Date(x[0][0]))/31557600000;return +(((x.at(-1)[1]/x[0][1])**(1/y)-1)*100).toFixed(1)};
for(const from of ["2006-01-01","2008-05-01"]){console.log("\n== da",from);for(const [n,e] of rows(from)){const s=st(e);console.log(n.padEnd(42),"cagr",s.cagr,"mdd",s.mdd,"mddMese",mm(e),"anno-",s.worst,"vol",s.vol,"sh",s.sharpe,"x",s.x,"2008",s.y2008,"2022",s.y2022,"| 06-15",span(e,from,"2015-12-31"),"16-26",span(e,"2015-12-31","2026-12-31"))}}
// miscele: serve ad alzare la frontiera?
const M=runM("bil","CASH",.001),M2=runM("tyx","CASH",.001);
const mix=(a,b,w)=>{let va=w,vb=1-w,pa=a[0][1],pb=b[0][1];const o=[];a.forEach((x,i)=>{va*=x[1]/pa;vb*=b[i][1]/pb;pa=x[1];pb=b[i][1];const t=va+vb;o.push([x[0],t*10000]);if(i+1<a.length&&a[i+1][0].slice(5,7)!==x[0].slice(5,7)){va=t*w;vb=t*(1-w)}});return o};
console.log("\n== livello + 25% MDM (T-bill)");eqs.forEach((e,i)=>{const a=st(e),b=st(mix(M,e,.25)),c=st(mix(M,e,.5));console.log("L"+(i+1),a.cagr,a.mdd,"->25%",b.cagr,b.mdd,"->50%",c.cagr,c.mdd)});
const cnt={};for(let i of ends.filter(i=>dates[i]>="2006-01-01"))for(const k in mdm(i,"bil","CASH"))cnt[k]=(cnt[k]||0)+1;console.log(cnt,ends.length);
console.log("oggi",mdm(N-1,"bil","CASH"),mdm(N-1,"tyx","CASH"),["SPY","XUS","HY","SC","CASH"].map(k=>k+" "+(r12(k,N-1)*100).toFixed(1)).join(" "),"TYX",TY[N-1]);
