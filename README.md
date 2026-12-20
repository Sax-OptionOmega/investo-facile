# Investo Facile

(Prima si chiamava "Portafoglio Trend Leva". La chiave di salvataggio nel browser `trendLeveragePortfolio.v1` resta la stessa, così chi lo usa già non perde i dati.)

App nel browser per investire in ETF acquistabili in Italia con 11 livelli di rischio, costruiti mescolando cinque strategie tratte dalla ricerca (Faber GTAA, Permanent Portfolio, Vigilant Asset Allocation, Leva 2x con trend, Azioni-obbligazioni). Pensata per chi non sa usare il computer: una schermata, un pulsante. I prezzi arrivano da un piccolo servizio su Cloudflare (il "Worker"), così chi usa l'app non deve registrarsi da nessuna parte.

**Prova l'app:** https://sax-optionomega.github.io/investo-facile/

> Strumento di supporto, non una consulenza finanziaria. I rendimenti sono simulazioni sul passato e non garantiscono quelli futuri.

Contenuto:

| Percorso | Cos'è |
|---|---|
| `app/index.html` | L'app completa (HTML, stile e codice in un solo file). GitHub la pubblica da sola a ogni modifica; si può anche trascinare su Netlify. |
| `worker/worker.js` | Il servizio prezzi. Va incollato nel Worker Cloudflare. |
| `test/test.mjs` | Test automatici del Worker con fonti simulate (facoltativi). |
| `ricerca/` | Le simulazioni da cui vengono i livelli di rischio. |
| `.github/workflows/pages.yml` | Esegue i test e pubblica la cartella `app` su GitHub Pages. |
| `README.md` | Questo documento. |

Indirizzi attuali:
- App: https://sax-optionomega.github.io/investo-facile/
- Worker: https://prezzi-trend.sassi-mauro.workers.dev

---

## 1. Come funziona

```
Browser (app/index.html)
   |  GET /history?symbols=VT,EEM,VBR,GLD&days=400                      -> segnali
   |  GET /history?symbols=VWCE.MI,XS2L.MI,EIMI.MI,ZPRV.DE,SGLD.MI,XEON.MI&days=10  -> prezzi in euro
   v
Worker Cloudflare (worker/worker.js)
   1. cache KV ancora fresca (meno di 6 ore)?  -> risponde subito
   2. altrimenti prova le fonti in ordine: Yahoo -> Stooq -> EODHD -> Twelve Data
   3. se tutte falliscono -> restituisce l'ultimo dato salvato (fino a 60 giorni), con "stale": true
```

- **Segnali**: calcolati sugli ETF americani VT, EEM, VBR, GLD (storici lunghi e gratuiti).
- **Ordini**: eseguiti sugli ETF UCITS europei corrispondenti, con i prezzi in euro.
- **Dati dell'utente**: restano solo nel browser (localStorage). Nessun server conserva i portafogli.

---

## 2. Uso dell'app

L'app è pensata per chi non sa usare il computer: una sola schermata, un pulsante in alto.

```
START             -> elenco ordini
ordini eseguiti   (pulsante FATTO su ciascuno)
AGGIORNA          -> elenco ordini, se ce ne sono
AGGIORNA          -> grafico del portafoglio, se non ci sono ordini
```

