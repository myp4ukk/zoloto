// системы 2 и 3: те же правила, что в проверках на истории
// (research/h1-sweep-m5-fvg/sample.py + terminal-score/samples_h1.py и research/h1-sweep-m5-fvg/h4m15.py)
// Сделки виртуальные: реальных денег, биржи и счёта нет.
import{isOpen}from"./rules.js";
export const COST=.4,SYS={samples:{rules:"samples-1",rr:3},h4m15:{rules:"h4m15-1",rr:2}};
const MIN=6e4,H=36e5,NY=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",weekday:"short",hour:"numeric",minute:"numeric",hourCycle:"h23"}),cache=new Map();
// сдвиг «Нью-Йорк + 7 часов» от UTC: торговые сутки начинаются в 17:00 Нью-Йорка
function shift(t){const k=Math.floor(t/H);let v=cache.get(k);if(v===undefined){const p=Object.fromEntries(NY.formatToParts(k*H).map(x=>[x.type,x.value]));v=(((+p.hour-new Date(k*H).getUTCHours()+36)%24)-12+7)*H;cache.set(k,v)}return v}
const local=t=>t+shift(t);
const open1=new Map(),openH=t=>{const k=Math.floor(t/H);let v=open1.get(k);if(v===undefined){v=isOpen(k*H);open1.set(k,v)}return v};
export const onlyOpen=a=>a.filter(c=>openH(c.t));
// свечи из более мелких; начало считается от торговых суток
export function agg(a,ms){const o=[];let k=null;for(const c of a){const q=Math.floor(local(c.t)/ms);if(q!==k){k=q;o.push({t:c.t,o:c.o,h:c.h,l:c.l,c:c.c})}else{const z=o[o.length-1];z.h=Math.max(z.h,c.h);z.l=Math.min(z.l,c.l);z.c=c.c}}return o}
const mir=(a,s)=>s>0?a:a.map(c=>({t:c.t,o:-c.o,h:-c.l,l:-c.h,c:-c.c}));
// средний размах последних n свечей, как rolling(n).mean()
function meanRange(a,n){const o=new Array(a.length).fill(NaN);let s=0;for(let i=0;i<a.length;i++){s+=a[i].h-a[i].l;if(i>=n)s-=a[i-n].h-a[i-n].l;if(i>=n-1)o[i]=s/n}return o}
const top=(a,j)=>a[j].h>Math.max(a[j-1].h,a[j-2].h,a[j+1].h,a[j+2].h),bot=(a,j)=>a[j].l<Math.min(a[j-1].l,a[j-2].l,a[j+1].l,a[j+2].l);

// система 2: касание FVG H1, снятие, второе снятие, слом M3, тест FVG M3. Цены продаж со знаком минус.
// q: номер свечи M3, на закрытии которой появился вход; X: минимум главного снятия; z: минимум первой свечи FVG
export function samples(m3,h1,W=40){const s=m3,y=h1,out=[];let k=0,Z=[],st=0,ph=Infinity,far=0,tt=0,t0=0,mn=0,lev=null,X=0,xb=0,sm=null,G=[],bb=0;
  const hourClosed=i=>k<y.length-1?y[k+1].t<=s[i].t:false;
  // свечи H1 до начала M3: только список разрывов
  for(let i=4;i<s.length;i++){
    while(hourClosed(i)){if(i===4||y[k].t+H<=s[4].t){const lo=y[k].l;Z=Z.filter(z=>lo>z[0])}
      if(k>=2){Z=Z.filter(z=>y[k].c>=z[1]);if(y[k].l>y[k-2].h)Z.push([y[k].l,y[k-2].h])}
      if(st&&y[k].c<far)st=0;k++}
    const c=s[i],tch=Z.filter(z=>c.l<=z[0]);
    if(tch.length){Z=Z.filter(z=>c.l>z[0]);if(st<=1){st=1;far=Math.min(...tch.map(z=>z[1]));tt=t0=i;mn=c.l;lev=null}}
    if(st){if(i-t0>W)st=0;
      else if(st>=2&&c.l<X){if(lev!==null&&c.c>lev&&st===2){X=c.l;xb=i;sm=null;G=[];t0=i;mn=X}else{st=1;t0=i;mn=c.l;lev=null}}
      else if(st===4&&i>bb){const good=G.filter(g=>c.l<=g[0]&&c.c>=g[1]);if(good.length){good.sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);out.push({q:i,X,z:good[0][2]});st=0}}}
    if(st===1){if(lev!==null&&c.l<lev){if(c.c>lev){st=2;X=c.l;xb=i;t0=i;sm=null;G=[]}else lev=null}
      mn=Math.min(mn,c.l);const j=i-2;if(st===1&&j>=tt&&bot(s,j)&&s[j].l<=mn)lev=s[j].l}
    else if(st===2){if(i>xb&&sm!==null&&c.l<sm&&sm<c.c){st=3;t0=i}else if(sm!==null&&c.l<sm)sm=null;
      const j=i-1;if(st===2&&j>xb&&s[j].l<s[j-1].l&&s[j].l<c.l)sm=s[j].l}
    if(st>=2){G=G.filter(g=>c.c>=g[1]);if(i-2>=xb&&c.l>s[i-2].h)G.push([c.l,s[i-2].h,s[i-2].l])}
    if(top(s,i-2))ph=s[i-2].h;
    if(st===3&&i>t0&&c.c>ph&&s[i-1].c<=ph){st=4;bb=t0=i}}
  return out}
