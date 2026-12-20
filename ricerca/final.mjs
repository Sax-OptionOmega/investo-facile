import fs from "fs";
process.argv[2]="data";const m=await import("./bt.mjs");
const L=[
 {tv:6,max:0.6,off:0.1,dmax:0},
 {tv:9,max:0.9,off:0.15,dmax:0},
 {tv:12,max:1.1,off:0.2,dmax:0},
 {tv:15,max:1.3,off:0.25,dmax:1},
 {tv:18,max:1.5,off:0.3,dmax:1},
 {tv:20,max:1.6,off:0.3,dmax:1},
 {tv:22,max:1.7,off:0.35,dmax:1},
 {tv:24,max:1.8,off:0.4,dmax:1},
 {tv:26,max:1.9,off:0.45,dmax:1},
 {tv:30,max:2.0,off:0.5,dmax:1},
];
const out=L.map((s,i)=>{const st=m.stats(m.run(s));const r={...s,cagr:+(st.cagr*100).toFixed(1),mdd:+(st.mdd*100).toFixed(1),worst:+(st.worst*100).toFixed(1),x:+st.final.toFixed(2)};console.log(i+1,JSON.stringify(r));return r});
fs.writeFileSync("levels.json",JSON.stringify(out));