1. Alla prima apertura c'è solo il riquadro "Quanti euro vuoi investire?" con **START**. START scarica segnali e prezzi e mostra le operazioni da fare.
2. Da quel momento in alto c'è **AGGIORNA** (verde). All'apertura, se i prezzi non sono già stati aggiornati quel giorno, l'aggiornamento parte da solo.
3. La schermata contiene sempre: valore del portafoglio (con guadagno rispetto ai soldi versati), grafico del trend (VT e media a 200 giorni, ultimo anno) e il riquadro principale.
4. Il riquadro principale mostra le **operazioni da fare**, numerate nell'ordine giusto (prima le vendite, poi gli acquisti), ognuna con quote e prezzo proposti e modificabili e il pulsante **FATTO**. Se non c'è niente da fare mostra il **grafico del portafoglio** (valore e soldi versati).
5. In fondo al riquadro c'è **Aggiungi o togli soldi** (`st.flows`). Aggiungendo, l'app propone gli acquisti. Togliendo più della liquidità, la liquidità diventa negativa e l'app propone le vendite necessarie a coprirla.
6. Ogni FATTO e ogni movimento di soldi si può annullare subito con **Annulla** nel messaggio verde.
7. **Opzioni** è l'ultimo riquadro, chiuso all'inizio (si apre con la freccia), con: correzione di quote e liquidità, registro operazioni, segnali di mercato, impostazioni della strategia (leva massima limitata a 2x), backup, regole e backtest, azzeramento.

8. I riquadri **Andamento del portafoglio**, **Andamento della borsa mondiale** e **Rischio** sono chiusi all'inizio e si aprono con la freccia. **Rischio** contiene uno slider da 1 a 11 (costante `PF`). Il grafico piccolo confronta il livello con S&P 500 e Treasury 7-10 anni (costante `MINI`, generata da `ricerca/livelli.mjs`). Ogni livello è una miscela dei 4 portafogli risultati "efficienti" tra gli 11 della ricerca: nessun altro rende di più perdendo meno. Le miscele sono scelte in modo che rendimento e perdita massima crescano sempre insieme. Per ogni livello il riquadro mostra composizione, studi di riferimento, rendimento medio annuo e perdita massima in euro sui soldi versati (con la percentuale tra parentesi) e il valore dopo 21 anni. **USA IL LIVELLO N** salva `st.set.pf` e propone gli ordini. I nuovi portafogli partono dal livello 3 (`DEF_LEVEL`). Chi aveva già un portafoglio resta sulla strategia originale (`APP`) finché non sceglie un livello. La strategia originale non è più nello slider, perché il livello 3 rende uguale (8,2%) con metà della perdita.

Componenti (`COMP`): **Azioni-obbligazioni** (`uis`, Universal Investment Strategy di Logical Invest: tra 21 miscele CSSPX/IS04 quella con il miglior rendimento/volatilità^2,5 a 72 giorni, funzione `uisPick`; mensile, solo livelli 6-11), **Faber GTAA** (SSRN 962461: CSSPX, EXUS, IBTM, SXRS, SGLD, ognuno al 20% se sopra la media di 10 mesi, altrimenti XEON; mensile), **Permanent Portfolio** (CSSPX, IS04, SGLD, XEON al 25%; fisso), **Vigilant Asset Allocation** (SSRN 3002624: 100% sul migliore tra CSSPX/EXUS/EIMI/IBTM, oppure tra LQDE/IBTM/XEON se un mercato ha momentum negativo; mensile), **Leva 2x con trend** (SSRN 2741701: XS2L se SPY è sopra la media di 200 giorni, altrimenti XEON; settimanale).

| Livello | Composizione | Rend. annuo | Perdita max | Anno peggiore |
|---|---|---|---|---|
| 1 | 75% Faber + 25% Permanent | 6,2% | −9,3% | −5,7% |
| 2 | 50% Faber + 50% VAA | 7,6% | −10,8% | −7,6% |
| 3 | 25% Faber + 75% VAA | 8,2% | −14,4% | −9,9% |
| 4 | 25% ciascuno: Permanent, Faber, VAA, Leva 2x | 9,0% | −15,1% | −13,2% |
| 5 | 34% Faber + 33% VAA + 33% Leva 2x | 9,6% | −17,1% | −13,1% |
| 6 | 55% VAA + 25% Azioni-obbligazioni + 20% Leva 2x | 10,3% | −17,6% | −15,5% |
| 7 | 40% VAA + 25% Azioni-obbligazioni + 35% Leva 2x | 11,0% | −19,8% | −17,3% |
| 8 | 30% VAA + 25% Azioni-obbligazioni + 45% Leva 2x | 11,3% | −21,4% | −18,4% |
| 9 | 20% VAA + 25% Azioni-obbligazioni + 55% Leva 2x | 11,7% | −23,0% | −19,6% |
| 10 | 10% VAA + 25% Azioni-obbligazioni + 65% Leva 2x | 11,9% | −24,6% | −20,8% |
| 11 | 25% Azioni-obbligazioni + 75% Leva 2x | 12,2% | −27,2% | −22,0% |

