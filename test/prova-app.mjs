import {spawn} from 'child_process';import fs from 'fs';import http from 'http';
// Prova completa dell'app in Edge con prezzi veri. Uso, dalla cartella del progetto: node test/prova-app.mjs
const FILE='app/index.html';fs.mkdirSync('test/out',{recursive:true});const srv=http.createServer((q,r)=>{r.setHeader('Content-Type','text/html; charset=utf-8');r.end(fs.readFileSync(FILE))}).listen(8124);
const p=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--disable-gpu','--remote-debugging-port=9342','--user-data-dir='+process.cwd()+'/test/out/profilo','about:blank']);
const wait=ms=>new Promise(r=>setTimeout(r,ms));let t;for(let i=0;i<40&&!t;i++){await wait(400);try{t=(await(await fetch('http://127.0.0.1:9342/json')).json()).find(x=>x.type==='page')}catch{}}
const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let n=0,bad=0;const cb={},errs=[];
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id)cb[m.id]?.(m.result);else if(m.method==='Runtime.exceptionThrown')errs.push(JSON.stringify(m.params.exceptionDetails).slice(0,400))};
const c=(method,params={})=>new Promise(r=>{cb[++n]=r;ws.send(JSON.stringify({id:n,method,params}))});
const ev=async x=>{const r=await c('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});if(r.exceptionDetails){errs.push(JSON.stringify(r.exceptionDetails.exception?.description||r.exceptionDetails).slice(0,400));return null}return r.result.value};
const ok=(nm,v,extra='')=>{if(!v)bad++;console.log((v?'PASS ':'FAIL ')+nm,extra)};
const shot=async(f,w,h,mob)=>{await c('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:!!mob});await wait(600);const s=await c('Page.captureScreenshot');fs.writeFileSync('test/out/'+f,Buffer.from(s.data,'base64'))};
const url='http://localhost:8124/',reload=async()=>{await c('Page.navigate',{url});await wait(2000)};
const ready=async()=>{for(let i=0;i<40;i++){await wait(700);if(await ev("!!(__strategy.state()&&__strategy.plan())&&!document.getElementById('refreshBtn').disabled"))return true}return false};
await c('Runtime.enable');await c('Page.enable');await reload();
// 1. dati della versione precedente: messi da parte, si riparte da START
await ev(`localStorage.clear();localStorage.setItem('trendLeveragePortfolio.v1',JSON.stringify({capital:5000,cash:100,start:'2026-12-15',pos:{CSSPX:{qty:6,price:720}},set:{pf:'L2'},flows:[],trades:[],hist:[]}))`);await reload();
ok('vecchio portafoglio messo da parte',await ev("!document.getElementById('startView').hidden&&!!localStorage.getItem('trendLeveragePortfolio.v1.precedente')&&!localStorage.getItem('trendLeveragePortfolio.v1')"));
await shot('p_start.png',1000,1250);await shot('p_startm.png',390,1500,true);await c('Emulation.clearDeviceMetricsOverride');
// 2. primo avvio
await ev("{const i=document.getElementById('initCap');i.value=25000;i.dispatchEvent(new Event('input',{bubbles:true}));const k=document.getElementById('kSlider');k.value=4;k.dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('startBtn').click()}");
ok('segnali e prezzi scaricati',await ready());
console.log('   ',await ev("JSON.stringify((({wt,lrs,month})=>({month,wt,lrs}))(__strategy.state().sig.pf))"));
console.log('    prezzi',await ev("JSON.stringify(Object.fromEntries(Object.entries(__strategy.state().pos).map(([k,v])=>[k,v.price])))"),'messaggio:',await ev("document.getElementById('msg').textContent"));
await shot('p_ord.png',1100,1200);await shot('p_ordm.png',390,1500,true);await c('Emulation.clearDeviceMetricsOverride');
let k=0;while(k<12&&await ev("!!document.querySelector('[data-ex]')")){await ev("document.querySelector('[data-ex]').click()");await wait(1500);k++}
ok('acquisti completati',k>0&&k<=5,k+' ordini, liquidita '+await ev("__strategy.state().cash"));
console.log('    pesi',await ev("(()=>{const {h,tot}=__strategy.holdings(),w=__strategy.plan().w;return Object.keys(h).map(k=>k+' '+(h[k]/tot*100).toFixed(1)+'/'+(w[k]*100).toFixed(1)).join('  ')})()"));
ok('niente da fare dopo gli acquisti',await ev("!document.getElementById('todo').hidden"),await ev("document.getElementById('todo').textContent"));
// 3. ricarica
const before=await ev("JSON.stringify(__strategy.state().pos)+__strategy.state().cash");await reload();await ready();ok('dati conservati dopo la ricarica',before.length===(await ev("JSON.stringify(__strategy.state().pos)+__strategy.state().cash")).length);
// 4. versamento piccolo: solo acquisti
await ev("document.getElementById('cashAmt').value=1200;document.getElementById('addCash').click()");await wait(400);
ok('versamento di 1200: un solo acquisto, nessuna vendita',await ev("document.querySelectorAll('[data-side=buy]').length===1&&!document.querySelector('[data-side=sell]')"),await ev("[...document.querySelectorAll('.ord .what b')].map(x=>x.textContent).join(', ')"));
await ev("document.getElementById('undoBtn').click()");await wait(400);ok('annulla versamento',await ev("!document.getElementById('todo').hidden"));
await ev("document.getElementById('cashAmt').value=700;document.getElementById('subCash').click()");await wait(400);ok('prelievo piccolo: una sola vendita',await ev("document.querySelectorAll('[data-side=sell]').length===1&&!document.querySelector('[data-side=buy]')"),await ev("[...document.querySelectorAll('.ord')].map(o=>o.querySelector('b').textContent+' '+o.querySelector('[data-oq]').value).join()"));await ev("document.getElementById('undoBtn').click()");await wait(300);
// 5. prelievo con tasse: guadagno simulato del 30%
await ev("{const s=__strategy.state();for(const k in s.pos)if(s.pos[k].avg)s.pos[k].avg/=1.3;__strategy.setState(s);document.getElementById('cashAmt').value=3000;document.getElementById('subCash').click()}");await wait(400);
console.log('    prelievo',await ev("[...document.querySelectorAll('.ord')].map(o=>o.querySelector('b').textContent+' q '+o.querySelector('[data-oq]').value+' tasse '+(o.querySelector('[data-ot]')?.value)).join(' | ')"));
await shot('p_vend.png',1100,900);await shot('p_vendm.png',390,1500,true);await c('Emulation.clearDeviceMetricsOverride');
k=0;while(k<8&&await ev("!!document.querySelector('[data-ex]')")){await ev("document.querySelector('[data-ex]').click()");await wait(1300);k++}
ok('dopo il prelievo la liquidita non e negativa',await ev("__strategy.state().cash>=0"),await ev("__strategy.state().cash"));
ok('tasse registrate',await ev("__strategy.state().trades.some(t=>t.tax>0)"));
// 6. tutti i livelli, capitali e segnali: gli ordini devono chiudersi
console.log('    simulo',await ev(`(()=>{const S=__strategy,base=JSON.parse(JSON.stringify(S.state()));const tx={VWCE:.26,IS04:.125,SGLD:.26,XEON:.26,XS2L:.26};let worst=0,maxIt=0,neg=0,maxOrd=0,open=[],dev={};
const px=Object.fromEntries(Object.entries(base.pos).map(([k,v])=>[k,v.price]));
for(const cap of [1000,2000,5000,10000,25000,100000])for(let l=1;l<=11;l++)for(const sg of [[1,1],[0,1],[1,0],[0,0]]){const s=JSON.parse(JSON.stringify(base));s.capital=cap;s.cash=cap;s.flows=[];s.trades=[];s.fee=5;s.set.pf='L'+l;for(const k in px)s.pos[k]={qty:0,price:px[k]};s.sig.pf.wt.on=!!sg[0];s.sig.pf.lrs.on=!!sg[1];S.setState(s);
 const play=()=>{let it=0,ord=0;while(it<12){const o=S.orderList(),a=o.list.filter(x=>x.act&&x.qty>0);if(!a.length)break;it++;for(const x of o.sells.concat(o.buys))if(x.act&&x.qty>0){ord++;const p=s.pos[x.u.id];if(x.d<0){s.cash+=x.qty*x.pr-5-x.tax;p.qty-=x.qty}else{const c=x.qty*x.pr+5;p.avg=((p.qty*(p.avg||0))+c)/(p.qty+x.qty);p.qty+=x.qty;s.cash-=c}if(s.cash<-.01)neg++}}return [it,ord]};
 let [i,o]=play();maxIt=Math.max(maxIt,i);maxOrd=Math.max(maxOrd,o);if(i>=12)open.push(cap+'/L'+l+'/'+sg);
 const H=S.holdings(),w=S.plan().w;let d=0;for(const k in w)d=Math.max(d,Math.abs(H.h[k]/H.tot-w[k]));dev[cap]=Math.max(dev[cap]||0,+(d*100).toFixed(1));
 // prezzi che cambiano e segnali che si invertono
 s.pos.VWCE.price*=1.25;s.pos.SGLD.price*=1.2;s.pos.XS2L.price*=1.4;s.pos.IS04.price*=.85;s.sig.pf.wt.on=!s.sig.pf.wt.on;[i,o]=play();maxIt=Math.max(maxIt,i);if(i>=12)open.push('dopo '+cap+'/L'+l+'/'+sg)}
S.setState(base);return JSON.stringify({maxIt,maxOrd,neg,open:open.slice(0,6),nOpen:open.length,scartoMaxPunti:dev})})()`));
// 7. spia contro lo studio, date
const ref=JSON.parse(fs.readFileSync('ricerca/livelli2027.json','utf8')).last,h=await ev(`(async()=>{const m=await __strategy.fetchMom(),r={};for(const k of ['VT','SPY','TLT','GLD','BIL']){const q=m[k+'_d'].filter(d=>d<='2026-12-16').length;r[k]=m[k].slice(0,q);r[k+'_d']=m[k+'_d'].slice(0,q)}return __strategy.levelHealth(r).r})()`);
ok('spia uguale allo studio',h&&h.every((x,i)=>Math.abs(x-ref[i])<.35),JSON.stringify(h)+' '+JSON.stringify(ref));
console.log('    prossimo controllo',await ev("['2026-12-20','2027-01-01','2027-01-04','2027-01-05','2027-04-30','2027-05-03'].map(d=>d+' -> '+__strategy.nextCheck(new Date(d+'T10:00'))+' ultimo '+__strategy.lastCheck(new Date(d+'T10:00')).toLocaleDateString('it-IT')).join(' ; ')"));
// 8. cambio livello, opzioni, backup
await ev("{const k=document.getElementById('rSlider');document.getElementById('riskCard').open=true;k.value=8;k.dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('rApply').click()}");await wait(500);
ok('cambio livello propone ordini',await ev("!!document.querySelector('[data-ex]')&&__strategy.state().set.pf==='L8'"));await ev("document.getElementById('undoBtn').click()");await wait(300);
await ev("{document.getElementById('opts').open=true;document.querySelectorAll('#opts details').forEach(d=>d.open=true);document.getElementById('trendCard').open=true}");await wait(900);
await ev("document.getElementById('setSave').click()");await wait(200);ok('impostazioni',await ev("__strategy.state().set.thr===5&&__strategy.state().set.min===200&&__strategy.state().set.pf==='L4'"));
const bak=await ev("JSON.stringify(__strategy.state())");await ev(`{const b=document.getElementById('bak');b.style.display='block';b.value=${JSON.stringify(bak)};document.getElementById('impBtn').click()}`);await wait(300);ok('importa backup',await ev("/importato/.test(document.getElementById('optMsg').textContent)"));
await ev(`{const b=document.getElementById('bak');b.value='{"capital":5000,"pos":{}}';document.getElementById('impBtn').click()}`);await wait(200);ok('backup vecchio rifiutato',await ev("/non è un backup valido/.test(document.getElementById('optMsg').textContent)"));
for(const [f,id,w,hh,m] of [['p_risk.png','riskCard',1100,1000,0],['p_trend.png','trendCard',1100,500,0],['p_regole.png','rulesDet',1100,1900,0],['p_regolem.png','rulesDet',390,1900,1],['p_sig.png','sigBox',1100,400,0],['p_sigm.png','sigBox',390,500,1]]){await c('Emulation.setDeviceMetricsOverride',{width:w,height:hh,deviceScaleFactor:1,mobile:!!m});await wait(500);await ev(`document.getElementById('${id}').scrollIntoView()`);await shot(f,w,hh,m)}
console.log('registro',await ev("document.getElementById('logTbl').innerText.split('\\n').slice(0,5).join(' / ')"));
console.log('larghezza oltre lo schermo (telefono):',await ev("document.documentElement.scrollWidth-innerWidth"));
console.log(errs.length?'ERRORI '+errs.join('\n'):'nessun errore javascript',bad?bad+' PROVE FALLITE':'tutte le prove passate');ws.close();p.kill();srv.close();process.exit(0);
