// Confronto con le regole trovate fuori da SSRN: Stanford (Devanathan, Tzikas, Boyd, settembre 2026) e trend "ROBUST" di Alpha Architect. Dati dal 1995.
// Alla fine: quanto costano gli ordini fatti qualche giorno dopo la scelta di fine mese, e quanto conta il giorno della scelta.
// Regole fissate prima di vedere i risultati e prese dagli studi; usa la stessa base dati e gli stessi costi di livelli95.mjs. Uso: node bt14.mjs (serve la cartella long/)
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
// tempismo del trend: contro leva costante con la stessa esposizione media
const tim=(k,f)=>{const e=X[k];let q=f(S0-1);const w=[];for(let i=S0;i<n;i++){w.push(q);if(wkEnd(D,i))q=f(i)}const a=mean(w);return e.map((x,i)=>x-(a*lev[i+S0]+(1-a)*RF[i]))};

// ===== 2. I nostri livelli dal 1995
const F=Object.fromEntries(Object.entries({SPY:"VFINX",EFA:"VWIGX",EEM:"VEIEX",AGG:"VBMFX",LQD:"VWESX",IEF:"VFITX",SHY:"VFISX",TLT:"VUSTX",DBC:"5ESPGSCI"}).map(([k,f])=>[k,load(f)]));
const d=[...F.SPY.keys()].filter(x=>x>="1994-05-04"&&F.EEM.has(x)).sort(),N=d.length,R={},I={};
for(const k in F){let l=null;R[k]=d.map((x,i)=>{const c=F[k].get(x);if(l===null){l=c??null;return 0}if(c===undefined)return 0;const r=c/l-1;l=c;return r})}
{const g=new Map(fs.readFileSync("long/gold.csv","utf8").trim().split("\n").slice(1).map(l=>l.split(","))),gc=load("GCF");let l=null;R.GLD=d.map((x,i)=>{if(x<"2000-09-05"){const m=x.slice(0,7),pm=d[i-1]?.slice(0,7);if(pm&&pm!==m&&g.get(m)&&g.get(pm)){return +g.get(m)/+g.get(pm)-1}return 0}const c=gc.get(x);if(!c)return 0;const r=l?c/l-1:0;l=c;return r})}
for(const k of ["SPY","EFA","EEM","AGG","LQD","IEF","SHY","TLT","DBC","GLD"]){const e=load(k);d.forEach((x,i)=>{const a=e.get(x),b=i?e.get(d[i-1]):null;if(a&&b)R[k][i]=a/b-1})}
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
// base: Faber, Permanent e VAA con lo stesso peso; il livello cambia solo la quota di leva con trend
const SH=[[.34,.33,.33,0],[.3,.3,.3,.1],[.28,.28,.28,.16],[.25,.25,.25,.25],[.23,.23,.23,.31],[.21,.21,.21,.37],[.19,.19,.19,.43],[.17,.17,.17,.49],[.14,.14,.14,.58],[.11,.11,.11,.67],[.08,.08,.08,.76]];
const LV=SH.map(s=>s.map((a,k)=>[a,["gtaa","pp","vaa","lrs"][k]]).filter(x=>x[0]));
function port(mixAt){const tgt=i=>{const w={};for(const [a,c] of mixAt(i))for(const k in CW[c][i])w[k]=(w[k]||0)+a*CW[c][i][k];return w};let p=tgt(t0-1);const r=[];for(let i=t0;i<N;i++){let v=0;for(const k in p){p[k]*=1+R[k][i];v+=p[k]}let x=v-1;for(const k in p)p[k]/=v;if(wkEnd(d,i)||moEnd(d,i)){const q=tgt(i);let t=0;for(const k of new Set([...Object.keys(p),...Object.keys(q)]))t+=Math.abs((q[k]||0)-(p[k]||0));x=(1+x)*(1-t*.001)-1;p=q}r.push(x)}return r}
const E=LV.map(m=>port(()=>m)),C=R.CASH.slice(t0),SP=R.SPY.slice(t0),cut=d.findIndex(x=>x>="2006-01-01")-t0;
const M=N-t0,T=d.slice(t0),c17=d.findIndex(x=>x>="2017-08-01")-t0,c16=d.findIndex(x=>x>="2016-01-01")-t0;
const A=["SPY","AGG","GLD"],W0=[.5,.3,.2],S7=.07;
const ewma={};for(const k of A){const g=Math.pow(.5,1/252);let s=0,w=0;ewma[k]=R[k].map((x,i)=>{if(i){s=s*g+x;w=w*g+1}return w?s/w*21:0})}
const cov=(i,L)=>{const m=A.map(k=>mean(R[k].slice(i-L+1,i+1)));return A.map((a,p)=>A.map((b,q)=>{let s=0;for(let j=i-L+1;j<=i;j++)s+=(R[a][j]-m[p])*(R[b][j]-m[q]);return s/(L-1)*252}))};
const volw=(w,c)=>Math.sqrt(Math.max(0,w.reduce((s,a,p)=>s+a*w.reduce((t,b,q)=>t+b*c[p][q],0),0)));
const tow=w=>{const o={};A.forEach((k,j)=>{if(w[j]>0)o[k]=w[j]});const c=1-w.reduce((a,b)=>a+b,0);if(c>1e-9)o.CASH=c;return o};
const G=[];for(let a=0;a<=40;a++)for(let b=0;a+b<=40;b++)for(let c=0;a+b+c<=40;c++){const s=a+b+c;if(!s)continue;const w=[a/40,b/40,c/40],t=s/40;if(w.reduce((q,x,j)=>q+Math.abs(x/t-W0[j]),0)<=1+1e-9)G.push(w)}
const vc=(L,tg=S7)=>i=>{const v=volw(W0,cov(i,L)),f=Math.min(1,tg/v);return tow(W0.map(x=>x*f))};
const mk7=(L,tg=S7)=>i=>{const c=cov(i,L),m=A.map(k=>ewma[k][i]),rf=rr[i]/12;let bw=[0,0,0],bv=rf;for(const w of G){const u=w.reduce((s,x,j)=>s+x*(m[j]-rf),rf);if(u>bv&&volw(w,c)<=tg){bv=u;bw=w}}return tow(bw)};
const NEW={"Fisso 50/30/20":()=>tow(W0),"Stanford vol 7%, 11g":vc(11),"Stanford vol 7%, 60g":vc(60),"Stanford Markowitz 11g":mk7(11),"Stanford Markowitz 60g":mk7(60),
"Faber ROBUST":i=>{const w={};for(const k of ["SPY","EFA","IEF","DBC","GLD"]){const e=((I[k][i]>sm(k,i,252)?1:0)+(I[k][i]/I[k][i-252]>I.CASH[i]/I.CASH[i-252]?1:0))/2;if(e)w[k]=.2*e;if(e<1)w.CASH=(w.CASH||0)+.2*(1-e)}return w}};
for(const k in NEW){CW[k]=[];let w=null;for(let i=t0-1;i<N;i++){if(!w||moEnd(d,i))w=NEW[k](i);CW[k][i]=w}}
const pers=[["95-05",0,cut],["06-26",cut,M],["17-26",c17,M],["95-26",0,M]];
const row=(n,r)=>console.log(n.padEnd(34),pers.map(([a,b,c])=>{const p=perf(r.slice(b,c),C.slice(b,c));return `${a}: ${p.cagr.toFixed(1)}/${p.mdd.toFixed(1)}/${p.sh.toFixed(2)}`}).join("  "));
console.log("rendimento / perdita max / sharpe");const one={};for(const k of ["gtaa","pp","vaa","lrs",...Object.keys(NEW)]){one[k]=port(()=>[[1,k]]);row(k,one[k])}
row("S&P 500",SP);E.forEach((e,i)=>row("L"+(i+1),e));
const xs=(r,a,b)=>r.slice(a,b).map((x,i)=>x-C[a+i]);
console.log("\n25% di ogni novita' nei livelli; differenza di sharpe 95-26");for(const l of [0,1,3,5,7,10])for(const k of ["Stanford vol 7%, 60g","Stanford Markowitz 11g","Stanford Markowitz 60g","Faber ROBUST"]){const s=port(()=>[...LV[l].map(([a,c])=>[a*.75,c]),[.25,k]]);row(`L${l+1}+${k}`,s);console.log("   ",fs2(bootSharpe(xs(s,0,M),xs(E[l],0,M),1500)))}
console.log("\nFaber ROBUST al posto di Faber");for(const l of [0,1,3,7]){const s=port(()=>LV[l].map(([a,c])=>[a,c==="gtaa"?"Faber ROBUST":c]));row("L"+(l+1),s);console.log("   ",fs2(bootSharpe(xs(s,0,M),xs(E[l],0,M),1500)))}
console.log("\nsensibilita' Markowitz alla finestra di volatilita'");for(const L of [11,21,42,60,120]){CW.t=[];let w=null;const f=mk7(L);for(let i=t0-1;i<N;i++){if(!w||moEnd(d,i))w=f(i);CW.t[i]=w}row("finestra "+L,port(()=>[[1,"t"]]))}
// port con giorni di scambio scelti da noi: si opera nei giorni di scelta mensile, nei fine settimana (leva) e a fine mese
const pos=[];{let c=0;for(let i=0;i<N;i++){pos[i]=c;c=moEnd(d,i)?0:c+1}}
const portD=(mix,cw,on)=>{const tgt=i=>{const w={};for(const [a,c] of mix)for(const k in cw[c][i])w[k]=(w[k]||0)+a*cw[c][i][k];return w};let p=tgt(t0-1);const r=[];for(let i=t0;i<N;i++){let v=0;for(const k in p){p[k]*=1+R[k][i];v+=p[k]}let x=v-1;for(const k in p)p[k]/=v;if(on(i)||wkEnd(d,i)){const q=tgt(i);let t=0;for(const k of new Set([...Object.keys(p),...Object.keys(q)]))t+=Math.abs((q[k]||0)-(p[k]||0));x=(1+x)*(1-t*.001)-1;p=q}r.push(x)}return r};
const run=(sig,del,c)=>{// segnale al giorno sig (0=fine mese), ordine del giorni dopo
 const o=[];let w=null,q=[];for(let i=t0-1-30;i<N;i++){const s=sig===0?moEnd(d,i):pos[i]===sig-1;if(s||!w){const x=comp[c](i);if(!w)w=x;else q.push([i+del,x])}while(q.length&&q[0][0]<=i)w=q.shift()[1];o[i]=w}return o};
