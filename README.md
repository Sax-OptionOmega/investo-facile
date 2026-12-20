# Investo Facile

(Prima si chiamava "Portafoglio Trend Leva". La chiave nel browser è ancora `trendLeveragePortfolio.v1`; i dati hanno il campo `v: 2`. Un portafoglio delle versioni precedenti viene messo da parte in `trendLeveragePortfolio.v1.precedente` e si riparte da START.)

App nel browser per investire in ETF acquistabili in Italia con 11 livelli di rischio, costruiti con 5 ETF: una base fissa (Permanent Portfolio) e due parti che seguono il trend (borsa mondiale e S&P 500 a leva 2x). Un controllo al mese, poche operazioni, numeri al netto delle tasse italiane. Pensata per chi non sa usare il computer: una schermata, un pulsante. I prezzi arrivano da un piccolo servizio su Cloudflare (il "Worker"), così chi usa l'app non deve registrarsi da nessuna parte.

**Prova l'app:** https://sax-optionomega.github.io/investo-facile/

> Strumento di supporto, non una consulenza finanziaria. I rendimenti sono simulazioni sul passato e non garantiscono quelli futuri.

Contenuto:

| Percorso | Cos'è |
|---|---|
| `app/index.html` | L'app completa (HTML, stile e codice in un solo file). GitHub la pubblica da sola a ogni modifica. |
| `worker/worker.js` | Il servizio prezzi. Va incollato nel Worker Cloudflare. |
| `test/test.mjs` | Test automatici del Worker con fonti simulate (facoltativi). |
| `test/prova-app.mjs` | Prova completa dell'app in Edge con prezzi veri (`node test/prova-app.mjs`, solo Windows). |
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
   |  GET /history?symbols=VT,SPY,TLT,GLD,BIL&days=1100&adj=1           -> segnali, grafico, spia
   |  GET /history?symbols=VWCE.MI,IS04.DE,SGLD.MI,XEON.MI,XS2L.MI&days=10  -> prezzi in euro
   v
Worker Cloudflare (worker/worker.js)
   1. cache KV ancora fresca (meno di 6 ore)?  -> risponde subito
   2. altrimenti prova le fonti in ordine: Yahoo -> Stooq -> EODHD -> Twelve Data
   3. se tutte falliscono -> restituisce l'ultimo dato salvato (fino a 60 giorni), con "stale": true
