// Livelli dell'app dal 1995: ETF americani veri da quando esistono, prima fondi equivalenti. Statistiche, curve e spia di salute.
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
// Ordini realistici: le scelte di fine mese si eseguono DM sedute dopo, quella settimanale della leva DW sedute dopo (0 0 = alla chiusura stessa, come prima del 20/12/2026)
const DM=+(process.argv[2]??2),DW=+(process.argv[3]??1);
const t0=d.findIndex(x=>x>="1995-07-01");
const choices=(dm,dw)=>{const CW={};for(const k in comp){CW[k]=[];let w=null;const weekly=k.startsWith("lrs"),q=weekly?dw:dm,when=weekly?wkEnd:moEnd;for(let i=t0-1;i<N;i++){if(!w){let j=i-q;while(!when(d,j))j--;w=comp[k](j)}else if(when(d,i-q))w=comp[k](i-q);CW[k][i]=w}}return CW};
const CW=choices(DM,DW),CW0=choices(DM,0);
// base: Faber, Permanent e VAA con lo stesso peso; il livello cambia solo la quota di leva con trend
const SH=[[.34,.33,.33,0],[.3,.3,.3,.1],[.28,.28,.28,.16],[.25,.25,.25,.25],[.23,.23,.23,.31],[.21,.21,.21,.37],[.19,.19,.19,.43],[.17,.17,.17,.49],[.14,.14,.14,.58],[.11,.11,.11,.67],[.08,.08,.08,.76]];
const LV=SH.map(s=>s.map((a,k)=>[a,["gtaa","pp","vaa","lrs"][k]]).filter(x=>x[0]));
function port(mixAt,CW_=CW,dw=DW){const tgt=i=>{const w={};for(const [a,c] of mixAt(i))for(const k in CW_[c][i])w[k]=(w[k]||0)+a*CW_[c][i][k];return w};let p=tgt(t0-1);const r=[];for(let i=t0;i<N;i++){let v=0;for(const k in p){p[k]*=1+R[k][i];v+=p[k]}let x=v-1;for(const k in p)p[k]/=v;if(wkEnd(d,i-dw)||moEnd(d,i-DM)){const q=tgt(i);let t=0;for(const k of new Set([...Object.keys(p),...Object.keys(q)]))t+=Math.abs((q[k]||0)-(p[k]||0));x=(1+x)*(1-t*.001)-1;p=q}r.push(x)}return r}
// E0: leva eseguita alla chiusura stessa. Perdite massime e anno peggiore sono i peggiori tra E ed E0, per non mostrare perdite piu' piccole solo per fortuna di date
const E0=LV.map(m=>port(()=>m,CW0,0));
const E=LV.map(m=>port(()=>m)),C=R.CASH.slice(t0),SP=R.SPY.slice(t0),cut=d.findIndex(x=>x>="2006-01-01")-t0;