const res=(l,sig,del)=>{const cw={pp:CW.pp,lrs:CW.lrs,gtaa:run(sig,del,"gtaa"),vaa:run(sig,del,"vaa")};return portD(LV[l],cw,i=>{const j=i-del;return j>=0&&(sig===0?moEnd(d,j):pos[j]===sig-1)})};
const one1=(c,sig,del)=>portD([[1,c]],{[c]:run(sig,del,c)},i=>{const j=i-del;return j>=0&&(sig===0?moEnd(d,j):pos[j]===sig-1)});
console.log("\n== ordini eseguiti N giorni di borsa dopo la chiusura di fine mese (scelta fissata a fine mese)");
for(const l of [0,1,3,7,10])for(const del of [0,1,2,3,5,10])row(`L${l+1} ritardo ${del}`,res(l,0,del));
for(const c of ["gtaa","vaa"])for(const del of [0,1,2,3,5,10])row(`${c} ritardo ${del}`,one1(c,0,del));
console.log("\n== giorno di scelta diverso, eseguito subito");for(const c of ["gtaa","vaa"])for(const s of [0,2,5,8,10,12,15,18])row(`${c} scelta +${s}`,one1(c,s,0));
for(const l of [0,1,3,7])for(const s of [0,5,10,15])row(`L${l+1} scelta +${s}`,res(l,s,0));
console.log("\n== giorno di scelta diverso, eseguito il giorno dopo");for(const c of ["gtaa","vaa"])for(const s of [0,2,5,8,10,12,15,18])row(`${c} scelta +${s}, +1g`,one1(c,s,1));
