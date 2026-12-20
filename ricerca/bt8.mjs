// EAA - Elastic Asset Allocation (EAA_Mod.R, identico a FAA_Mod.R) e FAA - Flexible Asset Allocation di Keller, a confronto con gli 11 livelli.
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
const T = ["SPY", "EFA", "EEM", "VBR", "GLD", "TLT", "IEF", "SHY", "DBC", "LQD", "AGG", "VT", "CWI", "IGSB", "HYG", "VWEHX", "VFSTX", "VTI", "ICF", "VNQ", "PCRIX", "VTSMX", "FDIVX", "VEIEX", "VBMFX", "VFISX", "VGSIX"];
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

// ---- SPY-TLT: 21 miscele, massimo (rendimento annualizzato a L giorni) / volatilita'^f
const CF=[];for(let c=0;c<=20;c++){const ws=c*.05;let a=ws,b=1-ws,v=1;const eq=[1],r=[0];for(let i=1;i<N;i++){a*=1+(R.SPY[i]??0);b*=1+(R.TLT[i]??0);const t=a+b;r.push(t/v-1);v=t;eq.push(v);if(isMonthEnd(i)){a=v*ws;b=v*(1-ws)}}CF.push({ws,eq,r})}
const uis=(L=60,f=2.5)=>(i)=>{let best=-1e99,w=0;for(const c of CF){const x=((c.eq[i]/c.eq[i-L])**(252/L)-1)/(sd(c.r.slice(i-L+1,i+1))*Math.sqrt(252))**f;if(x>best){best=x;w=c.ws}}return {SPY:w,TLT:1-w}};
const show=(n,e)=>{const s=st(e);console.log(n.padEnd(40),"cagr",s.cagr,"mdd",s.mdd,"mese",mm(e),"anno-",s.worst,"vol",s.vol,"sh",s.sharpe,"x",s.x,"2008",s.y2008,"2022",s.y2022,"| 06-15",span(e,e[0][0],"2015-12-31"),"16-26",span(e,"2015-12-31","2026-12-31"))};
const F=eqs.map(e=>{const s=st(e);return[-s.mdd,s.cagr]});const front=(d)=>{if(d<=F[0][0])return F[0][1]*d/F[0][0];for(let i=1;i<F.length;i++)if(d<=F[i][0]){const[a,b]=F[i-1],[c,e]=F[i];return b+(e-b)*(d-a)/(c-a)}return F.at(-1)[1]};
const mix=(a,b,w)=>{let va=w,vb=1-w,pa=a[0][1],pb=b[0][1];const o=[];a.forEach((x,i)=>{va*=x[1]/pa;vb*=b[i][1]/pb;pa=x[1];pb=b[i][1];const t=va+vb;o.push([x[0],t*10000]);if(i+1<a.length&&a[i+1][0].slice(5,7)!==x[0].slice(5,7)){va=t*w;vb=t*(1-w)}});return o};

R.COMM=dates.map((d,i)=>R.DBC[i]??R.PCRIX[i]);{let v=100;IDX.COMM=R.COMM.map(r=>v*=1+(r??0))}
const ends=dates.map((d,i)=>i).filter(isMonthEnd);
const UE=["VTI","EFA","EEM","AGG","SHY","VNQ","COMM"],UF=["VTSMX","FDIVX","VEIEX","VBMFX","VFISX","VGSIX","PCRIX"];
const corr=(x,y)=>{const a=x.reduce((p,q)=>p+q,0)/x.length,b=y.reduce((p,q)=>p+q,0)/y.length;let n=0,u=0,v=0;x.forEach((p,i)=>{n+=(p-a)*(y[i]-b);u+=(p-a)**2;v+=(y[i]-b)**2});return n/Math.sqrt(u*v)};
const eaa=(U,cash,{wR=1,wC=.5,wS=2,N:bn=3}={})=>(i)=>{const p=Math.max(ends.indexOf(i),12),e=[];for(let k=p-12;k<=p;k++)e.push(ends[k]);if(ends.indexOf(i)<12)e[0]=0;
 const ret=U.map(k=>e.slice(1).map((x,j)=>IDX[k][x]/IDX[k][e[j]]-1)),mk=ret[0].map((_,j)=>ret.reduce((t,r)=>t+r[j],0)/U.length);
 const z=U.map((k,n)=>{const I=IDX[k],g=m=>I[e[12]]/I[e[12-m]]-1,r=(g(1)+g(3)+g(6)+g(12))/22;return r<=0?0:(r**wR*(1-corr(ret[n],mk))**wC)**wS});
 const cp=z.filter(x=>x===0).length/z.length,o=[...z].sort((x,y)=>y-x)[bn-1],s2=z.map(x=>x>=o?x:0),t=s2.reduce((x,y)=>x+y,0),w={};
 let inv=0;if(t)U.forEach((k,n)=>{if(s2[n]){w[k]=s2[n]/t*(1-cp);inv+=w[k]}});w[cash]=(w[cash]||0)+1-inv;return w};