```

- **Segnali**: VT e SPY sopra o sotto la media di 200 giorni, sui prezzi di fine mese.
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
7. **Opzioni** è l'ultimo riquadro, chiuso all'inizio (si apre con la freccia), con: correzione di quote e liquidità, registro operazioni, segnali di mercato, impostazioni degli ordini, backup, regole e backtest, azzeramento.

8. I riquadri **Andamento del portafoglio**, **Andamento della borsa mondiale** e **Rischio** sono chiusi all'inizio e si aprono con la freccia. **Rischio** contiene lo slider da 1 a 11 (costante `PF`), il grafico con S&P 500 e Treasury 7-10 anni (costante `MINI`) e la **spia di salute** (`levelHealth`, `renderHealth`): gli ultimi 12 mesi del livello confrontati con i percentili `q` dal 1996 (verde sopra il 25°, giallo 5°-25°, rosso sotto il 5°). È solo informativa. I nuovi portafogli partono dal livello 3 (`DEF_LEVEL`).

## 2b. Le regole della strategia

Livello n = base per (11 − n) × 10%, più (n − 1) × 5% in ciascuna delle due parti con trend (`COMP`, `weights`):

- **Base sempre uguale** (Permanent Portfolio): 25% VWCE, 25% IS04, 25% SGLD, 25% XEON (`BASE_W`).
- **Borsa mondiale con trend** (Faber, SSRN 962461): VWCE se a fine mese VT è sopra la media di 200 giorni, altrimenti XEON.
- **Leva 2x con trend** (Gayed-Bilello, SSRN 2741701): XS2L se a fine mese SPY è sopra la media di 200 giorni, altrimenti XEON.

| Livello | Base | Rend. netto annuo | Perdita max | Caso sfavorevole | Anno peggiore | Ordini l'anno |
|---|---|---|---|---|---|---|
| 1 | 100% | 4,7% | −15,4% | −22% | −10,3% | 3 |
| 2 | 90% | 4,8% | −15,3% | −22% | −12,8% | 9 |
| 3 | 80% | 5,2% | −18,2% | −24% | −14,9% | 9 |
| 4 | 70% | 5,5% | −21,9% | −28% | −16,8% | 9 |
| 5 | 60% | 5,7% | −25,1% | −32% | −18,7% | 9 |
| 6 | 50% | 5,9% | −28,7% | −37% | −20,8% | 9 |
| 7 | 40% | 6,1% | −32,0% | −42% | −23,0% | 9 |
| 8 | 30% | 6,3% | −36,8% | −47% | −25,2% | 9 |
| 9 | 20% | 6,4% | −40,4% | −52% | −27,3% | 8 |
| 10 | 10% | 6,5% | −43,7% | −56% | −28,6% | 9 |
| 11 | 0% | 6,6% | −47,7% | −62% | −31,1% | 6 |

Tutto in euro, dal 2000 al 2026, **al netto** di tasse italiane 2026 (26%, 12,5% sui titoli di Stato, minusvalenze degli ETF non compensabili tra ETF), bollo 0,2%, 5 € + 0,05% a ordine su 25.000 €, ordini 2 sedute dopo la scelta. Rendimento: media di 4 giorni di scelta nel mese; perdite: le peggiori dei 4. Fonte: `ricerca/livelli2027.mjs`, che scrive `livelli2027.json` (dati con `scarica-dati-lunghi.sh` e `scarica-dati-euro.sh`).

Perché queste regole: `ricerca/bt17.mjs` ha mostrato che le strategie precedenti (Faber GTAA, VAA, leva settimanale), con 30-40 ordini l'anno, perdevano 2-4 punti l'anno in tasse e costi; `bt18.mjs` ha confrontato famiglie più semplici. Nessuna sezione di `ricerca/` garantisce i risultati futuri.

**Scelta del mese** (`pfSignals`): usa l'ultima chiusura del mese precedente ed è pronta dalla mattina del primo giorno di borsa. Resta uguale per tutto il mese.

**Ordini** (`orderList`)
- Regola 5/25: si interviene se una posizione dista `thr` punti (5) o un quarto del suo peso (`REL`), e almeno `min` euro (200). Allora si sistemano tutte quelle che distano almeno l'1%.
- Altrimenti, se la liquidità ferma supera il 3% e 1,5 volte `min`, si fa un solo acquisto sulla parte più indietro, senza vendere.
- Prelievo piccolo: una sola vendita. Prelievo grande: si riducono tutte le posizioni.
- Quote intere. Prima le vendite, poi gli acquisti nei limiti della liquidità.
- Tasse stimate sulle vendite (`taxOf`): guadagno rispetto al prezzo medio × `tax` dell'ETF. L'utente può correggerle. Cedole di IS04 e bollo si registrano con "Correggi il portafoglio".

---

## 3. Mappa del codice dell'app (`app/index.html`)

Tutto il codice è nel blocco `<script>` in fondo al file.

| Cosa | Dove (cerca il nome) |
|---|---|
| Elenco ETF: nome, ISIN, aliquota, ticker Yahoo | `const UNIVERSE` |
| Parti del portafoglio e livelli con le statistiche | `const COMP`, `const PF`, `const REF` |
| Indicatori scaricati per segnali e spia | `const MOM` |
| Parametri degli ordini | `const DEF`, `REL` |
| Indirizzo del Worker | `const WORKER` |
| Chiave e versione dei dati nel browser | `const KEY`, `const VER` |
| Primo giorno di borsa e prossimo controllo | `firstOpen`, `lastCheck`, `nextCheck` |
| Pesi obiettivo | `weights`, `plan` |
| Segnali del mese e spia | `pfSignals`, `levelHealth` |
| Elenco ordini e tasse stimate | `orderList`, `taxOf` |
| Registrazione di un ordine | `execOrder` |
| Aggiungi / togli soldi | `cashOp` |
| Aggiornamento completo, usato da START e AGGIORNA | `refreshAll` |
| Disegno della schermata | `render`, `renderValue`, `renderTrend`, `renderMain`, `renderRisk`, `drawHist` |
| Riquadro Opzioni | `renderOpts`, `renderSignals`, `<details id="opts">` |
| Grafici delle regole | `const BTD`, `bChart`, `drawRules` |

Lo stato salvato nel browser ha questa forma (è anche il formato del backup):

```json
{
	"v": 2,
	"capital": 10000,
	"start": "2027-01-04",
	"cash": 234.56,
	"pos": { "VWCE": { "qty": 10, "price": 166.5, "avg": 160.1, "pdate": "2027-01-04" } },
	"set": { "thr": 5, "min": 200, "pf": "L3" },
	"sig": { "date": "2027-01-04", "pf": { "month": "2026-12-31", "wt": { "p": 0, "m": 0, "on": true, "date": "2026-12-31" }, "lrs": {}, "health": {} }, "data": { "VT": {} }, "chart": {} },
	"flows": [ { "date": "2027-02-10", "amount": 1000 } ],
	"trades": [ { "date": "2027-01-04", "id": "VWCE", "side": "sell", "qty": 3, "price": 170, "fee": 5, "tax": 7.2 } ],
	"hist": [ { "date": "2027-01-04", "value": 10000, "E": 0.4, "inv": 10000 } ]
}
```

Se cambi la struttura dello stato in modo incompatibile, aumenta `VER`: i dati vecchi vengono messi da parte.

---

## 4. Modifiche frequenti

**Cambiare un ETF o il suo ticker per i prezzi**
In `UNIVERSE` modifica la riga: `yh` è il ticker Yahoo (`.MI` Borsa Italiana, `.DE` Xetra), `tax` l'aliquota sui guadagni. Prima di pubblicare verifica che il Worker lo trovi:
`https://prezzi-trend.sassi-mauro.workers.dev/history?symbols=NUOVO.MI&days=10` deve rispondere `"ok": true`.

