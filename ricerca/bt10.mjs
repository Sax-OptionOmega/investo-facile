// Studio statistico: cambio di regime e gestione della leva, con dati mai usati per scegliere i livelli (1995-2005) e borsa USA dal 1926.
// Ipotesi fissate prima di guardare i risultati:
//  A  cambio mensile di livello (2/8 e 2/11) con borsa mondiale sopra/sotto la media di 200 giorni
//  B  trend "a voti": media di 4 filtri (100,150,200,250 giorni) al posto del solo 200
//  C  come B, ma leva ridotta quando la volatilita' a 60 giorni supera la sua mediana storica (nota fino a quel momento)
import fs from "fs";
let seed=12345;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
const mean=a=>{let s=0;for(const x of a)s+=x;return s/a.length},sd=a=>{const m=mean(a);let s=0;for(const x of a)s+=(x-m)**2;return Math.sqrt(s/(a.length-1))};
const perf=(r,rf)=>{let v=1,pk=1,dd=0;for(const x of r){v*=1+x;pk=Math.max(pk,v);dd=Math.min(dd,v/pk-1)}const ex=r.map((x,i)=>x-rf[i]);return{cagr:(v**(252/r.length)-1)*100,mdd:dd*100,vol:sd(r)*Math.sqrt(252)*100,sh:mean(ex)/sd(ex)*Math.sqrt(252)}};
const show=p=>`cagr ${p.cagr.toFixed(1)} mdd ${p.mdd.toFixed(1)} vol ${p.vol.toFixed(1)} sharpe ${p.sh.toFixed(2)}`;
// bootstrap stazionario a blocchi (media 63 giorni)
function idxBoot(n,b=63){const o=new Int32Array(n);let k=Math.floor(rnd()*n);for(let i=0;i<n;i++){o[i]=k;k=rnd()<1/b?Math.floor(rnd()*n):(k+1)%n}return o}
function bootMean(d,B=4000){const m=mean(d),n=d.length,a=[];for(let b=0;b<B;b++){const ix=idxBoot(n);let s=0;for(let i=0;i<n;i++)s+=d[ix[i]];a.push(s/n)}a.sort((x,y)=>x-y);return{ann:m*25200,lo:a[Math.floor(B*.025)]*25200,hi:a[Math.floor(B*.975)]*25200,p:a.filter(x=>x-m>=m).length/B}}
function bootSharpe(x,y,B=2000){const sh=(a,ix)=>{let s=0,q=0;const n=ix.length;for(let i=0;i<n;i++){const v=a[ix[i]];s+=v;q+=v*v}const m=s/n;return m/Math.sqrt(q/n-m*m)*Math.sqrt(252)};const n=x.length,all=Int32Array.from({length:n},(_,i)=>i),d=sh(x,all)-sh(y,all),a=[];for(let b=0;b<B;b++){const ix=idxBoot(n);a.push(sh(x,ix)-sh(y,ix))}a.sort((p,q)=>p-q);return{d,lo:a[Math.floor(B*.025)],hi:a[Math.floor(B*.975)],p:a.filter(v=>v-d>=d).length/B}}
const fm=b=>`${b.ann>=0?"+":""}${b.ann.toFixed(2)} punti/anno [${b.lo.toFixed(1)}; ${b.hi.toFixed(1)}] p=${b.p.toFixed(3)}`,fs2=b=>`sharpe ${b.d>=0?"+":""}${b.d.toFixed(2)} [${b.lo.toFixed(2)}; ${b.hi.toFixed(2)}] p=${b.p.toFixed(3)}`;
const load=(f)=>{const j=JSON.parse(fs.readFileSync("long/"+f+".json","utf8")).chart.result[0],c=j.indicators.quote[0].close,a=j.indicators.adjclose?.[0].adjclose||c,m=new Map();j.timestamp.forEach((t,i)=>{if(a[i]>0)m.set(new Date((t+(j.meta.gmtoffset||0))*1000).toISOString().slice(0,10),a[i])});return m};
const wkEnd=(D,i)=>i===D.length-1||new Date(D[i+1]).getUTCDay()<new Date(D[i]).getUTCDay(),moEnd=(D,i)=>i===D.length-1||D[i+1].slice(5,7)!==D[i].slice(5,7);

