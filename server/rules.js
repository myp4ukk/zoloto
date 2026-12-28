// СОБРАНО ИЗ ТЕРМИНАЛА (gen.py), руками не править
const BUCKET=1,WALLX=2.5,MINAGE=10e3,TOPN=6,src="okx";let S={c:{},walls:new Map()},nErr=null;const NF={};
const f=(x,d=1)=>x==null||!isFinite(x)?"–":(NF[d]??=new Intl.NumberFormat("ru-RU",{minimumFractionDigits:d,maximumFractionDigits:d})).format(x);
const dtf=o=>new Intl.DateTimeFormat("ru-RU",{timeZone:"Europe/Kyiv",...o});
const T1=dtf({hour:"2-digit",minute:"2-digit"}),T2=dtf({day:"2-digit",month:"2-digit"}),T3=dtf({hour:"2-digit",minute:"2-digit",second:"2-digit"});
function bucketize(m,ask,step){const o=new Map();for(const[p,q]of m){const k=ask?Math.ceil(p/step-1e-9):Math.floor(p/step+1e-9);o.set(k,(o.get(k)||0)+q)}return o}
const med=a=>{a=[...a].sort((x,y)=>x-y);return a.length?a[a.length>>1]:0};
const nyF=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"numeric",day:"numeric",weekday:"short",hour:"numeric",hourCycle:"h23"});
function nyDay(t){const o=Object.fromEntries(nyF.formatToParts(t+7*36e5).map(x=>[x.type,x.value]));return{k:`${o.year}-${o.month}-${o.day}`,wk:o.weekday==="Sat"||o.weekday==="Sun"}}
function hol(k){const[y,m,d]=k.split('-').map(Number);if((m===1&&d===1)||(m===12&&d===25))return true;const a=y%19,b=y/100|0,c=y%100,h=(19*a+b-(b/4|0)-((b-((b+8)/25|0)+1)/3|0)+15)%30,l=(32+2*(b%4)+2*(c/4|0)-h-c%4)%7,q=(a+11*h+22*l)/451|0,z=h+l-7*q+114,e=new Date(Date.UTC(y,(z/31|0)-1,z%31+1-2));return e.getUTCMonth()+1===m&&e.getUTCDate()===d}
function analyse(a){const sw=[],fv=[],H=[],L=[];let atr=0;const n=a.length;for(const x of a.slice(-100))atr+=x.h-x.l;atr/=Math.min(100,n)||1;
  for(let i=0;i<n;i++){const x=a[i],j=i-3;const live=i===n-1;
    if(!live){for(const[arr,up]of[[H,1],[L,0]])for(let z=arr.length-1;z>=0;z--){const p=arr[z];if(up?x.h>p.p:x.l<p.p){if(up?x.c<p.p:x.c>p.p)sw.push({i,up,p:p.p});arr.splice(z,1)}}}
    if(j>=3&&!live){let h=1,l=1;for(let q=j-3;q<=j+3;q++)if(q!==j){if(a[q].h>=a[j].h)h=0;if(a[q].l<=a[j].l)l=0}
      if(h&&!a.slice(j+1,i+1).some(y=>y.h>a[j].h))H.push({p:a[j].h,i:j});if(l)L.push({p:a[j].l,i:j})}
    if(i>=2&&!live){const p=a[i-2],u=x.l-p.h>atr*.3?1:p.l-x.h>atr*.3?0:-1;if(u>=0){const lo=u?p.h:x.h,hi=u?x.l:p.l;fv.push({t:a[i-1].t,up:u,lo,hi,lo0:lo,hi0:hi})}}}
  // цена съедает зону с ближнего края; дошла до дальнего края: зона закрыта, ct это время закрывшей свечи
  const at=new Map(a.map((x,i)=>[x.t,i]));
  for(const z of fv)for(let i=at.get(z.t)+2;i<n;i++){if(z.up?a[i].l<=z.lo:a[i].h>=z.hi){z.ct=a[i].t;break}if(z.up)z.hi=Math.min(z.hi,a[i].l);else z.lo=Math.max(z.lo,a[i].h)}
  return{sw,fv:fv.filter(z=>!z.ct),done:fv.filter(z=>z.ct),H,L}}