const M=N-t0,T=d.slice(t0),WO=R.WORLD.slice(t0),BO=R.IEF.slice(t0),vt=load("VT");
{let l=null;for(let i=0;i<M;i++){const a=vt.get(T[i]),b=i?vt.get(T[i-1]):null;if(a&&b)WO[i]=a/b-1}}
const eq=(r,a=0)=>{let v=1;return r.slice(a).map(x=>v*=1+x)};
const BI=[];for(let b=0;b<4000;b++)BI.push(idxBoot(M,63).slice(0,5040));
const adv=e=>{const a=BI.map(ix=>{let v=1,p=1,w=0;for(const i of ix){v*=1+e[i];if(v>p)p=v;if(v/p-1<w)w=v/p-1}return w*100});a.sort((x,y)=>x-y);return a[400]};
const year=(e,y)=>{let v=1;e.forEach((x,i)=>{if(T[i].startsWith(""+y))v*=1+x});return(v-1)*100};
const r1=x=>+x.toFixed(1),yrs=(new Date(T.at(-1))-new Date(T[cut-1]))/31557600000;
const stat=E.concat([WO,SP]).map((e,n)=>{const e0=E0[n]||e,p0=perf(e0,C);const v=eq(e,cut).at(-1),p=perf(e,C);let w=0;for(let y=1996;y<=2026;y++)w=Math.min(w,year(e,y),year(e0,y));
 const a=eq(e),ro=[];for(let i=252;i<M;i++)ro.push((a[i]/a[i-252]-1)*100);ro.sort((x,y)=>x-y);
 return{cagr:r1((v**(1/yrs)-1)*100),x:+v.toFixed(2),mdd:r1(Math.min(p.mdd,p0.mdd)),mdd06:r1(perf(e.slice(cut),C.slice(cut)).mdd),worst:r1(w),adv:Math.round(adv(e)),y2002:r1(year(e,2002)),y2008:r1(year(e,2008)),y2022:r1(year(e,2022)),q:Array.from({length:101},(_,k)=>r1(ro[Math.round(k/100*(ro.length-1))])),last12:(a[M-1]/a[M-253]-1)*100}});
stat.forEach((s,i)=>console.log(i<11?"L"+(i+1):["mondo","S&P"][i-11],JSON.stringify({...s,q:[s.q[5],s.q[25],s.q[50],s.q[75]]})));
let ok=1;for(let i=1;i<11;i++)if(!(stat[i].cagr>stat[i-1].cagr&&stat[i].mdd<stat[i-1].mdd&&stat[i].adv<stat[i-1].adv))ok=0;console.log("rendimento, perdita e caso sfavorevole sempre crescenti:",!!ok);
const pick={l1:E[0],l5:E[4],l8:E[7],l11:E[10],world:WO,spy:SP};
const qe=[];for(let i=cut;i<M;i++)if(moEnd(T,i)&&(["03","06","09","12"].includes(T[i].slice(5,7))||i===M-1))qe.push(i);
const Q={x:qe.map(i=>T[i].slice(0,7))};for(const k in pick){const a=eq(pick[k],cut);Q[k]=qe.map(i=>Math.round(a[i-cut]*10000))}
const DD={x:[...new Set(T.map(x=>x.slice(0,7)))]};for(const k of ["l1","l5","l11","world"]){let v=1,p=1,w=0,v0=1,q0=1;const z=({l1:E0[0],l5:E0[4],l11:E0[10]})[k]||pick[k];DD[k]=[];pick[k].forEach((x,i)=>{v*=1+x;p=Math.max(p,v);v0*=1+z[i];q0=Math.max(q0,v0);w=Math.min(w,v/p-1,v0/q0-1);if(moEnd(T,i)){DD[k].push(r1(w*100));w=0}})}
const ml=[];for(let i=0;i<M;i++)if(moEnd(T,i))ml.push(i);const l2=ml.slice(-241),m20=e=>{const a=eq(e);return l2.map(i=>Math.round(a[i]/a[l2[0]]*1000))};
fs.writeFileSync("livelli.json",JSON.stringify({sh:SH,stat:stat.map(({last12,...s})=>s),btd:{q:Q,dd:DD},mini:{from:T[l2[0]],to:T.at(-1),spy:m20(SP),bond:m20(BO),lv:E.map(m20)}}));
// per il controllo della spia calcolata dall'app
fs.writeFileSync("saluteref.json",JSON.stringify({to:T.at(-1),r:stat.map(s=>s.last12)}));

for(const k of ["gtaa","vaa","lrs","pp"]){const e=port(()=>[[1,k]]),a=d.findIndex(x=>x>="2017-08-01")-t0;console.log(k,"95-05",show(perf(e.slice(0,cut),C.slice(0,cut))),"| 06-lug17",show(perf(e.slice(cut,a),C.slice(cut,a))),"| poi",show(perf(e.slice(a),C.slice(a))))}