// ===== 1. Cento anni di borsa USA
const ff=fs.readFileSync("long/ff/F-F_Research_Data_Factors_daily.csv","utf8").split(/\r?\n/).map(l=>l.split(",").map(x=>x.trim())).filter(a=>/^\d{8}$/.test(a[0]));
const D=ff.map(a=>a[0].slice(0,4)+"-"+a[0].slice(4,6)+"-"+a[0].slice(6)),rf=ff.map(a=>+a[4]/100),mk=ff.map((a,i)=>(+a[1])/100+rf[i]),n=D.length;
const P=[];{let v=1;for(const x of mk)P.push(v*=1+x)}const cs=[0];for(const p of P)cs.push(cs.at(-1)+p);const sma=(i,L)=>(cs[i+1]-cs[i+1-L])/L;
const vol=[];for(let i=60;i<n;i++)vol[i]=sd(mk.slice(i-59,i+1));
const med=[];{const h=[];for(let i=60;i<n;i++){if(i%5===0){const v=vol[i];let l=0,r=h.length;while(l<r){const m=l+r>>1;h[m]<v?l=m+1:r=m}h.splice(l,0,v)}med[i]=h.length?h[h.length>>1]:vol[i]}}
const S0=D.findIndex(d=>d>="1928-01-01");
const lev=mk.map((x,i)=>2*x-rf[i]-.006/252);
function trade(f,from=S0){let e=f(from-1),r=[],turn=0;for(let i=from;i<n;i++){r.push(e*lev[i]+(1-e)*rf[i]);if(wkEnd(D,i)){const g=f(i);if(g!==e){turn+=Math.abs(g-e);r[r.length-1]-=Math.abs(g-e)*.001;e=g}}}r.turn=turn/((n-from)/252);return r}
const W=[100,150,200,250],fA=i=>P[i]>sma(i,200)?1:0,fB=i=>W.filter(L=>P[i]>sma(i,L)).length/4,fC=i=>fB(i)*Math.min(1,med[i]/vol[i]);
const X={"solo 200 (programma)":trade(fA),"B a voti":trade(fB),"C a voti + volatilita'":trade(fC),"2x sempre":trade(()=>1),"borsa USA":mk.slice(S0)};const RF=rf.slice(S0),ex=a=>a.map((x,i)=>x-RF[i]);
console.log("== borsa USA 1928-"+D.at(-1));for(const k in X)console.log(k.padEnd(24),show(perf(X[k],RF)),X[k].turn!==undefined?"giri/anno "+X[k].turn.toFixed(1):"");
// tempismo del trend: contro leva costante con la stessa esposizione media
const tim=(k,f)=>{const e=X[k];let q=f(S0-1);const w=[];for(let i=S0;i<n;i++){w.push(q);if(wkEnd(D,i))q=f(i)}const a=mean(w);return e.map((x,i)=>x-(a*lev[i+S0]+(1-a)*RF[i]))};
console.log("\ntempismo contro esposizione media costante");for(const [k,f] of [["solo 200 (programma)",fA],["B a voti",fB],["C a voti + volatilita'",fC]]){console.log(k.padEnd(24),fm(bootMean(tim(k,f))),"|",fs2(bootSharpe(ex(X[k]),ex(X["borsa USA"]))),"contro borsa USA")}
console.log("\nmiglioramento rispetto a solo 200");for(const k of ["B a voti","C a voti + volatilita'"])console.log(k.padEnd(24),fs2(bootSharpe(ex(X[k]),ex(X["solo 200 (programma)"]))));
for(const [a,b] of [["1928","1949"],["1950","1974"],["1975","1999"],["2000","2026"]]){const i1=D.findIndex(d=>d>=a)-S0,i2=D.findLastIndex(d=>d<=b+"-12-31")-S0+1;console.log(a+"-"+b,Object.keys(X).map(k=>{const p=perf(X[k].slice(Math.max(0,i1),i2),RF.slice(Math.max(0,i1),i2));return `${k.slice(0,12)}: ${p.cagr.toFixed(1)}/${p.mdd.toFixed(0)}/${p.sh.toFixed(2)}`}).join("  "))}

