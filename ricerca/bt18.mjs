// Confronto tra famiglie di livelli semplici, al netto delle tasse italiane (studio preparatorio di livelli2027.mjs)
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
// ===== euro
const csv=f=>new Map(fs.readFileSync("eur/"+f,"utf8").trim().split(/\r?\n/).slice(1).map(l=>{const a=l.split(",");return[a.at(-2),a.at(-1)===""?NaN:+a.at(-1)]}).filter(x=>isFinite(x[1])));
const fxm=csv("fx.csv"),eo=csv("eonia.csv"),es=csv("estr.csv");
const ff_=(m,x0)=>{const ks=[...m.keys()].sort();let j=0,l=x0;return d.map(x=>{while(j<ks.length&&ks[j]<=x){l=m.get(ks[j]);j++}return l})};
const FX=ff_(fxm,1.1789),EO=ff_(eo,3.2),ES=ff_(es,null);
const rawc=f=>{const j=JSON.parse(fs.readFileSync("long/"+f+".json","utf8")).chart.result[0],c=j.indicators.quote[0].close,m=new Map();j.timestamp.forEach((t,i)=>{if(c[i]>0)m.set(new Date((t+(j.meta.gmtoffset||0))*1000).toISOString().slice(0,10),c[i])});return m};
// parte di rendimento pagata come dividendo o cedola = rendimento totale - variazione di prezzo
const divOf=(etf,fund)=>{const a=load(etf),b=rawc(etf),u=load(fund),v=rawc(fund);return d.map((x,i)=>{if(!i)return 0;const y=d[i-1];for(const [p,q] of [[a,b],[u,v]])if(p.get(x)&&p.get(y)&&q.get(x)&&q.get(y)){const z=p.get(x)/p.get(y)-q.get(x)/q.get(y);return z>2e-4?Math.min(z,.05):0}return 0})};
const DV={SPY:divOf("SPY","VFINX"),IEF:divOf("IEF","VFITX"),TLT:divOf("TLT","VUSTX"),LQD:divOf("LQD","VWESX")};
const toE=(r,i)=>i?(1+r)*FX[i-1]/FX[i]-1:0;
const days=d.map((x,i)=>i?(new Date(x)-new Date(d[i-1]))/864e5:0);
const spn=d.map((x,i)=>R.SPY[i]-.15*DV.SPY[i]); // ritenuta USA 15% sui dividendi dentro l'ETF irlandese
const XE=d.map((x,i)=>i?((d[i-1]>="2019-10-02"&&ES[i-1]!==null?ES[i-1]+.085:EO[i-1])-.1)/100*days[i]/360:0);
// A: p = variazione di prezzo in euro, c = cedola incassata in euro, gov = quota titoli di Stato white list, etc = redditi diversi compensabili
const mkA=(tot,dv,gov=0,etc=0)=>({p:d.map((x,i)=>toE(tot[i]-(dv?dv[i]:0),i)),c:d.map((x,i)=>dv&&i?dv[i]*FX[i-1]/FX[i]:0),gov,etc});
const vt=load("VT"),WO=d.map((x,i)=>{const a=vt.get(x),b=i?vt.get(d[i-1]):0;return a&&b?a/b-1:R.WORLD[i]});
const XG=+(process.argv[2]??0); // quota white list di XEON (0 = prudente)
const A={CSSPX:mkA(spn),EXUS:mkA(R.EFA),EIMI:mkA(R.EEM),IBTM:mkA(R.IEF,DV.IEF,1),LQDE:mkA(R.LQD,DV.LQD),IS04:mkA(R.TLT,DV.TLT,1),SXRS:mkA(R.DBC),SGLD:mkA(R.GLD,null,0,1),XS2L:mkA(d.map((x,i)=>i?2*spn[i]-rr[i-1]/252-.010/252:0)),XEON:{p:XE,c:d.map(()=>0),gov:XG,etc:0},MONDO:mkA(WO)};
if(process.argv[3]==="controllo"){for(const [k,f] of [["CSSPX","CSSPX.MI"],["XS2L","XS2L.MI"],["IBTM","IBTM.MI"],["LQDE","LQDE.MI"],["IS04","IS04.DE"],["SGLD","SGLD.MI"],["SXRS","SXRS.DE"],["XEON","XEON.MI"]]){const j=JSON.parse(fs.readFileSync("eur/"+f+".json","utf8")).chart.result[0],ad=j.indicators.adjclose[0].adjclose,m=new Map();j.timestamp.forEach((t,i)=>{if(ad[i]>0)m.set(new Date((t+(j.meta.gmtoffset||0))*1000).toISOString().slice(0,10),ad[i])});const ds=d.map((x,i)=>i).filter(i=>m.has(d[i]));const ys=[];for(const st of [d[ds[5]],"2018-06-01"]){const a=ds.find(i=>d[i]>=st),b=ds.at(-1);let v=1;for(let i=a+1;i<=b;i++)v*=1+A[k].p[i]+A[k].c[i];const y=(new Date(d[b])-new Date(d[a]))/31557600000;ys.push(`dal ${d[a]}: vero ${(((m.get(d[b])/m.get(d[a]))**(1/y)-1)*100).toFixed(2)} simulato ${((v**(1/y)-1)*100).toFixed(2)}`)}console.log(k.padEnd(6),ys.join(" | "))}process.exit()}
const MAP={SPY:"CSSPX",EFA:"EXUS",EEM:"EIMI",AGG:"IBTM",IEF:"IBTM",LQD:"LQDE",SHY:"XEON",CASH:"XEON",TLT:"IS04",DBC:"SXRS",GLD:"SGLD",SPX2:"XS2L"};
const comp={pp:()=>({SPY:.25,TLT:.25,GLD:.25,SHY:.25}),gtaa:i=>{const w={};for(const k of ["SPY","EFA","IEF","DBC","GLD"]){const q=I[k][i]>sm(k,i,210)?k:"CASH";w[q]=(w[q]||0)+.2}return w},vaa:i=>{const o=["SPY","EFA","EEM","AGG"],f=k=>m13(k,i);return{[o.every(k=>f(k)>0)?best(o,f):best(["LQD","IEF","SHY"],f)]:1}},lrs:i=>I.SPY[i]>sm("SPY",i,200)?{SPX2:1}:{CASH:1}};
const pos=[];{let c=0;for(let i=0;i<N;i++){pos[i]=c;c=moEnd(d,i)?0:c+1}}const isSig=(i,s)=>s===0?moEnd(d,i):pos[i]===s-1;
const T0=d.findIndex(x=>x>="2000-01-03"),ser={};
for(const [k,s] of [["pp",0],["lrs",-1],...["gtaa","vaa"].flatMap(k=>[0,5,10,15].map(s=>[k,s]))]){const on=s<0?i=>wkEnd(d,i):i=>isSig(i,s),q=s<0?1:2,o=[];let w=null;for(let i=T0-1;i<N;i++){if(!w){let j=i-q;while(!on(j))j--;w=comp[k](j)}else if(on(i-q))w=comp[k](i-q);o[i]=w}ser[k+(s>0?s:"")]=o}
const tgtOf=(mix,i)=>{const w={};for(const [a,c] of mix)for(const k in ser[c][i])w[MAP[k]]=(w[MAP[k]]||0)+a*ser[c][i][k];return w};
// simulazione contabile: quote, prezzo medio, zainetto minusvalenze (4 anni), bollo, cedole
function sim(tg,check,o={}){const {from="2006-01-01",cap=50000,tax=1,fee=5,spr=.0005,thr=.05,rel=.25,mn=200}=o;const i0=d.findIndex(x=>x>=from),q={},Z={};let cash=cap,taxes=0,bollo=0,fees=0,lost=0,sold=0,n=0;const val=[];
 const P={};for(const k in A){let v=100;P[k]=[];for(let i=i0-1;i<N;i++){if(i>=i0)v*=1+A[k].p[i];P[k][i]=v}}
 const addM=(y,x)=>Z[y]=(Z[y]||0)+x,useM=(y,g)=>{for(const z of Object.keys(Z).sort()){if(+z<y-4)continue;const u=Math.min(Z[z],g);Z[z]-=u;g-=u;if(g<=0)break}return g};
 const sell=(k,amt,i)=>{const p=q[k],y=+d[i].slice(0,4),pr=P[k][i]*(1-spr);const qt=Math.min(amt/P[k][i],p.n),inc=qt*pr-fee;const g=inc-qt*p.c;p.n-=qt;cash+=inc;fees+=fee+qt*P[k][i]*spr;sold+=qt*P[k][i];n++;if(p.n<1e-9)delete q[k];if(!tax)return;const gv=A[k].gov;let t=0;if(g>0)t=A[k].etc?.26*useM(y,g):g*(gv*.125+(1-gv)*.26);else addM(y,-g*(gv*.4808+(1-gv)));cash-=t;taxes+=t};
 const buy=(k,amt,i)=>{const pr=P[k][i]*(1+spr),qt=(amt-fee)/pr;if(qt<=0)return;const p=q[k]||{n:0,c:0};p.c=(p.n*p.c+amt)/(p.n+qt);p.n+=qt;q[k]=p;cash-=amt;fees+=fee+qt*P[k][i]*spr;n++};
 const tot=i=>{let s=cash;for(const k in q)s+=q[k].n*P[k][i];return s};
 for(let i=i0-1;i<N;i++){if(i>=i0){for(const k in q){const c=A[k].c[i];if(c>0){const x=q[k].n*P[k][i-1]*c,t=tax?x*(A[k].gov*.125+(1-A[k].gov)*.26):0;cash+=x-t;taxes+=t}}
   if(tax&&(i===N-1||d[i+1].slice(0,4)!==d[i].slice(0,4))){let s=0;for(const k in q)s+=q[k].n*P[k][i];const y0=Math.max(new Date(d[i].slice(0,4)+"-01-01"),new Date(from)),b=s*.002*Math.min(1,(new Date(d[i])-y0)/31536e6);cash-=b;bollo+=b}}
  if(i===i0-1||check(i)){const w=tg(i),V=tot(i),K=Object.keys(A).filter(k=>w[k]||q[k]),D=K.map(k=>[k,(w[k]||0)*V-(q[k]?q[k].n*P[k][i]:0),w[k]||0]);
   // regola 5/25: si interviene se una posizione dista 5 punti, o un quarto del suo peso; allora si sistemano tutte
   const hit=D.some(([k,x,t])=>Math.abs(x)>=Math.max(mn,Math.min(thr*V,t?rel*t*V:0)));
   if(hit){const m=Math.max(mn,.01*V);for(const [k,x,t] of D.filter(x=>x[1]<0))if(-x>=m||(!t&&-x>0))sell(k,t?-x:1e15,i);for(const [k,x] of D.filter(x=>x[1]>=m).sort((a,b)=>b[1]-a[1])){const z=Math.min(x,cash);if(z>=mn)buy(k,z,i)}}
   else if(cash>=Math.max(mn,.02*V)){const z=D.filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1])[0];if(z)buy(z[0],cash,i)}
   if(cash<0){const z=D.filter(x=>q[x[0]]).sort((a,b)=>a[1]-b[1])[0];if(z)sell(z[0],Math.max(mn,-cash*1.5+20),i)}}
  val.push(tot(i))}
 const lordo=val.at(-1),y=(new Date(d[N-1])-new Date(from))/31557600000;if(tax)for(const k of Object.keys(q).sort((a,b)=>A[a].etc-A[b].etc))sell(k,1e15,N-1);const fin=tax?cash:lordo;
 let pk=0,dd=0;for(const v of val){pk=Math.max(pk,v);dd=Math.min(dd,v/pk-1)}
 return{cagr:((fin/cap)**(1/y)-1)*100,fin,dd:dd*100,taxes,bollo,fees,n:n/y,turn:sold/y/mean(val),val,y}}