// FAA: classifica su 4 mesi = rendimento + 0.5 volatilita' + 0.5 correlazione media, migliori 3, negativi -> cassa
const faa=(U,cash,L=84)=>(i)=>{const r=U.map(k=>R[k].slice(i-L+1,i+1).map(x=>x??0)),m=U.map(k=>IDX[k][i]/IDX[k][i-L]-1),v=r.map(sd),c=r.map((x,a)=>r.reduce((t,y,b)=>a===b?t:t+corr(x,y),0)/(U.length-1));
 const rk=(a,s)=>a.map(x=>1+a.filter(y=>s*y>s*x).length),A=rk(m,1),B=rk(v,-1),C=rk(c,-1),sc=U.map((k,n)=>[n,A[n]+.5*B[n]+.5*C[n]]).sort((x,y)=>x[1]-y[1]||m[y[0]]-m[x[0]]).slice(0,3),w={};for(const [n] of sc){const k=m[n]>0?U[n]:cash;w[k]=(w[k]||0)+1/3}return w};
const V={"EAA off. fondi, 0 costi (script)":[eaa(UF,"VBMFX"),{cost:0}],"EAA dif. fondi, 0 costi (script)":[eaa(UF,"VBMFX",{wS:.5,wC:1}),{cost:0}],"EAA offensiva ETF":[eaa(UE,"AGG")],"EAA difensiva ETF":[eaa(UE,"AGG",{wS:.5,wC:1})],"EAA offensiva, cassa SHY":[eaa(UE,"SHY")],"EAA difensiva, cassa SHY":[eaa(UE,"SHY",{wS:.5,wC:1})],"EAA off +1g":[eaa(UE,"AGG"),{lag:1}],"EAA dif +1g":[eaa(UE,"AGG",{wS:.5,wC:1}),{lag:1}],"EAA off N2":[eaa(UE,"AGG",{N:2})],"EAA off N4":[eaa(UE,"AGG",{N:4})],"FAA ETF, cassa SHY":[faa(UE,"SHY")],"FAA ETF, cassa AGG":[faa(UE,"AGG")],"FAA fondi 0 costi":[faa(UF,"VFISX"),{cost:0}],"FAA 63g":[faa(UE,"SHY",63)],"FAA 126g":[faa(UE,"SHY",126)]};
const E={};for(const from of ["2006-01-01","2007-03-01"]){console.log("\n== da",from);for(const k in V){const e=monthly(V[k][0],{...V[k][1],from});if(from==="2006-01-01")E[k]=e;show(k,e)}if(from!=="2006-01-01")[0,1,2,3].forEach(i=>show("L"+(i+1),cut(eqs[i],from)))}
console.log("frontiera a pari perdita");for(const k of ["EAA offensiva ETF","EAA difensiva ETF","FAA ETF, cassa SHY"]){const s=st(E[k]);console.log(k,s.cagr,s.mdd,"vs",front(-s.mdd).toFixed(1))}
const u72=monthly(uis(72));
for(const l of [1,2,3,4,6,8,9,10]){const e=eqs[l-1],z=st(e);console.log(`L${l}`.padEnd(24),z.cagr,z.mdd,"sh",z.sharpe);for(const [k,S] of [["EAA off",E["EAA offensiva ETF"]],["EAA dif",E["EAA difensiva ETF"]],["FAA",E["FAA ETF, cassa SHY"]],["SPY-TLT 72",u72]]){const m=st(mix(S,e,.25));console.log("   +25% "+k.padEnd(14),m.cagr,m.mdd,"sh",m.sharpe,"front",(m.cagr-front(-m.mdd)).toFixed(1))}}
for(const k of ["EAA offensiva ETF","EAA difensiva ETF","FAA ETF, cassa SHY"]){const S=E[k];console.log(k,[...Array(21)].map((_,q)=>{const y=2006+q,a=S.filter(x=>x[0].startsWith(""+y)),p=S.filter(x=>x[0]<""+y);return y+":"+((a.at(-1)[1]/(p.length?p.at(-1)[1]:a[0][1])-1)*100).toFixed(0)}).join(" "))}
console.log(eaa(UE,"AGG")(N-1),faa(UE,"SHY")(N-1));
