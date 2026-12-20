// Percentile Channels di Varadi (TAA Varaldi.R) e SPY-TLT Universal Investment Strategy (SPY-TLT.R) a confronto con gli 11 livelli.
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


const cut=(eq,from)=>{const a=eq.filter(x=>x[0]>=from);return a.map(x=>[x[0],x[1]/a[0][1]*10000])};
const span=(eq,a,b)=>{const x=eq.filter(e=>e[0]>=a&&e[0]<=b);const y=(new Date(x.at(-1)[0])-new Date(x[0][0]))/31557600000;return +(((x.at(-1)[1]/x[0][1])**(1/y)-1)*100).toFixed(1)};
const mm=(eq)=>{let pk=0,w=0;for(const [,v] of me(eq)){pk=Math.max(pk,v);w=Math.min(w,v/pk-1)}return +(w*100).toFixed(1)};
const sd=(a)=>{const m=a.reduce((x,y)=>x+y,0)/a.length;return Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/(a.length-1))};
// esegue pesi decisi a fine mese; lag=1 -> ordini il giorno dopo; pesi lasciati liberi di muoversi nel mese
function monthly(W,{cost=.001,from="2006-01-01",lag=0}={}){COST=cost;const when=i=>isMonthEnd(i-lag);const e=sim(i=>{let j=i-lag;while(!isMonthEnd(j)||(j===N-1&&!when(i)))j--;return W(j)},when,from);COST=.001;return e}

// ---- Varadi: canali percentili 60/120/180/252, 25%-75%
const VA=["LQD","DBC","VTI","ICF"],comp={};
const quant=(a,p)=>{const h=(a.length-1)*p,l=Math.floor(h);return a[l]+(h-l)*((a[l+1]??a[l])-a[l])};
for(const k of VA){const f=R[k].findIndex(x=>x!==null);comp[k]=new Array(N).fill(0);
 for(const n of [60,120,180,252]){let pos=0;for(let i=f+n-1;i<N;i++){const w=IDX[k].slice(i-n+1,i+1).sort((a,b)=>a-b),u=quant(w,.75),l=quant(w,.25),p=IDX[k][i],q=IDX[k][i-1];if(p>u&&q<u)pos=1;else if(p<l&&q>l)pos=-1;comp[k][i]+=pos/4}}}
const varadi=(rp,safe="SHY")=>(i)=>{const v={};let t=0;for(const k of VA){v[k]=comp[k][i]/(rp?sd(R[k].slice(i-19,i+1).map(x=>x??0))||1:1);t+=Math.abs(v[k])}const w={};let s=0;if(t)for(const k of VA)if(v[k]>0){w[k]=v[k]/t;s+=w[k]}w[safe]=1-s;return w};

// ---- SPY-TLT: 21 miscele, massimo (rendimento annualizzato a L giorni) / volatilita'^f
const CF=[];for(let c=0;c<=20;c++){const ws=c*.05;let a=ws,b=1-ws,v=1;const eq=[1],r=[0];for(let i=1;i<N;i++){a*=1+(R.SPY[i]??0);b*=1+(R.TLT[i]??0);const t=a+b;r.push(t/v-1);v=t;eq.push(v);if(isMonthEnd(i)){a=v*ws;b=v*(1-ws)}}CF.push({ws,eq,r})}
const uis=(L=60,f=2.5)=>(i)=>{let best=-1e99,w=0;for(const c of CF){const x=((c.eq[i]/c.eq[i-L])**(252/L)-1)/(sd(c.r.slice(i-L+1,i+1))*Math.sqrt(252))**f;if(x>best){best=x;w=c.ws}}return {SPY:w,TLT:1-w}};
const show=(n,e)=>{const s=st(e);console.log(n.padEnd(40),"cagr",s.cagr,"mdd",s.mdd,"mese",mm(e),"anno-",s.worst,"vol",s.vol,"sh",s.sharpe,"x",s.x,"2008",s.y2008,"2022",s.y2022,"| 06-15",span(e,e[0][0],"2015-12-31"),"16-26",span(e,"2015-12-31","2026-12-31"))};
for(const from of ["2006-01-01","2007-03-01"]){console.log("\n== da",from);
 show("Varadi rischio (script, 0 costi)",monthly(varadi(true),{cost:0,from}));show("Varadi rischio (costi)",monthly(varadi(true),{from}));show("Varadi pesi uguali (costi)",monthly(varadi(false),{from}));
 show("SPY-TLT 60/2.5 (script, 0 costi)",monthly(uis(),{cost:0,from}));show("SPY-TLT 60/2.5 (costi)",monthly(uis(),{from}));show("SPY-TLT 72/2.5 paper (costi)",monthly(uis(72),{from}));
 show("60/40 fisso SPY-TLT",monthly(()=>({SPY:.6,TLT:.4}),{from}));
 eqs.forEach((e,i)=>show("Livello "+(i+1),cut(e,from)));show("S&P 500",cut(spy,from))}
