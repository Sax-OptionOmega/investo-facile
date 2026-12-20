#!/bin/sh
# Storico lungo per bt10.mjs: fondi equivalenti agli ETF (Yahoo), borsa USA dal 1926 (Fama-French), oro mensile. Uso: sh scarica-dati-lunghi.sh
mkdir -p long/ff && P2=$(date +%s)
for t in VFINX VWIGX VEIEX VBMFX VWESX VFITX VFISX VUSTX %5ESPGSCI GC=F %5EIRX SPY EFA EEM AGG LQD IEF SHY TLT DBC GLD VT DFSVX FRESX VBR VNQ VIPSX; do
  f=$(echo "$t" | tr -d '=%^')
  curl -s -A "Mozilla/5.0" "https://query1.finance.yahoo.com/v8/finance/chart/$t?period1=0&period2=$P2&interval=1d&events=div%2Csplit" -o "long/$f.json"
done
curl -sL -A "Mozilla/5.0" "https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/F-F_Research_Data_Factors_daily_CSV.zip" -o long/ff.zip && unzip -o -q long/ff.zip -d long/ff
curl -sL "https://raw.githubusercontent.com/datasets/gold-prices/main/data/monthly.csv" -o long/gold.csv
# poi: node bt10.mjs | bt11.mjs (studi)  oppure  node livelli95.mjs (dati attuali dei livelli per l app)
