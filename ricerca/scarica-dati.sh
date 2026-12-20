#!/bin/sh
# Scarica da Yahoo lo storico giornaliero (2005 -> oggi) usato dai backtest. Uso: sh scarica-dati.sh  (crea la cartella data/)
mkdir -p data && P2=$(date +%s)
for t in SPY EFA VT EEM VBR GLD TLT IEF SHY DBC LQD AGG %5EIRX CWI IGSB HYG VWEHX VFSTX %5ETYX VTI ICF VNQ PCRIX VTSMX FDIVX VEIEX VBMFX VFISX VGSIX %5EVIX; do
  curl -s -A "Mozilla/5.0" "https://query1.finance.yahoo.com/v8/finance/chart/$t?period1=1104537600&period2=$P2&interval=1d&events=div%2Csplit" -o "data/$t.json"
done
# poi: node bt2.mjs  (10 portafogli + strategia attuale)   |   node final.mjs  (10 livelli dello slider RISCHIO)
# node bt5.mjs  (curve del grafico in Rischio)   |   node bt6.mjs  (Modular Dual Momentum a confronto con i livelli)
# node bt7.mjs  (Percentile Channels di Varadi e SPY-TLT a confronto con i livelli)
# node bt8.mjs  (EAA e FAA a confronto con i livelli)
# node bt9.mjs  (cambio automatico di livello in base al regime di mercato)