Statistiche e curve attuali dei livelli: `ricerca/livelli.mjs`. Altre simulazioni: `ricerca/bt2.mjs` (gli 11 portafogli singoli) e `ricerca/bt3.mjs` (le miscele). Attenzione: le miscele sono state scelte guardando gli stessi dati della simulazione, quindi i risultati futuri saranno probabilmente meno favorevoli.

Nuovi ETF (verificati su Yahoo e, per LQDE, su Borsa Italiana): CSSPX IE00B5BMR087 (Borsa Italiana), EXUS IE0006WW1TQ4 (Borsa Italiana), IBTM IE00B1FZS798 (Borsa Italiana), LQDE IE0032895942 (Borsa Italiana), IS04 IE00BSKRJZ44 (Xetra), SXRS IE00BDFL4P12 (Xetra). IBTM, IS04 e LQDE sono a distribuzione: le cedole arrivano sul conto e vanno aggiunte alla liquidità con "Correggi il portafoglio".

I portafogli tattici (1, 3, 7, 9) usano i segnali di `MOM` (SPY, EFA, EEM, AGG, LQD, IEF, SHY, BIL, DBC, GLD, TLT) scaricati con `adj=1`, cioè con dividendi e cedole (funzione `pfSignals`). Le scelte mensili usano l'ultima chiusura del mese precedente, quindi restano uguali per tutto il mese. **Il Worker va ripubblicato** con la versione nuova (parametro `adj`): con quello vecchio i segnali arrivano senza dividendi e il momentum delle obbligazioni risulta sottostimato. Se si imposta `ALLOWED_SYMBOLS`, deve contenere anche questi simboli e i ticker dei nuovi ETF.

Simulazioni: `ricerca/bt2.mjs` (2006-2026, ETF USA equivalenti, ribilanciamento mensile o settimanale, 0,1% per operazione, leva al costo del tasso a 3 mesi più 0,6% annuo).

Il rendimento mostrato è calcolato sui soldi versati (capitale iniziale più aggiunte meno prelievi), non solo sul capitale iniziale. La versione precedente dell'app è in `backup/index-originale-2026-12-15.html`.

## 2b. Le regole della strategia