console.log("\n== robustezza: ordini il giorno dopo");show("Varadi rischio",monthly(varadi(true),{lag:1}));show("SPY-TLT 60",monthly(uis(),{lag:1}));show("SPY-TLT 72",monthly(uis(72),{lag:1}));
console.log("\n== SPY-TLT, altri parametri (cagr/mdd)");for(const f of [0,1,2,2.5,3]){console.log("f",f,[40,50,60,72,84,100,120,150].map(L=>{const s=st(monthly(uis(L,f)));return L+":"+s.cagr+"/"+s.mdd}).join("  "))}
const F=eqs.map(e=>{const s=st(e);return[-s.mdd,s.cagr]});const front=(d)=>{if(d<=F[0][0])return F[0][1]*d/F[0][0];for(let i=1;i<F.length;i++)if(d<=F[i][0]){const[a,b]=F[i-1],[c,e]=F[i];return b+(e-b)*(d-a)/(c-a)}return F.at(-1)[1]};
const mix=(a,b,w)=>{let va=w,vb=1-w,pa=a[0][1],pb=b[0][1];const o=[];a.forEach((x,i)=>{va*=x[1]/pa;vb*=b[i][1]/pb;pa=x[1];pb=b[i][1];const t=va+vb;o.push([x[0],t*10000]);if(i+1<a.length&&a[i+1][0].slice(5,7)!==x[0].slice(5,7)){va=t*w;vb=t*(1-w)}});return o};
for(const [n,S] of [["Varadi",monthly(varadi(true))],["SPY-TLT",monthly(uis())],["SPY-TLT 72",monthly(uis(72))]]){const s=st(S);console.log("\n"+n,"vs frontiera a pari perdita:",s.cagr,front(-s.mdd).toFixed(1));eqs.forEach((e,i)=>{const z=st(e);console.log("L"+(i+1),z.cagr,z.mdd,...[.25,.5].map(w=>{const m=st(mix(S,e,w));return `-> ${w*100}%: ${m.cagr} ${m.mdd} (${(m.cagr-front(-m.mdd)).toFixed(1)})`}))})}
console.log("\noggi Varadi",varadi(true)(N-1),"SPY-TLT",uis()(N-1));
for(const [n,S] of [["Varadi",monthly(varadi(true))],["SPY-TLT",monthly(uis())]]){let pk=0,pd,w=0,r;for(const [d,v] of S){if(v>pk){pk=v;pd=d}if(v/pk-1<w){w=v/pk-1;r=[pd,d,(w*100).toFixed(1)]}}console.log(n,r.join(" "));
console.log([...Array(21)].map((_,q)=>{const y=2006+q,a=S.filter(x=>x[0].startsWith(""+y)),p=S.filter(x=>x[0]<""+y);return y+":"+((a.at(-1)[1]/(p.length?p.at(-1)[1]:a[0][1])-1)*100).toFixed(0)}).join(" "))}
console.log("\n== controllo miscele 75% livello + 25% aggiunta");
const add={"SPY-TLT 60":monthly(uis()),"SPY-TLT 72":monthly(uis(72)),"SPY-TLT 100":monthly(uis(100)),"SPY-TLT 50":monthly(uis(50)),"SPY-TLT 60 +1g":monthly(uis(),{lag:1}),"60/40 fisso":monthly(()=>({SPY:.6,TLT:.4})),"TLT fisso":monthly(()=>({TLT:1})),"liquidita":monthly(()=>({CASH:1})),"Varadi uguali":monthly(varadi(false)),"Varadi rischio":monthly(varadi(true))};
for(const l of [2,4,6,8,9,10]){const e=eqs[l-1];const z=st(e);console.log(`L${l} solo`.padEnd(22),z.cagr,z.mdd,"sh",z.sharpe,"anno-",z.worst,"06-15",span(e,"2006-01-01","2015-12-31"),"16-26",span(e,"2015-12-31","2026-12-31"));for(const k in add){const x=mix(add[k],e,.25),m=st(x);console.log(("  +"+k).padEnd(22),m.cagr,m.mdd,"sh",m.sharpe,"anno-",m.worst,"06-15",span(x,"2006-01-01","2015-12-31"),"16-26",span(x,"2015-12-31","2026-12-31"),"front",(m.cagr-front(-m.mdd)).toFixed(1))}}
