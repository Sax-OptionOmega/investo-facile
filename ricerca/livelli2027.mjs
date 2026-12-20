// LIVELLI 2027: base Permanent (mondo, Treasury lunghi, oro, XEON) + (livello-1) x 10% diviso tra borsa mondiale e S&P 500 a leva 2x, tenute solo sopra la media di 200 giorni.
// Tutto in euro e al netto di tasse italiane, bollo, commissioni (25.000 euro, 5 euro + 0,05% a ordine), ordini 2 sedute dopo la scelta, regola 5/25.
// Rendimento = media di 4 giorni di scelta nel mese; perdite = le peggiori dei 4. Uso: node livelli2027.mjs (serve long/ ed eur/) -> livelli2027.json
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
function sim(tg,check,o={}){const {from="2006-01-01",cap=25000,tax=1,fee=5,spr=.0005,thr=.05,rel=.25,mn=200}=o;const i0=d.findIndex(x=>x>=from),q={},Z={};let cash=cap,taxes=0,bollo=0,fees=0,lost=0,sold=0,n=0;const val=[];
 const P={};for(const k in A){let v=100;P[k]=[];for(let i=i0-1;i<N;i++){if(i>=i0)v*=1+A[k].p[i];P[k][i]=v}}
 const addM=(y,x)=>Z[y]=(Z[y]||0)+x,useM=(y,g)=>{for(const z of Object.keys(Z).sort()){if(+z<y-4)continue;const u=Math.min(Z[z],g);Z[z]-=u;g-=u;if(g<=0)break}return g};
 const sell=(k,amt,i)=>{const p=q[k],y=+d[i].slice(0,4),pr=P[k][i]*(1-spr);const qt=Math.min(amt/P[k][i],p.n),inc=qt*pr-fee;const g=inc-qt*p.c;p.n-=qt;cash+=inc;fees+=fee+qt*P[k][i]*spr;sold+=qt*P[k][i];n++;if(p.n<1e-9)delete q[k];if(!tax)return;const gv=A[k].gov;let t=0;if(g>0)t=A[k].etc?.26*useM(y,g):g*(gv*.125+(1-gv)*.26);else addM(y,-g*(gv*.4808+(1-gv)));cash-=t;taxes+=t};
 const buy=(k,amt,i)=>{const pr=P[k][i]*(1+spr),qt=(amt-fee)/pr;if(qt<=0)return;const p=q[k]||{n:0,c:0};p.c=(p.n*p.c+amt)/(p.n+qt);p.n+=qt;q[k]=p;cash-=amt;fees+=fee+qt*P[k][i]*spr;n++};
 const tot=i=>{let s=cash;for(const k in q)s+=q[k].n*P[k][i];return s};
 for(let i=i0-1;i<N;i++){if(i>=i0){for(const k in q){const c=A[k].c[i];if(c>0){const x=q[k].n*P[k][i-1]*c,t=tax?x*(A[k].gov*.125+(1-A[k].gov)*.26):0;cash+=x-t;taxes+=t}}
   if(tax&&(i===N-1||d[i+1].slice(0,4)!==d[i].slice(0,4))){let s=0;for(const k in q)s+=q[k].n*P[k][i];const y0=Math.max(new Date(d[i].slice(0,4)+"-01-01"),new Date(from)),b=s*.002*Math.min(1,(new Date(d[i])-y0)/31536e6);cash-=b;bollo+=b}}
  if(i===i0-1||check(i)){const w=tg(i),V=tot(i),K=Object.keys(A).filter(k=>w[k]||q[k]),D=K.map(k=>[k,(w[k]||0)*V-(q[k]?q[k].n*P[k][i]:0),w[k]||0]);
   // regola 5/25: si interviene se una posizione dista 5 punti, o un quarto del suo peso; allora si sistemano tutte
   const hit=D.some(([k,x,t])=>Math.abs(x)+1e-6*V>=Math.max(mn,Math.min(thr*V,t?rel*t*V:0)));
   if(hit){const m=Math.max(mn,.01*V);for(const [k,x,t] of D.filter(x=>x[1]<0))if(-x>=m||(!t&&-x>0))sell(k,t?-x:1e15,i);for(const [k,x] of D.filter(x=>x[1]>=m).sort((a,b)=>b[1]-a[1])){const z=Math.min(x,cash);if(z>=mn)buy(k,z,i)}}
   else if(cash>=Math.max(1.5*mn,.03*V)){const z=D.filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1])[0];if(z)buy(z[0],cash,i)}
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

const sigS=(k,s=0,q=2,L=200)=>{const o=[];let w=null;for(let i=T0-1;i<N;i++){if(w===null){let j=i-q;while(!isSig(j,s))j--;w=I[k][j]>sm(k,j,L)?1:0}else if(isSig(i-q,s))w=I[k][i-q]>sm(k,i-q,L)?1:0;o[i]=w}return o};
const DAY=[0,5,10,15],U=Object.fromEntries(DAY.map(s=>[s,sigS("MW",s)])),Y_=Object.fromEntries(DAY.map(s=>[s,sigS("SPY",s)]));
const W_=(e,u,v)=>{const w={MONDO:.25*(1-e)+e/2*u,IS04:.25*(1-e),SGLD:.25*(1-e),XEON:.25*(1-e)+e/2*(1-u)+e/2*(1-v),XS2L:e/2*v};for(const k in w)if(!(w[k]>1e-9))delete w[k];return w};
const run=(l,s,o={})=>sim(i=>W_((l-1)/10,U[s][i],Y_[s][i]),i=>isSig(i-2,s),{from:"2000-01-03",...o});
const D0=d.findIndex(x=>x>="2000-01-03"),DD_=d.slice(D0-1),NN=DD_.length;
const BI=[];for(let b=0;b<2500;b++)BI.push(idxBoot(NN-1,63).slice(0,5040));
const adv=v=>{const e=v.slice(1).map((x,i)=>x/v[i]-1),a=BI.map(ix=>{let w=1,p=1,m=0;for(const i of ix){w*=1+e[i];if(w>p)p=w;if(w/p-1<m)m=w/p-1}return m*100});a.sort((x,y)=>x-y);return a[250]};
const yr=(v,y)=>{const a=DD_.findIndex(x=>x>=y+"-01-01"),b=DD_.findLastIndex(x=>x<=y+"-12-31");return(v[b]/v[a-1]-1)*100},r1=x=>+x.toFixed(1);
const ddS=v=>{let p=0;return v.map(x=>{p=Math.max(p,x);return(x/p-1)*100})};
const summ=R=>{const c=mean(R.map(r=>r.cagr)),cur=R[0].val.map((_,i)=>mean(R.map(r=>r.val[i]))/25000);let worst=0;for(let y=2000;y<=2026;y++)worst=Math.min(worst,...R.map(r=>y===2000?0:yr(r.val,y)));return{cagr:r1(c),x20:+((1+c/100)**20).toFixed(2),mdd:r1(Math.min(...R.map(r=>r.dd))),adv:Math.round(mean(R.map(r=>adv(r.val)))),worst:r1(worst),y2008:r1(mean(R.map(r=>yr(r.val,2008)))),y2022:r1(mean(R.map(r=>yr(r.val,2022)))),n:+mean(R.map(r=>r.n)).toFixed(1),cur,dd:cur.map((_,i)=>Math.min(...R.map(r=>(r.dS??=ddS(r.val))[i])))}};
const LV_=[];for(let l=1;l<=11;l++)LV_.push(summ(DAY.map(s=>run(l,s))));
const bh=(w,f=()=>false)=>summ([sim(()=>w,f,{from:"2000-01-03"})]);const WLD=bh({MONDO:1}),SPX=bh({CSSPX:1}),BND=bh({IBTM:1});
const lin=(n,t)=>console.log(n.padEnd(16),"netto",t.cagr+"%","perdita",t.mdd,"sfav",t.adv,"anno peggiore",t.worst,"2008",t.y2008,"2022",t.y2022,"ordini",t.n,"x20",t.x20);
LV_.forEach((t,i)=>lin("L"+(i+1),t));lin("mondo",WLD);lin("S&P",SPX);lin("Treasury 7-10",BND);
let ok=1;for(let i=1;i<11;i++)if(!(LV_[i].cagr>LV_[i-1].cagr&&LV_[i].mdd<LV_[i-1].mdd&&LV_[i].adv<=LV_[i-1].adv))ok=0;console.log("sempre crescenti:",!!ok);
for(const from of ["2006-01-01","2017-08-01"])console.log("netto dal",from,[1,2,3,4,5,6,8,11].map(l=>"L"+l+" "+mean(DAY.map(s=>run(l,s,{from}).cagr)).toFixed(1)).join("  "));
console.log("capitale, livelli 1/3/6 netto:",[5000,10000,25000,50000,100000].map(cap=>cap+": "+[1,3,6].map(l=>run(l,0,{cap}).cagr.toFixed(1)).join("/")).join("  "));
console.log("media a 150/200/250 giorni, L6 e L11:",[150,200,250].map(L=>{const a=sigS("MW",0,2,L),b=sigS("SPY",0,2,L);return L+": "+[6,11].map(l=>{const r=sim(i=>W_((l-1)/10,a[i],b[i]),i=>isSig(i-2,0),{from:"2000-01-03"});return r.cagr.toFixed(1)+"/"+r.dd.toFixed(1)}).join(" ")}).join(" | "));
// verifica su anni mai usati: borsa USA 1928-1999, lordo
{const me=[];for(let i=0;i<n;i++)me[i]=moEnd(D,i);const g=lv=>{let on=1,r=[];for(let i=S0;i<n;i++){if(me[i-2])on=P[i-2]>sma(i-2,200)?1:0;r.push(on?(lv===2?lev[i]:mk[i]):rf[i])}return r},a=g(1),b=g(2),h=a.map((x,i)=>(x+b[i])/2);
for(const [x,y] of [["1928","1949"],["1950","1974"],["1975","1999"],["1928","1999"]]){const i1=Math.max(0,D.findIndex(q=>q>=x)-S0),i2=D.findLastIndex(q=>q<=y+"-12-31")-S0+1,z=r=>{const p=perf(r.slice(i1,i2),rf.slice(S0).slice(i1,i2));return p.cagr.toFixed(1)+"/"+p.mdd.toFixed(0)+"/"+p.sh.toFixed(2)};console.log(x+"-"+y,"meta trend meta leva:",z(h),"| borsa ferma:",z(mk.slice(S0)))}}
// spia: stessa simulazione dell'app (dollari, lordo, ribilanciamento mensile 2 sedute dopo fine mese), rendimenti a 12 mesi dal 1996
const H0=d.findIndex(x=>x>="1995-07-01"),hs=(()=>{const on=(k,j)=>I[k][j]>sm(k,j,200)?1:0;const st=[];let u,v;{let j=H0-2;while(!moEnd(d,j))j--;u=on("MW",j);v=on("SPY",j)}for(let i=H0;i<N;i++){if(moEnd(d,i-2)){u=on("MW",i-2);v=on("SPY",i-2)}st[i]=[u,v]}
 return Array.from({length:11},(_,l)=>{const e=l/10,T_=i=>W_(e,...st[i]),ret=(k,i)=>k==="MONDO"?WO[i]:k==="IS04"?R.TLT[i]:k==="SGLD"?R.GLD[i]:k==="XS2L"?R.SPX2[i]:R.CASH[i];let w=T_(H0),v=1;const o=[1];for(let i=H0+1;i<N;i++){let t=0;for(const k in w){w[k]*=1+ret(k,i);t+=w[k]}v*=t;for(const k in w)w[k]/=t;if(moEnd(d,i-2)){const q=T_(i);let z=0;for(const k of new Set([...Object.keys(w),...Object.keys(q)]))z+=Math.abs((q[k]||0)-(w[k]||0));v*=1-z*.001;w=q}o.push(v)}return o})})();
const Q=hs.map(a=>{const ro=[];for(let i=252;i<a.length;i++)ro.push((a[i]/a[i-252]-1)*100);ro.sort((x,y)=>x-y);return Array.from({length:101},(_,k)=>r1(ro[Math.round(k/100*(ro.length-1))]))}),last=hs.map(a=>r1((a.at(-1)/a.at(-253)-1)*100));console.log("ultimi 12 mesi (spia)",d.at(-1),last.join(" "));
// curve per i grafici
const me=[];DD_.forEach((x,i)=>{if(i===NN-1||DD_[i+1].slice(0,7)!==x.slice(0,7))me.push(i)});const m2=me,nr=c=>m2.map(i=>Math.round(c[i]/c[m2[0]]*1000));
const qe=me.filter((i,j)=>["03","06","09","12"].includes(DD_[i].slice(5,7))||j===me.length-1),Qc=c=>qe.map(i=>Math.round(c[i]*10000)),mdd_=c=>{const o=[];let a=0;for(const i of me){o.push(r1(Math.min(...c.slice(a,i+1))));a=i+1}return o};
fs.writeFileSync("livelli2027.json",JSON.stringify({stat:LV_.map(({cur,dd,...t},i)=>({...t,q:Q[i]})),ref:{world:(({cur,dd,...t})=>t)(WLD),spy:(({cur,dd,...t})=>t)(SPX),bond:(({cur,dd,...t})=>t)(BND)},last,mini:{from:DD_[m2[0]],to:DD_.at(-1),spy:nr(SPX.cur),bond:nr(BND.cur),lv:LV_.map(t=>nr(t.cur))},btd:{q:{x:qe.map(i=>DD_[i].slice(0,7)),l1:Qc(LV_[0].cur),l4:Qc(LV_[3].cur),l7:Qc(LV_[6].cur),l11:Qc(LV_[10].cur),world:Qc(WLD.cur),spy:Qc(SPX.cur)},dd:{x:me.map(i=>DD_[i].slice(0,7)),l1:mdd_(LV_[0].dd),l4:mdd_(LV_[3].dd),l11:mdd_(LV_[10].dd),world:mdd_(WLD.dd)}}}));