Parametri predefiniti in `app/index.html`, costante `DEF` (modificabili anche dalla sezione Impostazioni dell'app):

| Parametro | Chiave | Default |
|---|---|---|
| Volatilità obiettivo | `tv` | 18 (%) |
| Leva massima del nucleo | `max` | 1,5x |
| Esposizione in trend negativo | `off` | 0,3x |
| Soglia di ribilanciamento | `thr` | 2 (% del portafoglio) |
| Ordine minimo | `min` | 200 € |
| Calo per acquisto extra | `dthr` | 20 (% dal massimo di VT) |
| Quota extra per gradino | `dadd` | 10 (punti %) |
| Gradini massimi | `dmax` | 1 (0 = regola disattivata) |

**Nucleo (80%, costante `CORE`)**
- Esposizione E = volatilità obiettivo / volatilità realizzata di VT a 60 giorni, con tetto `max`.
- Se VT è sotto la media a 200 giorni, E scende al massimo a `off`. Banda dell'1% (isteresi): da rialzo si passa a ribasso solo sotto media × 0,99, da ribasso a rialzo solo sopra media × 1,01.
- E fino a 1: solo VWCE (peso 0,8 × E). E sopra 1: una parte va su XS2L (S&P 500 2x). Pesi: XS2L = 0,8 × (E−1), VWCE = 0,8 × (2−E).

**Satellite (20%)**
- EIMI 7% (segnale EEM), ZPRV 7% (segnale VBR), SGLD 6% (segnale GLD).
- Ognuno è in portafoglio solo se il suo indicatore è sopra la media a 200 giorni (stessa banda dell'1%).
- Quello che non è investito va in XEON (monetario in euro).

**Acquisto nei ribassi**
- A ogni aggiornamento l'app calcola il calo di VT dal massimo (`st.sig.dip.peak`, aggiornato a ogni download).
- Ogni `dthr`% di calo aggiunge un gradino, fino a `dmax` gradini. Ogni gradino sposta `dadd` punti da XEON a VWCE, anche con trend negativo.
- I gradini restano finché VT non torna entro il 5% dal massimo, poi si azzerano.
- Backtest 2006-2026: circa +0,3/0,5 punti di rendimento annuo; perdita massima del 2008 da −22,5% a −27,1%.
- Nota: al primo download il massimo è calcolato sugli ultimi 400 giorni, poi viene aggiornato a ogni download successivo.

**Ordini**
- Un ordine è proposto solo se lo scostamento dall'obiettivo supera sia la soglia percentuale sia l'ordine minimo.
- Quote intere: `floor(importo / prezzo)`. Prima le vendite, poi gli acquisti, nei limiti della liquidità.

---

## 3. Mappa del codice dell'app (`app/index.html`)

Tutto il codice è nel blocco `<script>` in fondo al file.

| Cosa | Dove (cerca il nome) |
|---|---|
| Elenco ETF: nome, ISIN, ruolo, segnale, ticker Yahoo, peso satellite | `const UNIVERSE` |
| Indicatori usati per i segnali | `const PROXIES` |
| Quota del nucleo | `const CORE` |
| Parametri predefiniti | `const DEF` |
| Indirizzo del Worker | `const WORKER` |
| Chiave di salvataggio nel browser | `const KEY` (`trendLeveragePortfolio.v1`) |
| Media mobile e volatilità | `function sma`, `function vol` |
| Calcolo dei trend | `function signals` |
| Calo dal massimo e gradini dell'acquisto extra | `function dipLevel` |
| Pesi obiettivo ed esposizione | `function targets` |
| Elenco ordini (vendite, poi acquisti nei limiti della liquidità; vendite obbligate se la liquidità è negativa) | `function orderList` |
| Registrazione di un ordine eseguito (quantità, prezzo, nuova quotazione) | `function execOrder` |
| Aggiungi / togli soldi | `function cashOp` |
| Soldi versati (capitale + aggiunte − prelievi) | `function invested` |
| Aggiornamento completo (segnali + prezzi), usato da START e AGGIORNA | `async function refreshAll` |
| Serie del grafico trend (VT e media 200 gg, ultimo anno) | `function trendChart` |
| Download segnali dal Worker (700 giorni, per avere la media sul grafico) | `async function fetchSeries` |
| Download prezzi in euro dal Worker | `async function fetchPrices` |
| Disegno della schermata | `function render`, `renderValue`, `renderTrend`, `renderMain`, `drawTrend`, `drawHist` |
| Riquadro Opzioni | `function renderOpts`, `<details id="opts">` |
| Pulsanti ed eventi | sezione `/* ---------- eventi ---------- */` |

Lo stato salvato nel browser ha questa forma (è anche il formato del backup):

```json
{
	"capital": 10000,
	"start": "2026-12-06",
	"cash": 1234.56,
	"pos": { "VWCE": { "qty": 50, "price": 132.44, "avg": 128.10, "pdate": "2026-12-04" } },
	"set": { "tv": 18, "max": 1.5, "off": 0.3, "thr": 2, "min": 200, "dthr": 20, "dadd": 10, "dmax": 1 },
	"sig": { "date": "2026-12-04", "fetched": "2026-12-06", "sample": false, "data": { "VT": { "price": 0, "sma": 0, "dist": 0, "vol": 0, "trend": true } }, "dip": { "peak": 152.1, "dd": -0.008, "lvl": 0 } },
	"flows": [ { "date": "2026-12-10", "amount": 1000 } ],
	"trades": [ { "date": "2026-12-06", "id": "VWCE", "side": "buy", "qty": 30, "price": 132.4, "fee": 5 } ],
	"hist": [ { "date": "2026-12-06", "value": 10000, "E": 1.17, "inv": 10000 } ]
}
```

Se cambi la struttura dello stato in modo incompatibile, cambia anche `KEY` (es. `.v2`), altrimenti i browser degli utenti caricano dati nel formato vecchio.

---

## 4. Modifiche frequenti

**Cambiare un ETF o il suo ticker per i prezzi**
In `UNIVERSE` modifica la riga, il campo `yh` è il ticker Yahoo (`.MI` Borsa Italiana, `.DE` Xetra). Prima di pubblicare verifica che il Worker lo trovi:
`https://prezzi-trend.sassi-mauro.workers.dev/history?symbols=NUOVO.MI&days=10` deve rispondere `"ok": true`.

**Cambiare i pesi dei satellite**
Campo `w` in `UNIVERSE` (es. `w:.07`). La somma dei satellite più `CORE` deve restare 1 (oggi 0,8 + 0,07 + 0,07 + 0,06).

**Cambiare un indicatore di segnale**
Campo `proxy` in `UNIVERSE` e la chiave corrispondente in `PROXIES`. Deve essere un simbolo con almeno 201 giorni di storico.

**Cambiare i parametri predefiniti**
`const DEF`. Vale solo per i portafogli avviati dopo la modifica: chi ha già un portafoglio mantiene le sue impostazioni.

**Cambiare indirizzo del Worker**
`const WORKER`.

**Testi dell'interfaccia**
Sono nell'HTML in alto (sezioni `segnali`, `portafoglio`, `ordini`, `storico`, `impostazioni`) e nel testo "Come funzionano le regole". Se cambi le regole nel codice, aggiorna anche quel testo.

---

## 5. Il Worker (`worker/worker.js`)

### Endpoint
- `GET /health`: fonti attive e presenza della cache KV.
- `GET /history?symbols=A,B,C&days=N`: storico delle chiusure giornaliere, massimo 15 simboli e 1100 giorni. Risposta per simbolo: `ok`, `source`, `cache` (`hit`, `miss`, `stale`), `stale`, `lastDate`, `lastClose`, `data` (`[["2026-12-04", 168.96], ...]`) e, se qualche fonte ha fallito, `attempts` con il motivo.

### Variabili (Cloudflare: Worker > Settings > Variables and Secrets)
| Nome | Tipo | Effetto |
|---|---|---|
| `TWELVEDATA_KEY` | Secret | Attiva Twelve Data. Il piano gratuito copre solo i titoli USA: è la riserva per i segnali, non per gli ETF europei. |
| `STOOQ_KEY` | Secret | Attiva Stooq. Dal 2026 Stooq richiede una chiave per i download automatici; finora non siamo riusciti a ottenerla. |
| `EODHD_KEY` | Secret | Attiva EODHD (piano gratuito: 20 chiamate al giorno, ultimo anno). Non verificato. |
| `ALLOWED_SYMBOLS` | Text | Se presente, il Worker accetta solo questi simboli (separati da virgola). Oggi non è impostata. |
| `ALLOWED_ORIGIN` | Text | Limita il CORS a un dominio (es. l'indirizzo Netlify). Default `*`. |
| `SOURCE_ORDER` | Text | Ordine delle fonti. Usarla solo per prove e poi eliminarla. |
| `SYMBOL_MAP` | Text | JSON per forzare il simbolo di una fonte, es. `{"CSSPX.MI":{"stooq":null,"twelvedata":"CSSPX:XMIL"}}`. |

**Binding KV**: namespace `prezzi` collegato con nome variabile `PRICES` (Settings > Bindings). Senza KV il Worker funziona, ma la cache dura poco.

### Parametri interni (`const CFG`)
| Chiave | Valore | Significato |
|---|---|---|
| `HISTORY_DAYS` | 1100 | Giorni di storico scaricati e salvati per simbolo |
| `FRESH_SECONDS` | 6 ore | Durata della cache prima di interrogare di nuovo le fonti |
| `MAX_AGE_DAYS` | 7 | Una fonte con l'ultimo dato più vecchio viene scartata |
| `MIN_POINTS` | 20 | Minimo di giorni per considerare valida una risposta |
| `KV_TTL_SECONDS` | 60 giorni | Per quanto resta disponibile l'ultimo dato come riserva |

### Aggiungere una fonte
1. Scrivi una funzione `async function fromNuova(symbol, days, env)` che restituisce `[["AAAA-MM-GG", chiusura], ...]` e lancia un errore se qualcosa non va.
2. Aggiungila a `SOURCES` (con `needsKey` se richiede una chiave) e all'ordine di default in `activeSources`.
3. Se usa simboli diversi da Yahoo, aggiungi la conversione in `mapSymbol` e nella tabella `SUFFIX`.

Nota: da Yahoo si usa la chiusura semplice (già rettificata per gli split), non quella rettificata per i dividendi, per avere segnali coerenti con Twelve Data.

### Stato delle fonti (dicembre 2026)
| Fonte | ETF USA (segnali) | ETF europei (prezzi €) |
|---|---|---|
| Yahoo | funziona | funziona (VWCE.DE verificato; gli altri ticker vanno controllati col link della sezione 4) |
| Twelve Data gratuito | funziona | non disponibile (richiede piano Grow) |
| Stooq | richiede chiave | richiede chiave |
| EODHD gratuito | non provato | non provato |

---

## 6. Pubblicare le modifiche

**App (Netlify)**
1. Il file deve chiamarsi esattamente `index.html` (attenzione ai nomi tipo `index (1).html`).
2. app.netlify.com > il sito > Deploys > trascina la cartella `app` nel riquadro "Drag and drop".
3. Verifica che in cima compaia il nuovo deploy "Published", poi apri l'app e premi Ctrl+F5.

**Worker (Cloudflare)**
1. dash.cloudflare.com > Workers & Pages > `prezzi-trend` > Edit code.
2. Ctrl+A nell'editor, incolla il nuovo `worker.js`, Deploy.
3. Controlla `/health`.

---

## 7. Test del Worker (facoltativo)

Richiede Node.js 18 o successivo. Dalla cartella del progetto, nel Prompt dei comandi:

```
node test\test.mjs
```

Simula le fonti (Yahoo che fallisce, dati vecchi, cache, ultimo dato di riserva) e deve terminare con "Tutti i test passati". Non contatta le fonti reali.

---

## 8. Problemi noti e soluzioni

| Sintomo | Causa probabile | Cosa fare |
|---|---|---|
| L'app chiede la chiave Twelve Data | Netlify serve ancora la versione vecchia | Ricarica `index.html` e premi Ctrl+F5 |
| "servizio prezzi non raggiungibile" | Worker giù o indirizzo errato | Apri `/health` del Worker |
| "prezzo non disponibile per X" | Ticker Yahoo errato o fonti bloccate | Controlla il ticker col link della sezione 4; intanto inserisci il prezzo a mano |
| Avviso "uso l'ultimo prezzo salvato" | Tutte le fonti hanno fallito | Riprova più tardi prima di eseguire ordini |
| `attempts` mostra solo una fonte | È rimasta impostata `SOURCE_ORDER` | Elimina la variabile |
| Portafogli diversi tra telefono e PC | I dati stanno nel singolo browser | Usare sempre lo stesso dispositivo, oppure Esporta/Importa backup |

---

## 9. Avvertenza

Strumento di supporto, non consulenza finanziaria. Gli ETF a leva si ribilanciano ogni giorno e perdono valore nei mercati laterali; il filtro di trend reagisce in ritardo e può dare falsi segnali.
