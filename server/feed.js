// данные OKX: Binance с сервера недоступен
const B="https://www.okx.com/api/v5/",I="instId=XAU-USDT-SWAP",num=Number;
async function j(u){const r=await fetch(B+u,{signal:AbortSignal.timeout(8000)});if(!r.ok)throw new Error("HTTP "+r.status);const d=await r.json();if(d.code!=="0")throw new Error("OKX "+d.code);return d.data}
// последние 1440 свечей отдаёт market/candles, более старые market/history-candles
export async function candles(bar,n){let o=await j(`market/candles?${I}&bar=${bar}&limit=300`);while(o.length<n){const m=await j(`market/${o.length<1440?"candles":"history-candles"}?${I}&bar=${bar}&limit=300&after=${o[o.length-1][0]}`);if(!m.length)break;o=o.concat(m)}
  return o.slice(0,n).reverse().map(x=>({t:num(x[0]),o:num(x[1]),h:num(x[2]),l:num(x[3]),c:num(x[4]),v:num(x[6])}))}
let mul;
export async function book(){mul??=num((await j("public/instruments?instType=SWAP&instId=XAU-USDT-SWAP"))[0].ctVal);const d=(await j(`market/books?${I}&sz=400`))[0],z=x=>x.map(r=>[num(r[0]),num(r[1])*mul]);return{b:z(d.bids),a:z(d.asks)}}
// доля покупок берётся из поминутной записи сделок OKX; свеча с неполной записью остаётся без дельты
export function delta(c5,tape){const m=new Map();for(const x of tape){const t=Math.floor(Date.parse(x.minute)/3e5)*3e5,o=m.get(t)||{b:0,s:0,n:0,full:true};o.b+=x.buy.reduce((a,v)=>a+v,0);o.s+=x.sell.reduce((a,v)=>a+v,0);o.n++;o.full&&=x.is_full;m.set(t,o)}
  const last=c5[c5.length-1].t;for(const x of c5){const o=m.get(x.t);if(o&&o.full&&o.b+o.s>0&&(o.n===5||x.t===last))x.b=x.v*o.b/(o.b+o.s)}}
// спот XAU/USD: цена оракула Hyperliquid. Хранится отдельно, на баллы и сделки не влияет
export async function spot(){const r=await fetch("https://api.hyperliquid.xyz/info",{method:"POST",headers:{"content-type":"application/json"},body:'{"type":"metaAndAssetCtxs","dex":"xyz"}',signal:AbortSignal.timeout(6000)});if(!r.ok)throw new Error("HTTP "+r.status);const[m,c]=await r.json(),i=m.universe.findIndex(x=>x.name==="xyz:GOLD");return i<0?null:num(c[i].oraclePx)||null}
