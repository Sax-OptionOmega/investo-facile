#!/bin/sh
# Dati per bt17.mjs: cambio e tassi ufficiali BCE, prezzi veri degli ETF per il controllo. Uso: sh scarica-dati-euro.sh
mkdir -p eur
B=https://data-api.ecb.europa.eu/service/data
curl -s "$B/EXR/D.USD.EUR.SP00.A?format=csvdata&detail=dataonly" -o eur/fx.csv
curl -s "$B/EON/D.EONIA_TO.RATE?format=csvdata&detail=dataonly" -o eur/eonia.csv
curl -s "$B/EST/B.EU000A2X2A25.WT?format=csvdata&detail=dataonly" -o eur/estr.csv
for t in XEON.MI CSSPX.MI XS2L.MI IS04.DE IBTM.MI LQDE.MI SGLD.MI SXRS.DE; do
  curl -s -A "Mozilla/5.0" "https://query1.finance.yahoo.com/v8/finance/chart/$t?period1=0&period2=$(date +%s)&interval=1d&events=div%2Csplit" -o "eur/$t.json"
done