// последний подтверждённый минимум H1 ниже цены: по 3 менее крайние свечи с каждой стороны
function hourLow(h1,t,p){let n=h1.length;while(n&&h1[n-1].t>t-(t%H))n--;const cur=n&&h1[n-1].t===t-(t%H)?n-1:n;let seen=0;
  for(let j=cur-4;j>=3&&seen<60;j--){const v=h1[j].l;if([1,2,3].every(k=>v<h1[j-k].l&&v<h1[j+k].l)){seen++;if(v<p)return v}}return NaN}

// система 3: снятие экстремума H4 тенью, слом M15, тест FVG M15
function sweeps(a,K=5){const o=new Array(a.length).fill(NaN);let liq=NaN;for(let i=0;i<a.length;i++){const j=i-K;if(j>=K){let ok=true;for(let q=j-K;q<=i&&ok;q++)if(q<j?a[q].l<=a[j].l:q>j&&a[q].l<a[j].l)ok=false;if(ok)liq=a[j].l}
  if(a[i].l<liq&&a[i].c>liq)o[i]=a[i].l;if(a[i].l<liq)liq=NaN}return o}
export function h4m15(s,h4,W=48){const sw=sweeps(h4),out=[];let k=0,st=0,ph=NaN,X=0,xb=0,t0=0,near=NaN,far=NaN;
  for(let i=4;i<s.length;i++){const c=s[i];
    while(k<h4.length-1&&h4[k+1].t<=c.t){if(!isNaN(sw[k])){st=1;X=sw[k];t0=i;near=far=NaN;xb=i-1;
        for(let q=Math.max(2,i-16);q<i;q++)if(s[q].l===X){xb=q;break}
        for(let q=xb+2;q<i;q++){if(s[q].c<far)near=far=NaN;if(s[q].l>s[q-2].h){near=s[q].l;far=s[q-2].h}}}k++}
    const j=i-2;if(s[j].h>s[j-1].h&&s[j].h>s[j-2].h&&s[j].h>=s[j+1].h&&s[j].h>=s[j+2].h)ph=s[j].h;
    if(!st)continue;
    if(c.l<X||i-t0>W){st=0;continue}
    if(st===3&&c.l<=near&&c.c>=far){out.push({q:i,X});st=0;continue}
    if(c.c<far)near=far=NaN;
    if(c.l>s[i-2].h&&i-2>=xb){near=c.l;far=s[i-2].h}
    if(st===1&&c.c>ph&&s[i-1].c<=ph){st=3;t0=i}}
  return out}

// входы обеих сторон. price(t): цена открытия первой минуты с момента t. Вход пропускается, если рынок закрыт
// bars: закрытые свечи и одна текущая последней, чтобы было видно закрытие старшей свечи
export function entries(sys,low,high,price){const step=sys==="samples"?3*MIN:15*MIN,U=meanRange(low,sys==="samples"?480:288),out=[];
  for(const d of[1,-1]){const a=mir(low,d),b=mir(high,d);for(const g of(sys==="samples"?samples:h4m15)(a,b)){const t=low[g.q].t+step,u=U[g.q];if(!(u>0)||!openH(t))continue;const raw=price(t);if(raw==null)continue;const p=d*raw;let risk;
      if(sys==="samples"){if(g.z-.1*u>=p||86400e3-local(t)%86400e3<15*MIN)continue;const e=hourLow(b,t,p);risk=p-(isNaN(e)?g.X:Math.min(e,g.X))+COST;if(!(risk>COST))continue}
      else{if(g.X>=p)continue;risk=Math.max(p-g.X,.5*u)}
      out.push({t,side:d,entry:raw,risk,stop:raw-d*risk})}}
  return out.sort((a,b)=>a.t-b.t)}

// исход по минутным свечам, как в проверке: цены середины, издержки 0,40 $ вычитаются из результата, стоп и тейк в одной минуте: стоп.
// Закрытые часы рынка пропускаются, сделка может перейти через выходные. Предел: система 2 сутки (в пятницу плюс выходные), система 3 1440 торговых минут
export function finish(sys,x,m1){const d=x.side,rr=SYS[sys].rr,tp=x.entry+d*rr*x.risk,fri=new Date(local(x.t)).getUTCDay()===5,end=x.t+24*H+(fri?49*H:0);let n=0,last=null;
  const out=(t,px,why)=>({t:new Date(t).toISOString(),px,why,r:+((d*(px-x.entry)-COST)/x.risk).toFixed(3)});
  for(const c of m1){if(c.t<x.t||!openH(c.t))continue;if(last&&(sys==="samples"?c.t>=end:n>=1440))return out(last.t+MIN,last.c,"сутки");
    if(d*((d>0?c.l:c.h)-x.stop)<=0)return out(c.t,last&&d*(c.o-x.stop)<0?c.o:x.stop,"стоп");
    if(d*((d>0?c.h:c.l)-tp)>=0)return out(c.t,tp,"тейк");n++;last=c}
  return null}
