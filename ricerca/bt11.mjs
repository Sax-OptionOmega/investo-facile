// Indice di salute (deterioramento) dei livelli: l'andamento recente rispetto alla propria storia dice qualcosa sul futuro?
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

const M=N-t0,T=d.slice(t0),eq=r=>{let v=1;return r.map(x=>v*=1+x)};
const ends=[];for(let i=0;i<M;i++)if(moEnd(T,i))ends.push(i);
const series=E.map(eq),spE=eq(SP);
// rendimenti mensili
const mon=(q)=>ends.map((e,k)=>q[e]/(k?q[ends[k-1]]:1)-1);
const corr=(x,y)=>{const a=mean(x),b=mean(y);let p=0,u=0,v=0;x.forEach((z,i)=>{p+=(z-a)*(y[i]-b);u+=(z-a)**2;v+=(y[i]-b)**2});return p/Math.sqrt(u*v)};
const cum=(m,a,b)=>{let v=1;for(let i=a;i<=b;i++)v*=1+m[i];return v-1};
// salute: z = (rendimento ultimi L mesi - media storica) / deviazione storica, solo dati noti in quel momento (almeno 60 mesi)
const health=(m,L)=>m.map((_,k)=>{if(k<60+L)return null;const h=[];for(let j=L-1;j<=k-L;j++)h.push(cum(m,j-L+1,j));return(cum(m,k-L+1,k)-mean(h))/sd(h)});
const test=(m,L,H)=>{const z=health(m,L),x=[],y=[];for(let k=0;k+H<m.length;k++)if(z[k]!==null){x.push(z[k]);y.push(cum(m,k+1,k+H))}
 const c=corr(x,y),n=x.length;let cnt=0,tot=0;for(let s=6;s<n-6;s++){const q=y.slice(s).concat(y.slice(0,s));tot++;if(Math.abs(corr(x,q))>=Math.abs(c))cnt++}
 const bad=y.filter((_,i)=>x[i]<-1),ok=y.filter((_,i)=>x[i]>=-1);return{c,p:cnt/tot,bad:bad.length?mean(bad)*100:NaN,ok:mean(ok)*100,nb:bad.length,n}};
const mm=series.map(mon),ms=mon(spE);
// storia centenaria: leva 2x con trend e borsa
const endF=[];for(let i=S0;i<n;i++)if(moEnd(D,i))endF.push(i-S0);const mF=r=>{const q=eq(r);return endF.map((e,k)=>q[e]/(k?q[endF[k-1]]:1)-1)};
console.log("salute recente -> rendimento successivo (corr, p da spostamento casuale, rend. medio dopo salute<-1 e negli altri casi)");
for(const [L,H] of [[12,12],[36,12]]){console.log("\nsalute a",L,"mesi, rendimento dei",H,"mesi dopo");[...mm.map((m,i)=>["L"+(i+1),m]),["S&P",ms],["1928: leva 2x trend",mF(X["solo 200 (programma)"])],["1928: borsa USA",mF(mk.slice(S0))]].forEach(([k,m])=>{const t=test(m,L,H);console.log(k.padEnd(20),"corr",t.c.toFixed(2),"p",t.p.toFixed(2),"| dopo deterioramento",t.bad.toFixed(1)+"%","("+t.nb+" mesi su "+t.n+")","| altrimenti",t.ok.toFixed(1)+"%")})}
// regole automatiche
function rule(f){let cur=f(-1,null);const r=[];let k=0;const sw=[];for(let i=0;i<M;i++){r.push(E[cur][i]);if(i===ends[k]){const q=f(k,cur);if(q!==cur){r[i]=(1+r[i])*(1-.001*1.2)-1;sw.push(T[i]);cur=q}k++}}r.sw=sw.length;return r}
const a0=ends[96],fr=r=>r.slice(a0),Cc=C.slice(a0),xs=r=>r.map((x,i)=>x-Cc[i]);
console.log("\n== regole, dal",T[a0],"(prima serve storia)");E.forEach((e,i)=>console.log("fisso L"+(i+1),show(perf(fr(e),Cc))));
for(const L of [12,36]){const z=mm.map(m=>health(m,L)),top=k=>{let b=0;for(let l=1;l<11;l++)if(z[l][k]>z[b][k])b=l;return b};
 const R1=rule((k,c)=>k<0||z[0][k]===null?5:top(k));console.log(`\nsalute ${L}m: sempre il livello piu' sano`.padEnd(48),show(perf(fr(R1),Cc)),"cambi",R1.sw,"| contro L6",fs2(bootSharpe(xs(fr(R1)),xs(fr(E[5])),1000)));
 for(const l of [1,5,7,10]){const g=(act)=>rule((k,c)=>k<0||z[l][k]===null?l:z[l][k]<-1?act(k):c!==l&&z[l][k]<0?c:l);
  for(const [nm,act] of [["passa al piu' sano",top],["passa a L1",()=>0]]){const r=g(act);console.log(`L${l+1}, se deteriorato ${nm}`.padEnd(40),show(perf(fr(r),Cc)),"cambi",r.sw,"| contro L"+(l+1)+" fisso",fs2(bootSharpe(xs(fr(r)),xs(fr(E[l])),1000)))}}}
// stato attuale
console.log("\n== stato di oggi (",T.at(-1),"): z e percentile dei rendimenti a 12 e 36 mesi rispetto alla propria storia");
mm.concat([ms]).forEach((m,i)=>{const o=[12,36].map(L=>{const k=m.length-1,h=[];for(let j=L-1;j<=k-L;j++)h.push(cum(m,j-L+1,j));const r=cum(m,k-L+1,k);return `${L}m: ${(L===12?r*100:((1+r)**(1/3)-1)*100).toFixed(1)}% annuo, z ${((r-mean(h))/sd(h)).toFixed(2)}, peggio di ${(h.filter(x=>x>r).length/h.length*100).toFixed(0)}% dei casi`});console.log(i<11?"L"+(i+1):"S&P",o.join(" | "))});
// falsi allarmi: se il portafoglio NON cambia, quante volte in 20 anni scatta l'allarme? e quanto serve per accorgersi di un guasto vero
const al=(m,thr,broken)=>{let c=0;const K=300,tt=[];for(let b=0;b<K;b++){const ix=idxBoot(m.length,4),q=[];for(let i=0;i<240;i++)q.push(m[ix[i%ix.length]]-(broken&&i>=120?broken:0));const z=health(q,12);let hit=0;if(broken){for(let k=120;k<240;k++)if(z[k]!==null&&z[k]<thr){tt.push(k-120);hit=1;break}}else for(let k=72;k<240;k++)if(z[k]!==null&&z[k]<thr){hit=1;break}c+=hit}tt.sort((a,b)=>a-b);return[(c/K*100).toFixed(0),tt.length?tt[tt.length>>1]:null]};
for(const l of [1,5,7]){const g=mean(mm[l])-mean(C)*21;console.log(`L${l+1} falsi allarmi in 14 anni con portafoglio sano: soglia -1: ${al(mm[l],-1)[0]}%, soglia -2: ${al(mm[l],-2)[0]}% | guasto vero (vantaggio azzerato): scoperto entro 10 anni soglia -2: ${al(mm[l],-2,g).join("% , mesi mediani ")}`)}