const mix=(v,h,s="")=>{const b=1-h;return[[b*v[0],"gtaa"+s],[b*v[1],"pp"],[b*v[2],"vaa"+s],[h,"lrs"]].filter(x=>x[0])};
const chk=(s=0)=>i=>wkEnd(d,i-1)||isSig(i-2,s);
const V_={oggi:[1/3,1/3,1/3]},SHR=[0,.1,.16,.25,.31,.37,.43,.49,.58,.67,.76],monthly_=i=>isSig(i-2,0);
const year=i=>d[i-1].slice(0,4)!==d[i].slice(0,4);

I.MW=[];{let v=1;for(let i=0;i<N;i++)I.MW[i]=v*=1+WO[i]}
const PW={MONDO:.25,IS04:.25,SGLD:.25,XEON:.25},PP={CSSPX:.25,IS04:.25,SGLD:.25,XEON:.25};
const mixw=(a,b,e)=>{const o={};for(const k in a)o[k]=(1-e)*a[k];for(const k in b)o[k]=(o[k]||0)+e*b[k];return o};
// segnali: scelta al giorno s del mese, ordine q sedute dopo
const sigS=(k,L,s=0,q=2)=>{const o=[];let w=null;for(let i=T0-1;i<N;i++){if(w===null){let j=i-q;while(!isSig(j,s))j--;w=I[k][j]>sm(k,j,L)?1:0}else if(isSig(i-q,s))w=I[k][i-q]>sm(k,i-q,L)?1:0;o[i]=w}return o};
const FAM={"A fisso":(e,u,v)=>i=>mixw(PW,{MONDO:1},e),"B trend mondo":(e,u,v)=>i=>mixw(PW,u[i]?{MONDO:1}:{XEON:1},e),"E leva 2x trend":(e,u,v)=>i=>mixw(PW,v[i]?{XS2L:1}:{XEON:1},e),"F meta' B meta' E":(e,u,v)=>i=>mixw(mixw(PW,u[i]?{MONDO:1}:{XEON:1},e/2/(1-e/2)),v[i]?{XS2L:1}:{XEON:1},e/2)};
const go=(f,e,{s=0,q=2,...o}={})=>sim(FAM[f](e,sigS("MW",210,s,q),sigS("SPY",200,s,q)),i=>isSig(i-q,s),o);
const FR=["2000-01-03","2006-01-01","2017-08-01"],c2=r=>r.cagr.toFixed(1)+"/"+r.dd.toFixed(1)+"/"+r.n.toFixed(0);
const n2000=N-T0+1,BI=[];for(let b=0;b<1500;b++)BI.push(idxBoot(n2000-1,63).slice(0,5040));const adv=r=>{const e=r.val.slice(1).map((x,i)=>x/r.val[i]-1),a=BI.map(ix=>{let v=1,p=1,w=0;for(const i of ix){v*=1+e[Math.min(i,e.length-1)];if(v>p)p=v;if(v/p-1<w)w=v/p-1}return w*100});a.sort((x,y)=>x-y);return a[150].toFixed(0)};
if(!process.env.SOLO){console.log("netto/perdita max/ordini: dal 2000 | 2006 | 2017 | caso sfavorevole | media e minimo su 4 giorni di scelta dal 2000");
for(const f in FAM)for(const e of [0,.1,.2,.3,.4,.5,.6,.8,1]){if(e===0&&f[0]!=="A")continue;const r=FR.map(from=>go(f,e,{from}));const g=[0,5,10,15].map(s=>go(f,e,{s,from:FR[0]}));console.log(f.padEnd(18),"e="+e,r.map(c2).join(" | "),"|",adv(r[0]),"|",mean(g.map(x=>x.cagr)).toFixed(1),Math.min(...g.map(x=>x.cagr)).toFixed(1),Math.min(...g.map(x=>x.dd)).toFixed(1))}
console.log("\nregole attuali, stesso motore");for(const l of [1,2,4,6,8,11])console.log("L"+l,FR.map(from=>c2(sim(i=>tgtOf(mix(V_.oggi,SHR[l-1]),i),chk(),{from}))).join(" | "));
console.log("\nritardo dell'ordine, E e=.2/.4 e B e=.4 dal 2000");for(const q of [1,2,5,10])console.log(q,c2(go("E leva 2x trend",.2,{q,from:FR[0]})),c2(go("E leva 2x trend",.4,{q,from:FR[0]})),c2(go("B trend mondo",.4,{q,from:FR[0]})));
console.log("\nbase con S&P o mondo, e XEON in piu'");for(const [n,w] of [["Perm mondo",PW],["Perm S&P",PP],["70% Perm mondo 30% XEON",mixw(PW,{XEON:1},.3)],["50/50",mixw(PW,{XEON:1},.5)]])console.log(n,FR.map(from=>c2(sim(()=>w,monthly_,{from}))).join(" | "))}