function share(a,ms){if(!a)return null;let b=0,v=0;const from=Date.now()-ms;for(const x of a)if(x.t+3e5>from){if(x.b==null)continue;b+=x.b;v+=x.v}return v?100*b/v:null}
const memo={};const cached=(k,a,fn)=>{const id=src+a.length+"_"+(a.length?a[a.length-1].t:0);if(memo[k]?.id!==id)memo[k]={id,v:fn(a)};return memo[k].v};
function swings(a){const H=[],L=[];for(let j=3;j<a.length-4;j++){let h=1,l=1;for(let q=j-3;q<=j+3;q++)if(q!==j){if(a[q].h>=a[j].h)h=0;if(a[q].l<=a[j].l)l=0}if(h)H.push({i:j,p:a[j].h});if(l)L.push({i:j,p:a[j].l})}return{H,L}}
function struct(a){const{H,L}=swings(a);if(H.length<2||L.length<2)return null;const[h1,h2]=H.slice(-2),[l1,l2]=L.slice(-2),u=h2.p>h1.p,v=l2.p>l1.p;return{d:u&&v?1:!u&&!v?-1:0,h1:h1.p,h2:h2.p,l1:l1.p,l2:l2.p}}
function fib(a,n){const z=a.slice(-n);if(z.length<n)return null;let H=z[0],L=z[0];for(const x of z){if(x.h>H.h)H=x;if(x.l<L.l)L=x}if(H===L)return null;return{d:H.t<L.t?-1:1,hi:H.h,lo:L.l,ht:H.t,lt:L.t}}
const fibP=(F,k)=>F.d<0?F.lo+(F.hi-F.lo)*k:F.hi-(F.hi-F.lo)*k;
const atr=(a,n)=>{const z=a.slice(-n-1,-1);return z.reduce((s,x)=>s+x.h-x.l,0)/z.length};
// последнее снятие на M5 за 3 часа, не отменённое закрытием за тенью
function lastSweep(a){const A=cached("a5",a,analyse);for(const s of A.sw.filter(x=>a[x.i].t>Date.now()-108e5).reverse()){const e=s.up?a[s.i].h:a[s.i].l;if(!a.slice(s.i+1,-1).some(x=>s.up?x.c>e:x.c<e))return{d:s.up?-1:1,p:s.p,t:a[s.i].t}}return null}
// последний слом на M5 за 3 часа: закрытие за последним подтверждённым свингом
function lastBreak(a){const W=cached("s5",a,swings);let h=null,l=null,o=null,x=0,y=0;for(let i=0;i<a.length-1;i++){while(x<W.H.length&&W.H[x].i+3<=i-1)h=W.H[x++];while(y<W.L.length&&W.L[y].i+3<=i-1)l=W.L[y++];if(h&&a[i].c>h.p){o={d:1,p:h.p,t:a[i].t};h=null}if(l&&a[i].c<l.p){o={d:-1,p:l.p,t:a[i].t};l=null}}return o&&o.t>Date.now()-108e5?o:null}
// тест FVG M5: первое касание зоны (не старше 12 часов) за последний час, без закрытия за её дальний край
function fvgTest(a){const m=atr(a,100),n=a.length;let o=null;for(let i=Math.max(2,n-146);i<n-1;i++){const p=a[i-2],x=a[i],u=x.l-p.h>m*.3?1:p.l-x.h>m*.3?-1:0;if(!u)continue;const lo=u>0?p.h:x.h,hi=u>0?x.l:p.l;let t=null,bad=false;for(let j=i+1;j<n;j++){if(!t&&(u>0?a[j].l<=hi:a[j].h>=lo))t=a[j].t;if(j<n-1&&(u>0?a[j].c<lo:a[j].c>hi)){bad=true;break}}if(t&&!bad&&t>Date.now()-39e5&&(!o||t>=o.t))o={d:u,lo,hi,t}}return o}
function profile(a){const z=a.filter(x=>x.t>=Date.now()-864e5),m=new Map();let V=0;for(const x of z){const i=Math.floor(x.l),j=Math.floor(x.h),q=x.v/(j-i+1);for(let k=i;k<=j;k++)m.set(k,(m.get(k)||0)+q);V+=x.v}if(z.length<100||!V)return null;
  let poc=0,b=-1;for(const[k,q]of m)if(q>b){b=q;poc=k}let l=poc,h=poc,s=b;while(s<V*.7){const u=m.get(h+1)||0,w=m.get(l-1)||0;if(!u&&!w)break;if(u>=w){h++;s+=u}else{l--;s+=w}}return{poc:poc+.5,vah:h+1,val:l}}
