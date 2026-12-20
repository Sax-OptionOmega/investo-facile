// Livelli con SPY-TLT (Universal Investment Strategy, 72 giorni, volatilita'^2.5) nei livelli alti: statistiche e curve per app/index.html.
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
const T = ["SPY", "EFA", "EEM", "VBR", "GLD", "TLT", "IEF", "SHY", "DBC", "LQD", "AGG", "VT", "CWI", "IGSB", "HYG", "VWEHX", "VFSTX", "VTI", "ICF"];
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
const sd=(a)=>{const m=a.reduce((x,y)=>x+y,0)/a.length;return Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/(a.length-1))};
// ---- SPY-TLT: 21 miscele, massimo (rendimento annualizzato a L giorni) / volatilita'^f
const CF=[];for(let c=0;c<=20;c++){const ws=c*.05;let a=ws,b=1-ws,v=1;const eq=[1],r=[0];for(let i=1;i<N;i++){a*=1+(R.SPY[i]??0);b*=1+(R.TLT[i]??0);const t=a+b;r.push(t/v-1);v=t;eq.push(v);if(isMonthEnd(i)){a=v*ws;b=v*(1-ws)}}CF.push({ws,eq,r})}
const uis=(L=60,f=2.5)=>(i)=>{let best=-1e99,w=0;for(const c of CF){const x=((c.eq[i]/c.eq[i-L])**(252/L)-1)/(sd(c.r.slice(i-L+1,i+1))*Math.sqrt(252))**f;if(x>best){best=x;w=c.ws}}return {SPY:w,TLT:1-w}};
function blend(parts){ // parts: [[peso, "gtaa"|"vaa"|"lrs"|"pp"], ...]
 const cache={};
 return sim((i)=>{const w={};for(const [a,id] of parts){
  if(id==="pp")cache.pp=PPW;
  else if(id==="uis"){if(isMonthEnd(i)||!cache.uis)cache.uis=uis(72)(i)}
  else if(id==="lrs"){if(isWeekEnd(i)||!cache.lrs)cache.lrs=lrsW(i)}
  else if(isMonthEnd(i)||!cache[id])cache[id]=id==="gtaa"?gtaaW(i):vaaW(i);
  for(const k in cache[id])w[k]=(w[k]||0)+a*cache[id][k]}return w},(i)=>isWeekEnd(i)||isMonthEnd(i));
}
const LV=[[[.75,"gtaa"],[.25,"pp"]],[[.5,"gtaa"],[.5,"vaa"]],[[.25,"gtaa"],[.75,"vaa"]],[[.25,"pp"],[.25,"gtaa"],[.25,"vaa"],[.25,"lrs"]],[[.34,"gtaa"],[.33,"vaa"],[.33,"lrs"]],[[.55,"vaa"],[.25,"uis"],[.2,"lrs"]],[[.4,"vaa"],[.25,"uis"],[.35,"lrs"]],[[.3,"vaa"],[.25,"uis"],[.45,"lrs"]],[[.2,"vaa"],[.25,"uis"],[.55,"lrs"]],[[.1,"vaa"],[.25,"uis"],[.65,"lrs"]],[[.25,"uis"],[.75,"lrs"]]];
const eqs=LV.map(blend);
const world=sim(()=>({WORLD:1}),isMonthEnd),spy=sim(()=>({SPY:1}),isMonthEnd);
const stats=eqs.map(st).concat([st(world),st(spy)]);
console.log(JSON.stringify(stats.map(s=>[s.cagr,s.mdd,s.worst,s.x,s.y2008,s.y2022])));
const me=(eq)=>eq.filter((x,i,a)=>i===a.length-1||x[0].slice(5,7)!==a[i+1][0].slice(5,7));
const q=(eq)=>me(eq).filter((x,i,a)=>["03","06","09","12"].includes(x[0].slice(5,7))||i===a.length-1);
const ddm=(eq)=>{let pk=0;const out=[];const m=new Set(me(eq).map(x=>x[0]));let worst=0,cur=null;for(const [d,v] of eq){pk=Math.max(pk,v);const dd=v/pk-1;const mo=d.slice(0,7);if(cur!==mo){if(cur!==null)out.push(+(worst*100).toFixed(1));cur=mo;worst=0}worst=Math.min(worst,dd)}out.push(+(worst*100).toFixed(1));return out};



const pick={l1:eqs[0],l5:eqs[4],l8:eqs[7],l11:eqs[10],world,spy};
const Q={x:q(world).map(x=>x[0].slice(0,7))};for(const k in pick)Q[k]=q(pick[k]).map(x=>Math.round(x[1]));
const DD={x:[...new Set(world.map(x=>x[0].slice(0,7)))]};for(const k of ["l1","l5","l11","world"])DD[k]=ddm(pick[k]);
// Curve mensili degli ultimi 20 anni (base 1000) per il grafico piccolo del riquadro Rischio
const last20=(eq)=>{const m=me(eq).slice(-241);return m.map(x=>Math.round(x[1]/m[0][1]*1000))};
const bond=sim(()=>({IEF:1}),isMonthEnd); // solo obbligazioni a medio termine
const M={from:me(spy).slice(-241)[0][0],to:spy.at(-1)[0],spy:last20(spy),bond:last20(bond),lv:eqs.map(last20)};
const stat=eqs.map(st);
fs.writeFileSync("livelli.json",JSON.stringify({stat,btd:{q:Q,dd:DD},mini:M}));
stat.forEach((s,i)=>console.log("L"+(i+1),JSON.stringify(s)));
let ok=true;for(let i=1;i<11;i++)if(!(stat[i].cagr>stat[i-1].cagr&&stat[i].mdd<stat[i-1].mdd))ok=false;console.log("monotoni:",ok);
// riferimento per il test della funzione uisPick dell'app: scelta SPY a ogni fine mese
fs.writeFileSync("uisref.json",JSON.stringify({d:dates,spy:IDX.SPY,tlt:IDX.TLT,w:dates.map((d,i)=>i>400&&isMonthEnd(i)?[i,uis(72)(i).SPY]:0).filter(Boolean)}));