**Cambiare le regole o i pesi**
Vanno cambiati insieme `weights`/`COMP` nell'app e `W_` in `ricerca/livelli2027.mjs`; poi si rilancia lo studio e si riportano i numeri in `PF`, `REF`, `MINI`, `BTD`, nel testo "Come funzionano le regole" e in questa pagina.

**Se cambiano le tasse**
`tax` in `UNIVERSE`, il paragrafo "Le tasse" nelle regole e la funzione `sim` nello studio.

**Cambiare indirizzo del Worker**
`const WORKER`.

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
| `ALLOWED_ORIGIN` | Text | Limita il CORS a un dominio (es. `https://sax-optionomega.github.io`). Default `*`. |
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

**App (GitHub Pages)**
1. Salva le modifiche con un commit e fai push su `main`.
2. GitHub esegue i test e pubblica da solo la cartella `app` in un paio di minuti (scheda Actions del progetto).
3. Apri https://sax-optionomega.github.io/investo-facile/ e premi Ctrl+F5.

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
| L'app chiede la chiave Twelve Data | Il browser mostra ancora la versione vecchia | Ricarica la pagina con Ctrl+F5 |
| "servizio prezzi non raggiungibile" | Worker giù o indirizzo errato | Apri `/health` del Worker |
| "prezzo non disponibile per X" | Ticker Yahoo errato o fonti bloccate | Controlla il ticker col link della sezione 4; intanto inserisci il prezzo a mano |
| Avviso "uso l'ultimo prezzo salvato" | Tutte le fonti hanno fallito | Riprova più tardi prima di eseguire ordini |
| `attempts` mostra solo una fonte | È rimasta impostata `SOURCE_ORDER` | Elimina la variabile |
| Portafogli diversi tra telefono e PC | I dati stanno nel singolo browser | Usare sempre lo stesso dispositivo, oppure Esporta/Importa backup |

---

## 9. Avvertenza

Strumento di supporto, non consulenza finanziaria. Gli ETF a leva si ribilanciano ogni giorno e perdono valore nei mercati laterali; il filtro di trend reagisce in ritardo e può dare falsi segnali.