// ===== 2. I nostri livelli dal 1995
const F=Object.fromEntries(Object.entries({SPY:"VFINX",EFA:"VWIGX",EEM:"VEIEX",AGG:"VBMFX",LQD:"VWESX",IEF:"VFITX",SHY:"VFISX",TLT:"VUSTX",DBC:"5ESPGSCI"}).map(([k,f])=>[k,load(f)]));
const d=[...F.SPY.keys()].filter(x=>x>="1994-05-04"&&F.EEM.has(x)).sort(),N=d.length,R={},I={};
for(const k in F){let l=null;R[k]=d.map((x,i)=>{const c=F[k].get(x);if(l===null){l=c??null;return 0}if(c===undefined)return 0;const r=c/l-1;l=c;return r})}
{const g=new Map(fs.readFileSync("long/gold.csv","utf8").trim().split("\n").slice(1).map(l=>l.split(","))),gc=load("GCF");let l=null;R.GLD=d.map((x,i)=>{if(x<"2000-09-05"){const m=x.slice(0,7),pm=d[i-1]?.slice(0,7);if(pm&&pm!==m&&g.get(m)&&g.get(pm)){return +g.get(m)/+g.get(pm)-1}return 0}const c=gc.get(x);if(!c)return 0;const r=l?c/l-1:0;l=c;return r})}
const irx=load("5EIRX");let li=.04;const rr=d.map(x=>irx.has(x)?(li=irx.get(x)/100):li);R.CASH=d.map((x,i)=>i?rr[i-1]/252:0);R.SPX2=d.map((x,i)=>i?2*R.SPY[i]-rr[i-1]/252-.006/252:0);R.WORLD=d.map((x,i)=>.55*R.SPY[i]+.45*R.EFA[i]);
for(const k in R){let v=1;I[k]=R[k].map(x=>v*=1+x)}
const sm=(k,i,L)=>{let s=0;for(let j=i-L+1;j<=i;j++)s+=I[k][j];return s/L},mr=(k,i,m)=>I[k][i]/I[k][i-21*m]-1,m13=(k,i)=>(12*mr(k,i,1)+4*mr(k,i,3)+2*mr(k,i,6)+mr(k,i,12))/19,best=(a,f)=>a.reduce((p,q)=>f(q)>f(p)?q:p);
const CF=[];for(let c=0;c<=20;c++){const s=c*.05;let a=s,b=1-s,v=1;const e=[1],r=[0];for(let i=1;i<N;i++){a*=1+R.SPY[i];b*=1+R.TLT[i];const t=a+b;r.push(t/v-1);e.push(v=t);if(moEnd(d,i)){a=v*s;b=v*(1-s)}}CF.push({s,e,r})}
const v60=[];for(let i=60;i<N;i++)v60[i]=sd(R.SPY.slice(i-59,i+1));
const medAt=i=>{const x=D.findLastIndex?null:null;return null};
const comp={pp:()=>({SPY:.25,TLT:.25,GLD:.25,SHY:.25}),gtaa:i=>{const w={};for(const k of ["SPY","EFA","IEF","DBC","GLD"]){const q=I[k][i]>sm(k,i,210)?k:"CASH";w[q]=(w[q]||0)+.2}return w},vaa:i=>{const o=["SPY","EFA","EEM","AGG"],f=k=>m13(k,i);return{[o.every(k=>f(k)>0)?best(o,f):best(["LQD","IEF","SHY"],f)]:1}},uis:i=>{const L=72;const c=best(CF,c=>((c.e[i]/c.e[i-L])**(252/L)-1)/(sd(c.r.slice(i-L+1,i+1))*Math.sqrt(252))**2.5);return{SPY:c.s,TLT:1-c.s}},lrs:i=>I.SPY[i]>sm("SPY",i,200)?{SPX2:1}:{CASH:1},lrsB:i=>{const e=W.filter(L=>I.SPY[i]>sm("SPY",i,L)).length/4;return{SPX2:e,CASH:1-e}}};
// mediana della volatilita' nota fino a quel momento, dalla serie centenaria
const dm=new Map(D.map((x,i)=>[x,i]));let lm=med[dm.get("1994-12-30")];const MD=d.map(x=>dm.has(x)?(lm=med[dm.get(x)]):lm);
comp.lrsC=i=>{const e=comp.lrsB(i).SPX2*Math.min(1,MD[i]/v60[i]);return{SPX2:e,CASH:1-e}};
const t0=d.findIndex(x=>x>="1995-07-01"),CW={};for(const k in comp){CW[k]=[];let w=null;const weekly=k.startsWith("lrs");for(let i=t0-1;i<N;i++){if(!w||(weekly?wkEnd(d,i):moEnd(d,i)))w=comp[k](i);CW[k][i]=w}}
const LV=[[[.75,"gtaa"],[.25,"pp"]],[[.5,"gtaa"],[.5,"vaa"]],[[.25,"gtaa"],[.75,"vaa"]],[[.25,"pp"],[.25,"gtaa"],[.25,"vaa"],[.25,"lrs"]],[[.34,"gtaa"],[.33,"vaa"],[.33,"lrs"]],[[.55,"vaa"],[.25,"uis"],[.2,"lrs"]],[[.4,"vaa"],[.25,"uis"],[.35,"lrs"]],[[.3,"vaa"],[.25,"uis"],[.45,"lrs"]],[[.2,"vaa"],[.25,"uis"],[.55,"lrs"]],[[.1,"vaa"],[.25,"uis"],[.65,"lrs"]],[[.25,"uis"],[.75,"lrs"]]];
function port(mixAt){const tgt=i=>{const w={};for(const [a,c] of mixAt(i))for(const k in CW[c][i])w[k]=(w[k]||0)+a*CW[c][i][k];return w};let p=tgt(t0-1);const r=[];for(let i=t0;i<N;i++){let v=0;for(const k in p){p[k]*=1+R[k][i];v+=p[k]}let x=v-1;for(const k in p)p[k]/=v;if(wkEnd(d,i)||moEnd(d,i)){const q=tgt(i);let t=0;for(const k of new Set([...Object.keys(p),...Object.keys(q)]))t+=Math.abs((q[k]||0)-(p[k]||0));x=(1+x)*(1-t*.001)-1;p=q}r.push(x)}return r}
const E=LV.map(m=>port(()=>m)),C=R.CASH.slice(t0),SP=R.SPY.slice(t0),cut=d.findIndex(x=>x>="2006-01-01")-t0;
const per=[["1995-2005 (mai usati)",0,cut],["2006-2026",cut,N-t0],["tutto 1995-2026",0,N-t0]];
for(const [nm,a,b] of per){console.log("\n== livelli",nm);E.forEach((e,i)=>console.log(("L"+(i+1)).padEnd(5),show(perf(e.slice(a,b),C.slice(a,b)))));console.log("S&P  ",show(perf(SP.slice(a,b),C.slice(a,b))))}
// A: cambio di regime
console.log("\n== A: cambio di livello con borsa mondiale sopra/sotto media 200, mensile");
const on=[];{let v=null;for(let i=t0-1;i<N;i++){if(v===null||moEnd(d,i))v=I.WORLD[i]>sm("WORLD",i,200);on[i]=v}}
const pv={};for(const [l,h] of [[1,7],[1,10]]){const s=port(i=>LV[on[i]?h:l]);for(const [nm,a,b] of per){const w=mean(on.slice(t0-1+a,t0-1+b).map(x=>x?1:0)),dif=s.slice(a,b).map((x,i)=>x-(w*E[h][a+i]+(1-w)*E[l][a+i]));const bm=bootMean(dif);console.log(`L${l+1}/L${h+1}`,nm.padEnd(22),show(perf(s.slice(a,b),C.slice(a,b))),"| tempismo",fm(bm));pv[`A L${l+1}/L${h+1} ${nm}`]=bm.p}}
// B e C dentro i livelli
console.log("\n== B e C nei livelli con leva (differenza di sharpe)");const xs=(r,a,b)=>r.slice(a,b).map((x,i)=>x-C[a+i]);
for(const l of [3,4,5,7,9,10])for(const v of ["lrsB","lrsC"]){const s=port(()=>LV[l].map(([a,c])=>[a,c==="lrs"?v:c]));for(const [nm,a,b] of per){console.log(`L${l+1} ${v}`,nm.padEnd(22),show(perf(s.slice(a,b),C.slice(a,b))),"| prima",show(perf(E[l].slice(a,b),C.slice(a,b))),"|",fs2(bootSharpe(xs(s,a,b),xs(E[l],a,b),1000)))}}
console.log("\n=== VERIFICHE FINALI");
const c17=d.findIndex(x=>x>="2017-08-01")-t0,M=N-t0;console.log("dopo lo studio VAA (ago 2017 -> oggi)");E.forEach((e,i)=>console.log("L"+(i+1),show(perf(e.slice(c17),C.slice(c17)))));console.log("S&P",show(perf(SP.slice(c17),C.slice(c17))));
for(const k of ["gtaa","vaa","uis","lrs","pp"]){const r=port(()=>[[1,k]]);console.log(k.padEnd(5),"95-05",show(perf(r.slice(0,cut),C.slice(0,cut))),"| 06-17",show(perf(r.slice(cut,c17),C.slice(cut,c17))),"| dopo 2017",show(perf(r.slice(c17),C.slice(c17))))}
console.log("\nsharpe livello contro S&P 500, 1995-2026 e dopo 2017");E.forEach((e,i)=>{console.log("L"+(i+1),fs2(bootSharpe(xs(e,0,M),xs(SP,0,M),2000)),"|",fs2(bootSharpe(xs(e,c17,M),xs(SP,c17,M),2000)))});
console.log("\nrendimento in piu' dei livelli alti rispetto al 6 (1995-2026)");for(const l of [6,7,8,9,10])console.log("L"+(l+1)+" - L6",fm(bootMean(E[l].map((x,i)=>x-E[5][i]))));
const rA=port(i=>LV[on[i]?7:1]);console.log("A L2/L8 contro L6 fisso:",fm(bootMean(rA.map((x,i)=>x-E[5][i]))),fs2(bootSharpe(xs(rA,0,M),xs(E[5],0,M),2000)));
console.log("\nperdita massima in 20 anni, 2000 storie ricampionate da 1995-2026: mediana / 1 caso su 10 / 1 su 20");const Y=5040;E.concat([SP]).forEach((e,l)=>{const a=[];for(let b=0;b<2000;b++){const ix=idxBoot(M,63);let v=1,p=1,w=0;for(let i=0;i<Math.min(Y,M);i++){v*=1+e[ix[i]];if(v>p)p=v;if(v/p-1<w)w=v/p-1}a.push(w*100)}a.sort((x,y)=>x-y);console.log(l<11?"L"+(l+1):"S&P",a[1000].toFixed(0),a[200].toFixed(0),a[100].toFixed(0))});