// нерабочие дни Лондона
const UKH=new Set(["2026-12-25","2026-12-28","2027-01-01","2027-03-26","2027-03-29","2027-05-03","2027-05-31","2027-08-30","2027-12-27","2027-12-28"]);
function session(){const h=(z,n=Date.now())=>+new Intl.DateTimeFormat("en-US",{timeZone:z,hour:"numeric",hourCycle:"h23"}).format(n),wd=new Date(Date.now()).getUTCDay(),l=h("Europe/London"),n=h("America/New_York");if(wd===0||wd===6)return{n:"выходной"};const uk=UKH.has(new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/London"}).format(Date.now())),L=l>=8&&l<17&&!uk,N=n>=8&&n<17;return{on:L||N,hot:n>=8&&n<12,n:L&&N?"Лондон и Нью-Йорк вместе":L?"Лондон":N?"Нью-Йорк":"Азия или перерыв",uk}}
let NEWS=null;
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";"),EF={support:["поддерживает золото","g","up",1],pressure:["давит на золото","r","dn",-1],unclear:["неясно","y","",0]},ef=x=>EF[x]||EF.unclear;
const evs=()=>(NEWS&&Array.isArray(NEWS.items)?NEWS.items:[]).filter(x=>x.type==="event"&&x.time&&x.importance>=2).map(x=>({...x,ms:Date.parse(x.time)})).filter(x=>x.ms).sort((a,b)=>a.ms-b.ms);
// балл даёт только действующий разбор; если после него уже вышли важные данные без цифр, он считается устаревшим
function newsState(){if(!NEWS)return{d:0,t:nErr?"Разбор новостей не загрузился.":"Разбора новостей пока нет.",old:true};const n=Date.now(),up=Date.parse(NEWS.updated_at),vu=Date.parse(NEWS.valid_until),o=ef(NEWS.overall.effect);
  const out=evs().find(x=>x.ms>up&&x.ms<=n&&!x.actual),old=!(n<vu)||!!out;return{old,d:old?0:o[3],t:old?`Разбор от ${T2.format(up)} ${T1.format(up)} устарел${out?`: уже вышло «${esc(out.title)}»`:""}. Балл никому.`:`Вывод от ${T1.format(up)}: ${o[0]}. Действует до ${T1.format(vu)}.`}}
// фразы пунктов: [лонг есть, лонг нет, шорт есть, шорт нет]
const SAY={"Снятие ликвидности":["Цена сняла минимум и вернулась вверх","Минимум не снимали","Цена сняла максимум и вернулась вниз","Максимум не снимали"],
"Тест FVG":["Цена проверила разрыв (FVG) снизу, и он держит","Снизу нет проверенного разрыва (FVG)","Цена проверила разрыв (FVG) сверху, и он держит","Сверху нет проверенного разрыва (FVG)"],
"Слом структуры на M5":["На 5 минутах структура сломалась вверх","На 5 минутах нет слома вверх","На 5 минутах структура сломалась вниз","На 5 минутах нет слома вниз"],
"Крупный продавец или покупатель":["Рядом крупный покупатель, он больше продавца","Крупного покупателя с перевесом рядом нет","Рядом крупный продавец, он больше покупателя","Крупного продавца с перевесом рядом нет"],
"Тренд на D1":["На дневном графике рост","На дневном графике нет роста","На дневном графике падение","На дневном графике нет падения"],
"Откат к 0,618":["Цена откатила вниз в зону Фибоначчи","Отката вниз в зону Фибоначчи нет","Цена откатила вверх в зону Фибоначчи","Отката вверх в зону Фибоначчи нет"],
"Цена у VAH или VAL":["Цена у нижней границы объёма (VAL)","Цена не у нижней границы объёма (VAL)","Цена у верхней границы объёма (VAH)","Цена не у верхней границы объёма (VAH)"],
"Новости":["Новости поддерживают золото","Новости сейчас не за рост","Новости давят на золото","Новости сейчас не за падение"],
"Дельта и CVD":["Покупают больше, чем продают","Покупатели сейчас не сильнее","Продают больше, чем покупают","Продавцы сейчас не сильнее"],
"Сессия Лондона или Нью-Йорка":["Открыт Лондон или Нью-Йорк","Лондон и Нью-Йорк закрыты","Открыт Лондон или Нью-Йорк","Лондон и Нью-Йорк закрыты"]};
// крупная полка для анализа: от 4 медиан стороны, не зависит от выбора размера над графиком
const bigWalls=()=>[...S.walls.values()].filter(w=>Date.now()-w.t>=MINAGE&&w.q*2.5>=w.thr*4);
const topLevel=ask=>{const m=[...bucketize(ask?S.asks:S.bids,ask,BUCKET)].map(([k,q])=>({p:k*BUCKET,q})).filter(x=>Math.abs(x.p-S.price)<S.price*.01).sort((a,b)=>b.q-a.q);return m[0]};
function points(o){const m5=S.c["5m"],h=S.c["1h"],D=S.c["1d"],p=S.price,Q=[];if(!m5||!h||!D||m5.length<300||h.length<60||D.length<20||p==null)return null;
  const my=x=>f(x+o,1),W=d=>d>0?"вверх":"вниз",add=(g,n,d,t)=>Q.push({n,s:d<0||d===2?1:0,l:d===1||d===2?1:0,t,say:SAY[n]});
  const sw=lastSweep(m5);add("ICT","Снятие ликвидности",sw?sw.d:0,sw?`В ${T1.format(sw.t)} снят ${sw.d<0?"максимум":"минимум"} ${my(sw.p)}, закрытие вернулось обратно.`:"За последние 3 часа на M5 действующего снятия нет.");
  const fz=fvgTest(m5);add("ICT","Тест FVG",fz?fz.d:0,fz?`FVG M5 ${W(fz.d)} ${my(fz.lo)} – ${my(fz.hi)} протестирован в ${T1.format(fz.t)} и держит.`:"За последний час цена не тестировала ни одного FVG M5, который удержался.");
  const br=lastBreak(m5);add("ICT","Слом структуры на M5",br?br.d:0,br?`Последний слом ${W(br.d)}: в ${T1.format(br.t)} закрытие ${br.d>0?"выше":"ниже"} ${my(br.p)}.`:"За последние 3 часа слома не было.");
  // у стороны без крупной полки берём её самый большой обычный уровень: пустота сама по себе балла не даёт
  const gw=bigWalls().filter(w=>Math.abs(w.p-p)<p*.01),big=k=>gw.filter(w=>w.ask===k).sort((a,b)=>b.q-a.q)[0],wa=big(true),wb=big(false),ta=wa||topLevel(true),tb=wb||topLevel(false),wn=(w,b,n)=>w?`${n} ${my(w.p)}: ${f(w.q,0)} унц${b?"":", не крупная"}`:`${n}: нет данных`;
  add("Стакан","Крупный продавец или покупатель",!ta||!tb?0:wa&&ta.q>=tb.q*1.5?-1:wb&&tb.q>=ta.q*1.5?1:0,`${wn(ta,wa,"Продавец")}; ${wn(tb,wb,"покупатель")}. Нужен перевес в 1,5 раза.`);
  const st=cached("stD",D,struct);add("Теханализ","Тренд на D1",st?st.d:0,st?`Структура ${st.d?W(st.d):"смешанная"}: максимумы ${my(st.h1)} и ${my(st.h2)}, минимумы ${my(st.l1)} и ${my(st.l2)}.`:"Мало данных.");
  const F=fib(h,24);if(F){const k=F.d<0?(p-F.lo)/(F.hi-F.lo):(F.hi-p)/(F.hi-F.lo),a=fibP(F,.618),b=fibP(F,.786);add("Фибоначчи","Откат к 0,618",k>=.618&&k<=.786?F.d:0,`Импульс за сутки ${W(F.d)}, ${my(F.d<0?F.hi:F.lo)} → ${my(F.d<0?F.lo:F.hi)}. Откат сейчас ${f(k*100,0)}%, нужна зона 61,8–78,6%: ${my(Math.min(a,b))} – ${my(Math.max(a,b))}.`)}else add("Фибоначчи","Откат к 0,618",0,"Импульс за сутки не определён.");
  const pf=cached("pf",m5,profile),tl=p*.001;if(pf){const u=Math.abs(p-pf.vah),d=Math.abs(p-pf.val);add("Объёмы","Цена у VAH или VAL",u<=tl&&u<=d?-1:d<=tl?1:0,`VAH ${my(pf.vah)}, VAL ${my(pf.val)}, сейчас ${my(p)}. ${u<=tl||d<=tl?"Цена у границы "+(u<=d?"VAH.":"VAL."):`До ближайшей ${f(Math.min(u,d),1)} $, нужно не больше ${f(tl,1)} $.`}`)}else add("Объёмы","Цена у VAH или VAL",0,"Мало данных для профиля.");
  const nw=newsState();add("Новости","Новости",nw.d,nw.t);
  const sh=share(m5,36e5),z=m5.filter(x=>x.t>=Date.now()-108e5&&x.b!=null),cv=z.reduce((q,x)=>q+2*x.b-x.v,0),ok=sh!=null&&z.length>5;add("Объёмы","Дельта и CVD",ok?(sh<50&&cv<0?-1:sh>50&&cv>0?1:0):0,ok?`За час ${f(sh,1)}% рыночных покупок, CVD за 3 часа ${cv>=0?"+":"−"}${f(Math.abs(cv),0)} унц. ${(sh<50)===(cv<0)?"":"Показатели смотрят в разные стороны."}`:"Дельта ещё не накопилась.");
  const se=session();add("Время","Сессия Лондона или Нью-Йорка",se.on?2:0,`Сейчас: ${se.n}. ${se.uk?"Лондон сегодня закрыт, праздник. ":""}${se.hot?"Это самое подвижное окно дня.":"Самое подвижное окно обычно 15:00–19:00 по Киеву."}${se.on?" Балл получают обе стороны.":""}`);return Q}
// полки: два снимка стакана с разницей больше 10 секунд, те же пороги, что в scanWalls терминала
function walls(b1,b2,p1,p2){const W=new Map(),t0=Date.now()-MINAGE-1;for(const ask of[false,true]){const k=ask?"a":"b",side=(b,p)=>{const m=bucketize(b[k],ask,BUCKET),near=[...m].filter(([i])=>Math.abs(i*BUCKET-p)<p*.015),sz=near.map(x=>x[1]).sort((x,y)=>y-x),e=[...b[k]].map(x=>x[0]),lo=Math.min(...e),hi=Math.max(...e),cov=near.filter(([i])=>i*BUCKET>=lo&&i*BUCKET<=hi).map(x=>x[1]);return{m,near,top:sz[TOPN-1]||0,thr:med(cov.length>4?cov:sz)*WALLX}};
  const A=side(b1,p1),B=side(b2,p2);if(!A.thr||!B.thr)continue;for(const[i,q]of A.near){if(q<A.thr||q<A.top)continue;const n=B.m.get(i)||0;if(n<Math.max(q,n)*.35||n<B.thr*.5)continue;W.set(k+i,{p:i*BUCKET,ask,q:n,thr:B.thr,t:t0})}}return W}
export const RULES="28.12.2026-1";
export const swingsM5=a=>swings(a),atrM5=a=>atr(a,100);
export function isOpen(t){const d=nyDay(t),h=+nyF.formatToParts(t).find(x=>x.type==="hour").value;return!d.wk&&!hol(d.k)&&h!==17}
export function score(x){for(const k in memo)delete memo[k];NEWS=x.news;const mid=b=>(b.b[0][0]+b.a[0][0])/2;S={c:x.c,price:x.price??mid(x.b2),bids:new Map(x.b2.b),asks:new Map(x.b2.a),walls:walls(x.b1,x.b2,mid(x.b1),mid(x.b2))};
  const Q=points(0);if(!Q)return null;const n=Date.now();return{price:S.price,long:Q.reduce((a,q)=>a+q.l,0),short:Q.reduce((a,q)=>a+q.s,0),items:Q.map(q=>q.l&&q.s?"B":q.l?"L":q.s?"S":"0").join(""),names:Q.map(q=>q.n),texts:Q.map(q=>q.t),warn:evs().some(e=>n>e.ms-18e5&&n<e.ms+36e5)}}
